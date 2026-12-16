import { afterEach, describe, expect, it, vi } from "vitest";

import { openShop, type Shop } from "../src/clients/web/shops.ts";
import type {
  BridgeLicense,
  BridgeProduct,
  BridgeUnfulfilled,
} from "../src/clients/web/store-view.ts";
import type { ActiveSubscription, PurchaseAttempt } from "../src/core/types.ts";
import { SAMPLE_CATALOG } from "../src/server/catalog.ts";
import { toCheckoutProduct } from "../src/server/wire.ts";

// The example page's shops behind a fake window.__TAURI__, an in-memory localStorage, and a stubbed server.

afterEach(() => {
  vi.unstubAllGlobals();
});

const CERTIFIED = "dev.hyo.martie.certified";
const BULBS = "dev.hyo.martie.10bulbs";
const PACK = "dev.hyo.martie.5bulbs";
const PREMIUM = "dev.hyo.martie.premium";
const YEARLY = "dev.hyo.martie.premium_year";

type Handler = (args: Record<string, unknown> | undefined) => unknown;

interface FakeShell {
  calls: Array<[string, Record<string, unknown> | undefined]>;
  /** Delivers a shell event to the page's listeners. */
  emit: (event: string, payload: unknown) => void;
  storage: Map<string, string>;
}

/** Stubs `window.__TAURI__` with these command handlers, and `localStorage` with `storage`; a thrown value is the Rust side's error. */
function fakeShell(
  handlers: Record<string, Handler>,
  storage = new Map<string, string>(),
): FakeShell {
  const calls: FakeShell["calls"] = [];
  const listeners = new Map<string, (event: { payload: unknown }) => void>();
  vi.stubGlobal("__TAURI__", {
    core: {
      invoke: async (command: string, args?: Record<string, unknown>) => {
        calls.push([command, args]);
        const handler = handlers[command];
        if (!handler) throw `Command ${command} not found`;
        return handler(args);
      },
    },
    event: {
      listen: async (
        event: string,
        handler: (event: { payload: unknown }) => void,
      ) => {
        listeners.set(event, handler);
        return () => listeners.delete(event);
      },
    },
  });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  });
  return {
    calls,
    emit: (event, payload) => listeners.get(event)?.({ payload }),
    storage,
  };
}

describe("Microsoft Store shop", () => {
  const product = (fields: Partial<BridgeProduct>): BridgeProduct => ({
    id: CERTIFIED,
    storeId: "9TESTDURA001",
    title: "Certified",
    description: "",
    displayPrice: "Free",
    currency: "USD",
    type: "non-consumable",
    subscriptionPeriod: null,
    ...fields,
  });
  const PRODUCTS: BridgeProduct[] = [
    product({}),
    product({
      id: BULBS,
      storeId: "9TESTCONS001",
      title: "10 Bulbs",
      type: "consumable",
      consumableManagedBy: "developer",
    }),
    product({
      id: PACK,
      storeId: "9TESTPACK001",
      title: "5 Bulbs",
      type: "consumable",
      consumableManagedBy: "store",
    }),
    product({
      id: PREMIUM,
      storeId: "9TESTSUBS001",
      title: "Premium",
      type: "subscription",
      subscriptionPeriod: { unit: "month", value: 1 },
    }),
  ];

  /** The Store after it sold `owned`: licenses carry the SKU suffix, as `SkuStoreId` does. */
  function store(
    owned: string[] = [],
    unfulfilled: BridgeUnfulfilled[] = [],
    fulfill: Handler = () => undefined,
  ): Record<string, Handler> {
    return {
      channel: () => "microsoft-store",
      store_products: () => PRODUCTS,
      store_purchase: () => ({ status: "succeeded", error: null }),
      store_ownership: (): BridgeLicense[] =>
        PRODUCTS.filter((entry) => owned.includes(entry.id)).map((entry) => ({
          productId: entry.id,
          storeId: `${entry.storeId}/0010`,
          isActive: true,
          expiresAt: entry.type === "subscription" ? Date.now() + 60_000 : null,
        })),
      store_unfulfilled: () => unfulfilled,
      store_fulfill: fulfill,
    };
  }

  async function bought(shop: Shop, productId: string) {
    const outcome = await shop.purchase(productId, () => {});
    if (outcome.kind !== "purchased") throw new Error(outcome.kind);
    return outcome.purchase;
  }

  it("gives a durable and a subscription the same id right after purchase and after a restart", async () => {
    fakeShell(store([CERTIFIED, PREMIUM]));
    const shop = await openShop("unused");
    const durable = await bought(shop, CERTIFIED);
    const subscription = await bought(shop, PREMIUM);
    expect([durable.id, subscription.id]).toEqual([
      "9TESTDURA001",
      "9TESTSUBS001",
    ]);

    const restarted = await openShop("unused");
    expect(
      (await restarted.availablePurchases()).map(({ productId, id }) => [
        productId,
        id,
      ]),
    ).toEqual([
      [CERTIFIED, "9TESTDURA001"],
      [PREMIUM, "9TESTSUBS001"],
    ]);
    expect(
      (await restarted.activeSubscriptions()).map(
        (entry) => entry.transactionId,
      ),
    ).toEqual(["9TESTSUBS001"]);
  });

  it("gives a consumable its tracking id, which an unfulfilled one keeps after a restart", async () => {
    const shell = fakeShell(store());
    const consumable = await bought(await openShop("unused"), BULBS);
    expect(consumable.id).not.toBe("9TESTCONS001");
    expect(consumable.isFinished).toBe(false);

    fakeShell(
      store([], [{ productId: BULBS, storeId: "9TESTCONS001", quantity: 1 }]),
      shell.storage,
    );
    const restarted = await openShop("unused");
    expect(
      (await restarted.unfinishedPurchases()).map((entry) => entry.id),
    ).toEqual([consumable.id]);
  });

  it("treats item-not-owned from the Store as fulfilled only when the tracking id was sent before", async () => {
    const refusals: unknown[] = [];
    const shell = fakeShell(
      store([], [], () => {
        const refusal = refusals.shift();
        if (refusal) throw refusal;
      }),
    );
    const shop = await openShop("unused");
    const alreadyFulfilled = {
      code: "item-not-owned",
      message: "the Store already fulfilled this tracking id",
    };

    // A first try is never a retry, so the refusal is real.
    const first = await bought(shop, BULBS);
    refusals.push(alreadyFulfilled);
    await expect(shop.finish(first)).rejects.toMatchObject({
      code: "item-not-owned",
    });

    // A retry that the Store refuses as already fulfilled means an earlier try got through.
    const second = await bought(shop, BULBS);
    expect(second.id).not.toBe(first.id);
    refusals.push({ code: "service-error", message: "the Store timed out" });
    await expect(shop.finish(second)).rejects.toMatchObject({
      code: "service-error",
    });
    refusals.push(alreadyFulfilled);
    await expect(shop.finish(second)).resolves.toBeUndefined();
    expect(
      JSON.parse(shell.storage.get("openiap.storeFulfillment") ?? "{}"),
    ).toEqual({});

    // Any other refusal of a retry still fails.
    const third = await bought(shop, BULBS);
    refusals.push({ code: "service-error", message: "the Store timed out" });
    await expect(shop.finish(third)).rejects.toMatchObject({
      code: "service-error",
    });
    refusals.push({ code: "network-error", message: "offline" });
    await expect(shop.finish(third)).rejects.toMatchObject({
      code: "network-error",
    });
    expect(
      shell.calls
        .filter(([command]) => command === "store_fulfill")
        .map(([, args]) => args?.trackingId),
    ).toEqual([first.id, second.id, second.id, third.id, third.id]);
  });

  it("fulfils every unit a Store-managed consumable sold, and one when its balance cannot be read", async () => {
    const pack = { productId: PACK, storeId: "9TESTPACK001", quantity: 5 };
    const handlers = store([], [pack]);
    const shell = fakeShell(handlers);
    const shop = await openShop("unused");
    const purchase = await bought(shop, PACK);
    expect(purchase.quantity).toBe(5);
    await shop.finish(purchase);
    expect(shell.calls.at(-1)).toEqual([
      "store_fulfill",
      { storeId: "9TESTPACK001", quantity: 5, trackingId: purchase.id },
    ]);

    handlers.store_unfulfilled = () => {
      throw { code: "network-error", message: "offline" };
    };
    expect((await bought(shop, PACK)).quantity).toBe(1);
  });

  it("finishes a durable without reporting anything to the Store", async () => {
    const shell = fakeShell(store([CERTIFIED]));
    const shop = await openShop("unused");
    await shop.finish(await bought(shop, CERTIFIED));
    expect(shell.calls.map(([command]) => command)).not.toContain(
      "store_fulfill",
    );
  });
});

describe("hosted shop in the direct desktop build", () => {
  const ATTEMPT: PurchaseAttempt = {
    id: "pa_1",
    accountId: "acct",
    productId: CERTIFIED,
    storeId: "stripe",
    status: "pending",
    checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_1",
    createdAt: 1,
    updatedAt: 1,
  };

  /** Answers the client's requests by `METHOD /path`; anything else is a 404. */
  function server(routes: Record<string, () => [number, unknown]>) {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const key = `${init?.method ?? "GET"} ${new URL(String(input)).pathname}`;
      const [status, body] = routes[key]?.() ?? [
        404,
        { code: "developer-error", message: `no route ${key}` },
      ];
      return new Response(JSON.stringify(body), { status });
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("location", { origin: "http://localhost:8787" });
    return fetchMock;
  }

  const catalog = (): [number, unknown] => [
    200,
    {
      storeId: "stripe",
      products: SAMPLE_CATALOG.map((product) => toCheckoutProduct(product)),
      sandboxRenewal: false,
    },
  ];

  /** A desktop shell whose system browser comes straight back from checkout with `result`. */
  function directShell(result: "success" | "cancel"): FakeShell {
    const shell: FakeShell = fakeShell({
      channel: () => "desktop-direct",
      checkout_return_url: () => "http://127.0.0.1:5000/return",
      open_external: () => shell.emit("checkout-return", result),
    });
    return shell;
  }

  it("keeps a left checkout pending while the server is still confirming its payment", async () => {
    const fetchMock = server({
      "GET /v1/products": catalog,
      "POST /v1/purchase-attempts": () => [201, ATTEMPT],
      "GET /v1/purchase-attempts/pa_1": () => [200, ATTEMPT],
      "POST /v1/purchase-attempts/pa_1/cancel": () => [
        409,
        {
          code: "purchase-in-progress",
          message: "the payment is being confirmed",
        },
      ],
    });
    const shell = directShell("cancel");
    const shop = await openShop("acct");
    await expect(shop.purchase(CERTIFIED, () => {})).resolves.toEqual({
      kind: "pending",
    });
    expect(shell.calls).toContainEqual([
      "open_external",
      { url: ATTEMPT.checkoutUrl },
    ]);
    expect(
      fetchMock.mock.calls.map(
        ([input, init]) =>
          `${init?.method ?? "GET"} ${new URL(String(input)).pathname}`,
      ),
    ).toContain("POST /v1/purchase-attempts/pa_1/cancel");
  });

  it("reports a left checkout the server closed as cancelled", async () => {
    server({
      "GET /v1/products": catalog,
      "POST /v1/purchase-attempts": () => [201, ATTEMPT],
      "GET /v1/purchase-attempts/pa_1": () => [200, ATTEMPT],
      "POST /v1/purchase-attempts/pa_1/cancel": () => [
        200,
        { ...ATTEMPT, status: "cancelled" },
      ],
    });
    directShell("cancel");
    await expect(
      (await openShop("acct")).purchase(CERTIFIED, () => {}),
    ).resolves.toEqual({ kind: "cancelled" });
  });

  it("adds each subscription's Commerce Protocol state, such as a grace period, from the entitlements", async () => {
    const subscription = (productId: string): ActiveSubscription => ({
      productId,
      currentPlanId: productId,
      isActive: true,
      transactionId: `pa_${productId}`,
      transactionDate: 1,
      expirationDateWeb: 2,
      willRenewWeb: true,
      environmentWeb: "Sandbox",
    });
    server({
      "GET /v1/products": catalog,
      "GET /v1/subscriptions": () => [
        200,
        [subscription(PREMIUM), subscription(YEARLY)],
      ],
      "GET /v1/entitlements": () => [
        200,
        {
          userId: "acct",
          productIds: [PREMIUM, YEARLY],
          subscriptions: [
            { productId: PREMIUM, state: "InGracePeriod", active: true },
          ],
        },
      ],
    });
    directShell("success");
    const [premium, yearly] = await (
      await openShop("acct")
    ).activeSubscriptions();
    expect(premium).toEqual({
      productId: PREMIUM,
      active: true,
      willRenew: true,
      expiresAt: 2,
      transactionId: `pa_${PREMIUM}`,
      environment: "Sandbox",
      state: "InGracePeriod",
    });
    expect(yearly).not.toHaveProperty("state");
  });
});
