"use node";

import { v, type Infer } from "convex/values";
import * as valibot from "valibot";

import { action, type ActionCtx } from "../_generated/server";
import { assertCliScope } from "../cli/scope";
import { verifyRecordingIssues } from "../purchaseIssues/shared";
import {
  directStoreCredentials,
  parseProvider,
  periodPayment,
  ProviderHttpError,
  requestProviderJson,
  type DirectStoreCredentials,
} from "./directStores";
import {
  verifyDirectStorePurchase,
  type DirectStoreRecheckOptions,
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
} from "./shared";
import {
  assertVerificationSource,
  verificationSourceValidator,
} from "./verificationSource";

// https://developer.paddle.com/api-reference/overview
const PADDLE_API_BASE = {
  sandbox: "https://sandbox-api.paddle.com",
  production: "https://api.paddle.com",
} as const;
const MAX_ADJUSTMENT_PAGES = 10;

const str = valibot.string();
const customData = valibot.nullish(valibot.record(str, valibot.unknown()));
const totalsSchema = valibot.nullish(valibot.object({ total: str }));
const itemSchema = valibot.object({
  price: valibot.nullish(
    valibot.object({
      custom_data: customData,
      // Null for a one-time price.
      billing_cycle: valibot.nullish(valibot.object({ interval: str })),
    }),
  ),
  quantity: valibot.optional(valibot.number()),
});
type PaddleItem = valibot.InferOutput<typeof itemSchema>;
const transactionSchema = valibot.object({
  id: str,
  status: str,
  custom_data: customData,
  subscription_id: valibot.nullish(str),
  origin: valibot.nullish(str),
  items: valibot.optional(valibot.array(itemSchema)),
  details: valibot.nullish(valibot.object({ totals: totalsSchema })),
});
const subscriptionSchema = valibot.object({
  id: str,
  status: str,
  custom_data: customData,
  current_billing_period: valibot.nullish(valibot.object({ ends_at: str })),
  items: valibot.optional(valibot.array(itemSchema)),
});
const adjustmentSchema = valibot.object({
  action: str,
  type: valibot.nullish(str),
  status: str,
  created_at: valibot.nullish(str),
  totals: totalsSchema,
});
export type PaddleTransaction = valibot.InferOutput<typeof transactionSchema>;
export type PaddleSubscription = valibot.InferOutput<typeof subscriptionSchema>;
export type PaddleAdjustment = valibot.InferOutput<typeof adjustmentSchema>;

/** The catalog price's product, which only the seller sets; for exactly one item bought once. */
function catalogProductId(items: PaddleItem[] = []): string | undefined {
  // A prorated plan change credits the earlier plan in a line of quantity -1.
  const bought = items.filter((item) => (item.quantity ?? 0) >= 0);
  if (bought.length !== 1 || bought[0].quantity !== 1) return undefined;
  const productId = bought[0].price?.custom_data?.productId;
  return typeof productId === "string" && productId ? productId : undefined;
}

const PAID = ["paid", "completed"];
/** Transactions that bill the plan: not a one-off charge or a payment-method update. */
const PLAN_ORIGINS = [
  "api",
  "web",
  "subscription_recurring",
  "subscription_update",
];

/** The plan kept until the renewal; a buyer can write these markers, so they count only for the plan last billed. */
function heldProductId(
  subscription: PaddleSubscription,
  latestBill: PaddleTransaction,
  now: number,
): string | undefined {
  const { heldProductId: held, heldUntil } = subscription.custom_data ?? {};
  const billed = catalogProductId(latestBill.items);
  return held === billed &&
    typeof heldUntil === "string" &&
    Date.parse(heldUntil) > now
    ? billed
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

/** Whether the newest approved chargeback or warning came after every approved reversal. */
function chargedBack(adjustments: PaddleAdjustment[]): boolean {
  const newest = (actions: Set<string>) =>
    Math.max(
      ...adjustments
        .filter(
          (adjustment) =>
            adjustment.status === "approved" && actions.has(adjustment.action),
        )
        .map((adjustment) => Date.parse(adjustment.created_at ?? "") || 0),
    );
  return newest(CHARGEBACKS) > newest(CHARGEBACK_REVERSALS);
}

const accountOf = (data: Record<string, unknown> | null | undefined) =>
  typeof data?.accountId === "string" && data.accountId
    ? data.accountId
    : undefined;

/** `latestBill` is the subscription's newest and `payment` paid its current period, so all its transactions get one answer; `adjustments` are that payment's. */
export function paddleVerdict(
  transaction: PaddleTransaction,
  adjustments: PaddleAdjustment[],
  subscription: PaddleSubscription | null,
  environment: "Sandbox" | "Production",
  now = Date.now(),
  latestBill = transaction,
  payment = latestBill,
): DirectStoreVerdict {
  // Paddle bills an existing subscription under a `subscription_*` origin, which a buyer cannot set.
  const laterPayment = transaction.origin?.startsWith("subscription_") ?? false;
  const purchased = catalogProductId(transaction.items);
  // A buyer can edit custom_data at checkout, so another product there is a forgery; later payments only copy it.
  const claimed = transaction.custom_data?.productId;
  if (!laterPayment && claimed != null && claimed !== purchased)
    return {
      environment,
      transactionId: transaction.id,
      state: HarmonizedPurchaseState.INAUTHENTIC,
    };
  // A plan change moves the subscription to another price, not the transaction.
  const productId = subscription
    ? (heldProductId(subscription, latestBill, now) ??
      catalogProductId(subscription.items))
    : purchased;
  // Buyer-editable like the productId above, so only a hint the app must check against its own account.
  const account =
    accountOf(transaction.custom_data) ?? accountOf(subscription?.custom_data);
  // A one-off charge or a payment-method update bought no period of the plan, so it must not read as a new payment.
  const billsPlan =
    !subscription ||
    !transaction.origin ||
    PLAN_ORIGINS.includes(transaction.origin);
  const base = {
    environment,
    transactionId: billsPlan ? transaction.id : latestBill.id,
    ...(productId ? { productId } : {}),
    ...(account ? { appAccountToken: account } : {}),
    ...(laterPayment ? { laterPayment } : {}),
  };
  if (transaction.status === "canceled")
    return { ...base, state: HarmonizedPurchaseState.CANCELED };
  if (!PAID.includes(transaction.status))
    return { ...base, state: HarmonizedPurchaseState.PENDING };
  // A full refund or a standing chargeback takes the payment back; a partial refund keeps it.
  const returned = fullyRefunded(payment, adjustments);
  const refunded = returned || chargedBack(adjustments);

  if (!transaction.subscription_id) {
    if (refunded)
      return {
        ...base,
        // Paddle can reverse a chargeback, never a refund.
        ...(returned ? {} : { recoverable: true }),
        state: HarmonizedPurchaseState.CANCELED,
      };
    // Paddle creates the subscription after the payment; until then the plan has no end date to answer.
    const awaitsSubscription = transaction.items?.some(
      (item) => item.price?.billing_cycle,
    );
    return {
      ...base,
      state: awaitsSubscription
        ? HarmonizedPurchaseState.PENDING
        : HarmonizedPurchaseState.ENTITLED,
    };
  }
  if (!subscription) return { ...base, state: HarmonizedPurchaseState.UNKNOWN };

  const endsAt = subscription.current_billing_period
    ? Date.parse(subscription.current_billing_period.ends_at)
    : Number.NaN;
  return {
    ...base,
    originalTransactionId: subscription.id,
    ...(Number.isFinite(endsAt) ? { expiresAt: endsAt } : {}),
    // A later payment, a resume or a reversal restores one that has not ended.
    ...(subscription.status === "canceled" ? {} : { recoverable: true }),
    state: refunded
      ? HarmonizedPurchaseState.CANCELED
      : subscriptionState(subscription.status, endsAt, now),
  };
}

function subscriptionState(
  status: string,
  endsAt: number,
  now: number,
): HarmonizedPurchaseState {
  if (status === "past_due") return HarmonizedPurchaseState.PENDING;
  if (status !== "active" && status !== "trialing")
    return HarmonizedPurchaseState.EXPIRED;
  return Number.isFinite(endsAt) && endsAt <= now
    ? HarmonizedPurchaseState.EXPIRED
    : HarmonizedPurchaseState.ENTITLED;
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
): Promise<{
  data: valibot.InferOutput<T>;
  hasMore: boolean;
  next?: string | null;
}> {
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
            valibot.object({
              has_more: valibot.optional(valibot.boolean()),
              next: valibot.nullish(str),
            }),
          ),
        }),
      ),
    }),
    body,
  );
  return {
    data: parsed.data,
    hasMore: parsed.meta?.pagination?.has_more === true,
    next: parsed.meta?.pagination?.next,
  };
}

async function requestedTransaction(
  credentials: DirectStoreCredentials<"paddle">,
  id: string,
): Promise<PaddleTransaction> {
  const { data } = await paddleGet(
    credentials,
    `/transactions/${encodeURIComponent(id)}`,
    transactionSchema,
  );
  if (data.id !== id)
    throw new DirectStoreVerificationError(
      "paddle",
      "the response named another transaction than the one requested",
    );
  return data;
}

async function paddleSubscription(
  credentials: DirectStoreCredentials<"paddle">,
  id: string,
): Promise<PaddleSubscription> {
  const { data } = await paddleGet(
    credentials,
    `/subscriptions/${encodeURIComponent(id)}`,
    subscriptionSchema,
  );
  return data;
}

/** Every adjustment of the payment: refunds and chargebacks both, so a cut-off list must not hide one. */
async function paymentAdjustments(
  credentials: DirectStoreCredentials<"paddle">,
  transactionId: string,
): Promise<PaddleAdjustment[]> {
  const adjustments: PaddleAdjustment[] = [];
  let query = `?${new URLSearchParams({ transaction_id: transactionId })}`;
  for (let page = 0; page < MAX_ADJUSTMENT_PAGES; page++) {
    const { data, hasMore, next } = await paddleGet(
      credentials,
      `/adjustments${query}`,
      valibot.array(adjustmentSchema),
    );
    adjustments.push(...data);
    if (!hasMore) return adjustments;
    // Only the cursor is taken from Paddle's next link, so the key goes to no other host.
    query = nextPageQuery(next);
    if (!query) break;
  }
  throw new DirectStoreVerificationError(
    "paddle",
    "the transaction has more adjustments than IAPKit reads",
  );
}

function nextPageQuery(next: string | null | undefined): string {
  try {
    return next ? new URL(next).search : "";
  } catch {
    return "";
  }
}

/** The newest transactions that billed the subscription's plan, newest first. */
async function planBills(
  credentials: DirectStoreCredentials<"paddle">,
  subscriptionId: string,
): Promise<PaddleTransaction[]> {
  const query = new URLSearchParams({
    subscription_id: subscriptionId,
    status: PAID.join(","),
    origin: PLAN_ORIGINS.join(","),
    order_by: "billed_at[DESC]",
    per_page: "30",
  });
  const { data } = await paddleGet(
    credentials,
    `/transactions?${query}`,
    valibot.array(transactionSchema),
  );
  return data;
}

export async function verifyPaddleReceipt(
  ctx: ActionCtx,
  args: Infer<typeof paddleVerificationArgs>,
  options: DirectStoreRecheckOptions = {},
): Promise<ReceiptResponse> {
  const verificationStart = Date.now();
  const project = await getProjectByApiKey(ctx, args.apiKey);
  const credentials = directStoreCredentials(project._id, "paddle");
  if (!options.recheck) await assertVerificationAdmission(ctx, project._id);

  const read = async (): Promise<DirectStoreVerdict> => {
    const transaction = await requestedTransaction(
      credentials,
      args.transactionId,
    );
    const subscriptionId = transaction.subscription_id;
    // An older transaction must not restore access a newer payment lost.
    const bills =
      subscriptionId && PAID.includes(transaction.status)
        ? await planBills(credentials, subscriptionId)
        : [];
    const latestBill = bills[0] ?? transaction;
    const payment =
      periodPayment(
        bills,
        ({ details }) => Number(details?.totals?.total) > 0,
        ({ origin }) => origin !== "subscription_update",
      ) ?? latestBill;
    const adjustments = await paymentAdjustments(credentials, payment.id);
    const subscription = subscriptionId
      ? await paddleSubscription(credentials, subscriptionId)
      : null;
    return paddleVerdict(
      transaction,
      adjustments,
      subscription,
      credentials.environment === "production" ? "Production" : "Sandbox",
      Date.now(),
      latestBill,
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
