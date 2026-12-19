import type { CatalogProduct } from "./model.ts";

export interface CheckoutSessionRequest {
  attemptId: string;
  accountId: string;
  product: CatalogProduct;
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutSession {
  sessionId: string;
  url: string;
}

/** Provider subscription states, as Stripe names them. */
export type ProviderSubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "unpaid"
  | "paused"
  | "canceled"
  | "incomplete"
  | "incomplete_expired";

/** What the provider's own API says about a subscription; the only input that moves a subscription record. */
export interface SubscriptionEvidence {
  subscriptionId: string;
  customerId: string | null;
  accountId: string | null;
  /** Catalog id of the plan billed now. */
  productId: string | null;
  status: ProviderSubscriptionStatus;
  startedAt: number | null;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
  /** A plan change scheduled for the renewal date. */
  pendingProductId: string | null;
  pendingAt: number | null;
}

/** What the provider's own API says about a session; the only input that can grant. */
export interface ProviderEvidence {
  sessionId: string;
  attemptId: string | null;
  accountId: string | null;
  productId: string | null;
  amountMinor: number | null;
  currency: string | null;
  paymentStatus: "open" | "processing" | "paid" | "expired" | "failed";
  /** Set for a subscription checkout once the provider created the subscription. */
  subscription: SubscriptionEvidence | null;
  /** Whether a paid checkout's payment was already taken back, for when its refund or dispute notice was missed; null when the answer named no payment to tell by, which neither takes back nor gives back. */
  reversal: Reversal | null;
}

/** A payment taken back: refunded in full, or under a dispute that is open or lost. */
export type Reversal = "none" | "refunded" | "disputed";

/** What the provider's own API says about one payment; the only input that revokes. */
export interface PaymentEvidence {
  /** The checkout session of a one-time payment. */
  sessionId: string | null;
  /** The subscription whose latest invoice this payment settled; an earlier period's payment names none. */
  subscriptionId: string | null;
  reversal: Reversal;
}

/** A verified webhook only names the event and what to re-read; the server re-reads it from the provider. */
export type WebhookNotice =
  | { eventId: string; sessionId: string }
  | { eventId: string; subscriptionId: string }
  | { eventId: string; paymentId: string };

export class WebhookSignatureError extends Error {}

/** How long one request to a provider may take. */
const PROVIDER_TIMEOUT_MS = 30_000;

/** Aborts a provider request after its own limit, or earlier with `signal`. */
export function requestSignal(signal?: AbortSignal): AbortSignal {
  const limit = AbortSignal.timeout(PROVIDER_TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, limit]) : limit;
}

/** Every call must settle: the server runs an account's purchase requests one after another, so one that hangs blocks the rest. */
export interface CheckoutProvider {
  readonly storeId: string;
  createSession(request: CheckoutSessionRequest): Promise<CheckoutSession>;
  retrieveSession(sessionId: string): Promise<ProviderEvidence>;
  /** Closes an unpaid checkout so it can no longer be paid; throws when the provider refuses, as it does once it is paid. */
  cancelSession(sessionId: string): Promise<void>;
  retrieveSubscription(subscriptionId: string): Promise<SubscriptionEvidence>;
  /** Reads a refund or dispute notice's payment. */
  retrievePayment(paymentId: string): Promise<PaymentEvidence>;
  /** Ends the subscription now; used once its latest payment was taken back. */
  cancelSubscription(subscriptionId: string): Promise<void>;
  /** "now" switches plans with a prorated charge; "renewal" schedules the switch for the period end. */
  changeSubscription(
    subscriptionId: string,
    to: CatalogProduct,
    when: "now" | "renewal",
  ): Promise<void>;
  /** false cancels at the period end; true takes that back. */
  setWillRenew(subscriptionId: string, willRenew: boolean): Promise<void>;
  /** The provider's own page for cancelling and payment details. */
  createManagementUrl(customerId: string, returnUrl: string): Promise<string>;
  /** Sandbox only: runs the renewal now, on the scheduled plan if any; a subscription set to cancel ends instead. */
  renewNow?(subscriptionId: string): Promise<void>;
  /** Decimal places of this provider's amount unit where it is not ISO 4217's. */
  minorDigits?(currency: string): number | undefined;
  /** Throws WebhookSignatureError; returns null for events this adapter ignores. */
  parseWebhook(
    rawBody: string,
    headers: Record<string, string | undefined>,
  ): WebhookNotice | null;
}
