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
  verifyDirectStorePurchase,
  type DirectStoreVerdict,
} from "./directStoreVerdict";
import {
  DirectStorePurchaseNotFoundError,
  DirectStoreVerificationError,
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
  origin: valibot.nullish(str),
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
 * dashboard; only for exactly one item bought once. A prorated plan change
 * adds a line of quantity -1 for what it credits, which is not a purchase.
 */
function catalogProductId(
  items: valibot.InferOutput<typeof itemSchema>[] | undefined,
): string | undefined {
  const bought = items?.filter((item) => !((item.quantity ?? 0) < 0)) ?? [];
  if (bought.length !== 1 || bought[0].quantity !== 1) return undefined;
  const productId = bought[0].price?.custom_data?.productId;
  return typeof productId === "string" && productId ? productId : undefined;
}

const PAID = new Set(["paid", "completed"]);
/** Transactions that bill the plan: not a one-off charge or a payment-method update. */
const PLAN_ORIGINS = "api,web,subscription_recurring,subscription_update";

/**
 * The plan a seller keeps until the renewal while the subscription already
 * bills the next one. The buyer can edit custom_data at checkout, so the
 * markers only count for the plan the latest payment bought.
 */
function heldProductId(
  subscription: PaddleSubscription,
  payment: PaddleTransaction,
  now: number,
): string | undefined {
  const { heldProductId: held, heldUntil } = subscription.custom_data ?? {};
  const paid = catalogProductId(payment.items);
  return held === paid &&
    typeof heldUntil === "string" &&
    Date.parse(heldUntil) > now
    ? paid
    : undefined;
}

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

/**
 * The transaction and its subscription as an IAPKit verdict. `payment` is the
 * subscription's latest paid transaction, so every transaction of one
 * subscription gets the same answer; `adjustments` are that payment's.
 */
export function paddleVerdict(
  transaction: PaddleTransaction,
  adjustments: PaddleAdjustment[],
  subscription: PaddleSubscription | null,
  environment: "Sandbox" | "Production",
  now = Date.now(),
  payment = transaction,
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
    ? (heldProductId(subscription, payment, now) ??
      catalogProductId(subscription.items))
    : purchased;
  // Buyer-editable like the productId above, so only a hint the app must check against its own account.
  const account =
    accountOf(transaction.custom_data) ?? accountOf(subscription?.custom_data);
  // A one-off charge or a payment-method update bought no period of the plan, so it must not read as a new payment.
  const billsPlan =
    !subscription ||
    !transaction.origin ||
    PLAN_ORIGINS.split(",").includes(transaction.origin);
  const base = {
    environment,
    transactionId: billsPlan ? transaction.id : payment.id,
    ...(productId ? { productId } : {}),
    ...(account ? { appAccountToken: account } : {}),
    // Paddle bills an existing subscription under a `subscription_*` origin.
    ...(transaction.origin?.startsWith("subscription_")
      ? { laterPayment: true }
      : {}),
  } as const;
  if (transaction.status === "canceled")
    return { ...base, state: HarmonizedPurchaseState.CANCELED };
  if (!PAID.has(transaction.status))
    return { ...base, state: HarmonizedPurchaseState.PENDING };
  // A full refund or a standing chargeback takes the payment back; a partial refund keeps it.
  const returned = fullyRefunded(payment, adjustments);
  const refunded = returned || chargedBack(adjustments);

  if (!transaction.subscription_id)
    return {
      ...base,
      // Paddle can reverse a chargeback, never a refund.
      ...(refunded && !returned ? { recoverable: true } : {}),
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
    // A later payment, a resume or a reversal restores one that has not ended.
    ...(subscription.status === "canceled" ? {} : { recoverable: true }),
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

/** The newest transaction that paid for the subscription's plan. */
async function latestPayment(
  credentials: DirectStoreCredentials<"paddle">,
  subscriptionId: string,
): Promise<PaddleTransaction | undefined> {
  const query = new URLSearchParams({
    subscription_id: subscriptionId,
    status: [...PAID].join(","),
    origin: PLAN_ORIGINS,
    order_by: "billed_at[DESC]",
    per_page: "1",
  });
  const { data } = await paddleGet(
    credentials,
    `/transactions?${query}`,
    valibot.array(paddleTransactionSchema),
  );
  return data[0];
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

  const read = async (): Promise<DirectStoreVerdict> => {
    const { data: transaction } = await paddleGet(
      credentials,
      `/transactions/${encodeURIComponent(args.transactionId)}`,
      paddleTransactionSchema,
    );
    if (transaction.id !== args.transactionId)
      throw providerFailure("paddle", new Error("transaction id mismatch"));
    // An older transaction must not restore access a newer payment lost.
    const payment =
      (transaction.subscription_id && PAID.has(transaction.status)
        ? await latestPayment(credentials, transaction.subscription_id)
        : undefined) ?? transaction;
    // Refunds and chargebacks both; a cut-off list must not hide one.
    const adjustments = await paddleGet(
      credentials,
      `/adjustments?${new URLSearchParams({ transaction_id: payment.id })}`,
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
    return paddleVerdict(
      transaction,
      adjustments.data,
      subscription,
      credentials.environment === "production" ? "Production" : "Sandbox",
      Date.now(),
      payment,
    );
  };

  return verifyDirectStorePurchase(ctx, {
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
    read: () =>
      read().catch((error: unknown) => {
        if (error instanceof ProviderHttpError && error.code === 404)
          throw new DirectStorePurchaseNotFoundError("paddle");
        throw error;
      }),
    expectedProductId: args.expectedProductId,
    requestIp: args.requestIp,
    correlationId: args.correlationId,
    verificationStart,
    options,
  });
}
