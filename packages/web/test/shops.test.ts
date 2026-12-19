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

  it("keeps the tracking id through every refusal, also on a retry, until the Store reports success", async () => {
    const refusals: unknown[] = [];
    const shell = fakeShell(
      store([], [], () => {
        const refusal = refusals.shift();
        if (refusal) throw refusal;
      }),
    );
    const shop = await openShop("unused");
    const log = (): unknown =>
      JSON.parse(shell.storage.get("openiap.storeFulfillment") ?? "{}");
    const purchase = await bought(shop, BULBS);
    // item-not-owned is a balance the Store does not have: nothing was fulfilled.
    for (const code of ["service-error", "item-not-owned", "network-error"]) {
      refusals.push({ code, message: "refused" });
      await expect(shop.finish(purchase)).rejects.toMatchObject({ code });
      expect(log()).toEqual({
        "9TESTCONS001": { trackingId: purchase.id, sent: true, quantity: 1 },
      });
    }
    await expect(shop.finish(purchase)).resolves.toBeUndefined();
    expect(log()).toEqual({});
    expect(
      shell.calls
        .filter(([command]) => command === "store_fulfill")
        .map(([, args]) => args?.trackingId),
    ).toEqual(Array(4).fill(purchase.id));
    expect((await bought(shop, BULBS)).id).not.toBe(purchase.id);
  });

  it("fulfils every unit a Store-managed consumable sold, and none while its balance cannot be read", async () => {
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

    const balance = handlers.store_unfulfilled!;
    handlers.store_unfulfilled = () => {
      throw { code: "network-error", message: "offline" };
    };
    const unread = await bought(shop, PACK);
    const reports = shell.calls.length;
    await expect(shop.finish(unread)).rejects.toMatchObject({
      code: "network-error",
    });
    expect(shell.calls.slice(reports).map(([command]) => command)).toEqual([
      "store_unfulfilled",
    ]);
    handlers.store_unfulfilled = balance;
    await shop.finish(unread);
    expect(shell.calls.at(-1)).toEqual([
      "store_fulfill",
      { storeId: "9TESTPACK001", quantity: 5, trackingId: unread.id },
    ]);
  });

  describe("a report the Store recorded but whose answer was lost", () => {
    const STORAGE_KEY = "openiap.storeFulfillment";
    /** A Store that counts the balance down once per tracking id, as the real one does. */
    function countingStore(balance: number, recorded: string[] = []) {
      const pack = { productId: PACK, storeId: "9TESTPACK001", quantity: 0 };
      const state = { balance, offline: false };
      const handlers = store([], [], (args) => {
        const { trackingId, quantity } = args as {
          trackingId: string;
          quantity: number;
        };
        if (!recorded.includes(trackingId)) {
          if (quantity > state.balance)
            throw { code: "item-not-owned", message: "not that many" };
          recorded.push(trackingId);
          state.balance -= quantity;
        }
        if (state.offline) throw { code: "network-error", message: "lost" };
      });
      handlers.store_unfulfilled = () =>
        state.balance ? [{ ...pack, quantity: state.balance }] : [];
      return { state, handlers };
    }
    const reports = (shell: FakeShell) =>
      shell.calls
        .filter(([command]) => command === "store_fulfill")
        .map(([, args]) => [args?.trackingId, args?.quantity]);

    it("is repeated as sent, then a newer balance is fulfilled under a new id", async () => {
      const { state, handlers } = countingStore(5);
      const shell = fakeShell(handlers);
      const shop = await openShop("unused");
      const first = await bought(shop, PACK);
      state.offline = true;
      await expect(shop.finish(first)).rejects.toMatchObject({
        code: "network-error",
      });
      state.offline = false;
      // Bought on another device since.
      state.balance = 10;
      const [unfinished] = await (
        await openShop("unused")
      ).unfinishedPurchases();
      expect(unfinished).toMatchObject({ id: first.id, quantity: 10 });
      await shop.finish(unfinished!);
      expect(state.balance).toBe(0);
      const sent = reports(shell);
      expect(sent.slice(0, 2)).toEqual([
        [first.id, 5],
        [first.id, 5],
      ]);
      expect(sent).toHaveLength(3);
      expect(sent[2]![0]).not.toBe(first.id);
      expect(sent[2]![1]).toBe(10);
      expect(JSON.parse(shell.storage.get(STORAGE_KEY)!)).toEqual({});
    });

    it("gives way to the balance left when the Store never recorded it", async () => {
      const { state, handlers } = countingStore(3);
      const shell = fakeShell(
        handlers,
        new Map([
          [
            STORAGE_KEY,
            JSON.stringify({
              "9TESTPACK001": { trackingId: "old", sent: true, quantity: 5 },
            }),
          ],
        ]),
      );
      const shop = await openShop("unused");
      const [unfinished] = await shop.unfinishedPurchases();
      await shop.finish(unfinished!);
      expect(state.balance).toBe(0);
      expect(reports(shell).map(([, quantity]) => quantity)).toEqual([5, 3]);
    });

    it("is read from an entry an earlier build stored without a quantity", async () => {
      const { state, handlers } = countingStore(5, ["old"]);
      const shell = fakeShell(
        handlers,
        new Map([
          [
            STORAGE_KEY,
            JSON.stringify({
              "9TESTPACK001": { trackingId: "old", sent: true },
            }),
          ],
        ]),
      );
      const shop = await openShop("unused");
      const [unfinished] = await shop.unfinishedPurchases();
      expect(unfinished!.id).toBe("old");
      await shop.finish(unfinished!);
      const sent = reports(shell);
      expect(sent).toEqual([
        ["old", 5],
        [expect.any(String), 5],
      ]);
      expect(sent[1]![0]).not.toBe("old");
      expect(state.balance).toBe(0);
    });

    it("stays written down until the balance after it is read and reported", async () => {
      const { state, handlers } = countingStore(3, ["old"]);
      const balance = handlers.store_unfulfilled!;
      const shell = fakeShell(
        handlers,
        new Map([
          [
            STORAGE_KEY,
            JSON.stringify({
              "9TESTPACK001": { trackingId: "old", sent: true, quantity: 5 },
            }),
          ],
        ]),
      );
      const written = () =>
        JSON.parse(shell.storage.get(STORAGE_KEY)!)["9TESTPACK001"];
      const shop = await openShop("unused");
      const [unfinished] = await shop.unfinishedPurchases();
      handlers.store_unfulfilled = () => {
        throw { code: "network-error", message: "offline" };
      };
      await expect(shop.finish(unfinished!)).rejects.toMatchObject({
        code: "network-error",
      });
      expect(written()).toMatchObject({ trackingId: "old", quantity: 5 });

      handlers.store_unfulfilled = balance;
      state.offline = true;
      const fulfill = handlers.store_fulfill!;
      handlers.store_fulfill = (args) => {
        state.offline = args?.trackingId !== "old";
        return fulfill(args);
      };
      await expect(shop.finish(unfinished!)).rejects.toMatchObject({
        code: "network-error",
      });
      // The rest went out under an id of its own, and its answer was lost.
      const [, , rest] = reports(shell);
      expect(rest).toEqual([expect.any(String), 3]);
      expect(written()).toEqual({
        trackingId: rest![0],
        sent: true,
        quantity: 3,
      });
      state.offline = false;
      handlers.store_fulfill = fulfill;
      await shop.finish(unfinished!);
      expect(reports(shell).at(-1)).toEqual(rest);
      expect(state.balance).toBe(0);
      expect(JSON.parse(shell.storage.get(STORAGE_KEY)!)).toEqual({});
    });

    it("is repeated before a row listed earlier under another id is finished", async () => {
      const { state, handlers } = countingStore(5);
      const shell = fakeShell(handlers);
      const shop = await openShop("unused");
      const [stale] = await shop.unfinishedPurchases();
      await shop.finish(stale!);
      state.balance = 4;
      const second = await bought(shop, PACK);
      state.offline = true;
      await expect(shop.finish(second)).rejects.toMatchObject({
        code: "network-error",
      });
      state.offline = false;
      state.balance = 2;
      await shop.finish(stale!);
      expect(reports(shell)).toEqual([
        [stale!.id, 5],
        [second.id, 4],
        [second.id, 4],
        [expect.any(String), 2],
      ]);
      expect(state.balance).toBe(0);
    });
  });

  it("asks for a purchase key only for a subscription's IAPKit evidence", async () => {
    const shell = fakeShell({
      ...store([CERTIFIED, PREMIUM]),
      store_id_keys: (args) => ({
        collectionsKey: "collections-key",
        ...(args?.purchaseTicket ? { purchaseKey: "purchase-key" } : {}),
      }),
    });
    const shop = await openShop("unused");
    const tickets = () =>
      Promise.resolve({
        collectionsTicket: "collections-ticket",
        purchaseTicket: "purchase-ticket",
      });
    await expect(
      shop.iapkitEvidence(await bought(shop, CERTIFIED), tickets),
    ).resolves.toEqual({
      microsoft: {
        productId: CERTIFIED,
        storeProductId: "9TESTDURA001",
        collectionsKey: "collections-key",
      },
    });
    await expect(
      shop.iapkitEvidence(await bought(shop, PREMIUM), tickets),
    ).resolves.toMatchObject({ microsoft: { purchaseKey: "purchase-key" } });
    expect(
      shell.calls.filter(([command]) => command === "store_id_keys"),
    ).toEqual([
      ["store_id_keys", { collectionsTicket: "collections-ticket" }],
      [
        "store_id_keys",
        {
          collectionsTicket: "collections-ticket",
          purchaseTicket: "purchase-ticket",
        },
      ],
    ]);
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
  function server(
    routes: Record<string, () => [number, unknown] | Promise<never>>,
  ) {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const key = `${init?.method ?? "GET"} ${new URL(String(input)).pathname}`;
      const [status, body] = (await routes[key]?.()) ?? [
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

  const RETURN_URL = "http://127.0.0.1:5000/return/token";

  /** A desktop shell whose system browser comes straight back from checkout with `result`, at `returnUrl`. */
  function directShell(
    result: "success" | "cancel",
    returnUrl = RETURN_URL,
  ): FakeShell {
    const shell: FakeShell = fakeShell({
      channel: () => "desktop-direct",
      checkout_return_url: () => RETURN_URL,
      open_external: () => shell.emit("checkout-return", { returnUrl, result }),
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

  it("ignores the return of an earlier checkout", async () => {
    server({
      "GET /v1/products": catalog,
      "POST /v1/purchase-attempts": () => [201, ATTEMPT],
      "GET /v1/purchase-attempts/pa_1": () => [
        200,
        { ...ATTEMPT, status: "failed" },
      ],
      "POST /v1/purchase-attempts/pa_1/cancel": () => [
        200,
        { ...ATTEMPT, status: "cancelled" },
      ],
    });
    directShell("cancel", "http://127.0.0.1:4999/return/token");
    // Read, not cancelled: the attempt's own end is what the buyer sees.
    await expect(
      (await openShop("acct")).purchase(CERTIFIED, () => {}),
    ).rejects.toMatchObject({ code: "purchase-error" });
  });

  it("still asks the server to close a left checkout whose first read failed", async () => {
    const fetchMock = server({
      "GET /v1/products": catalog,
      "POST /v1/purchase-attempts": () => [201, ATTEMPT],
      // The buyer leaves while the first read is under way.
      "GET /v1/purchase-attempts/pa_1": () => {
        shell.emit("checkout-return", {
          returnUrl: RETURN_URL,
          result: "cancel",
        });
        return Promise.reject(new TypeError("offline"));
      },
      "POST /v1/purchase-attempts/pa_1/cancel": () => [
        200,
        { ...ATTEMPT, status: "cancelled" },
      ],
    });
    const shell = directShell("cancel", "http://127.0.0.1:4999/return/token");
    await expect(
      (await openShop("acct")).purchase(CERTIFIED, () => {}),
    ).resolves.toEqual({ kind: "cancelled" });
    expect(
      fetchMock.mock.calls
        .map(
          ([input, init]) =>
            `${init?.method ?? "GET"} ${new URL(String(input)).pathname}`,
        )
        .slice(-2),
    ).toEqual([
      "GET /v1/purchase-attempts/pa_1",
      "POST /v1/purchase-attempts/pa_1/cancel",
    ]);
  });

  it("closes the native return listener when checkout fails, not when it ends", async () => {
    const routes = {
      "GET /v1/products": catalog,
      "POST /v1/purchase-attempts": (): [number, unknown] => [
        502,
        { code: "service-error", message: "the provider is down" },
      ],
      "GET /v1/purchase-attempts/pa_1": (): [number, unknown] => [
        200,
        { ...ATTEMPT, status: "cancelled" },
      ],
    };
    server(routes);
    const shell = directShell("success");
    const shop = await openShop("acct");
    const closed = () =>
      shell.calls.filter(([command]) => command === "close_checkout_return");
    await expect(shop.purchase(CERTIFIED, () => {})).rejects.toMatchObject({
      code: "service-error",
    });
    expect(closed()).toEqual([
      ["close_checkout_return", { returnUrl: RETURN_URL }],
    ]);

    routes["POST /v1/purchase-attempts"] = () => [201, ATTEMPT];
    await expect(shop.purchase(CERTIFIED, () => {})).resolves.toEqual({
      kind: "cancelled",
    });
    expect(closed()).toHaveLength(1);
  });

  it("reports a confirmed payment whose purchase is no longer listed as settled, not as a server fault", async () => {
    server({
      "GET /v1/products": catalog,
      "POST /v1/purchase-attempts": () => [201, ATTEMPT],
      "GET /v1/purchase-attempts/pa_1": () => [
        200,
        { ...ATTEMPT, status: "succeeded" },
      ],
      // Finished or refunded since: the server lists nothing for the attempt.
      "GET /v1/purchases": () => [200, []],
    });
    directShell("success");
    await expect(
      (await openShop("acct")).purchase(CERTIFIED, () => {}),
    ).rejects.toMatchObject({ code: "item-not-owned" });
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
