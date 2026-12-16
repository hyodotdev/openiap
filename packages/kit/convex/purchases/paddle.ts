"use node";

import { v, type Infer } from "convex/values";
import * as valibot from "valibot";

import { action, type ActionCtx } from "../_generated/server";
import { assertCliScope } from "../cli/scope";
import { verifyRecordingIssues } from "../purchaseIssues/shared";
import {
  directStoreCredentials,
  parseProvider,
  providerFailure,
  ProviderHttpError,
  requestProviderJson,
  type DirectStoreCredentials,
} from "./directStores";
import {
  saveDirectStoreVerdict,
  type DirectStoreVerdict,
} from "./directStoreVerdict";
import {
  DirectStorePurchaseNotFoundError,
  DirectStoreVerificationError,
  ReceiptVerificationError,
} from "./errors";
import { HarmonizedPurchaseState } from "./purchaseState";
import {
  assertVerificationAdmission,
  getProjectByApiKey,
  receiptResponseValidator,
  type ReceiptResponse,
  type RecheckOptions,
} from "./shared";
import {
  assertVerificationSource,
  verificationSourceValidator,
} from "./verificationSource";

// Reads the transaction, its refunds and its subscription with the project's
// Paddle key. https://developer.paddle.com/api-reference/overview
const PADDLE_API_BASE = {
  sandbox: "https://sandbox-api.paddle.com",
  production: "https://api.paddle.com",
} as const;

const str = valibot.string();
const customData = valibot.nullish(valibot.record(str, valibot.unknown()));
const totalsSchema = valibot.nullish(valibot.object({ total: str }));
const itemSchema = valibot.object({
  price: valibot.nullish(valibot.object({ custom_data: customData })),
  quantity: valibot.optional(valibot.number()),
});
export const paddleTransactionSchema = valibot.object({
  id: str,
  status: str,
  custom_data: customData,
  subscription_id: valibot.nullish(str),
  items: valibot.optional(valibot.array(itemSchema)),
  details: valibot.nullish(valibot.object({ totals: totalsSchema })),
});
export const paddleSubscriptionSchema = valibot.object({
  id: str,
  status: str,
  custom_data: customData,
  current_billing_period: valibot.nullish(valibot.object({ ends_at: str })),
  items: valibot.optional(valibot.array(itemSchema)),
});
export const paddleAdjustmentSchema = valibot.object({
  action: str,
  type: valibot.nullish(str),
  status: str,
  created_at: valibot.nullish(str),
  totals: totalsSchema,
});
export type PaddleTransaction = valibot.InferOutput<
  typeof paddleTransactionSchema
>;
export type PaddleSubscription = valibot.InferOutput<
  typeof paddleSubscriptionSchema
>;
export type PaddleAdjustment = valibot.InferOutput<
  typeof paddleAdjustmentSchema
>;

/**
 * The product from the catalog price's custom_data, set in the Paddle
 * dashboard; only for exactly one item bought once.
 */
function catalogProductId(
  items: valibot.InferOutput<typeof itemSchema>[] | undefined,
): string | undefined {
  if (items?.length !== 1 || items[0].quantity !== 1) return undefined;
  const productId = items[0].price?.custom_data?.productId;
  return typeof productId === "string" && productId ? productId : undefined;
}

const PAID = new Set(["paid", "completed"]);

/** A refund of the whole amount made in Paddle's dashboard is typed `partial`, so the approved refunds are summed too. */
function fullyRefunded(
  transaction: PaddleTransaction,
  adjustments: PaddleAdjustment[],
): boolean {
  const refunds = adjustments.filter(
    (adjustment) =>
      adjustment.action === "refund" && adjustment.status === "approved",
  );
  if (refunds.some((refund) => refund.type === "full")) return true;
  const paid = Number(transaction.details?.totals?.total ?? 0);
  const returned = refunds.reduce(
    (sum, refund) => sum + Number(refund.totals?.total ?? 0),
    0,
  );
  return paid > 0 && returned >= paid;
}

/** Paddle returns the buyer's money on a warning as on a chargeback. */
const CHARGEBACKS = new Set(["chargeback", "chargeback_warning"]);
const CHARGEBACK_REVERSALS = new Set([
  "chargeback_reverse",
  "chargeback_warning_reverse",
]);

/** Whether the payment's latest approved chargeback or warning stands, not reversed after it. */
function chargedBack(adjustments: PaddleAdjustment[]): boolean {
  let latest: PaddleAdjustment | undefined;
  for (const adjustment of adjustments) {
    const reversal = CHARGEBACK_REVERSALS.has(adjustment.action);
    if (
      adjustment.status !== "approved" ||
      (!reversal && !CHARGEBACKS.has(adjustment.action))
    )
      continue;
    const at = Date.parse(adjustment.created_at ?? "");
    const latestAt = Date.parse(latest?.created_at ?? "");
    // Without timestamps, a reversal wins a tie; Paddle always sends created_at.
    if (!latest || at > latestAt || (!(at < latestAt) && reversal))
      latest = adjustment;
  }
  return latest !== undefined && CHARGEBACKS.has(latest.action);
}

const accountOf = (data: Record<string, unknown> | null | undefined) =>
  typeof data?.accountId === "string" && data.accountId
    ? data.accountId
    : undefined;

/** The transaction, its adjustments and its subscription as an IAPKit verdict. */
export function paddleVerdict(
  transaction: PaddleTransaction,
  adjustments: PaddleAdjustment[],
  subscription: PaddleSubscription | null,
  environment: "Sandbox" | "Production",
  now = Date.now(),
): DirectStoreVerdict {
  const purchased = catalogProductId(transaction.items);
  // The buyer can edit the transaction's custom_data in Paddle.js, so it only
  // ever counts against the product: one that disagrees is a forgery.
  const claimed = transaction.custom_data?.productId;
  if (claimed != null && claimed !== purchased)
    return {
      environment,
      transactionId: transaction.id,
      state: HarmonizedPurchaseState.INAUTHENTIC,
    };
  // A plan change moves the subscription to another price, not the transaction.
  const productId = subscription
    ? catalogProductId(subscription.items)
    : purchased;
  // Buyer-editable like the productId above, so only a hint the app must check against its own account.
  const account =
    accountOf(transaction.custom_data) ?? accountOf(subscription?.custom_data);
  const base = {
    environment,
    transactionId: transaction.id,
    ...(productId ? { productId } : {}),
    ...(account ? { appAccountToken: account } : {}),
  } as const;
  if (transaction.status === "canceled")
    return { ...base, state: HarmonizedPurchaseState.CANCELED };
  if (!PAID.has(transaction.status))
    return { ...base, state: HarmonizedPurchaseState.PENDING };
  // A full refund or a standing chargeback takes the payment back; a partial refund keeps it.
  const refunded =
    fullyRefunded(transaction, adjustments) || chargedBack(adjustments);

  if (!transaction.subscription_id)
    return {
      ...base,
      state: refunded
        ? HarmonizedPurchaseState.CANCELED
        : HarmonizedPurchaseState.ENTITLED,
    };
  if (!subscription) return { ...base, state: HarmonizedPurchaseState.UNKNOWN };

  const endsAt = subscription.current_billing_period
    ? Date.parse(subscription.current_billing_period.ends_at)
    : Number.NaN;
  const ids = {
    originalTransactionId: subscription.id,
    ...(Number.isFinite(endsAt) ? { expiresAt: endsAt } : {}),
  };
  if (refunded)
    return { ...base, ...ids, state: HarmonizedPurchaseState.CANCELED };
  if (
    (subscription.status === "active" || subscription.status === "trialing") &&
    (!Number.isFinite(endsAt) || endsAt > now)
  )
    return { ...base, ...ids, state: HarmonizedPurchaseState.ENTITLED };
  if (subscription.status === "past_due")
    return { ...base, ...ids, state: HarmonizedPurchaseState.PENDING };
  return { ...base, ...ids, state: HarmonizedPurchaseState.EXPIRED };
}

const paddleVerificationArgs = v.object({
  apiKey: v.string(),
  transactionId: v.string(),
  expectedProductId: v.optional(v.string()),
  requestIp: v.optional(v.string()),
  correlationId: v.optional(v.string()),
});

export const verifyPaddleReceiptInternalV1 = action({
  args: {
    ...paddleVerificationArgs.fields,
    sourceAuth: verificationSourceValidator,
  },
  returns: receiptResponseValidator,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { sourceAuth, ...request } = args;
    assertVerificationSource("paddle", request, sourceAuth);
    return verifyRecordingIssues(
      ctx,
      {
        apiKey: request.apiKey,
        evidence: { store: "paddle", transactionId: request.transactionId },
        expectedProductId: request.expectedProductId,
        correlationId: request.correlationId,
      },
      () => verifyPaddleReceipt(ctx, request),
    );
  },
});

async function paddleGet<T extends valibot.GenericSchema>(
  credentials: DirectStoreCredentials<"paddle">,
  path: string,
  schema: T,
): Promise<{ data: valibot.InferOutput<T>; hasMore: boolean }> {
  const body = await requestProviderJson(
    `${credentials.apiBase ?? PADDLE_API_BASE[credentials.environment]}${path}`,
    {
      headers: {
        Authorization: `Bearer ${credentials.apiKey}`,
        "Paddle-Version": "1",
      },
    },
  );
  const parsed = parseProvider(
    "paddle",
    valibot.object({
      data: schema,
      meta: valibot.nullish(
        valibot.object({
          pagination: valibot.nullish(
            valibot.object({ has_more: valibot.optional(valibot.boolean()) }),
          ),
        }),
      ),
    }),
    body,
  );
  return {
    data: parsed.data,
    hasMore: parsed.meta?.pagination?.has_more === true,
  };
}

export async function verifyPaddleReceipt(
  ctx: ActionCtx,
  args: Infer<typeof paddleVerificationArgs>,
  options: RecheckOptions = {},
): Promise<ReceiptResponse> {
  const verificationStart = Date.now();
  const project = await getProjectByApiKey(ctx, args.apiKey);
  const credentials = directStoreCredentials(project._id, "paddle");
  if (!options.recheck) await assertVerificationAdmission(ctx, project._id);

  let verdict: DirectStoreVerdict;
  try {
    const { data: transaction } = await paddleGet(
      credentials,
      `/transactions/${encodeURIComponent(args.transactionId)}`,
      paddleTransactionSchema,
    );
    if (transaction.id !== args.transactionId)
      throw providerFailure("paddle", new Error("transaction id mismatch"));
    // Refunds and chargebacks both; a cut-off list must not hide one.
    const adjustments = await paddleGet(
      credentials,
      `/adjustments?${new URLSearchParams({ transaction_id: transaction.id })}`,
      valibot.array(paddleAdjustmentSchema),
    );
    if (adjustments.hasMore)
      throw new DirectStoreVerificationError(
        "paddle",
        "the transaction has more adjustments than IAPKit reads",
      );
    const subscription = transaction.subscription_id
      ? (
          await paddleGet(
            credentials,
            `/subscriptions/${encodeURIComponent(transaction.subscription_id)}`,
            paddleSubscriptionSchema,
          )
        ).data
      : null;
    verdict = paddleVerdict(
      transaction,
      adjustments.data,
      subscription,
      credentials.environment === "production" ? "Production" : "Sandbox",
    );
  } catch (error) {
    if (error instanceof ProviderHttpError && error.code === 404)
      throw new DirectStorePurchaseNotFoundError("paddle");
    if (error instanceof ReceiptVerificationError) throw error;
    throw providerFailure("paddle", error);
  }

  return saveDirectStoreVerdict(ctx, {
    projectId: project._id,
    applicationId: "paddle",
    requestData: {
      store: "paddle",
      transactionId: args.transactionId,
      ...(args.expectedProductId
        ? { expectedProductId: args.expectedProductId }
        : {}),
    },
    fallbackRemoteId: args.transactionId,
    verdict,
    expectedProductId: args.expectedProductId,
    requestIp: args.requestIp,
    correlationId: args.correlationId,
    verificationStart,
    options,
  });
}
