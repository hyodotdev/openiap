"use node";

import type { Infer } from "convex/values";

import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { ActionCtx } from "../_generated/server";
import type { purchaseRequestDataValidator } from "../schema";
import { providerFailure } from "./directStores";
import {
  DirectStoreVerificationError,
  ReceiptVerificationError,
  STORE_OUTAGE_RETRY_AFTER_SEC,
  type DirectStore,
} from "./errors";
import { HarmonizedPurchaseState } from "./purchaseState";
import {
  isValidState,
  type ReceiptResponse,
  type RecheckOptions,
} from "./shared";

export interface DirectStoreVerdict {
  state: HarmonizedPurchaseState;
  productId?: string;
  environment: "Sandbox" | "Production";
  /** The payment: a PaymentIntent, a Paddle transaction or a Store item. */
  transactionId?: string;
  /** What a subscription is saved under across renewals. */
  originalTransactionId?: string;
  /** A renewal or plan change, not the payment that started the subscription. */
  laterPayment?: boolean;
  expiresAt?: number;
  /** The app's account id the store holds for this purchase; never saved, only answered. */
  appAccountToken?: string;
  /** The store can undo a rejection of the same evidence, so one is never final. */
  recoverable?: boolean;
  /** The store lists this purchase by the id it was asked for and names no product, so there is none to compare. */
  matchedById?: boolean;
}

/** Reads of one purchase that overlap and disagree are repeated until one stands alone. */
const MAX_READS = 4;

export type DirectStoreRecheckOptions = RecheckOptions & {
  /** Told the row the verdict was saved to, which a merge may have changed. */
  onSaved?: (purchaseId: Id<"purchases">) => void;
};

type DirectStoreRequestData = Extract<
  Infer<typeof purchaseRequestDataValidator>,
  { store: DirectStore }
>;

interface DirectStoreVerification {
  projectId: Id<"projects">;
  applicationId: string;
  requestData: DirectStoreRequestData;
  /** The row id when the verdict names no subscription. */
  fallbackRemoteId?: string;
  read: () => Promise<DirectStoreVerdict>;
  expectedProductId?: string;
  requestIp?: string;
  correlationId?: string;
  verificationStart: number;
  options: DirectStoreRecheckOptions;
}

/** Reads the purchase, saves the verdict and answers with it; reads again when an overlapping read saved another answer. */
export async function verifyDirectStorePurchase(
  ctx: ActionCtx,
  input: DirectStoreVerification,
): Promise<ReceiptResponse> {
  for (let reads = 1; reads <= MAX_READS; reads += 1) {
    const startedAt = Date.now();
    const verdict = await input.read().catch((error: unknown) => {
      if (error instanceof ReceiptVerificationError) throw error;
      throw providerFailure(input.requestData.store, error);
    });
    const saved = await saveVerdict(ctx, input, verdict, startedAt);
    if (saved !== null) {
      input.options.onSaved?.(saved);
      return answerOf(input, verdict);
    }
  }
  throw new DirectStoreVerificationError(
    input.requestData.store,
    "the purchase kept changing while it was read",
    STORE_OUTAGE_RETRY_AFTER_SEC,
  );
}

/** The saved row, or null when the store must be read again. */
async function saveVerdict(
  ctx: ActionCtx,
  input: DirectStoreVerification,
  verdict: DirectStoreVerdict,
  startedAt: number,
): Promise<Id<"purchases"> | null> {
  const endedAt = Date.now();
  return await ctx.runMutation(
    internal.purchases.internal.saveReceiptInternal,
    {
      projectId: input.projectId,
      store: input.requestData.store,
      applicationId: input.applicationId,
      remoteId:
        verdict.originalTransactionId ??
        input.fallbackRemoteId ??
        verdict.transactionId,
      earlyRemoteId: input.fallbackRemoteId,
      laterPayment: verdict.laterPayment,
      providerRead: { startedAt, endedAt },
      requestData: input.requestData,
      remoteResponse: JSON.stringify({
        productId: verdict.productId,
        environment: verdict.environment,
        state: verdict.state,
        transactionId: verdict.transactionId,
        originalTransactionId: verdict.originalTransactionId,
        expiresAt: verdict.expiresAt,
      }),
      state: verdict.state,
      isValid: isValidState(verdict.state),
      environment: verdict.environment,
      requestIp: input.requestIp,
      verificationDurationMs: endedAt - input.verificationStart,
      persistIfChanged: input.options.recheck,
      correlationId: input.correlationId,
    },
  );
}

function answerOf(
  input: DirectStoreVerification,
  verdict: DirectStoreVerdict,
): ReceiptResponse {
  // Only the answer rejects an unexpected product; the saved verdict stays the store's own.
  const mismatch =
    input.expectedProductId !== undefined &&
    !verdict.matchedById &&
    verdict.productId !== input.expectedProductId;
  const state = mismatch ? HarmonizedPurchaseState.INAUTHENTIC : verdict.state;
  const isValid = isValidState(state);
  return {
    isValid,
    state,
    ...(!isValid && !mismatch && verdict.recoverable
      ? { stableRejection: false }
      : {}),
    ...(verdict.productId ? { productId: verdict.productId } : {}),
    environment: verdict.environment,
    transactionDetails: {
      ...(verdict.transactionId
        ? { transactionId: verdict.transactionId }
        : {}),
      ...(verdict.originalTransactionId
        ? { originalTransactionId: verdict.originalTransactionId }
        : {}),
      ...(verdict.expiresAt !== undefined
        ? { expiresAt: verdict.expiresAt }
        : {}),
      ...(verdict.appAccountToken
        ? { appAccountToken: verdict.appAccountToken }
        : {}),
    },
  };
}
