// Transport-independent admission for verifyPurchase. Both the REST route and
// the GraphQL resolver run store-hitting verification through here, so the
// per-(key, payload) replay guard, the process-wide in-flight cap, and the
// stable-failure cooldown apply identically on both bindings — they were a
// REST-only middleware before, which the GraphQL binding bypassed entirely.

import { handleConvexError } from "../../convex";
import { hashApiKey } from "../v1/rate-limit";
import { acquireInFlightSlot } from "../v1/in-flight-limit";
import {
  hashPayload,
  isSettledRejection,
  isStoreOutageError,
  markPayloadFailure,
  refundReplayToken,
  replayFailureProduct,
  replayFailureScope,
  REPLAY_GUARD,
  tryConsumeReplay,
} from "../v1/replay-guard";
import type { VerificationInput } from "../../../convex/purchases/verificationInput";

export interface VerificationVerdict {
  isValid: boolean;
  state: string;
  productId?: string;
  stableRejection?: boolean;
}

type Admission =
  | { admitted: false; code: "RATE_LIMITED"; retryAfterSec: number }
  | {
      admitted: true;
      run: <T extends VerificationVerdict>(
        verify: () => Promise<T>,
      ) => Promise<T>;
    };

// Maps the protocol's discriminated evidence onto the flat shape the shared
// replay guard hashes, so the same receipt keys the same bucket as /v1. Amazon
// includes `sandbox` in the key so a sandbox failure cannot block a production
// request for the same receipt id (matching /v1's hashPayload).
export function verificationReplayPayload(input: unknown): VerificationInput {
  const evidence = (input ?? {}) as {
    store?: string;
    apple?: { jws?: string };
    google?: { purchaseToken?: string };
    horizon?: { userId?: string; sku?: string };
    amazon?: { userId?: string; receiptId?: string; sandbox?: boolean };
    stripe?: { checkoutSessionId?: string };
    paddle?: { transactionId?: string };
    microsoft?: {
      productId?: string;
      storeProductId?: string;
      collectionsKey?: string;
      purchaseKey?: string | null;
    };
  };
  switch (evidence.store) {
    case "apple":
      return { store: "apple", jws: evidence.apple?.jws ?? "" };
    case "google":
      return {
        store: "google",
        purchaseToken: evidence.google?.purchaseToken ?? "",
      };
    case "horizon":
      return {
        store: "horizon",
        userId: evidence.horizon?.userId ?? "",
        sku: evidence.horizon?.sku ?? "",
      };
    case "stripe":
      return {
        store: "stripe",
        checkoutSessionId: evidence.stripe?.checkoutSessionId ?? "",
      };
    case "paddle":
      return {
        store: "paddle",
        transactionId: evidence.paddle?.transactionId ?? "",
      };
    case "microsoft":
      return {
        store: "microsoft",
        productId: evidence.microsoft?.productId ?? "",
        storeProductId: evidence.microsoft?.storeProductId ?? "",
        collectionsKey: evidence.microsoft?.collectionsKey ?? "",
        purchaseKey: evidence.microsoft?.purchaseKey,
      };
    default:
      return {
        store: "amazon",
        userId: evidence.amazon?.userId ?? "",
        receiptId: evidence.amazon?.receiptId ?? "",
        sandbox: evidence.amazon?.sandbox === true,
      };
  }
}

/**
 * Admits one verification. On success returns a `run(verify)` that executes the
 * verification while holding an in-flight slot and, afterwards, records a stable
 * rejection so a replayed already-rejected receipt hits the cooldown. On
 * rejection returns the protocol code and retry hint for the caller's envelope.
 */
export function admitVerification({
  apiKey,
  requestIp,
  input,
  now = Date.now(),
}: {
  apiKey: string;
  requestIp: string | undefined;
  input: unknown;
  now?: number;
}): Admission {
  const apiKeyHash = hashApiKey(apiKey);
  const ipHash = hashApiKey(`ip:${requestIp ?? "unknown"}`);
  const store = (input as { store?: string } | null)?.store;
  const payload = verificationReplayPayload(input);
  const bucketKey = `${apiKeyHash}:${hashPayload(payload)}`;
  // Only Microsoft evidence names a product here; a mismatch must not block the right one.
  const failureProduct = replayFailureProduct(payload);

  const replay = tryConsumeReplay(
    REPLAY_GUARD.store,
    bucketKey,
    REPLAY_GUARD.capacity,
    REPLAY_GUARD.refillPerSecond,
    now,
    REPLAY_GUARD.maxStoreSize,
    REPLAY_GUARD.failureCooldownMs,
    failureProduct,
  );
  if (!replay.allowed) {
    return {
      admitted: false,
      code: "RATE_LIMITED",
      retryAfterSec: replay.retryAfterSec,
    };
  }

  const slot = acquireInFlightSlot({ apiKeyHash, ipHash });
  if (slot.scope !== null) {
    refundReplayToken(REPLAY_GUARD.store, bucketKey, REPLAY_GUARD.capacity);
    return { admitted: false, code: "RATE_LIMITED", retryAfterSec: 1 };
  }

  return {
    admitted: true,
    run: async (verify) => {
      try {
        const verdict = await verify();
        // Same rule as /v1: only a settled rejection arms the cooldown.
        if (isSettledRejection(store, verdict)) {
          markPayloadFailure(
            REPLAY_GUARD.store,
            bucketKey,
            REPLAY_GUARD.capacity,
            Date.now(),
            REPLAY_GUARD.maxStoreSize,
            undefined,
            failureProduct === undefined
              ? undefined
              : replayFailureScope(payload, verdict),
          );
        }
        return verdict;
      } catch (error) {
        // As on /v1, a store outage gave no verdict, so it costs no token.
        if (isStoreOutageError(handleConvexError(error))) {
          refundReplayToken(
            REPLAY_GUARD.store,
            bucketKey,
            REPLAY_GUARD.capacity,
          );
        }
        throw error;
      } finally {
        slot.release();
      }
    },
  };
}
