"use node";

import type { Infer } from "convex/values";

import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { ActionCtx } from "../_generated/server";
import type { purchaseRequestDataValidator } from "../schema";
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
  expiresAt?: number;
  /** The app's account id the store holds for this purchase; never saved, only answered. */
  appAccountToken?: string;
  /** The store can undo a rejection of the same evidence, so one is never final. */
  recoverable?: boolean;
}

type DirectStoreRequestData = Extract<
  Infer<typeof purchaseRequestDataValidator>,
  { store: "stripe" | "paddle" | "microsoft" }
>;

/** Saves a hosted-checkout or Microsoft Store verdict and answers with it. */
export async function saveDirectStoreVerdict(
  ctx: ActionCtx,
  input: {
    projectId: Id<"projects">;
    applicationId: string;
    requestData: DirectStoreRequestData;
    /** The row id when the verdict names no subscription. */
    fallbackRemoteId?: string;
    verdict: DirectStoreVerdict;
    expectedProductId?: string;
    requestIp?: string;
    correlationId?: string;
    verificationStart: number;
    options: RecheckOptions;
  },
): Promise<ReceiptResponse> {
  const { verdict } = input;
  await ctx.runMutation(internal.purchases.internal.saveReceiptInternal, {
    projectId: input.projectId,
    store: input.requestData.store,
    applicationId: input.applicationId,
    remoteId:
      verdict.originalTransactionId ??
      input.fallbackRemoteId ??
      verdict.transactionId,
    earlyRemoteId: input.fallbackRemoteId,
    verificationStartedAt: input.verificationStart,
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
    verificationDurationMs: Date.now() - input.verificationStart,
    persistIfChanged: input.options.recheck,
    correlationId: input.correlationId,
  });
  // Another product than the caller expected, or none the store names, is not
  // this purchase; the saved verdict stays the store's own.
  const mismatch =
    input.expectedProductId !== undefined &&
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
