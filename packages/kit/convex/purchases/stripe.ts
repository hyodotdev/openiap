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
} from "./directStores";
import {
  saveDirectStoreVerdict,
  type DirectStoreVerdict,
} from "./directStoreVerdict";
import {
  DirectStorePurchaseNotFoundError,
  ReceiptVerificationError,
  StripeEnvironmentMismatchError,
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

// Reads the Checkout Session with the project's Stripe key; the client's id
// is only a pointer, so a forged one finds nothing. Pinned to the same API
// version as externalCheckouts, where `current_period_end` is on the subscription.
const STRIPE_API_BASE = "https://api.stripe.com";
const STRIPE_VERSION = "2024-10-28.acacia";

const str = valibot.string();
const metadata = valibot.nullish(valibot.record(str, str));
const chargeSchema = valibot.object({
  id: str,
  refunded: valibot.boolean(),
  amount_refunded: valibot.number(),
  disputed: valibot.optional(valibot.boolean()),
});
export const stripeDisputeSchema = valibot.object({ id: str, status: str });
export type StripeDispute = valibot.InferOutput<typeof stripeDisputeSchema>;
export type StripeCharge = valibot.InferOutput<typeof chargeSchema>;
const invoiceListSchema = valibot.object({
  data: valibot.array(
    valibot.object({ charge: valibot.nullish(chargeSchema) }),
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
export const stripeSessionSchema = valibot.object({
  id: str,
  livemode: valibot.boolean(),
  mode: str,
  status: valibot.nullable(str),
  payment_status: str,
  client_reference_id: valibot.nullish(str),
  metadata,
  payment_intent: valibot.nullish(valibot.union([str, intentSchema])),
  subscription: valibot.nullish(valibot.union([str, subscriptionSchema])),
});
export type StripeSession = valibot.InferOutput<typeof stripeSessionSchema>;

const ACTIVE_SUBSCRIPTION = new Set(["active", "trialing"]);
const RETRYING_SUBSCRIPTION = new Set(["past_due", "incomplete"]);
const ENDED_SUBSCRIPTION = new Set(["canceled", "incomplete_expired"]);

/** The one-time payment's charge, when the session expanded it. */
export function stripeCharge(session: StripeSession) {
  const intent =
    typeof session.payment_intent === "object" ? session.payment_intent : null;
  return typeof intent?.latest_charge === "object"
    ? intent.latest_charge
    : null;
}

/**
 * The Checkout Session as an IAPKit verdict. `charge` paid it, or paid a
 * subscription's latest paid invoice; `disputes` are that charge's.
 */
export function stripeVerdict(
  session: StripeSession,
  disputes: StripeDispute[] = [],
  now = Date.now(),
  charge: StripeCharge | null = stripeCharge(session),
): DirectStoreVerdict {
  const environment = session.livemode ? "Production" : "Sandbox";
  const subscription =
    typeof session.subscription === "object" ? session.subscription : null;
  const intent =
    typeof session.payment_intent === "object" ? session.payment_intent : null;
  // A plan change rewrites the subscription's productId, not the session's.
  const productId =
    subscription?.metadata?.productId ?? session.metadata?.productId;
  // Only the server writes metadata, so it wins: client_reference_id may hold
  // another id, and a Payment Link takes it from its URL.
  const account =
    session.metadata?.accountId || session.client_reference_id || undefined;
  const base = {
    environment,
    ...(productId ? { productId } : {}),
    ...(account ? { appAccountToken: account } : {}),
  } as const;

  if (session.mode !== "payment" && session.mode !== "subscription")
    return { ...base, state: HarmonizedPurchaseState.INAUTHENTIC };
  if (session.status === "expired")
    return { ...base, state: HarmonizedPurchaseState.CANCELED };
  if (session.status !== "complete" || session.payment_status === "unpaid")
    return { ...base, state: HarmonizedPurchaseState.PENDING };

  // A full refund or a lost dispute takes the purchase back; a partial refund or an open dispute keeps it.
  const reversed =
    charge?.refunded || disputes.some((dispute) => dispute.status === "lost");

  if (session.mode === "subscription") {
    if (!subscription)
      return { ...base, state: HarmonizedPurchaseState.UNKNOWN };
    const expiresAt =
      subscription.current_period_end != null
        ? subscription.current_period_end * 1000
        : undefined;
    const ids = {
      transactionId: session.id,
      originalTransactionId: subscription.id,
      ...(expiresAt !== undefined ? { expiresAt } : {}),
      // A later paid invoice restores a subscription that has not ended.
      ...(ENDED_SUBSCRIPTION.has(subscription.status)
        ? {}
        : { recoverable: true }),
    };
    if (reversed)
      return { ...base, ...ids, state: HarmonizedPurchaseState.CANCELED };
    if (
      ACTIVE_SUBSCRIPTION.has(subscription.status) &&
      (expiresAt === undefined || expiresAt > now)
    )
      return { ...base, ...ids, state: HarmonizedPurchaseState.ENTITLED };
    if (RETRYING_SUBSCRIPTION.has(subscription.status))
      return { ...base, ...ids, state: HarmonizedPurchaseState.PENDING };
    return { ...base, ...ids, state: HarmonizedPurchaseState.EXPIRED };
  }

  if (!intent) return { ...base, state: HarmonizedPurchaseState.UNKNOWN };
  const ids = { transactionId: intent.id };
  if (intent.status === "canceled")
    return { ...base, ...ids, state: HarmonizedPurchaseState.CANCELED };
  if (intent.status !== "succeeded")
    return { ...base, ...ids, state: HarmonizedPurchaseState.PENDING };
  if (reversed)
    return { ...base, ...ids, state: HarmonizedPurchaseState.CANCELED };
  return { ...base, ...ids, state: HarmonizedPurchaseState.ENTITLED };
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

export async function verifyStripeReceipt(
  ctx: ActionCtx,
  args: Infer<typeof stripeVerificationArgs>,
  options: RecheckOptions = {},
): Promise<ReceiptResponse> {
  const verificationStart = Date.now();
  const project = await getProjectByApiKey(ctx, args.apiKey);
  const credentials = directStoreCredentials(project._id, "stripe");
  if (!options.recheck) await assertVerificationAdmission(ctx, project._id);

  const apiBase = credentials.apiBase ?? STRIPE_API_BASE;
  const init = {
    headers: {
      Authorization: `Bearer ${credentials.apiKey}`,
      "Stripe-Version": STRIPE_VERSION,
    },
  };
  let session: StripeSession;
  try {
    const body = await requestProviderJson(
      `${apiBase}/v1/checkout/sessions/${encodeURIComponent(args.checkoutSessionId)}?expand[]=payment_intent.latest_charge&expand[]=subscription`,
      init,
    );
    session = parseProvider("stripe", stripeSessionSchema, body);
  } catch (error) {
    if (error instanceof ProviderHttpError && error.code === 404)
      throw new DirectStorePurchaseNotFoundError("stripe");
    if (error instanceof ReceiptVerificationError) throw error;
    throw providerFailure("stripe", error);
  }
  if (session.id !== args.checkoutSessionId)
    throw providerFailure("stripe", new Error("session id mismatch"));
  if (session.livemode !== (credentials.environment === "production"))
    throw new StripeEnvironmentMismatchError();

  let charge = stripeCharge(session);
  let disputes: StripeDispute[] = [];
  try {
    if (session.mode === "subscription" && session.subscription) {
      // A trial's or credit-paid invoice has no charge. Later API versions move it to `payments`.
      const subscriptionId =
        typeof session.subscription === "string"
          ? session.subscription
          : session.subscription.id;
      const body = await requestProviderJson(
        `${apiBase}/v1/invoices?${new URLSearchParams({ subscription: subscriptionId, status: "paid", limit: "1", "expand[]": "data.charge" })}`,
        init,
      );
      charge =
        parseProvider("stripe", invoiceListSchema, body).data[0]?.charge ??
        null;
    }
    if (charge?.disputed) {
      const body = await requestProviderJson(
        `${apiBase}/v1/disputes?${new URLSearchParams({ charge: charge.id, limit: "100" })}`,
        init,
      );
      disputes = parseProvider(
        "stripe",
        valibot.object({ data: valibot.array(stripeDisputeSchema) }),
        body,
      ).data;
    }
  } catch (error) {
    if (error instanceof ReceiptVerificationError) throw error;
    throw providerFailure("stripe", error);
  }

  return saveDirectStoreVerdict(ctx, {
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
    verdict: stripeVerdict(session, disputes, Date.now(), charge),
    expectedProductId: args.expectedProductId,
    requestIp: args.requestIp,
    correlationId: args.correlationId,
    verificationStart,
    options,
  });
}
