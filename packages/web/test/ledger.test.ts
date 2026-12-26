import { writeFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  fileLedgerStore,
  Ledger,
  reversed,
  SETTLE_LIMIT_MS,
  snapshotOf,
  type AttemptRecord,
  type LedgerStore,
} from "../src/server/ledger.ts";
import type {
  ProviderEvidence,
  SubscriptionEvidence,
} from "../src/server/provider.ts";
import { MONTHLY, newDataDir, PRODUCT, YEARLY } from "./harness.ts";

const ATTEMPT: AttemptRecord = {
  id: "pa_1",
  accountId: "account-a",
  productId: PRODUCT.id,
  storeId: "stripe",
  status: "pending",
  checkoutUrl: "http://localhost/c",
  createdAt: Date.now(),
  updatedAt: Date.now(),
  sessionId: "cs_1",
  returnUrl: null,
  idempotencyKey: null,
  productType: PRODUCT.type,
  priceMinor: PRODUCT.priceMinor,
  currency: PRODUCT.currency,
};

function seeded(
  overrides: Partial<AttemptRecord> = {},
  store: LedgerStore = fileLedgerStore(newDataDir()),
): Ledger {
  const ledger = new Ledger(store);
  ledger.saveAttempt({ ...ATTEMPT, ...overrides });
  return ledger;
}

function evidence(
  paymentStatus: ProviderEvidence["paymentStatus"],
  overrides: Partial<ProviderEvidence> = {},
): ProviderEvidence {
  return {
    sessionId: "cs_1",
    attemptId: "pa_1",
    accountId: "account-a",
    productId: PRODUCT.id,
    amountMinor: PRODUCT.priceMinor,
    currency: "usd",
    paymentStatus,
    subscription: null,
    reversal: "none",
    ...overrides,
  };
}

const SUBSCRIPTION: SubscriptionEvidence = {
  subscriptionId: "sub_1",
  customerId: "cus_1",
  accountId: "account-a",
  productId: MONTHLY.id,
  status: "active",
  startedAt: 1,
  currentPeriodEnd: Date.now() + 86_400_000,
  cancelAtPeriodEnd: false,
  pendingProductId: null,
  pendingAt: null,
};

/** A ledger holding one confirmed monthly subscription, and how often it was saved. */
function subscribed(): { ledger: Ledger; saves: () => number } {
  const inner = fileLedgerStore(newDataDir());
  let saves = 0;
  const ledger = seeded(
    {
      productId: MONTHLY.id,
      productType: MONTHLY.type,
      priceMinor: MONTHLY.priceMinor,
    },
    {
      load: () => inner.load(),
      save: (state) => {
        saves += 1;
        inner.save(state);
      },
    },
  );
  expect(ledger.confirm(paidSubscription())).toMatchObject({
    kind: "updated",
    granted: true,
  });
  return { ledger, saves: () => saves };
}

function paidSubscription(
  subscription: Partial<SubscriptionEvidence> = {},
): ProviderEvidence {
  return evidence("paid", {
    productId: MONTHLY.id,
    amountMinor: MONTHLY.priceMinor,
    subscription: { ...SUBSCRIPTION, ...subscription },
  });
}

describe("Ledger.confirm", () => {
  it("moves pending -> processing -> succeeded and grants on success only", () => {
    const ledger = seeded();
    expect(ledger.confirm(evidence("open"))).toMatchObject({
      kind: "unchanged",
    });
    expect(ledger.confirm(evidence("processing"))).toMatchObject({
      kind: "updated",
      granted: false,
    });
    expect(ledger.ownedProducts("account-a")).toEqual([]);
    expect(ledger.confirm(evidence("paid"))).toMatchObject({
      kind: "updated",
      granted: true,
    });
    expect(ledger.ownedProducts("account-a")).toEqual([PRODUCT.id]);
  });

  it("returns a processing attempt to pending when its payment falls back to open", () => {
    const ledger = seeded();
    ledger.confirm(evidence("processing"));
    expect(ledger.confirm(evidence("open"))).toMatchObject({
      kind: "updated",
      granted: false,
    });
    expect(ledger.attempt("pa_1")?.status).toBe("pending");
    expect(ledger.confirm(evidence("paid"))).toMatchObject({
      granted: true,
    });
  });

  it("never moves a terminal attempt again, and asks for a refund of a payment made after it ended", () => {
    for (const later of ["expired", "open", "paid"] as const) {
      const ledger = seeded();
      ledger.confirm(evidence("paid"));
      const purchases = ledger.purchases("account-a");
      expect(purchases).toMatchObject([{ id: "pa_1" }]);
      expect(ledger.confirm(evidence(later))).toMatchObject({
        kind: "unchanged",
      });
      expect(ledger.attempt("pa_1")?.status).toBe("succeeded");
      expect(ledger.purchases("account-a")).toEqual(purchases);
    }
    for (const [first, status] of [
      ["expired", "cancelled"],
      ["failed", "failed"],
    ] as const) {
      const ledger = seeded();
      ledger.confirm(evidence(first));
      expect(ledger.attempt("pa_1")?.status).toBe(status);
      expect(ledger.confirm(evidence("paid"))).toMatchObject({
        kind: "refused",
        reason: `paid after the attempt ended ${status}`,
      });
      expect(ledger.attempt("pa_1")?.status).toBe(status);
      expect(ledger.ownedProducts("account-a")).toEqual([]);
      expect(ledger.purchases("account-a")).toEqual([]);
    }
  });

  it("fails a payment that has been processing for over a week, so it no longer blocks a new one", () => {
    // The week starts with the payment, not with the checkout.
    const fresh = seeded({ createdAt: Date.now() - SETTLE_LIMIT_MS - 1 });
    expect(fresh.confirm(evidence("processing"))).toMatchObject({
      kind: "updated",
    });
    expect(fresh.confirm(evidence("processing"))).toMatchObject({
      kind: "unchanged",
    });
    expect(fresh.attempt("pa_1")?.status).toBe("processing");

    const stuck = seeded({
      status: "processing",
      updatedAt: Date.now() - SETTLE_LIMIT_MS - 1,
    });
    // Still read, or nothing would fail it on a server without webhooks.
    expect(stuck.unsettledAttempts("account-a")).toHaveLength(1);
    expect(stuck.confirm(evidence("processing"))).toMatchObject({
      kind: "refused",
      reason: "the payment did not settle within a week",
    });
    expect(stuck.attempt("pa_1")?.status).toBe("failed");
    expect(stuck.openAttempts("account-a", PRODUCT)).toEqual([]);
    // It settles after all: still no grant, and the refund is asked for again.
    expect(stuck.confirm(evidence("paid"))).toMatchObject({
      kind: "refused",
    });
    expect(stuck.ownedProducts("account-a")).toEqual([]);
  });

  it.each([
    ["amount", { amountMinor: 1 }],
    ["currency", { currency: "krw" }],
    ["product", { productId: null }],
  ])(
    "keeps reading a checkout with a wrong %s until it is paid, so a subscription it started can be ended",
    (_name, mismatch) => {
      const monthly = {
        productId: MONTHLY.id,
        productType: MONTHLY.type,
        priceMinor: MONTHLY.priceMinor,
      };
      const paid = { ...paidSubscription(), ...mismatch };
      const processing = { ...paid, paymentStatus: "processing" as const };

      const ledger = seeded(monthly);
      expect(ledger.confirm(processing)).toMatchObject({ kind: "updated" });
      expect(ledger.unsettledAttempts("account-a")).toHaveLength(1);
      expect(ledger.unwantedSubscription(paid)).toBe("sub_1");
      expect(ledger.confirm(paid)).toMatchObject({
        kind: "refused",
        attempt: { status: "failed" },
      });
      expect(ledger.subscriptions("account-a")).toEqual([]);
    },
  );

  it("maps expired to cancelled and failed to failed without a grant", () => {
    const cancelled = seeded();
    cancelled.confirm(evidence("expired"));
    expect(cancelled.attempt("pa_1")?.status).toBe("cancelled");
    const failed = seeded();
    failed.confirm(evidence("processing"));
    failed.confirm(evidence("failed"));
    expect(failed.attempt("pa_1")?.status).toBe("failed");
    expect(failed.ownedProducts("account-a")).toEqual([]);
  });

  it.each([
    ["an unknown attempt", { attemptId: "pa_other" }, "unknown attempt"],
    ["a missing attempt id", { attemptId: null }, "unknown attempt"],
    ["another session", { sessionId: "cs_2" }, "bound to another attempt"],
    ["another account", { accountId: "account-b" }, "bound to another attempt"],
  ])("rejects %s", (_name, overrides, reason) => {
    const ledger = seeded();
    const outcome = ledger.confirm(evidence("paid", overrides));
    expect(outcome).toMatchObject({ kind: "rejected" });
    expect(outcome.kind === "rejected" && outcome.reason).toContain(reason);
    expect(ledger.attempt("pa_1")?.status).toBe("pending");
    expect(ledger.ownedProducts("account-a")).toEqual([]);
  });

  it.each([
    ["a different amount", { amountMinor: 1 }, "amount or currency mismatch"],
    [
      "a different currency",
      { currency: "krw" },
      "amount or currency mismatch",
    ],
    ["a missing amount", { amountMinor: null }, "amount or currency mismatch"],
    [
      "another product",
      { productId: "other" },
      "the checkout sold another product",
    ],
    ["no product", { productId: null }, "the checkout sold another product"],
  ])(
    "fails the attempt of a payment with %s and asks for a refund",
    (_name, overrides, reason) => {
      const ledger = seeded();
      ledger.confirm(evidence("processing", overrides));
      expect(ledger.attempt("pa_1")?.status).toBe("processing");
      expect(ledger.ownedProducts("account-a")).toEqual([]);
      expect(ledger.confirm(evidence("paid", overrides))).toMatchObject({
        kind: "refused",
        reason,
      });
      expect(ledger.attempt("pa_1")?.status).toBe("failed");
      expect(ledger.ownedProducts("account-a")).toEqual([]);
      // Nothing was paid yet: the checkout stays as it is.
      const open = seeded();
      expect(open.confirm(evidence("open", overrides))).toMatchObject({
        kind: "unchanged",
      });
    },
  );

  it("checks the payment against the price the attempt was created with", () => {
    const repriced = seeded({ priceMinor: 250, currency: "EUR" });
    expect(repriced.confirm(evidence("paid"))).toMatchObject({
      kind: "refused",
    });
    const ledger = seeded({ priceMinor: 250, currency: "EUR" });
    expect(
      ledger.confirm(evidence("paid", { amountMinor: 250, currency: "eur" })),
    ).toMatchObject({ kind: "updated", granted: true });
  });

  it.each([
    ["another account", { accountId: "account-b" }],
    ["another plan", { productId: YEARLY.id }],
    ["no account", { accountId: null }],
  ])(
    "fails a paid subscription checkout whose subscription names %s",
    (_name, subscription) => {
      const ledger = seeded({
        productId: MONTHLY.id,
        productType: MONTHLY.type,
        priceMinor: MONTHLY.priceMinor,
      });
      const outcome = ledger.confirm(paidSubscription(subscription));
      expect(outcome).toMatchObject({
        kind: "refused",
        reason: "the subscription is bound to another account or plan",
      });
      expect(ledger.attempt("pa_1")?.status).toBe("failed");
      expect(ledger.subscriptions("account-a")).toEqual([]);
      expect(ledger.purchases("account-a")).toEqual([]);
    },
  );

  it("grants a product once, and asks for a refund of a second attempt paid for it", () => {
    const ledger = seeded();
    ledger.saveAttempt({ ...ATTEMPT, id: "pa_2", sessionId: "cs_2" });
    ledger.confirm(evidence("paid"));
    const second = ledger.confirm(
      evidence("paid", { attemptId: "pa_2", sessionId: "cs_2" }),
    );

    expect(second).toMatchObject({
      kind: "refused",
      attempt: { status: "failed" },
      reason: "the account already owns the product",
    });
    expect(ledger.purchases("account-a")).toMatchObject([{ id: "pa_1" }]);
  });
});

describe("Ledger reversals before the purchase exists", () => {
  it("fails the attempt of a payment that was refunded before it was confirmed", () => {
    const ledger = seeded();
    ledger.reversePayment(ledger.attempt("pa_1")!, "refunded");
    expect(ledger.confirm(evidence("processing"))).toMatchObject({
      kind: "updated",
    });
    expect(ledger.confirm(evidence("paid"))).toMatchObject({
      kind: "updated",
      granted: false,
    });
    expect(ledger.attempt("pa_1")?.status).toBe("failed");
    expect(ledger.ownedProducts("account-a")).toEqual([]);
    expect(ledger.purchases("account-a")).toEqual([]);
  });

  it("keeps a payment disputed before it was confirmed waiting, without blocking a new checkout, until the dispute is won", () => {
    const ledger = seeded({ createdAt: Date.now() - SETTLE_LIMIT_MS - 1 });
    ledger.reversePayment(ledger.attempt("pa_1")!, "disputed");
    expect(ledger.confirm(evidence("paid"))).toMatchObject({
      kind: "updated",
      granted: false,
    });
    expect(ledger.confirm(evidence("paid"))).toMatchObject({
      kind: "unchanged",
    });
    expect(ledger.attempt("pa_1")?.status).toBe("processing");
    expect(ledger.ownedProducts("account-a")).toEqual([]);
    expect(ledger.openAttempts("account-a", PRODUCT)).toEqual([]);

    ledger.reversePayment(ledger.attempt("pa_1")!, "none");
    expect(ledger.confirm(evidence("paid"))).toMatchObject({
      granted: true,
    });
    expect(ledger.ownedProducts("account-a")).toHaveLength(1);
  });

  it("grants once a dispute opened before confirmation was won, but never after a refund", () => {
    const won = seeded();
    won.reversePayment(won.attempt("pa_1")!, "disputed");
    won.reversePayment(won.attempt("pa_1")!, "none");
    expect(won.confirm(evidence("paid"))).toMatchObject({
      granted: true,
    });

    const refunded = seeded();
    refunded.reversePayment(refunded.attempt("pa_1")!, "refunded");
    refunded.reversePayment(refunded.attempt("pa_1")!, "none");
    expect(refunded.confirm(evidence("paid"))).toMatchObject({
      granted: false,
    });
  });

  it("believes the paid checkout itself when the refund or dispute notice never came", () => {
    const refunded = seeded();
    refunded.confirm(evidence("paid", { reversal: "refunded" }));
    expect(refunded.attempt("pa_1")?.status).toBe("failed");
    expect(refunded.purchases("account-a")).toEqual([]);

    const disputed = seeded();
    disputed.confirm(evidence("paid", { reversal: "disputed" }));
    expect(disputed.attempt("pa_1")?.status).toBe("processing");
    expect(disputed.ownedProducts("account-a")).toEqual([]);
    expect(disputed.openAttempts("account-a", PRODUCT)).toEqual([]);
    disputed.reversePayment(disputed.attempt("pa_1")!, "none");
    expect(disputed.confirm(evidence("paid"))).toMatchObject({
      granted: true,
    });
  });

  it("fails a subscription checkout whose first payment was taken back before it was confirmed", () => {
    const ledger = seeded({
      productId: MONTHLY.id,
      productType: MONTHLY.type,
      priceMinor: MONTHLY.priceMinor,
    });
    expect(ledger.unwantedSubscription(paidSubscription())).toBeNull();
    ledger.holdReversal(SUBSCRIPTION.subscriptionId, "refunded");
    expect(ledger.unwantedSubscription(paidSubscription())).toBe("sub_1");
    // Another session's or account's subscription is not this attempt's to end.
    for (const other of [{ sessionId: "cs_2" }, { accountId: "account-b" }])
      expect(
        ledger.unwantedSubscription({ ...paidSubscription(), ...other }),
      ).toBeNull();
    expect(ledger.confirm(paidSubscription())).toMatchObject({
      kind: "updated",
      granted: false,
    });
    expect(ledger.attempt("pa_1")?.status).toBe("failed");
    expect(ledger.subscriptions("account-a")).toEqual([]);
  });
});

describe("Ledger reversals of one of two purchases", () => {
  it("keeps the product granted while another valid purchase covers it", () => {
    const ledger = seeded();
    ledger.confirm(evidence("paid"));
    ledger.reversePayment(ledger.attempt("pa_1")!, "disputed");
    ledger.saveAttempt({ ...ATTEMPT, id: "pa_2", sessionId: "cs_2" });
    ledger.confirm(evidence("paid", { attemptId: "pa_2", sessionId: "cs_2" }));
    ledger.reversePayment(ledger.attempt("pa_1")!, "none");
    expect(ledger.ownedProducts("account-a")).toEqual([PRODUCT.id]);

    ledger.reversePayment(ledger.attempt("pa_2")!, "refunded");
    expect(ledger.ownedProducts("account-a")).toEqual([PRODUCT.id]);
    // What the last refund will leave, before it is saved.
    const refunded = reversed(ledger.purchase("pa_1")!, "refunded");
    expect(ledger.ownedProducts("account-a", refunded)).toEqual([]);
    expect(ledger.ownedProducts("account-a")).toEqual([PRODUCT.id]);
    ledger.reversePayment(ledger.attempt("pa_1")!, "refunded");
    expect(ledger.ownedProducts("account-a")).toEqual([]);
  });
});

describe("Ledger.updateSubscription", () => {
  it("refuses a report that names another account", () => {
    const { ledger } = subscribed();
    expect(
      ledger.updateSubscription({
        ...SUBSCRIPTION,
        accountId: "account-b",
        status: "canceled",
      }),
    ).toBe(false);
    expect(ledger.subscription("sub_1")?.status).toBe("active");
  });

  it("neither saves nor touches updatedAt when the report is the same", () => {
    const { ledger, saves } = subscribed();
    const before = { ...ledger.subscription("sub_1")! };
    const saved = saves();

    expect(ledger.updateSubscription(SUBSCRIPTION)).toBe(true);
    expect(saves()).toBe(saved);
    expect(ledger.subscription("sub_1")).toEqual(before);

    expect(
      ledger.updateSubscription({ ...SUBSCRIPTION, cancelAtPeriodEnd: true }),
    ).toBe(true);
    expect(saves()).toBe(saved + 1);
  });

  it("moves the subscription's purchase to the plan billed now", () => {
    const { ledger } = subscribed();
    ledger.updateSubscription({ ...SUBSCRIPTION, productId: YEARLY.id });
    expect(ledger.subscription("sub_1")?.productId).toBe(YEARLY.id);
    expect(ledger.purchase("pa_1")?.productId).toBe(YEARLY.id);
  });

  it("has the purchase renew only while its subscription does", () => {
    const { ledger } = subscribed();
    const renews = () => ledger.purchase("pa_1")?.isAutoRenewing;
    expect(renews()).toBe(true);
    ledger.updateSubscription({ ...SUBSCRIPTION, cancelAtPeriodEnd: true });
    expect(renews()).toBe(false);
    ledger.updateSubscription(SUBSCRIPTION);
    expect(renews()).toBe(true);
    ledger.reverseSubscription("sub_1", "refunded");
    expect(renews()).toBe(false);

    const cancelled = seeded({
      productId: MONTHLY.id,
      productType: MONTHLY.type,
      priceMinor: MONTHLY.priceMinor,
    });
    cancelled.confirm(paidSubscription({ cancelAtPeriodEnd: true }));
    expect(cancelled.purchase("pa_1")?.isAutoRenewing).toBe(false);
  });

  it("counts a past-due subscription as open and an ended or revoked one as not", () => {
    const { ledger } = subscribed();
    ledger.updateSubscription({ ...SUBSCRIPTION, status: "past_due" });
    expect(ledger.openSubscriptions("account-a")).toHaveLength(1);
    expect(ledger.openSubscriptions("account-b")).toEqual([]);
    ledger.updateSubscription({ ...SUBSCRIPTION, status: "canceled" });
    expect(ledger.openSubscriptions("account-a")).toEqual([]);

    const revoked = subscribed().ledger;
    revoked.reverseSubscription("sub_1", "disputed");
    expect(revoked.openSubscriptions("account-a")).toEqual([]);
  });

  it.each([
    ["active", "Active", true, true],
    ["past_due", "InGracePeriod", true, true],
    ["unpaid", "InBillingRetry", false, false],
    ["paused", "Paused", false, false],
    ["incomplete", "Unknown", false, false],
  ] as const)(
    "reports a %s subscription as %s, entitled=%s",
    (status, state, active, willRenew) => {
      const { ledger } = subscribed();
      ledger.updateSubscription({ ...SUBSCRIPTION, status });
      expect(snapshotOf(ledger.subscription("sub_1")!)).toMatchObject({
        state,
        active,
        willRenew,
      });
      expect(ledger.openSubscriptions("account-a")).toHaveLength(1);
    },
  );
});

describe("Ledger persistence", () => {
  it("answers with nothing a failed save did not keep, so each change can be made again", () => {
    const inner = fileLedgerStore(newDataDir());
    let full = false;
    const ledger = new Ledger({
      load: () => inner.load(),
      save: (state) => {
        if (full) throw new Error("disk full");
        inner.save(state);
      },
    });
    const retried = <T>(change: () => unknown, read: () => T): T => {
      const before = structuredClone(read());
      full = true;
      expect(change).toThrow("disk full");
      expect(read()).toEqual(before);
      full = false;
      change();
      expect(read()).not.toEqual(before);
      return read();
    };
    const attempt = () => ledger.attempt("pa_1");
    const purchase = () => ledger.purchase("pa_1");
    const owned = () => ledger.ownedProducts("account-a");

    retried(() => ledger.saveAttempt(ATTEMPT), attempt);
    retried(() => ledger.reuseAttempt(attempt()!, "http://x/", "k2"), attempt);
    retried(
      () => ledger.confirm(evidence("paid")),
      () => [attempt(), purchase(), owned()],
    );
    retried(() => ledger.finish(purchase()!), purchase);
    retried(
      () => ledger.reversePayment(attempt()!, "refunded"),
      () => [purchase(), owned()],
    );
    retried(
      () => ledger.recordEvent("stripe", "evt_1"),
      () => ledger.isEventProcessed("stripe", "evt_1"),
    );
    expect(new Ledger(inner).purchase("pa_1")).toEqual(purchase());
  });

  it("reloads attempts, purchases, held reversals, and processed events from disk", () => {
    const dir = newDataDir();
    const first = seeded({ idempotencyKey: "k" }, fileLedgerStore(dir));
    first.saveAttempt({ ...ATTEMPT, id: "pa_2", sessionId: "cs_2" });
    first.confirm(evidence("paid"));
    first.reversePayment(first.attempt("pa_2")!, "refunded");
    first.recordEvent("stripe", "evt_1");

    const reloaded = new Ledger(fileLedgerStore(dir));
    expect(reloaded.attemptByIdempotencyKey("account-a", "k")?.status).toBe(
      "succeeded",
    );
    expect(reloaded.ownedProducts("account-a")).toHaveLength(1);
    expect(
      reloaded.confirm(
        evidence("paid", { attemptId: "pa_2", sessionId: "cs_2" }),
      ),
    ).toMatchObject({ granted: false });
    expect(reloaded.attempt("pa_2")?.status).toBe("failed");
    expect(reloaded.isEventProcessed("stripe", "evt_1")).toBe(true);
    expect(reloaded.isEventProcessed("other", "evt_1")).toBe(false);
  });

  it("answers with what the store holds when a save fails after it was written", () => {
    const inner = fileLedgerStore(newDataDir());
    let syncFails = false;
    const ledger = seeded(
      {},
      {
        load: () => inner.load(),
        save: (state) => {
          inner.save(state);
          if (syncFails) throw new Error("fsync failed");
        },
      },
    );
    syncFails = true;
    expect(() => ledger.confirm(evidence("paid"))).toThrow("fsync");
    expect(ledger.ownedProducts("account-a")).toHaveLength(1);
    expect(new Ledger(inner).ownedProducts("account-a")).toHaveLength(1);
  });

  it("answers nothing while the store can be neither saved nor read, so a later change undoes nothing it wrote", () => {
    const inner = fileLedgerStore(newDataDir());
    let down = false;
    const ledger = seeded(
      {},
      {
        load: () => {
          if (down) throw new Error("disk gone");
          return inner.load();
        },
        save: (state) => {
          inner.save(state);
          if (down) throw new Error("fsync failed");
        },
      },
    );
    down = true;
    expect(() => ledger.confirm(evidence("paid"))).toThrow("fsync");
    expect(() => ledger.ownedProducts("account-a")).toThrow("disk gone");
    expect(() => ledger.recordEvent("stripe", "evt_1")).toThrow("disk gone");
    expect(new Ledger(inner).ownedProducts("account-a")).toHaveLength(1);

    down = false;
    ledger.recordEvent("stripe", "evt_1");
    expect(new Ledger(inner).ownedProducts("account-a")).toHaveLength(1);
  });

  it("refuses to start on a corrupt ledger instead of forgetting grants", () => {
    for (const content of [
      "{ not json",
      "[]",
      "null",
      JSON.stringify({ purchases: [] }),
      JSON.stringify({ attempts: null }),
    ]) {
      const dir = newDataDir();
      writeFileSync(path.join(dir, "ledger.json"), content);
      expect(() => new Ledger(fileLedgerStore(dir))).toThrow();
    }
  });
});
