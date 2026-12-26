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

// Read with the project's key, so a forged session id finds nothing; the version matches externalCheckouts.
const STRIPE_API_BASE = "https://api.stripe.com";
const STRIPE_VERSION = "2024-10-28.acacia";
const MAX_DISPUTE_PAGES = 10;

const str = valibot.string();
const metadata = valibot.nullish(valibot.record(str, str));
const chargeSchema = valibot.object({
  id: str,
  refunded: valibot.boolean(),
  disputed: valibot.optional(valibot.boolean()),
});
const disputeSchema = valibot.object({ id: str, status: str });
export type StripeDispute = valibot.InferOutput<typeof disputeSchema>;
export type StripeCharge = valibot.InferOutput<typeof chargeSchema>;
const disputeListSchema = valibot.object({
  data: valibot.array(disputeSchema),
  has_more: valibot.optional(valibot.boolean()),
});
const invoiceListSchema = valibot.object({
  data: valibot.array(
    valibot.object({
      billing_reason: valibot.nullish(str),
      charge: valibot.nullish(chargeSchema),
    }),
  ),
});
const intentSchema = valibot.object({
  id: str,
  status: str,
  latest_charge: valibot.nullish(valibot.union([str, chargeSchema])),
});
const subscriptionSchema = valibot.object({
  id: str,
  status: str,
  current_period_end: valibot.nullish(valibot.number()),
  metadata,
});
type StripeSubscription = valibot.InferOutput<typeof subscriptionSchema>;
const sessionSchema = valibot.object({
  id: str,
  livemode: valibot.boolean(),
  mode: str,
  status: valibot.nullable(str),
  payment_status: str,
  amount_total: valibot.nullish(valibot.number()),
  client_reference_id: valibot.nullish(str),
  metadata,
  payment_intent: valibot.nullish(valibot.union([str, intentSchema])),
  subscription: valibot.nullish(valibot.union([str, subscriptionSchema])),
});
export type StripeSession = valibot.InferOutput<typeof sessionSchema>;

/** Invoices that start a period; a plan change in between has `subscription_update`. */
const PERIOD_INVOICES = new Set(["subscription_create", "subscription_cycle"]);
const ACTIVE_SUBSCRIPTION = new Set(["active", "trialing"]);
const RETRYING_SUBSCRIPTION = new Set(["past_due", "incomplete"]);
const ENDED_SUBSCRIPTION = new Set(["canceled", "incomplete_expired"]);

/** The one-time payment's charge, when the session expanded it. */
function sessionCharge(session: StripeSession): StripeCharge | null {
  const intent =
    typeof session.payment_intent === "object" ? session.payment_intent : null;
  return typeof intent?.latest_charge === "object"
    ? intent.latest_charge
    : null;
}

type VerdictBase = Pick<
  DirectStoreVerdict,
  "environment" | "productId" | "appAccountToken"
>;

/** `charge` paid the session or its subscription's current period; `disputes` are that charge's. */
export function stripeVerdict(
  session: StripeSession,
  disputes: StripeDispute[] = [],
  now = Date.now(),
  charge = sessionCharge(session),
): DirectStoreVerdict {
  const subscription =
    typeof session.subscription === "object" ? session.subscription : null;
  // A plan change rewrites the subscription's productId, not the session's.
  const productId =
    subscription?.metadata?.productId ?? session.metadata?.productId;
  // Metadata wins: a Payment Link takes client_reference_id from its URL.
  const account =
    session.metadata?.accountId || session.client_reference_id || undefined;
  const base: VerdictBase = {
    environment: session.livemode ? "Production" : "Sandbox",
    ...(productId ? { productId } : {}),
    ...(account ? { appAccountToken: account } : {}),
  };

  if (session.mode !== "payment" && session.mode !== "subscription")
    return { ...base, state: HarmonizedPurchaseState.INAUTHENTIC };
  if (session.status === "expired")
    return { ...base, state: HarmonizedPurchaseState.CANCELED };
  if (session.status !== "complete" || session.payment_status === "unpaid")
    return { ...base, state: HarmonizedPurchaseState.PENDING };

  // A partial refund or an open dispute keeps the purchase.
  const reversed =
    charge?.refunded === true ||
    disputes.some((dispute) => dispute.status === "lost");
  return session.mode === "subscription"
    ? subscriptionVerdict(base, session.id, subscription, reversed, now)
    : paymentVerdict(base, session, charge, reversed);
}

function subscriptionVerdict(
  base: VerdictBase,
  sessionId: string,
  subscription: StripeSubscription | null,
  reversed: boolean,
  now: number,
): DirectStoreVerdict {
  if (!subscription) return { ...base, state: HarmonizedPurchaseState.UNKNOWN };
  const expiresAt =
    subscription.current_period_end != null
      ? subscription.current_period_end * 1000
      : undefined;
  return {
    ...base,
    transactionId: sessionId,
    originalTransactionId: subscription.id,
    ...(expiresAt !== undefined ? { expiresAt } : {}),
    // A later paid invoice restores a subscription that has not ended.
    ...(ENDED_SUBSCRIPTION.has(subscription.status)
      ? {}
      : { recoverable: true }),
    state: reversed
      ? HarmonizedPurchaseState.CANCELED
      : subscriptionState(subscription.status, expiresAt, now),
  };
}

function subscriptionState(
  status: string,
  expiresAt: number | undefined,
  now: number,
): HarmonizedPurchaseState {
  if (RETRYING_SUBSCRIPTION.has(status)) return HarmonizedPurchaseState.PENDING;
  if (!ACTIVE_SUBSCRIPTION.has(status)) return HarmonizedPurchaseState.EXPIRED;
  return expiresAt === undefined || expiresAt > now
    ? HarmonizedPurchaseState.ENTITLED
    : HarmonizedPurchaseState.EXPIRED;
}

function paymentVerdict(
  base: VerdictBase,
  session: StripeSession,
  charge: StripeCharge | null,
  reversed: boolean,
): DirectStoreVerdict {
  const intent = session.payment_intent;
  // Stripe makes no PaymentIntent for an order that costs nothing.
  if (!intent && session.amount_total === 0)
    return {
      ...base,
      transactionId: session.id,
      state: HarmonizedPurchaseState.ENTITLED,
    };
  if (!intent || typeof intent === "string")
    return { ...base, state: HarmonizedPurchaseState.UNKNOWN };
  return {
    ...base,
    transactionId: intent.id,
    state: paymentState(intent.status, charge, reversed),
  };
}

function paymentState(
  intentStatus: string,
  charge: StripeCharge | null,
  reversed: boolean,
): HarmonizedPurchaseState {
  if (intentStatus === "canceled") return HarmonizedPurchaseState.CANCELED;
  if (intentStatus !== "succeeded") return HarmonizedPurchaseState.PENDING;
  if (reversed) return HarmonizedPurchaseState.CANCELED;
  // Without the charge a refund cannot be ruled out.
  return charge
    ? HarmonizedPurchaseState.ENTITLED
    : HarmonizedPurchaseState.UNKNOWN;
}

const stripeVerificationArgs = v.object({
  apiKey: v.string(),
  checkoutSessionId: v.string(),
  expectedProductId: v.optional(v.string()),
  requestIp: v.optional(v.string()),
  correlationId: v.optional(v.string()),
});

export const verifyStripeReceiptInternalV1 = action({
  args: {
    ...stripeVerificationArgs.fields,
    sourceAuth: verificationSourceValidator,
  },
  returns: receiptResponseValidator,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { sourceAuth, ...request } = args;
    assertVerificationSource("stripe", request, sourceAuth);
    return verifyRecordingIssues(
      ctx,
      {
        apiKey: request.apiKey,
        evidence: {
          store: "stripe",
          checkoutSessionId: request.checkoutSessionId,
        },
        expectedProductId: request.expectedProductId,
        correlationId: request.correlationId,
      },
      () => verifyStripeReceipt(ctx, request),
    );
  },
});

type Credentials = DirectStoreCredentials<"stripe">;

function stripeGet(credentials: Credentials, path: string): Promise<unknown> {
  return requestProviderJson(
    `${credentials.apiBase ?? STRIPE_API_BASE}${path}`,
    {
      headers: {
        Authorization: `Bearer ${credentials.apiKey}`,
        "Stripe-Version": STRIPE_VERSION,
      },
    },
  );
}

async function checkoutSession(
  credentials: Credentials,
  id: string,
): Promise<StripeSession> {
  const body = await stripeGet(
    credentials,
    `/v1/checkout/sessions/${encodeURIComponent(id)}?expand[]=payment_intent.latest_charge&expand[]=subscription`,
  ).catch((error: unknown) => {
    if (error instanceof ProviderHttpError && error.code === 404)
      throw new DirectStorePurchaseNotFoundError("stripe");
    throw error;
  });
  const session = parseProvider("stripe", sessionSchema, body);
  if (session.id !== id)
    throw new DirectStoreVerificationError(
      "stripe",
      "the response named another Checkout Session than the one requested",
    );
  return session;
}

/** The charge that paid the current period; a trial or a period paid from credit has none. */
async function periodCharge(
  credentials: Credentials,
  subscriptionId: string,
): Promise<StripeCharge | null> {
  // Later API versions move the charge to `payments`.
  const query = new URLSearchParams({
    subscription: subscriptionId,
    status: "paid",
    limit: "100",
    "expand[]": "data.charge",
  });
  const body = await stripeGet(credentials, `/v1/invoices?${query}`);
  const { data } = parseProvider("stripe", invoiceListSchema, body);
  const invoice = periodPayment(
    // An extra the seller billed by hand pays for no period.
    data.filter(({ billing_reason }) => billing_reason !== "manual"),
    ({ charge }) => Boolean(charge),
    ({ billing_reason }) => PERIOD_INVOICES.has(billing_reason ?? ""),
  );
  return invoice?.charge ?? null;
}

/** Every dispute of the charge, since a cut-off list could hide a lost one. */
async function chargeDisputes(
  credentials: Credentials,
  chargeId: string,
): Promise<StripeDispute[]> {
  const disputes: StripeDispute[] = [];
  const query = new URLSearchParams({ charge: chargeId, limit: "100" });
  for (let page = 0; page < MAX_DISPUTE_PAGES; page++) {
    const body = await stripeGet(credentials, `/v1/disputes?${query}`);
    const { data, has_more } = parseProvider("stripe", disputeListSchema, body);
    disputes.push(...data);
    if (!has_more) return disputes;
    const last = data[data.length - 1]?.id;
    if (!last) break;
    query.set("starting_after", last);
  }
  throw new DirectStoreVerificationError(
    "stripe",
    "the charge has more disputes than IAPKit reads",
  );
}

export async function verifyStripeReceipt(
  ctx: ActionCtx,
  args: Infer<typeof stripeVerificationArgs>,
  options: DirectStoreRecheckOptions = {},
): Promise<ReceiptResponse> {
  const verificationStart = Date.now();
  const project = await getProjectByApiKey(ctx, args.apiKey);
  const credentials = directStoreCredentials(project._id, "stripe");
  if (!options.recheck) await assertVerificationAdmission(ctx, project._id);

  const read = async (): Promise<DirectStoreVerdict> => {
    const session = await checkoutSession(credentials, args.checkoutSessionId);
    const { subscription } = session;
    const charge =
      session.mode === "subscription" && subscription
        ? await periodCharge(
            credentials,
            typeof subscription === "string" ? subscription : subscription.id,
          )
        : sessionCharge(session);
    const disputes = charge?.disputed
      ? await chargeDisputes(credentials, charge.id)
      : [];
    return stripeVerdict(session, disputes, Date.now(), charge);
  };

  return verifyDirectStorePurchase(ctx, {
    projectId: project._id,
    applicationId: "stripe",
    requestData: {
      store: "stripe",
      checkoutSessionId: args.checkoutSessionId,
      ...(args.expectedProductId
        ? { expectedProductId: args.expectedProductId }
        : {}),
    },
    fallbackRemoteId: args.checkoutSessionId,
    read,
    expectedProductId: args.expectedProductId,
    requestIp: args.requestIp,
    correlationId: args.correlationId,
    verificationStart,
    options,
  });
}
