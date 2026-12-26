import type { CatalogProduct } from "../src/server/model.ts";
import {
  WebhookSignatureError,
  type CheckoutProvider,
  type CheckoutSession,
  type CheckoutSessionRequest,
  type PaymentEvidence,
  type ProviderEvidence,
  type Reversal,
  type SubscriptionEvidence,
  type WebhookNotice,
} from "../src/server/provider.ts";

type PaymentStatus = ProviderEvidence["paymentStatus"];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Unit-test double: the test sets what the provider API reports. No checkout page, no network; e2e uses the Stripe sandbox. */
export class StubProvider implements CheckoutProvider {
  readonly storeId = "stub";
  environment: "sandbox" | "production" = "sandbox";
  createFails = false;
  readFails = false;
  /** What parseWebhook returns for the next delivery. */
  notice: WebhookNotice | null | "bad-signature" = null;
  /** Calls the server made, for assertions. */
  readonly changes: { subscriptionId: string; to: string; when: string }[] = [];
  /** Subscriptions the server ended, for assertions. */
  readonly cancelled: string[] = [];
  cancelFails = false;
  /** The provider refuses to close any checkout. */
  closeFails = false;
  /** Set to report a charge other than the catalog price. */
  chargedMinor: number | null = null;
  /** Set to model a provider whose amount unit for a currency is not ISO 4217's. */
  minorDigits?: (currency: string) => number | undefined;
  /** Awaited after a read took its answer and before it returns it, so a test can order overlapping reads. */
  hold?: () => Promise<void>;
  /** What a paid session reports of its own payment, for a refund or dispute whose notice never came. */
  sessionReversal: Reversal | null = "none";
  readonly #payments = new Map<string, PaymentEvidence>();
  readonly #sessions = new Map<
    string,
    { request: CheckoutSessionRequest; status: PaymentStatus }
  >();
  readonly #subscriptions = new Map<string, SubscriptionEvidence>();
  #sequence = 0;

  async createSession(
    request: CheckoutSessionRequest,
  ): Promise<CheckoutSession> {
    if (this.createFails) throw new Error("provider down");
    this.#sequence += 1;
    const sessionId = `cs_stub_${this.#sequence}`;
    this.#sessions.set(sessionId, { request, status: "open" });
    return { sessionId, url: `https://checkout.example/${sessionId}` };
  }

  async retrieveSession(sessionId: string): Promise<ProviderEvidence> {
    if (this.readFails) throw new Error("provider down");
    const session = this.#sessions.get(sessionId);
    if (!session) throw new Error(`unknown session ${sessionId}`);
    const { request, status } = session;
    await this.hold?.();
    return {
      sessionId,
      attemptId: request.attemptId,
      accountId: request.accountId,
      productId: request.product.id,
      amountMinor: this.chargedMinor ?? request.product.priceMinor,
      currency: request.product.currency,
      paymentStatus: status,
      subscription:
        status === "paid" && request.product.type === "subscription"
          ? this.#subscriptionFor(sessionId, request)
          : null,
      reversal: status === "paid" ? this.sessionReversal : "none",
    };
  }

  /** Like Stripe: only an open session can be closed. */
  async cancelSession(sessionId: string): Promise<void> {
    const session = this.#sessions.get(sessionId);
    if (this.closeFails || session?.status !== "open")
      throw new Error("the session cannot be closed");
    session.status = "expired";
  }

  async retrieveSubscription(
    subscriptionId: string,
  ): Promise<SubscriptionEvidence> {
    if (this.readFails) throw new Error("provider down");
    const subscription = this.#subscriptions.get(subscriptionId);
    if (!subscription)
      throw new Error(`unknown subscription ${subscriptionId}`);
    const report = { ...subscription };
    await this.hold?.();
    return report;
  }

  async retrievePayment(paymentId: string): Promise<PaymentEvidence> {
    if (this.readFails) throw new Error("provider down");
    const payment = this.#payments.get(paymentId);
    if (!payment) throw new Error(`unknown payment ${paymentId}`);
    const report = { ...payment };
    await this.hold?.();
    return report;
  }

  async cancelSubscription(subscriptionId: string): Promise<void> {
    if (this.cancelFails) throw new Error("provider down");
    this.#require(subscriptionId).status = "canceled";
    this.cancelled.push(subscriptionId);
  }

  /** Sets what the provider API reports for one payment: a session's one-time payment, or a subscription's latest invoice. */
  setPayment(
    paymentId: string,
    target: { sessionId: string } | { subscriptionId: string },
    reversal: Reversal,
  ): void {
    this.#payments.set(paymentId, {
      sessionId: null,
      subscriptionId: null,
      ...target,
      reversal,
    });
  }

  async changeSubscription(
    subscriptionId: string,
    to: CatalogProduct,
    when: "now" | "renewal",
  ): Promise<void> {
    const subscription = this.#require(subscriptionId);
    this.changes.push({ subscriptionId, to: to.id, when });
    if (when === "now" || to.id === subscription.productId) {
      subscription.productId = to.id;
      subscription.pendingProductId = null;
      subscription.pendingAt = null;
    } else {
      subscription.pendingProductId = to.id;
      subscription.pendingAt = subscription.currentPeriodEnd;
    }
  }

  async setWillRenew(
    subscriptionId: string,
    willRenew: boolean,
  ): Promise<void> {
    const subscription = this.#require(subscriptionId);
    subscription.cancelAtPeriodEnd = !willRenew;
    // Like Stripe: cancelling releases a scheduled plan change.
    if (!willRenew) {
      subscription.pendingProductId = null;
      subscription.pendingAt = null;
    }
  }

  /** Set to undefined to model a server without sandbox renewal. */
  renewNow?: (subscriptionId: string) => Promise<void> = (id) =>
    this.#renew(id);

  /** Like the Stripe sandbox renewal: the next period on the scheduled plan, or the end of a cancelled subscription. */
  async #renew(subscriptionId: string): Promise<void> {
    const subscription = this.#require(subscriptionId);
    if (subscription.cancelAtPeriodEnd) {
      subscription.status = "canceled";
      return;
    }
    subscription.productId =
      subscription.pendingProductId ?? subscription.productId;
    subscription.pendingProductId = null;
    subscription.pendingAt = null;
    subscription.currentPeriodEnd =
      (subscription.currentPeriodEnd ?? 0) + 30 * DAY_MS;
  }

  async createManagementUrl(customerId: string): Promise<string> {
    return `https://billing.example/${customerId}`;
  }

  parseWebhook(): WebhookNotice | null {
    if (this.notice === "bad-signature")
      throw new WebhookSignatureError("bad signature");
    return this.notice;
  }

  /** Sets what the provider API reports for one session. */
  setStatus(sessionId: string, status: PaymentStatus): void {
    const session = this.#sessions.get(sessionId);
    if (!session) throw new Error(`unknown session ${sessionId}`);
    session.status = status;
  }

  /** Changes what the provider API reports for a subscription, as a renewal, cancellation or lapse would. */
  updateSubscription(
    subscriptionId: string,
    patch: Partial<SubscriptionEvidence>,
  ): void {
    Object.assign(this.#require(subscriptionId), patch);
  }

  /** The subscription id a paid subscription session created. */
  subscriptionOf(sessionId: string): string {
    return `sub_${sessionId}`;
  }

  #subscriptionFor(
    sessionId: string,
    request: CheckoutSessionRequest,
  ): SubscriptionEvidence {
    const id = this.subscriptionOf(sessionId);
    let subscription = this.#subscriptions.get(id);
    if (!subscription) {
      const now = Date.now();
      const days = request.product.subscriptionPeriod === "year" ? 365 : 30;
      subscription = {
        subscriptionId: id,
        customerId: `cus_${request.accountId}`,
        accountId: request.accountId,
        productId: request.product.id,
        status: "active",
        startedAt: now,
        currentPeriodEnd: now + days * DAY_MS,
        cancelAtPeriodEnd: false,
        pendingProductId: null,
        pendingAt: null,
      };
      this.#subscriptions.set(id, subscription);
    }
    return { ...subscription };
  }

  #require(subscriptionId: string): SubscriptionEvidence {
    const subscription = this.#subscriptions.get(subscriptionId);
    if (!subscription)
      throw new Error(`unknown subscription ${subscriptionId}`);
    return subscription;
  }
}
