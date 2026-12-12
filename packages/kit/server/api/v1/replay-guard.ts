import { createMiddleware } from "hono/factory";
import type { Context } from "hono";
import * as crypto from "node:crypto";

import { parsePositiveNumber } from "../../utils/env";
import type { VerificationReceipt } from "./verification-result";

// Per-(apiKey, payload) replay guard, behind the per-key limiter in
// `rate-limit.ts`. Clients re-verify a receipt now and then (launch, renewal
// check, retry after a 5xx); sustained same-payload traffic is a retry loop
// or a captured receipt replayed to burn upstream quota.
//
// Defaults allow a burst of 30, then ~1 per minute per (key, payload), below
// any real subscription polling. Tune REPLAY_GUARD_CAPACITY and
// REPLAY_GUARD_REFILL_PER_SEC if logs show legitimate traffic blocked.
//
// Buckets are per machine, effectively global while Fly runs one machine.
// Replay fanned across machines is acceptable: the Convex monthly cap is the
// backstop, and this layer only needs to drop the common case cheaply.

export interface ReplayFailure {
  atMs: number;
  // Answered again during the cooldown; without one the payload gets
  // `REPEATED_FAILURE`.
  rejection?: VerificationReceipt;
}

export interface ReplayBucket {
  tokens: number;
  lastRefillMs: number;
  // Stable rejections of this (key, payload), including a failed product-match
  // guard, keyed by `replayFailureProduct` ("" for none). Until a product's
  // cooldown ends it is answered without asking the store again, so a replayed
  // revoked receipt can't burn quota by pacing under the burst cap.
  failures?: Map<string, ReplayFailure>;
}

// Bounds the products one receipt keeps cooldowns for; each new product still
// spends a token from the shared bucket.
const MAX_FAILURE_PRODUCTS = 8;

// Runs after the JSON validator; its parsed body is the default payload.
type ReplayGuardEnv = { Variables: ReplayGuardVars };
type ReplayGuardInput = { out: { json: ReplayPayload } };

export interface ReplayGuardConfig {
  capacity: number;
  refillPerSecond: number;
  maxStoreSize: number;
  /** Cooldown after a stable rejection of the same payload. */
  failureCooldownMs: number;
  now?: () => number;
  store?: Map<string, ReplayBucket>;
  /**
   * Supplies the payload to key the bucket on. Defaults to the valibot
   * validator's parsed body (`c.req.valid("json")`); the commerce binding,
   * which parses and validates its own body, injects it here instead.
   */
  getPayload?: (
    c: Context<ReplayGuardEnv, string, ReplayGuardInput>,
  ) => ReplayPayload;
  /** Renders the 429 body; defaults to the /v1 error envelope. */
  respond?: (
    c: Context,
    info: { reason: ReplayRejectReason; retryAfterSec: number },
  ) => Response;
  /** Answers a payload in its cooldown with the rejection it got before. */
  replayRejection?: (
    c: Context,
    rejection: VerificationReceipt,
  ) => Response | Promise<Response>;
}

export type ReplayRejectReason = "burst" | "repeated_failure";

import {
  isSettledRejection,
  VERIFICATION_REJECTION_COOLDOWN_MS,
} from "../../../convex/purchases/verificationVerdict";
export {
  isStableRejection,
  isSettledRejection,
} from "../../../convex/purchases/verificationVerdict";

export interface ReplayConsumeResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  reason?: ReplayRejectReason;
  /** The rejection a payload in its cooldown got, when one was kept. */
  rejection?: VerificationReceipt;
}

export type ReplayPayload =
  | { store: "apple"; jws: string; expectedProductId?: string }
  | { store: "google"; purchaseToken: string; expectedProductId?: string }
  | { store: "horizon"; userId: string; sku: string; sandbox?: boolean }
  | {
      store: "amazon";
      userId: string;
      receiptId: string;
      sandbox?: boolean;
      expectedProductId?: string;
    }
  | { store: "stripe"; checkoutSessionId: string; expectedProductId?: string }
  | { store: "paddle"; transactionId: string; expectedProductId?: string }
  | {
      store: "microsoft";
      productId: string;
      storeProductId: string;
      collectionsKey: string;
      purchaseKey?: string | null;
    };

/**
 * Hashed so the bucket map never holds a plaintext JWS, purchase token, or
 * (userId, sku). A SHA-256 prefix, like `hashApiKey`. Only store evidence
 * counts: varying `expectedProductId` must not buy a fresh bucket.
 */
export function hashPayload(body: ReplayPayload): string {
  const hasher = crypto.createHash("sha256");
  hasher.update(body.store);
  hasher.update("\0");
  switch (body.store) {
    case "apple":
      hasher.update(body.jws);
      break;
    case "google":
      hasher.update(body.purchaseToken);
      break;
    case "horizon":
      // `sandbox` is a label, not evidence, so it stays out of the hash.
      hasher.update(body.userId);
      hasher.update("\0");
      hasher.update(body.sku);
      break;
    case "amazon":
      hasher.update(body.userId);
      hasher.update("\0");
      hasher.update(body.receiptId);
      hasher.update("\0");
      hasher.update(body.sandbox === true ? "sandbox" : "production");
      break;
    case "stripe":
      hasher.update(body.checkoutSessionId);
      break;
    case "paddle":
      hasher.update(body.transactionId);
      break;
    case "microsoft":
      // The keys name the user and the Store ID the add-on; productId is the caller's check.
      hasher.update(body.storeProductId);
      hasher.update("\0");
      hasher.update(body.collectionsKey);
      hasher.update("\0");
      hasher.update(body.purchaseKey ?? "");
      break;
  }
  return hasher.digest("hex").slice(0, 16);
}

function productKey(productId: string): string {
  return crypto
    .createHash("sha256")
    .update(productId)
    .digest("hex")
    .slice(0, 16);
}

// The product a request checks the store's answer against; Microsoft's productId plays that part.
function expectedProduct(body: ReplayPayload): string | undefined {
  if (body.store === "microsoft") return body.productId;
  return "expectedProductId" in body ? body.expectedProductId : undefined;
}

/** The product a request expects, hashed like the evidence. */
export function replayFailureProduct(body: ReplayPayload): string | undefined {
  const productId = expectedProduct(body);
  return productId === undefined ? undefined : productKey(productId);
}

/**
 * Where a settled rejection is kept. A product-match refusal, a refusal without
 * a verdict to tell, and a consumed Google line item stay with their product,
 * so they never block the receipt's other products. A rejection the store gave
 * the named product, or with no product named, holds for the whole receipt.
 */
export function replayFailureScope(
  body: ReplayPayload,
  rejection: VerificationReceipt | undefined,
): string | undefined {
  const expected = expectedProduct(body);
  // One Play token can carry several one-time products, consumed separately.
  const consumedItem =
    body.store === "google" && rejection?.state === "CONSUMED"
      ? rejection.productId
      : undefined;
  if (expected === undefined) {
    return consumedItem === undefined ? undefined : productKey(consumedItem);
  }
  return rejection?.productId === expected && consumedItem === undefined
    ? undefined
    : productKey(expected);
}

function evictIfNeeded(
  store: Map<string, ReplayBucket>,
  maxSize: number,
): void {
  while (store.size > maxSize) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) return;
    store.delete(oldest);
  }
}

export function tryConsumeReplay(
  store: Map<string, ReplayBucket>,
  bucketKey: string,
  capacity: number,
  refillPerSecond: number,
  nowMs: number,
  maxStoreSize: number,
  failureCooldownMs: number = 0,
  failureProduct?: string,
): ReplayConsumeResult {
  const bucket = store.get(bucketKey);

  if (!bucket) {
    store.set(bucketKey, { tokens: capacity - 1, lastRefillMs: nowMs });
    evictIfNeeded(store, maxStoreSize);
    return { allowed: true, remaining: capacity - 1, retryAfterSec: 0 };
  }

  store.delete(bucketKey);
  store.set(bucketKey, bucket);

  // The cooldown applies even when the bucket has tokens: a rejected payload
  // must not reach the store again until it ends.
  if (bucket.failures) {
    for (const [product, failure] of bucket.failures) {
      if (nowMs - failure.atMs >= failureCooldownMs)
        bucket.failures.delete(product);
    }
    const own =
      failureProduct === undefined
        ? undefined
        : bucket.failures.get(failureProduct);
    const receiptWide = bucket.failures.get("");
    if (bucket.failures.size === 0) delete bucket.failures;
    const failure = own ?? receiptWide;
    if (failure) {
      const remainingMs = failureCooldownMs - Math.max(0, nowMs - failure.atMs);
      // A receipt-wide verdict names its own product; another one would have
      // been refused as a mismatch, so it gets a 429 rather than that verdict.
      const rejection =
        own ||
        failureProduct === undefined ||
        (failure.rejection?.productId !== undefined &&
          productKey(failure.rejection.productId) === failureProduct)
          ? failure.rejection
          : undefined;
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil(remainingMs / 1000)),
        reason: "repeated_failure",
        ...(rejection ? { rejection } : {}),
      };
    }
  }

  const elapsedSec = Math.max(0, (nowMs - bucket.lastRefillMs) / 1000);
  const refilled = Math.min(
    capacity,
    bucket.tokens + elapsedSec * refillPerSecond,
  );

  if (refilled >= 1) {
    bucket.tokens = refilled - 1;
    bucket.lastRefillMs = nowMs;
    return {
      allowed: true,
      remaining: Math.floor(bucket.tokens),
      retryAfterSec: 0,
    };
  }

  bucket.tokens = refilled;
  bucket.lastRefillMs = nowMs;
  const missing = 1 - refilled;
  const retryAfterSec = Math.max(1, Math.ceil(missing / refillPerSecond));
  return {
    allowed: false,
    remaining: 0,
    retryAfterSec,
    reason: "burst",
  };
}

/**
 * Gives back the token an attempt without a verdict spent (capacity full, store
 * outage), so honest backoff retries are not counted as duplicates.
 */
export function refundReplayToken(
  store: Map<string, ReplayBucket>,
  bucketKey: string,
  capacity: number,
): void {
  const bucket = store.get(bucketKey);
  // LRU churn can evict an in-flight request's bucket. Its absence already
  // gives the next request a fresh bucket, so recreating it is unnecessary.
  if (!bucket) return;
  store.delete(bucketKey);
  bucket.tokens = Math.min(capacity, bucket.tokens + 1);
  store.set(bucketKey, bucket);
}

// Verification marks "the store did not answer" with retryAfterSec. RATE_LIMITED
// carries one too, but it is a verdict on the caller, so it stays charged.
export function isStoreOutageError<
  T extends { code: string; retryAfterSec?: number },
>(error: T | null): error is T & { retryAfterSec: number } {
  return (
    error !== null &&
    error.code !== "RATE_LIMITED" &&
    error.retryAfterSec !== undefined
  );
}

/**
 * Starts the failure cooldown after the store definitively rejects a payload.
 * Thrown handler errors (network, config, missing project) never get here:
 * they aren't a store verdict, and a retry may succeed. Creates the bucket,
 * since a payload can fail on its first call.
 */
export function markPayloadFailure(
  store: Map<string, ReplayBucket>,
  bucketKey: string,
  capacity: number,
  nowMs: number,
  maxStoreSize: number,
  rejection?: VerificationReceipt,
  failureProduct?: string,
): void {
  const product = failureProduct ?? "";
  const existing = store.get(bucketKey);
  const bucket = existing ?? { tokens: capacity, lastRefillMs: nowMs };
  const failures = (bucket.failures ??= new Map<string, ReplayFailure>());
  // A rejection without a verdict, such as one through the commerce binding,
  // keeps the verdict an earlier rejection of that product left.
  const kept = rejection ?? failures.get(product)?.rejection;
  failures.delete(product);
  failures.set(product, { atMs: nowMs, ...(kept ? { rejection: kept } : {}) });
  if (failures.size > MAX_FAILURE_PRODUCTS) {
    const [oldest] = failures.keys();
    failures.delete(oldest);
  }
  store.delete(bucketKey);
  store.set(bucketKey, bucket);
  if (!existing) evictIfNeeded(store, maxStoreSize);
}

const DEFAULT_CAPACITY = parsePositiveNumber(
  process.env.REPLAY_GUARD_CAPACITY,
  30,
  1,
);
const DEFAULT_REFILL_PER_SEC = parsePositiveNumber(
  process.env.REPLAY_GUARD_REFILL_PER_SEC,
  1 / 60,
  1 / 3600,
);
// 50k (key, payload) pairs ≈ 2 MB, a few MB more when many hold a kept
// rejection; LRU-evicted, so pushing real buckets out takes churning new
// pairs faster than legitimate traffic arrives.
const DEFAULT_MAX_STORE_SIZE = parsePositiveNumber(
  process.env.REPLAY_GUARD_MAX_STORE,
  50_000,
  1,
);
// 5 minutes: longer than any sane retry cadence, short enough that a receipt
// the store re-validates (rare, during outages) recovers within one session.
const DEFAULT_FAILURE_COOLDOWN_MS =
  parsePositiveNumber(
    process.env.REPLAY_GUARD_FAILURE_COOLDOWN_SEC,
    VERIFICATION_REJECTION_COOLDOWN_MS / 1_000,
    1,
  ) * 1000;

const sharedStore = new Map<string, ReplayBucket>();

/**
 * The process-wide store and defaults, shared with the commerce verification
 * admission so a receipt spends one bucket whichever binding it came through.
 */
export const REPLAY_GUARD = Object.freeze({
  store: sharedStore,
  capacity: DEFAULT_CAPACITY,
  refillPerSecond: DEFAULT_REFILL_PER_SEC,
  maxStoreSize: DEFAULT_MAX_STORE_SIZE,
  failureCooldownMs: DEFAULT_FAILURE_COOLDOWN_MS,
});

type ReplayGuardVars = {
  apiKeyHash?: string;
  verifyOutcome?: {
    isValid: boolean;
    state: string;
    stableRejection?: boolean;
  };
  /** The verdict the handler answered with, kept for a rejection's cooldown. */
  verifyReceipt?: VerificationReceipt;
  verifyCapacityRejected?: boolean;
};

export function replayGuardMiddleware(
  config: Partial<ReplayGuardConfig> = {},
): ReturnType<
  typeof createMiddleware<ReplayGuardEnv, string, ReplayGuardInput>
> {
  const capacity = config.capacity ?? DEFAULT_CAPACITY;
  const refillPerSecond = config.refillPerSecond ?? DEFAULT_REFILL_PER_SEC;
  const maxStoreSize = config.maxStoreSize ?? DEFAULT_MAX_STORE_SIZE;
  const failureCooldownMs =
    config.failureCooldownMs ?? DEFAULT_FAILURE_COOLDOWN_MS;
  const store = config.store ?? sharedStore;
  const clock = config.now ?? (() => Date.now());
  const getPayload = config.getPayload ?? ((c) => c.req.valid("json"));

  return createMiddleware<ReplayGuardEnv, string, ReplayGuardInput>(
    async (c, next) => {
      const apiKeyHash = c.var.apiKeyHash;

      // `rateLimitMiddleware` sets this. Missing means the chain is misordered;
      // a 500 beats silently letting replay traffic through.
      if (!apiKeyHash) {
        return c.json(
          {
            errors: [
              {
                code: "INTERNAL_MISCONFIGURATION",
                message:
                  "Replay guard ran before the API key hash was populated.",
              },
            ],
          },
          500,
        );
      }

      // Already schema-validated (valibot for /v1, JSON Schema for commerce).
      const body = getPayload(c);

      const bucketKey = `${apiKeyHash}:${hashPayload(body)}`;
      const result = tryConsumeReplay(
        store,
        bucketKey,
        capacity,
        refillPerSecond,
        clock(),
        maxStoreSize,
        failureCooldownMs,
        replayFailureProduct(body),
      );

      // The same verdict, not an error: the store would answer the same way.
      if (result.rejection && config.replayRejection) {
        return config.replayRejection(c, result.rejection);
      }
      if (!result.allowed) {
        c.header("Retry-After", String(result.retryAfterSec));
        if (config.respond && result.reason) {
          return config.respond(c, {
            reason: result.reason,
            retryAfterSec: result.retryAfterSec,
          });
        }
        const code =
          result.reason === "repeated_failure"
            ? "REPEATED_FAILURE"
            : "DUPLICATE_PAYLOAD";
        const message =
          result.reason === "repeated_failure"
            ? `This receipt payload was just rejected; the same payload won't be re-verified for ${result.retryAfterSec}s. If you believe this is wrong, wait the cooldown then retry — store verdicts and product-match guard results almost never change within seconds.`
            : `Too many verifications for the same payload from this API key. Legitimate clients re-verify a receipt at most a handful of times per minute. Retry after ${result.retryAfterSec}s, or cache the previous result on your side.`;
        return c.json(
          {
            errors: [{ code, message }],
          },
          429,
        );
      }

      try {
        await next();
      } finally {
        if (c.get("verifyCapacityRejected") === true) {
          // SERVICE_BUSY and a store outage carry no verdict; charging them
          // would turn honest backoff retries into DUPLICATE_PAYLOAD.
          refundReplayToken(store, bucketKey, capacity);
        } else {
          // In `finally` so a handler exception can't skip marking a stable
          // rejection. The token bucket still limits Horizon bursts.
          const outcome = c.get("verifyOutcome");
          if (outcome && isSettledRejection(body.store, outcome)) {
            const receipt = c.get("verifyReceipt");
            markPayloadFailure(
              store,
              bucketKey,
              capacity,
              clock(),
              maxStoreSize,
              receipt,
              replayFailureScope(body, receipt),
            );
          }
        }
      }
    },
  );
}
