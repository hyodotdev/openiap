"use node";
import { assertCliScope } from "../cli/scope";

import { verifyGooglePlayReceiptInternalV1 } from "./android";
import {
  verifyAmazonReceiptInternalV1,
  verifyAmazonReceipt as verifyAmazon,
} from "./amazon";
import { verifyAppStoreReceiptInternalV1 } from "./ios";
import { DirectStorePurchaseNotFoundError } from "./errors";
import { verifyHorizonReceipt } from "./horizon";
import { verifyPaddleReceipt } from "./paddle";
import { verifyStripeReceipt } from "./stripe";
import { action, type ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { v } from "convex/values";
import {
  assertEntitlementRecheckAdmission,
  getProjectByApiKey,
} from "./shared";

/**
 * Rechecks a Stripe or Paddle purchase. False when the project's account has no
 * such checkout, as after a move from test to live keys: that is the store's
 * answer, so the purchase grants nothing instead of failing every later read.
 */
async function hostedCheckoutExists(
  ctx: ActionCtx,
  apiKey: string,
  evidence:
    | { store: "stripe"; checkoutSessionId: string }
    | { store: "paddle"; transactionId: string },
): Promise<boolean> {
  try {
    if (evidence.store === "stripe")
      await verifyStripeReceipt(
        ctx,
        { apiKey, checkoutSessionId: evidence.checkoutSessionId },
        { recheck: true },
      );
    else
      await verifyPaddleReceipt(
        ctx,
        { apiKey, transactionId: evidence.transactionId },
        { recheck: true },
      );
    return true;
  } catch (error) {
    if (error instanceof DirectStorePurchaseNotFoundError) return false;
    throw error;
  }
}

export const readBoundPurchaseEntitlements = action({
  args: { apiKey: v.string(), userId: v.string() },
  returns: v.object({ productIds: v.array(v.string()) }),
  handler: async (ctx, args): Promise<{ productIds: string[] }> => {
    await assertCliScope(ctx, "write");
    const project = await getProjectByApiKey(ctx, args.apiKey, "admin");
    const queryArgs = { projectId: project._id, userId: args.userId };
    // Amazon, Horizon, Stripe and Paddle rows only: Apple and Google one-time
    // links are for attribution, and IAPKit cannot recheck them.
    const purchases = (
      await ctx.runQuery(
        internal.purchases.internal.boundPurchasesForUser,
        queryArgs,
      )
    ).flatMap(({ _id, requestData: evidence }) =>
      evidence.store === "amazon" ||
      evidence.store === "horizon" ||
      evidence.store === "stripe" ||
      evidence.store === "paddle"
        ? [{ _id, evidence }]
        : [],
    );
    // One store call per bound purchase, paid up front from the recheck bucket.
    if (purchases.length > 0)
      await assertEntitlementRecheckAdmission(
        ctx,
        project._id,
        purchases.length,
      );
    // A store this pass cannot reach fails the read, including when the project
    // has since disabled it: the rows it granted are still bound and still
    // valid, so omitting them would be the partial answer SPEC "Fail-close"
    // forbids. Re-enabling the store is the way back: this throw happens before
    // anything can mark those rows invalid, so nothing else releases them.
    const rechecked = new Set<Id<"purchases">>();
    for (const { _id, evidence } of purchases) {
      if (evidence.store === "amazon") {
        await verifyAmazon(
          ctx,
          {
            apiKey: args.apiKey,
            userId: evidence.userId,
            receiptId: evidence.receiptId,
            sandbox: evidence.sandbox,
          },
          { recheck: true },
        );
      } else if (evidence.store === "horizon") {
        await verifyHorizonReceipt(
          ctx,
          { apiKey: args.apiKey, userId: evidence.userId, sku: evidence.sku },
          { recheck: true },
        );
      } else if (!(await hostedCheckoutExists(ctx, args.apiKey, evidence))) {
        continue;
      }
      rechecked.add(_id);
    }
    // Re-read ownership after the network calls so erasure cannot return stale
    // access, then keep only rows this pass actually reconfirmed. A purchase
    // bound mid-read is absent rather than an error the operation never
    // declares.
    const current = await ctx.runQuery(
      internal.purchases.internal.boundPurchasesForUser,
      queryArgs,
    );
    return {
      productIds: [
        ...new Set(
          current.flatMap((purchase) =>
            rechecked.has(purchase._id) &&
            purchase.isValid &&
            purchase.productId
              ? [purchase.productId]
              : [],
          ),
        ),
      ],
    };
  },
});

export const verifyGooglePlayReceipt = verifyGooglePlayReceiptInternalV1;
export const verifyAppStoreReceipt = verifyAppStoreReceiptInternalV1;
export const verifyAmazonReceipt = verifyAmazonReceiptInternalV1;
