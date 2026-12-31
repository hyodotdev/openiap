import { afterEach, describe, expect, it, vi } from "vitest";

import type { VerificationMethod } from "../src/clients/web/iapkit.ts";
import {
  PurchaseFlow,
  RunningWork,
  UNOBSERVED,
  newestRead,
  resumeReturned,
  type Progress,
  type StepState,
  type WorkScreen,
} from "../src/clients/web/purchase-flow.ts";
import type {
  PurchaseOutcome,
  Shop,
  ShopProduct,
  ShopPurchase,
} from "../src/clients/web/shops.ts";
import { PurchaseError } from "../src/core/types.ts";

// Buying, verify, finish, recovery, and the locks behind the example screens, against a fake Shop.

afterEach(() => {
  vi.unstubAllGlobals();
});

const unused = (): Promise<never> =>
  Promise.reject(new Error("the flow should not call this"));

const BULBS: ShopPurchase = {
  id: "pa_bulbs",
  productId: "dev.hyo.martie.10bulbs",
  productType: "consumable",
  store: "stripe",
  transactionDate: 1,
  purchaseState: "purchased",
  quantity: 1,
  isFinished: false,
  isAutoRenewing: false,
  purchaseToken: "cs_test_bulbs",
};

const BULBS_PRODUCT: ShopProduct = {
  id: BULBS.productId,
  title: "10 Bulbs",
  description: "",
  type: "consumable",
  displayPrice: "$0.99",
  currency: "USD",
};

function fakeShop(overrides: Partial<Shop> = {}): Shop & {
  finished: string[];
} {
  const finished: string[] = [];
  return {
    descriptor: {
      storeId: "stripe",
      channel: "web",
      billingRoute: "direct",
      capabilities: {
        nonConsumable: "supported",
        consumable: "supported",
        subscription: "supported",
        subscriptionChange: "supported",
        offerCode: "unsupported",
        alternativeBilling: "unsupported",
        appOwnership: "unsupported",
        restore: "server-requery",
        clientReceipt: "unsupported",
        purchaseUi: "hosted-checkout",
      },
    },
    owner: "account test",
    loadProducts: unused,
    howTo: () => [],
    owned: unused,
    availablePurchases: unused,
    unfinishedPurchases: () => Promise.resolve([]),
    activeSubscriptions: unused,
    purchase: unused,
    manageSubscriptions: unused,
    iapkitEvidence: unused,
    finish: (purchase) => {
      finished.push(purchase.id);
      return Promise.resolve();
    },
    ...overrides,
    finished,
  };
}

function flowFor(
  shop: Shop,
  method: VerificationMethod = "ignore",
  hosted = true,
): PurchaseFlow {
  return new PurchaseFlow({
    shop,
    hosted,
    iapkitConfig: { apiKey: "openiap-kit_pk_test" },
    method: () => method,
    titleOf: (productId) =>
      productId === BULBS.productId ? "10 Bulbs" : productId,
  });
}

/** Records the step states and notes verify and finish report. */
function recorder(): Progress & { states: string[]; notes: string[] } {
  const states: string[] = [];
  const notes: string[] = [];
  return {
    states,
    notes,
    set: (step: number, state: StepState) =>
      void states.push(`${step}:${state}`),
    note: (text) => void notes.push(text),
  };
}

describe("verifyAndFinish", () => {
  it("skips IAPKit for a purchase it cannot verify, and still finishes it", async () => {
    const fetchMock = vi.fn<typeof fetch>(unused);
    vi.stubGlobal("fetch", fetchMock);
    const shop = fakeShop({
      iapkitEvidence: () =>
        Promise.reject(
          new PurchaseError(
            "feature-not-supported",
            "IAPKit verifies Stripe and Paddle checkouts, not stub",
          ),
        ),
    });
    const steps = recorder();
    expect(
      await flowFor(shop, "iapkit").verifyAndFinish(BULBS, true, steps),
    ).toEqual({
      finished: true,
      verified: true,
      skipped:
        "IAPKit skipped: IAPKit verifies Stripe and Paddle checkouts, not stub.",
    });
    expect(shop.finished).toEqual([BULBS.id]);
    expect(steps.states).toEqual([
      "1:running",
      "1:done",
      "2:running",
      "2:done",
    ]);
    expect(fetchMock).not.toHaveBeenCalled();

    // Only the Store reported it, so nothing verified it.
    const store = await flowFor(shop, "iapkit").verifyAndFinish(
      BULBS,
      false,
      UNOBSERVED,
    );
    expect(store).toMatchObject({ finished: true, verified: false });
  });

  it("leaves the purchase unfinished when IAPKit refuses it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              errors: [{ code: "NOT_FOUND", message: "no such session" }],
            }),
            { status: 422 },
          ),
        ),
      ),
    );
    const shop = fakeShop({
      iapkitEvidence: () =>
        Promise.resolve({ stripe: { checkoutSessionId: "cs_test_bulbs" } }),
    });
    const steps = recorder();
    expect(
      await flowFor(shop, "iapkit").verifyAndFinish(BULBS, true, steps),
    ).toEqual({
      finished: false,
      message:
        "Verification failed: purchase-verification-failed: no such session",
    });
    expect(steps.states).toEqual(["1:running", "1:failed"]);
    expect(shop.finished).toEqual([]);
  });

  it("leaves the purchase unfinished when the evidence cannot be read", async () => {
    const shop = fakeShop({
      iapkitEvidence: () =>
        Promise.reject(new PurchaseError("service-error", "no Store ID keys")),
    });
    expect(
      await flowFor(shop, "iapkit").verifyAndFinish(BULBS, false, UNOBSERVED),
    ).toEqual({
      finished: false,
      message: "Verification failed: service-error: no Store ID keys",
    });
    expect(shop.finished).toEqual([]);
  });

  it("leaves the purchase unfinished when finishing fails", async () => {
    const shop = fakeShop({
      finish: () =>
        Promise.reject(new PurchaseError("network-error", "offline")),
    });
    const steps = recorder();
    expect(await flowFor(shop).verifyAndFinish(BULBS, true, steps)).toEqual({
      finished: false,
      message: "Finishing failed: network-error: offline",
    });
    expect(steps.states).toEqual(["1:done", "2:running", "2:failed"]);
  });

  it("finishes without verifying when None (Skip) is picked", async () => {
    const shop = fakeShop();
    expect(
      await flowFor(shop).verifyAndFinish(BULBS, false, UNOBSERVED),
    ).toEqual({ finished: true, verified: false, skipped: null });
    expect(shop.finished).toEqual([BULBS.id]);
  });
});

describe("newestRead", () => {
  it("drops an older read's answer once a newer read began", () => {
    const begin = newestRead();
    const first = begin();
    expect(first()).toBe(true);
    const second = begin();
    expect(first()).toBe(false);
    expect(second()).toBe(true);
    expect(newestRead()()()).toBe(true);
  });
});

describe("resumeReturned", () => {
  it.each<[string, PurchaseOutcome, boolean]>([
    [
      "purchased",
      { kind: "purchased", purchase: BULBS, verifiedBy: "server" },
      true,
    ],
    ["cancelled", { kind: "cancelled" }, true],
    ["pending", { kind: "pending" }, false],
  ])("after a %s attempt", async (_kind, outcome, settles) => {
    const settled = vi.fn();
    const unsettled = vi.fn();
    await expect(
      resumeReturned(() => Promise.resolve(outcome), settled, unsettled),
    ).resolves.toBe(outcome);
    expect(settled).toHaveBeenCalledTimes(settles ? 1 : 0);
    expect(unsettled).toHaveBeenCalledTimes(settles ? 0 : 1);
  });

  it.each([
    ["purchase-error", true],
    ["developer-error", true],
    // A succeeded attempt whose purchase was finished or refunded since: a stale return must not be picked up again.
    ["item-not-owned", true],
    ["network-error", false],
    ["service-error", false],
  ] as const)("after a %s", async (code, settles) => {
    const settled = vi.fn();
    const unsettled = vi.fn();
    const error = new PurchaseError(code, "x");
    await expect(
      resumeReturned(() => Promise.reject(error), settled, unsettled),
    ).rejects.toBe(error);
    expect(settled).toHaveBeenCalledTimes(settles ? 1 : 0);
    expect(unsettled).toHaveBeenCalledTimes(settles ? 0 : 1);
  });
});

describe("the purchase lock", () => {
  it("refuses a second purchase as purchase-in-progress until the first ends", async () => {
    const flow = flowFor(fakeShop());
    let release: () => void = () => {};
    const first = flow.exclusive(
      () =>
        new Promise<string>((resolve) => (release = () => resolve("first"))),
    );
    expect(flow.running).toBe(true);
    const second = vi.fn(() => Promise.resolve("second"));
    await expect(flow.exclusive(second)).rejects.toEqual(
      new PurchaseError(
        "purchase-in-progress",
        "another purchase is still being processed; try again when it finishes",
      ),
    );
    expect(second).not.toHaveBeenCalled();
    release();
    expect(await first).toBe("first");
    expect(flow.running).toBe(false);
    await expect(flow.exclusive(() => Promise.resolve("third"))).resolves.toBe(
      "third",
    );
  });

  it("releases the lock when the work throws", async () => {
    const flow = flowFor(fakeShop());
    await expect(
      flow.exclusive(() => Promise.reject(new Error("boom"))),
    ).rejects.toThrow("boom");
    expect(flow.running).toBe(false);
  });
});

/** A screen that records what work shows on it. */
function fakeScreen(changed: () => void = () => {}): WorkScreen & {
  statuses: string[];
  states: string[];
  purchases: ShopPurchase[];
} {
  const { states, set, note } = recorder();
  const statuses: string[] = [];
  const purchases: ShopPurchase[] = [];
  return {
    states,
    statuses,
    purchases,
    set,
    note,
    reset: () => void states.push("reset"),
    status: (text) => void statuses.push(text),
    purchase: (purchase) => void purchases.push(purchase),
    changed,
  };
}

describe("running work", () => {
  it("refuses other work from any screen until it ends, and tells the newest screen", async () => {
    const work = new RunningWork();
    const heard: string[] = [];
    const open = (name: string) =>
      work.showOn(fakeScreen(() => void heard.push(`${name} ${work.running}`)));
    open("first");
    let release: () => void = () => {};
    const running = work.run(
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    await vi.waitFor(() => expect(heard).toEqual(["first true"]));
    // The buyer leaves the screen and opens it again.
    open("second");
    const another = vi.fn(() => Promise.resolve());
    await work.run(another);
    expect(another).not.toHaveBeenCalled();
    release();
    await running;
    expect(heard).toEqual(["first true", "second false"]);
    await work.run(another);
    expect(another).toHaveBeenCalledTimes(1);
  });

  it("ends when its work throws", async () => {
    const work = new RunningWork();
    await expect(
      work.run(() => Promise.reject(new Error("boom"))),
    ).rejects.toThrow("boom");
    expect(work.running).toBe(false);
  });

  it("shows a purchase's end on the screen opened while it ran, not on the one that started it", async () => {
    const flow = flowFor(fakeShop());
    const work = new RunningWork();
    const first = fakeScreen();
    const second = fakeScreen();
    let pay: (outcome: PurchaseOutcome) => void = () => {};
    const start = vi.fn(
      () => new Promise<PurchaseOutcome>((resolve) => (pay = resolve)),
    );
    work.showOn(first);
    const running = work.run(() =>
      flow.buy(BULBS_PRODUCT, start, "Granted.", work.screen),
    );
    await vi.waitFor(() => expect(start).toHaveBeenCalled());
    work.showOn(second);
    pay({ kind: "purchased", purchase: BULBS, verifiedBy: "server" });
    await running;
    expect(first.statuses).toEqual(["Processing checkout for 10 Bulbs..."]);
    expect(first.purchases).toEqual([]);
    expect(second.statuses).toEqual(["Granted."]);
    expect(second.states).toEqual(["0:done", "1:done", "2:running", "2:done"]);
    expect(second.purchases.at(-1)).toMatchObject({
      id: BULBS.id,
      isFinished: true,
    });
  });
});

describe("buying", () => {
  const buy = async (
    start: () => Promise<PurchaseOutcome>,
    product: ShopProduct | null = BULBS_PRODUCT,
    shop: Shop = fakeShop(),
  ) => {
    const screen = fakeScreen();
    await flowFor(shop).buy(product, start, "Granted.", screen);
    return screen;
  };
  const failing = (code: PurchaseError["code"]) => () =>
    Promise.reject(new PurchaseError(code, "x"));

  it("calls a returned checkout whose purchase was dealt with since settled, not failed", async () => {
    const resumed = await buy(failing("item-not-owned"), null);
    expect(resumed.statuses).toEqual([
      "Processing purchase...",
      "This checkout is already settled: its purchase was finished, refunded, or ended.",
    ]);
    expect(resumed.states.at(-1)).toBe("0:done");

    const bought = await buy(failing("item-not-owned"));
    expect(bought.statuses.at(-1)).toBe("Purchase failed: item-not-owned: x");
    expect(bought.states.at(-1)).toBe("0:failed");
  });

  it("finishes an owned consumable instead of only reporting it", async () => {
    const shop = fakeShop({
      unfinishedPurchases: () => Promise.resolve([BULBS]),
    });
    const screen = await buy(failing("already-owned"), BULBS_PRODUCT, shop);
    expect(shop.finished).toEqual([BULBS.id]);
    expect(screen.statuses.at(-1)).toBe(
      "10 Bulbs is already owned and unfinished.\nFinished 10 Bulbs.\nTry the purchase again.",
    );
  });

  it.each<[PurchaseError["code"], ShopProduct["type"]]>([
    ["already-owned", "non-consumable"],
    ["purchase-error", "consumable"],
  ])("recovers nothing after %s for a %s", async (code, type) => {
    const shop = fakeShop({
      unfinishedPurchases: () => Promise.resolve([BULBS]),
    });
    const screen = await buy(failing(code), { ...BULBS_PRODUCT, type }, shop);
    expect(screen.statuses.at(-1)).toBe(`Purchase failed: ${code}: x`);
    expect(shop.finished).toEqual([]);
  });

  it("reports a recovery that could not list the unfinished purchases", async () => {
    const shop = fakeShop({
      unfinishedPurchases: () =>
        Promise.reject(new PurchaseError("network-error", "offline")),
    });
    const screen = await buy(failing("already-owned"), BULBS_PRODUCT, shop);
    expect(screen.statuses.at(-1)).toBe(
      "10 Bulbs is already owned and unfinished.\nChecking unfinished purchases failed: network-error: offline",
    );
  });

  it.each<[PurchaseOutcome, string]>([
    [{ kind: "cancelled" }, "Purchase cancelled by user"],
    [{ kind: "pending" }, "Payment is pending at the payment provider."],
    [{ kind: "redirected" }, "Opening hosted checkout..."],
  ])("finishes nothing after %j", async (outcome, status) => {
    const shop = fakeShop();
    const screen = await buy(() => Promise.resolve(outcome), undefined, shop);
    expect(screen.statuses.at(-1)).toBe(status);
    expect(shop.finished).toEqual([]);
  });

  it("starts nothing while another purchase holds the lock", async () => {
    const flow = flowFor(fakeShop());
    const screen = fakeScreen();
    const start = vi.fn(unused);
    await flow.exclusive(() =>
      flow.buy(BULBS_PRODUCT, start, "Granted.", screen),
    );
    expect(start).not.toHaveBeenCalled();
    expect(screen.statuses).toEqual([
      expect.stringMatching(/^Purchase not started: purchase-in-progress/),
    ]);
  });
});

describe("the verification method", () => {
  it("stays the one picked when the purchase started", async () => {
    let method: VerificationMethod = "iapkit";
    const evidence = vi.fn(() =>
      Promise.reject(new PurchaseError("service-error", "no keys")),
    );
    const flow = new PurchaseFlow({
      shop: fakeShop({ iapkitEvidence: evidence }),
      hosted: true,
      iapkitConfig: { apiKey: "openiap-kit_pk_test" },
      method: () => method,
      titleOf: (productId) => productId,
    });
    const buy = () =>
      flow.exclusive(async () => {
        method = "ignore";
        return flow.verifyAndFinish(BULBS, true, UNOBSERVED);
      });
    await expect(buy()).resolves.toMatchObject({ finished: false });
    expect(evidence).toHaveBeenCalledTimes(1);
    // The new pick applies to the next purchase.
    await expect(buy()).resolves.toMatchObject({ finished: true });
    expect(evidence).toHaveBeenCalledTimes(1);
  });
});

describe("a purchase row's retry", () => {
  const CERTIFIED: ShopPurchase = {
    ...BULBS,
    id: "9TESTDURA001",
    productId: "dev.hyo.martie.certified",
    productType: "non-consumable",
    store: "microsoft",
    isFinished: true,
  };
  const iapkitSays = (state: string) =>
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        new Response(
          JSON.stringify({ store: "microsoft", isValid: true, state }),
        ),
      ),
    );
  const shop = () =>
    fakeShop({
      iapkitEvidence: () =>
        Promise.resolve({
          microsoft: {
            productId: CERTIFIED.productId,
            storeProductId: CERTIFIED.id,
            collectionsKey: "key",
          },
        }),
    });

  it("verifies an owned Store add-on again after a failed verification", async () => {
    const report = vi.fn();
    const flow = flowFor(shop(), "iapkit", false);
    iapkitSays("PENDING");
    await flow.retry(CERTIFIED, report);
    expect(report).toHaveBeenLastCalledWith(
      expect.stringMatching(
        /^dev\.hyo\.martie\.certified: Verification failed/,
      ),
      "error",
    );
    iapkitSays("ENTITLED");
    await flow.retry(CERTIFIED, report);
    expect(report).toHaveBeenLastCalledWith(
      "Verified dev.hyo.martie.certified.",
      "ok",
    );
  });

  it("does not call an owned add-on verified while verification is off", async () => {
    const report = vi.fn();
    await flowFor(shop(), "ignore", false).retry(CERTIFIED, report);
    expect(report).toHaveBeenCalledWith(
      "dev.hyo.martie.certified was not verified. Receipt verification is off.",
      "error",
    );
  });

  it("finishes an unfinished purchase", async () => {
    const report = vi.fn();
    const hosted = fakeShop();
    await flowFor(hosted).retry(BULBS, report);
    expect(hosted.finished).toEqual([BULBS.id]);
    expect(report).toHaveBeenCalledWith("Finished 10 Bulbs.", "ok");
  });
});

describe("recovery", () => {
  it("skips quietly while a purchase holds the lock", async () => {
    const unfinished = vi.fn(() => Promise.resolve([BULBS]));
    const shop = fakeShop({ unfinishedPurchases: unfinished });
    const flow = flowFor(shop);
    const report = vi.fn();
    await expect(
      flow.exclusive(() => flow.recoverUnfinished(report)),
    ).resolves.toBe("busy");
    expect(report).not.toHaveBeenCalled();
    expect(unfinished).not.toHaveBeenCalled();
    expect(shop.finished).toEqual([]);
  });

  it("finishes unfinished purchases and reports only when there were some", async () => {
    const report = vi.fn();
    await expect(flowFor(fakeShop()).recoverUnfinished(report)).resolves.toBe(
      "completed",
    );
    expect(report).not.toHaveBeenCalled();

    const shop = fakeShop({
      unfinishedPurchases: () => Promise.resolve([BULBS]),
    });
    await expect(flowFor(shop).recoverUnfinished(report)).resolves.toBe(
      "completed",
    );
    expect(report).toHaveBeenCalledWith(
      "Unfinished purchases:\nFinished 10 Bulbs.",
      "ok",
    );
    expect(shop.finished).toEqual([BULBS.id]);
  });

  it("reports a purchase that stays unfinished as an error", async () => {
    const report = vi.fn();
    const shop = fakeShop({
      unfinishedPurchases: () => Promise.resolve([BULBS]),
      finish: () =>
        Promise.reject(new PurchaseError("network-error", "offline")),
    });
    await expect(flowFor(shop).recoverUnfinished(report)).resolves.toBe(
      "failed",
    );
    expect(report).toHaveBeenCalledWith(
      "Unfinished purchases:\n10 Bulbs: Finishing failed: network-error: offline",
      "error",
    );

    const offline = fakeShop({
      unfinishedPurchases: () =>
        Promise.reject(new PurchaseError("network-error", "offline")),
    });
    const offlineReport = vi.fn();
    await expect(
      flowFor(offline).recoverUnfinished(offlineReport),
    ).resolves.toBe("failed");
    expect(offlineReport.mock.calls).toEqual([
      ["Checking unfinished purchases failed: network-error: offline", "error"],
    ]);
  });
});
