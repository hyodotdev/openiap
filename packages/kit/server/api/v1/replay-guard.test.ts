import { describe, expect, it, test } from "vitest";

import {
  hashPayload,
  isStableRejection,
  markPayloadFailure,
  replayFailureProduct,
  replayFailureScope,
  replayGuardMiddleware,
  tryConsumeReplay,
  type ReplayBucket,
} from "./replay-guard";

describe("hashPayload", () => {
  test("produces the same hash for equivalent payloads", () => {
    const a = hashPayload({ store: "apple", jws: "sample.jws.value" });
    const b = hashPayload({ store: "apple", jws: "sample.jws.value" });
    expect(a).toBe(b);
  });

  test("distinguishes different stores even when fields collide", () => {
    // Purely defensive: if the hash ever forgot to include the store
    // tag, a Google `purchaseToken` that happened to match an Apple
    // `jws` string would share a bucket. Including `store\0` in the
    // hash input is what stops that.
    const apple = hashPayload({ store: "apple", jws: "same-string" });
    const google = hashPayload({
      store: "google",
      purchaseToken: "same-string",
    });
    expect(apple).not.toBe(google);
  });

  test("keys on store evidence, not the product match guard", () => {
    const left = hashPayload({
      store: "google",
      purchaseToken: "same-token",
      expectedProductId: "premium_monthly",
    });
    const right = hashPayload({
      store: "google",
      purchaseToken: "same-token",
      expectedProductId: "coins_100",
    });
    expect(left).toBe(right);
    expect(left).toBe(
      hashPayload({ store: "google", purchaseToken: "same-token" }),
    );
  });

  test("distinguishes Horizon (userId, sku) pairs with a separator", () => {
    // Without the `\0` separator between userId and sku,
    // ("ab", "c") and ("a", "bc") would hash to the same input.
    const left = hashPayload({
      store: "horizon",
      userId: "ab",
      sku: "c",
    });
    const right = hashPayload({
      store: "horizon",
      userId: "a",
      sku: "bc",
    });
    expect(left).not.toBe(right);
  });

  test("gives a Horizon entitlement one fingerprint with or without the sandbox label", () => {
    const entitlement = { store: "horizon", userId: "ab", sku: "c" } as const;
    expect(hashPayload({ ...entitlement, sandbox: true })).toBe(
      hashPayload(entitlement),
    );
  });

  test("distinguishes Amazon receipt tuples and sandbox mode", () => {
    const tupleLeft = hashPayload({
      store: "amazon",
      userId: "ab",
      receiptId: "c",
      sandbox: true,
    });
    const tupleRight = hashPayload({
      store: "amazon",
      userId: "a",
      receiptId: "bc",
      sandbox: true,
    });
    const production = hashPayload({
      store: "amazon",
      userId: "ab",
      receiptId: "c",
      sandbox: false,
    });
    const differentExpectedProduct = hashPayload({
      store: "amazon",
      userId: "ab",
      receiptId: "c",
      sandbox: true,
      expectedProductId: "different.product",
    });

    expect(tupleLeft).not.toBe(tupleRight);
    expect(tupleLeft).not.toBe(production);
    expect(tupleLeft).toBe(differentExpectedProduct);
  });

  test("keys hosted checkouts on their provider id", () => {
    const stripe = hashPayload({
      store: "stripe",
      checkoutSessionId: "cs_test_same",
    });
    expect(stripe).toBe(
      hashPayload({
        store: "stripe",
        checkoutSessionId: "cs_test_same",
        expectedProductId: "other",
      }),
    );
    expect(stripe).not.toBe(
      hashPayload({ store: "paddle", transactionId: "cs_test_same" }),
    );
  });

  test("keys a Microsoft Store check on the Store ID and both keys", () => {
    const base = {
      store: "microsoft",
      productId: "dev.hyo.martie.premium",
      storeProductId: "9TESTFIXTURE",
      collectionsKey: "a.b.c",
    } as const;
    // The caller picks productId, so varying it must not buy a fresh bucket.
    expect(hashPayload(base)).toBe(
      hashPayload({ ...base, productId: "dev.hyo.martie.certified" }),
    );
    expect(replayFailureProduct(base)).not.toBe(
      replayFailureProduct({ ...base, productId: "dev.hyo.martie.certified" }),
    );
    expect(hashPayload(base)).not.toBe(
      hashPayload({ ...base, storeProductId: "9OTHERFIXTUR" }),
    );
    expect(hashPayload(base)).not.toBe(
      hashPayload({ ...base, purchaseKey: "d.e.f" }),
    );
    expect(hashPayload({ ...base, purchaseKey: null })).toBe(hashPayload(base));
  });

  test("scopes a Microsoft product-match refusal to the caller's productId", () => {
    const body = {
      store: "microsoft",
      productId: "dev.hyo.martie.premium",
      storeProductId: "9TESTFIXTURE",
      collectionsKey: "a.b.c",
    } as const;
    const mismatch = {
      isValid: false,
      state: "INAUTHENTIC",
      productId: "dev.hyo.martie.other",
    };
    expect(replayFailureScope(body, mismatch)).toBe(replayFailureProduct(body));
    // The Store's own verdict on the named add-on holds for the whole check.
    expect(
      replayFailureScope(body, {
        isValid: false,
        state: "EXPIRED",
        productId: "dev.hyo.martie.premium",
      }),
    ).toBeUndefined();

    const store = new Map<string, ReplayBucket>();
    const key = `k:${hashPayload(body)}`;
    markPayloadFailure(
      store,
      key,
      30,
      1_000,
      100,
      mismatch,
      replayFailureScope(body, mismatch),
    );
    const sameProduct = tryConsumeReplay(
      store,
      key,
      30,
      1,
      2_000,
      100,
      60_000,
      replayFailureProduct(body),
    );
    expect(sameProduct.reason).toBe("repeated_failure");
    const otherProduct = tryConsumeReplay(
      store,
      key,
      30,
      1,
      2_000,
      100,
      60_000,
      replayFailureProduct({ ...body, productId: "dev.hyo.martie.other" }),
    );
    expect(otherProduct.allowed).toBe(true);
  });
});

describe("tryConsumeReplay", () => {
  test("allows up to capacity bursts then blocks until refill", () => {
    const store = new Map<string, ReplayBucket>();
    let now = 1_000;

    // Capacity 3, refill 0.5 / sec (2 sec per token).
    const consume = () =>
      tryConsumeReplay(store, "key:payload", 3, 0.5, now, 100);

    expect(consume().allowed).toBe(true); // 1
    expect(consume().allowed).toBe(true); // 2
    expect(consume().allowed).toBe(true); // 3 — bucket drained
    const blocked = consume();
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);

    // Advance 2 seconds — refill should yield exactly 1 token.
    now += 2_000;
    expect(consume().allowed).toBe(true);
    expect(consume().allowed).toBe(false);
  });

  test("isolates buckets across different keys", () => {
    const store = new Map<string, ReplayBucket>();
    const now = 1_000;

    expect(tryConsumeReplay(store, "k1:p", 1, 1, now, 100).allowed).toBe(true);
    // k1's bucket is empty…
    expect(tryConsumeReplay(store, "k1:p", 1, 1, now, 100).allowed).toBe(false);
    // …but k2's is not.
    expect(tryConsumeReplay(store, "k2:p", 1, 1, now, 100).allowed).toBe(true);
  });

  test("evicts the LRU entry when the store size cap is hit", () => {
    const store = new Map<string, ReplayBucket>();
    const now = 1_000;

    tryConsumeReplay(store, "a", 1, 1, now, 2);
    tryConsumeReplay(store, "b", 1, 1, now, 2);
    // Adding "c" should push "a" out.
    tryConsumeReplay(store, "c", 1, 1, now, 2);
    expect(store.has("a")).toBe(false);
    expect(store.has("b")).toBe(true);
    expect(store.has("c")).toBe(true);
  });
});

describe("markPayloadFailure + tryConsumeReplay cooldown", () => {
  test("rejects with reason='repeated_failure' inside the cooldown window", () => {
    const store = new Map<string, ReplayBucket>();
    let now = 1_000;
    const cooldownMs = 60_000;

    // Cold-start the bucket via a normal allowed call, then mark the
    // payload as failed.
    tryConsumeReplay(store, "k:p", 30, 1, now, 100, cooldownMs);
    markPayloadFailure(store, "k:p", 30, now, 100);

    // Same payload, a second later — must be blocked by the failure
    // cooldown even though the token bucket still has 28 tokens.
    now += 1_000;
    const blocked = tryConsumeReplay(store, "k:p", 30, 1, now, 100, cooldownMs);
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe("repeated_failure");
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(58);
  });

  test("does not extend cooldown retry-after when the clock moves backward", () => {
    const store = new Map<string, ReplayBucket>();
    const now = 10_000;
    const cooldownMs = 60_000;

    markPayloadFailure(store, "k:p", 30, now, 100);
    const blocked = tryConsumeReplay(
      store,
      "k:p",
      30,
      1,
      now - 5_000,
      100,
      cooldownMs,
    );

    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe("repeated_failure");
    expect(blocked.retryAfterSec).toBe(60);
  });

  test("allows the same payload again after the cooldown elapses", () => {
    const store = new Map<string, ReplayBucket>();
    let now = 1_000;
    const cooldownMs = 60_000;

    tryConsumeReplay(store, "k:p", 30, 1, now, 100, cooldownMs);
    markPayloadFailure(store, "k:p", 30, now, 100);

    // Just past the cooldown — back to the regular token-bucket path.
    now += cooldownMs + 1_000;
    const after = tryConsumeReplay(store, "k:p", 30, 1, now, 100, cooldownMs);
    expect(after.allowed).toBe(true);
    expect(after.reason).toBeUndefined();
  });

  test("hands back the kept rejection during the cooldown, then drops it", () => {
    const store = new Map<string, ReplayBucket>();
    const rejection = { isValid: false, state: "EXPIRED" };
    markPayloadFailure(store, "k:p", 30, 1_000, 100, rejection);

    const blocked = tryConsumeReplay(store, "k:p", 30, 1, 2_000, 100, 60_000);
    expect(blocked.reason).toBe("repeated_failure");
    expect(blocked.rejection).toBe(rejection);

    const after = tryConsumeReplay(store, "k:p", 30, 1, 62_000, 100, 60_000);
    expect(after.allowed).toBe(true);
    expect(after.rejection).toBeUndefined();
    expect(store.get("k:p")?.failures).toBeUndefined();
  });

  test("a rejection without a verdict keeps the earlier verdict", () => {
    const store = new Map<string, ReplayBucket>();
    const rejection = { isValid: false, state: "EXPIRED" };
    markPayloadFailure(store, "k:p", 30, 1_000, 100, rejection);
    markPayloadFailure(store, "k:p", 30, 2_000, 100);

    const blocked = tryConsumeReplay(store, "k:p", 30, 1, 3_000, 100, 60_000);
    expect(blocked.reason).toBe("repeated_failure");
    expect(blocked.rejection).toBe(rejection);
  });

  test("each product keeps its own cooldown on a shared receipt", () => {
    const store = new Map<string, ReplayBucket>();
    const cooldownMs = 60_000;
    markPayloadFailure(store, "k:p", 30, 1_000, 100, undefined, "a");
    markPayloadFailure(store, "k:p", 30, 2_000, 100, undefined, "b");

    for (const product of ["a", "b", "a"]) {
      const result = tryConsumeReplay(
        store,
        "k:p",
        30,
        1,
        3_000,
        100,
        cooldownMs,
        product,
      );
      expect(result.reason).toBe("repeated_failure");
    }
    const other = tryConsumeReplay(
      store,
      "k:p",
      30,
      1,
      3_000,
      100,
      cooldownMs,
      "c",
    );
    expect(other.allowed).toBe(true);
  });

  test("keeps cooldowns for a bounded number of products", () => {
    const store = new Map<string, ReplayBucket>();
    for (let i = 0; i < 20; i++)
      markPayloadFailure(store, "k:p", 30, 1_000 + i, 100, undefined, `p${i}`);
    expect(store.get("k:p")?.failures?.size).toBe(8);
    expect(store.get("k:p")?.failures?.has("p19")).toBe(true);
  });

  test("failure on key A does not affect key B (cooldown is per-bucket)", () => {
    const store = new Map<string, ReplayBucket>();
    const now = 1_000;
    const cooldownMs = 60_000;

    tryConsumeReplay(store, "k:a", 30, 1, now, 100, cooldownMs);
    markPayloadFailure(store, "k:a", 30, now, 100);

    const otherKey = tryConsumeReplay(
      store,
      "k:b",
      30,
      1,
      now,
      100,
      cooldownMs,
    );
    expect(otherKey.allowed).toBe(true);
  });

  test("markPayloadFailure can prime a fresh bucket on first failure", () => {
    const store = new Map<string, ReplayBucket>();
    const now = 1_000;

    // Skip the consume step — markPayloadFailure should still create
    // the bucket so subsequent calls hit the cooldown.
    markPayloadFailure(store, "k:p", 30, now, 100);
    const blocked = tryConsumeReplay(
      store,
      "k:p",
      30,
      1,
      now + 100,
      100,
      60_000,
    );
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe("repeated_failure");
  });

  test("failure cooldown short-circuits before the token-bucket check", () => {
    const store = new Map<string, ReplayBucket>();
    const now = 1_000;

    // Bucket has full capacity but is in cooldown — must reject with
    // 'repeated_failure', NOT 'burst', so the client knows the cause.
    markPayloadFailure(store, "k:p", 30, now, 100);
    const blocked = tryConsumeReplay(
      store,
      "k:p",
      30,
      1,
      now + 100,
      100,
      60_000,
    );
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe("repeated_failure");
  });
});

// Issue #289: the negative cooldown defaults to 300s, which almost
// exactly spans Google's ~301s window for voiding an unacknowledged
// purchase. Arming it on a non-terminal rejection meant one blip made
// the purchase permanently unverifiable — and therefore un-acknowledgeable
// — before Google voided it.
describe("isStableRejection", () => {
  it("arms the cooldown for settled store verdicts", () => {
    for (const state of ["INAUTHENTIC", "CANCELED", "EXPIRED", "CONSUMED"]) {
      expect(isStableRejection(state)).toBe(true);
    }
  });

  it("does not arm the cooldown for a state a retry can change", () => {
    // PENDING resolves when the user finishes a deferred payment. UNKNOWN
    // can be a successfully fetched future Play state.
    for (const state of ["PENDING", "UNKNOWN", "FUTURE_STORE_STATE"]) {
      expect(isStableRejection(state)).toBe(false);
    }
  });

  it("arms ambiguous UNKNOWN only with explicit revoked-token provenance", () => {
    expect(isStableRejection("UNKNOWN")).toBe(false);
    expect(isStableRejection("UNKNOWN", true)).toBe(true);
  });

  it("leaves an EXPIRED the store can still revive unarmed", () => {
    // Google ON_HOLD: a fixed payment returns the same token to ACTIVE.
    expect(isStableRejection("EXPIRED", false)).toBe(false);
  });

  it("is case-insensitive", () => {
    expect(isStableRejection("pending")).toBe(false);
    expect(isStableRejection("Unknown")).toBe(false);
    expect(isStableRejection("inauthentic")).toBe(true);
  });
});

// The predicate above is pure; this exercises the wiring that actually
// fixes issue #289 — the middleware only arming the cooldown for a
// settled verdict. Without this, `isStableRejection` could be dropped
// from the `finally` block and every test would still pass.
describe("replayGuardMiddleware cooldown wiring", () => {
  const capacity = 30;

  function runMiddleware(options: {
    store: Map<string, ReplayBucket>;
    body?:
      | { store: "google"; purchaseToken: string; expectedProductId?: string }
      | { store: "horizon"; userId: string; sku: string };
    outcome?: {
      isValid: boolean;
      state: string;
      stableRejection?: boolean;
    };
    receipt?: { isValid: boolean; state: string; productId?: string };
    replayRejection?: (
      c: unknown,
      rejection: { isValid: boolean; state: string; productId?: string },
    ) => Response;
    now: number;
    maxStoreSize?: number;
  }) {
    const middleware = replayGuardMiddleware({
      capacity,
      refillPerSecond: 1 / 60,
      maxStoreSize: options.maxStoreSize ?? 1000,
      failureCooldownMs: 300_000,
      store: options.store,
      now: () => options.now,
      ...(options.replayRejection
        ? { replayRejection: options.replayRejection }
        : {}),
    });
    const vars: Record<string, unknown> = { apiKeyHash: "hash" };
    const body = options.body ?? {
      store: "google" as const,
      purchaseToken: "tok",
    };
    let status = 200;
    let payload: unknown;
    let reachedUpstream = false;
    const ctx = {
      var: vars,
      get: (k: string) => vars[k],
      set: (k: string, v: unknown) => {
        vars[k] = v;
      },
      req: { valid: () => body },
      header: () => undefined,
      json: (b: unknown, s?: number) => {
        payload = b;
        status = s ?? 200;
        return { status: s ?? 200 };
      },
    };
    const next = async () => {
      reachedUpstream = true;
      if (options.outcome) vars.verifyOutcome = options.outcome;
      if (options.receipt) vars.verifyReceipt = options.receipt;
    };
    return middleware(ctx as never, next as never).then((response) => ({
      status,
      payload,
      reachedUpstream,
      response,
    }));
  }

  it("answers a repeat with the kept rejection instead of 429", async () => {
    const store = new Map<string, ReplayBucket>();
    const rejection = { isValid: false, state: "INAUTHENTIC" };
    const replayed: unknown[] = [];
    const replayRejection = (_c: unknown, kept: typeof rejection) => {
      replayed.push(kept);
      return new Response(null, { status: 200 });
    };
    await runMiddleware({
      store,
      outcome: rejection,
      receipt: rejection,
      replayRejection,
      now: 1_000,
    });

    const second = await runMiddleware({ store, replayRejection, now: 2_000 });
    expect(replayed).toEqual([rejection]);
    expect(second.reachedUpstream).toBe(false);
    expect(second.response).toMatchObject({ status: 200 });
  });

  it("arms the cooldown for a settled rejection", async () => {
    const store = new Map<string, ReplayBucket>();
    await runMiddleware({
      store,
      outcome: { isValid: false, state: "INAUTHENTIC" },
      now: 1_000,
    });
    const second = await runMiddleware({ store, now: 2_000 });
    expect(second.status).toBe(429);
    expect(second.payload).toMatchObject({
      errors: [{ code: "REPEATED_FAILURE" }],
    });
  });

  it("does not arm it for a state a retry can change", async () => {
    for (const state of ["PENDING", "UNKNOWN", "FUTURE_STORE_STATE"]) {
      const store = new Map<string, ReplayBucket>();
      await runMiddleware({
        store,
        outcome: { isValid: false, state },
        now: 1_000,
      });
      // Still inside the 300s window that spans Google's ~301s void
      // deadline — the retry has to get through.
      const second = await runMiddleware({ store, now: 2_000 });
      expect(second.status).toBe(200);
    }
  });

  it("lets Horizon recheck ownership immediately after success=false", async () => {
    const store = new Map<string, ReplayBucket>();
    const body = {
      store: "horizon" as const,
      userId: "meta-user-123",
      sku: "premium:SUBSCRIPTION__MONTHLY",
    };
    await runMiddleware({
      store,
      body,
      outcome: { isValid: false, state: "INAUTHENTIC" },
      now: 1_000,
    });

    const second = await runMiddleware({ store, body, now: 2_000 });
    expect(second.status).toBe(200);
    expect(second.reachedUpstream).toBe(true);
  });

  it("lets an on-hold Google subscription re-verify once payment is fixed", async () => {
    const store = new Map<string, ReplayBucket>();
    await runMiddleware({
      store,
      outcome: { isValid: false, state: "EXPIRED", stableRejection: false },
      now: 1_000,
    });
    const second = await runMiddleware({ store, now: 2_000 });
    expect(second.status).toBe(200);
    expect(second.reachedUpstream).toBe(true);
  });

  it("arms UNKNOWN when the verifier reports a revoked token", async () => {
    const store = new Map<string, ReplayBucket>();
    await runMiddleware({
      store,
      outcome: {
        isValid: false,
        state: "UNKNOWN",
        stableRejection: true,
      },
      now: 1_000,
    });

    const second = await runMiddleware({ store, now: 2_000 });
    expect(second.status).toBe(429);
    expect(second.payload).toMatchObject({
      errors: [{ code: "REPEATED_FAILURE" }],
    });
  });

  it("shares one bucket across expectedProductId values for the same evidence", async () => {
    const store = new Map<string, ReplayBucket>();
    for (let attempt = 0; attempt < capacity; attempt += 1) {
      const result = await runMiddleware({
        store,
        body: {
          store: "google",
          purchaseToken: "tok",
          expectedProductId: `product_${attempt}`,
        },
        now: 1_000,
      });
      expect(result.reachedUpstream).toBe(true);
    }

    const replayed = await runMiddleware({
      store,
      body: {
        store: "google",
        purchaseToken: "tok",
        expectedProductId: "product_fresh",
      },
      now: 1_000,
    });
    expect(replayed.reachedUpstream).toBe(false);
    expect(replayed.payload).toMatchObject({
      errors: [{ code: "DUPLICATE_PAYLOAD" }],
    });
  });

  it("keeps a wrong-product rejection from blocking the right product", async () => {
    const store = new Map<string, ReplayBucket>();
    const wrong = {
      store: "google" as const,
      purchaseToken: "tok",
      expectedProductId: "coins_100",
    };
    await runMiddleware({
      store,
      body: wrong,
      outcome: { isValid: false, state: "INAUTHENTIC" },
      receipt: {
        isValid: false,
        state: "INAUTHENTIC",
        productId: "premium_monthly",
      },
      now: 1_000,
    });

    const repeated = await runMiddleware({ store, body: wrong, now: 2_000 });
    expect(repeated.reachedUpstream).toBe(false);
    expect(repeated.payload).toMatchObject({
      errors: [{ code: "REPEATED_FAILURE" }],
    });

    const right = await runMiddleware({
      store,
      body: { ...wrong, expectedProductId: "premium_monthly" },
      now: 2_000,
    });
    expect(right.reachedUpstream).toBe(true);
    expect(right.status).toBe(200);
  });

  it("refuses a rejection the store gave the named product for every product", async () => {
    const store = new Map<string, ReplayBucket>();
    const revoked = {
      isValid: false,
      state: "INAUTHENTIC",
      productId: "premium_monthly",
    };
    const replayed: unknown[] = [];
    const replayRejection = (_c: unknown, kept: unknown) => {
      replayed.push(kept);
      return new Response(null, { status: 200 });
    };
    const named = {
      store: "google" as const,
      purchaseToken: "tok",
      expectedProductId: "premium_monthly",
    };
    await runMiddleware({
      store,
      body: named,
      outcome: revoked,
      receipt: revoked,
      replayRejection,
      now: 1_000,
    });

    const otherProduct = await runMiddleware({
      store,
      body: { ...named, expectedProductId: "coins_100" },
      replayRejection,
      now: 2_000,
    });
    expect(otherProduct.reachedUpstream).toBe(false);
    expect(otherProduct.payload).toMatchObject({
      errors: [{ code: "REPEATED_FAILURE" }],
    });

    const unnamed = await runMiddleware({
      store,
      body: { store: "google", purchaseToken: "tok" },
      replayRejection,
      now: 2_000,
    });
    expect(unnamed.reachedUpstream).toBe(false);
    // Only a request the kept verdict answers gets it back.
    expect(replayed).toEqual([revoked]);
  });

  it("keeps a consumed Play line item from blocking the token's other products", async () => {
    const store = new Map<string, ReplayBucket>();
    const consumed = {
      isValid: false,
      state: "CONSUMED",
      productId: "coins_100",
    };
    const coins = {
      store: "google" as const,
      purchaseToken: "tok",
      expectedProductId: "coins_100",
    };
    await runMiddleware({
      store,
      body: coins,
      outcome: consumed,
      receipt: consumed,
      now: 1_000,
    });

    const repeated = await runMiddleware({ store, body: coins, now: 2_000 });
    expect(repeated.reachedUpstream).toBe(false);

    const gems = await runMiddleware({
      store,
      body: { ...coins, expectedProductId: "gems_50" },
      now: 2_000,
    });
    expect(gems.reachedUpstream).toBe(true);
    expect(gems.status).toBe(200);
  });

  it("keeps a product rejection on the evidence bucket, so it can't reset it", async () => {
    const store = new Map<string, ReplayBucket>();
    const wrong = {
      store: "google" as const,
      purchaseToken: "tok",
      expectedProductId: "coins_100",
    };
    for (let attempt = 1; attempt <= capacity; attempt += 1) {
      await runMiddleware({
        store,
        body: wrong,
        maxStoreSize: 1,
        now: 1_000,
        ...(attempt === capacity
          ? { outcome: { isValid: false, state: "INAUTHENTIC" } }
          : {}),
      });
    }
    expect(store.size).toBe(1);

    const repeated = await runMiddleware({
      store,
      body: wrong,
      maxStoreSize: 1,
      now: 2_000,
    });
    expect(repeated.payload).toMatchObject({
      errors: [{ code: "REPEATED_FAILURE" }],
    });

    const otherProduct = await runMiddleware({
      store,
      body: { ...wrong, expectedProductId: "premium_monthly" },
      maxStoreSize: 1,
      now: 2_000,
    });
    expect(otherProduct.reachedUpstream).toBe(false);
    expect(otherProduct.payload).toMatchObject({
      errors: [{ code: "DUPLICATE_PAYLOAD" }],
    });
  });

  it("does not arm it for a successful verification", async () => {
    const store = new Map<string, ReplayBucket>();
    await runMiddleware({
      store,
      outcome: { isValid: true, state: "ENTITLED" },
      now: 1_000,
    });
    expect((await runMiddleware({ store, now: 2_000 })).status).toBe(200);
  });
});
