import type { StoreIds } from "@hyodotdev/openiap-client-protocol";

import type { CatalogProduct } from "../model.ts";
import {
  requestSignal,
  WebhookSignatureError,
  type CheckoutProvider,
  type CheckoutSession,
  type CheckoutSessionRequest,
  type PaymentEvidence,
  type ProviderEvidence,
  type ProviderSubscriptionStatus,
  type Reversal,
  type SubscriptionEvidence,
  type WebhookNotice,
} from "../provider.ts";
import { stripeSignature } from "../signature.ts";

const API = "https://api.stripe.com/v1";
const SESSION_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
];
/** How long renewNow waits for Stripe's scheduler. */
const RENEWAL_LIMIT_MS = 10 * 60 * 1000;
/** Events that only say "re-read this subscription". */
const SUBSCRIPTION_EVENTS = [
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_failed",
  "subscription_schedule.updated",
  "subscription_schedule.released",
  "subscription_schedule.completed",
  "subscription_schedule.canceled",
];
/** Events that only say "re-read this payment": a refund, or a dispute opening or closing. */
const PAYMENT_EVENTS = [
  "charge.refunded",
  "charge.dispute.created",
  "charge.dispute.closed",
];
/** Every event the webhook endpoint needs; the shell run scripts list them again for `stripe listen`. */
export const STRIPE_WEBHOOK_EVENTS: readonly string[] = [
  ...SESSION_EVENTS,
  ...SUBSCRIPTION_EVENTS,
  ...PAYMENT_EVENTS,
];

interface StripePaymentIntent {
  id: string;
  livemode: boolean;
  status: string;
  latest_charge: { refunded: boolean; disputed: boolean } | string | null;
}

interface StripePrice {
  id: string;
  product: string | { id: string };
  currency: string;
  unit_amount: number | null;
  recurring: { interval: "month" | "year" } | null;
}

/** What an inline price needs, from the catalog or as a schedule holds it. */
interface Plan {
  productId: string;
  stripeProduct: string;
  currency: string;
  priceMinor: number;
  /** Subscriptions only. */
  period?: "month" | "year";
}

interface StripeSubscriptionItem {
  id: string;
  price: StripePrice;
  current_period_end?: number;
}

interface StripeSchedulePhase {
  start_date: number;
  end_date: number | null;
  trial_end?: number | null;
  metadata?: Record<string, string> | null;
  items: Array<{ price: string | StripePrice }>;
}

interface StripeSchedule {
  id: string;
  status: string;
  current_phase?: { start_date: number; end_date: number } | null;
  phases: StripeSchedulePhase[];
}

interface StripeSubscription {
  id: string;
  livemode: boolean;
  status: ProviderSubscriptionStatus;
  customer: string | { id: string } | null;
  start_date: number | null;
  cancel_at_period_end: boolean;
  /** Set instead of `cancel_at_period_end` when the portal cancels a flexible-billing subscription. */
  cancel_at?: number | null;
  trial_end?: number | null;
  current_period_end?: number;
  metadata: Record<string, string> | null;
  items: { data: StripeSubscriptionItem[] };
  schedule: string | StripeSchedule | null;
  latest_invoice?: string | StripeInvoice | null;
}

interface StripeInvoice {
  id: string;
  status: "draft" | "open" | "paid" | "uncollectible" | "void";
  billing_reason: string | null;
  created: number;
}

interface StripeSession {
  id: string;
  url: string | null;
  livemode: boolean;
  mode: "payment" | "subscription" | "setup";
  status: "open" | "complete" | "expired";
  payment_status: "paid" | "unpaid" | "no_payment_required";
  amount_total: number | null;
  currency: string | null;
  client_reference_id: string | null;
  metadata: Record<string, string> | null;
  payment_intent: StripePaymentIntent | string | null;
  subscription: StripeSubscription | string | null;
}

interface StripeEvent {
  id: string;
  type: string;
  livemode: boolean;
  data: {
    object: {
      id: string;
      subscription?: string | null;
      /** On a schedule, which names no `subscription` once it released it. */
      released_subscription?: string | null;
      parent?: { subscription_details?: { subscription?: string } } | null;
      /** On a charge and on a dispute. */
      payment_intent?: string | null;
    };
  };
}

/** An answer from Stripe that is not a success. */
class StripeError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Decimal places of Stripe's amount unit where they are not ISO 4217's. */
const MINOR_DIGITS: Record<string, number | undefined> = {
  ISK: 2,
  UGX: 2,
  MGA: 0,
};

/** Stripe product ids allow only [A-Za-z0-9_-], so catalog ids map to `dev_hyo_martie_premium`-style ids. */
export function stripeProductId(productId: string): string {
  return productId.replace(/[^A-Za-z0-9_-]/g, "_");
}

/** Stripe Checkout and Billing in test mode only: live keys and live objects are refused. */
export class StripeCheckoutProvider implements CheckoutProvider {
  readonly storeId = "stripe" satisfies (typeof StoreIds)["Stripe"];
  readonly environment = "sandbox";
  readonly #secretKey: string;
  readonly #webhookSecret: string;
  readonly #fetch: typeof fetch;
  readonly #catalog: CatalogProduct[];
  readonly #products = new Map<string, Promise<void>>();
  readonly renewNow?: (subscriptionId: string) => Promise<void>;

  constructor(options: {
    secretKey: string;
    webhookSecret: string;
    catalog: CatalogProduct[];
    /** Offers renewNow, which waits up to ten minutes for Stripe's scheduler to renew. */
    sandboxRenewal?: boolean;
    fetch?: typeof fetch;
    /** Wait between reads while Stripe renews. */
    pollMs?: number;
  }) {
    // rkcs_test_ is the restricted key a claimable sandbox issues.
    if (!/^(sk|rk|rkcs)_test_/.test(options.secretKey)) {
      throw new Error(
        "STRIPE_SECRET_KEY must be a test-mode key (sk_test_, rk_test_, or rkcs_test_)",
      );
    }
    if (!options.webhookSecret.startsWith("whsec_")) {
      throw new Error("STRIPE_WEBHOOK_SECRET must be a whsec_ signing secret");
    }
    this.#secretKey = options.secretKey;
    this.#webhookSecret = options.webhookSecret;
    const taken = new Map<string, string>();
    for (const { id } of options.catalog) {
      const other = taken.get(stripeProductId(id));
      if (other !== undefined && other !== id) {
        throw new Error(
          `catalog ids ${other} and ${id} are the same Stripe product id ${stripeProductId(id)}`,
        );
      }
      taken.set(stripeProductId(id), id);
    }
    this.#catalog = options.catalog;
    this.#fetch = options.fetch ?? globalThis.fetch.bind(globalThis);
    const pollMs = options.pollMs ?? 10_000;
    if (options.sandboxRenewal)
      this.renewNow = (id) => this.#renewNow(id, pollMs);
  }

  async createSession(
    request: CheckoutSessionRequest,
  ): Promise<CheckoutSession> {
    const { product } = request;
    await this.#ensureProduct(product);
    const metadata = {
      attemptId: request.attemptId,
      accountId: request.accountId,
      productId: product.id,
    };
    const subscription = product.type === "subscription";
    const form = new URLSearchParams({
      mode: subscription ? "subscription" : "payment",
      success_url: request.successUrl,
      cancel_url: request.cancelUrl,
      client_reference_id: request.attemptId,
      "line_items[0][quantity]": "1",
      ...priceData("line_items[0][price_data]", planOf(product)),
    });
    // The subscription carries the binding too, so its own events can be matched without the session.
    const carriers = subscription
      ? ["metadata", "subscription_data[metadata]"]
      : ["metadata", "payment_intent_data[metadata]"];
    for (const carrier of carriers) {
      for (const [key, value] of Object.entries(metadata)) {
        form.set(`${carrier}[${key}]`, value);
      }
    }
    const session = await this.#call<StripeSession>(
      "POST",
      "/checkout/sessions",
      { body: form },
    );
    if (!session.url)
      throw new Error("Stripe returned a session without a url");
    return { sessionId: session.id, url: session.url };
  }

  async retrieveSession(sessionId: string): Promise<ProviderEvidence> {
    const session = await this.#call<StripeSession>(
      "GET",
      `/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=payment_intent.latest_charge&expand[]=subscription&expand[]=subscription.latest_invoice`,
    );
    if (session.livemode)
      throw new Error("refusing a live-mode Stripe session");
    const metadata = session.metadata ?? {};
    const attemptId =
      session.client_reference_id &&
      session.client_reference_id === metadata.attemptId
        ? session.client_reference_id
        : null;
    const paymentStatus = paymentStatusOf(session);
    const subscription = expanded(session.subscription);
    return {
      sessionId: session.id,
      attemptId,
      accountId: metadata.accountId ?? null,
      productId: metadata.productId ?? null,
      amountMinor: session.amount_total,
      currency: session.currency,
      paymentStatus,
      subscription: subscription && this.#subscriptionEvidence(subscription),
      reversal:
        paymentStatus === "paid"
          ? await this.#reversalOf(await this.#paymentOf(session))
          : "none",
    };
  }

  /** The payment behind a paid session; a subscription's is found through its latest invoice. */
  async #paymentOf(
    session: StripeSession,
  ): Promise<StripePaymentIntent | null> {
    const intent = expanded(session.payment_intent);
    if (intent) return intent;
    const invoiceId = idOf(expanded(session.subscription)?.latest_invoice);
    if (!invoiceId) return null;
    const payments = await this.#call<{
      data: Array<{ payment: { payment_intent?: StripePaymentIntent | null } }>;
    }>(
      "GET",
      `/invoice_payments?invoice=${encodeURIComponent(invoiceId)}&status=paid&limit=1&expand[]=data.payment.payment_intent.latest_charge`,
    );
    return payments.data[0]?.payment.payment_intent ?? null;
  }

  /** Stripe refuses to expire a session that is paid or already expired. */
  async cancelSession(sessionId: string): Promise<void> {
    await this.#call(
      "POST",
      `/checkout/sessions/${encodeURIComponent(sessionId)}/expire`,
    );
  }

  minorDigits(currency: string): number | undefined {
    return MINOR_DIGITS[currency.toUpperCase()];
  }

  async retrieveSubscription(
    subscriptionId: string,
  ): Promise<SubscriptionEvidence> {
    return this.#subscriptionEvidence(await this.#subscription(subscriptionId));
  }

  async retrievePayment(paymentId: string): Promise<PaymentEvidence> {
    const id = encodeURIComponent(paymentId);
    const intent = await this.#call<StripePaymentIntent>(
      "GET",
      `/payment_intents/${id}?expand[]=latest_charge`,
    );
    if (intent.livemode) throw new Error("refusing a live-mode Stripe payment");
    const reversal = await this.#reversalOf(intent);
    // Refunds and disputes are about a charge, so Stripe has to send this notice again.
    if (!reversal) throw new Error("the Stripe payment names no charge");
    // An invoice payment belongs to a subscription, even when a checkout session started it.
    const payments = await this.#call<{ data: Array<{ invoice: string }> }>(
      "GET",
      `/invoice_payments?payment[type]=payment_intent&payment[payment_intent]=${id}&limit=1`,
    );
    const invoiceId = payments.data[0]?.invoice;
    if (invoiceId) {
      return {
        sessionId: null,
        subscriptionId: await this.#subscriptionBilledBy(invoiceId),
        reversal,
      };
    }
    const sessions = await this.#call<{ data: Array<{ id: string }> }>(
      "GET",
      `/checkout/sessions?payment_intent=${id}&limit=1`,
    );
    return {
      sessionId: sessions.data[0]?.id ?? null,
      subscriptionId: null,
      reversal,
    };
  }

  /** Null when the answer holds no charge to tell by. */
  async #reversalOf(
    intent: StripePaymentIntent | null,
  ): Promise<Reversal | null> {
    const charge = expanded(intent?.latest_charge);
    if (!intent || !charge) return null;
    if (charge.refunded) return "refunded";
    return charge.disputed && (await this.#disputeStands(intent.id))
      ? "disputed"
      : "none";
  }

  /** False once the merchant won every dispute of the payment, or its inquiries closed. */
  async #disputeStands(paymentId: string): Promise<boolean> {
    let disputes;
    try {
      disputes = await this.#call<{ data: Array<{ status: string }> }>(
        "GET",
        `/disputes?payment_intent=${encodeURIComponent(paymentId)}&limit=100`,
      );
    } catch (error) {
      // A key without dispute access (a claimable sandbox's) cannot see one won, so the charge's own flag stands.
      if (hasStatus(error, 403)) return true;
      throw error;
    }
    return (
      disputes.data.length === 0 ||
      disputes.data.some(
        ({ status }) => !["won", "warning_closed"].includes(status),
      )
    );
  }

  /** The subscription, if this is the newest invoice of its plan; an earlier one, or an extra the seller billed by hand, names none. */
  async #subscriptionBilledBy(invoiceId: string): Promise<string | null> {
    const invoice = await this.#call<StripeEvent["data"]["object"]>(
      "GET",
      `/invoices/${encodeURIComponent(invoiceId)}`,
    );
    const subscriptionId =
      invoice.parent?.subscription_details?.subscription ??
      invoice.subscription ??
      null;
    if (!subscriptionId) return null;
    // Not `latest_invoice`, which an invoice billed by hand takes over.
    const { data } = await this.#call<{ data: StripeInvoice[] }>(
      "GET",
      `/invoices?subscription=${encodeURIComponent(subscriptionId)}&limit=100`,
    );
    const latest = data.find(
      ({ billing_reason }) => billing_reason !== "manual",
    );
    return latest?.id === invoice.id ? subscriptionId : null;
  }

  async cancelSubscription(subscriptionId: string): Promise<void> {
    const subscription = await this.#subscription(subscriptionId);
    // Stripe refuses to cancel twice.
    if (subscription.status === "canceled") return;
    await this.#call("DELETE", pathOf(subscriptionId));
  }

  async changeSubscription(
    subscriptionId: string,
    to: CatalogProduct,
    when: "now" | "renewal",
  ): Promise<void> {
    const subscription = await this.#subscription(subscriptionId);
    // A new schedule would silently take the buyer's cancel back.
    if (isCancelling(subscription))
      throw new Error(
        `subscription ${subscriptionId} has a scheduled cancel; turn renewal back on before changing the plan`,
      );
    const scheduled = openScheduleOf(subscription);
    const item = itemOf(subscription);
    // Choosing the current plan again only drops the scheduled change.
    if (this.#catalogId(item.price) === to.id) {
      if (scheduled) await this.#release(scheduled);
      return;
    }
    await this.#ensureProduct(to);
    if (when === "renewal") {
      await this.#schedulePlan(subscription, planOf(to));
      return;
    }
    await this.#call("POST", pathOf(subscriptionId), {
      body: new URLSearchParams({
        "items[0][id]": item.id,
        ...priceData("items[0][price_data]", planOf(to)),
        proration_behavior: "always_invoice",
        // Stripe's default applies the plan and leaves the invoice unpaid when the card declines.
        payment_behavior: "error_if_incomplete",
        "metadata[productId]": to.id,
      }),
    });
    // Dropped only once the switch went through, so a refused one leaves the scheduled change in place.
    if (scheduled) await this.#release(scheduled);
  }

  /** Puts `plan` on the subscription from its next period on. */
  async #schedulePlan(
    subscription: StripeSubscription,
    plan: Plan,
  ): Promise<void> {
    const { price } = itemOf(subscription);
    // An earlier scheduled change is replaced in its own schedule, so it stays until the new one is accepted.
    const schedule =
      openScheduleOf(subscription) ??
      (await this.#call<StripeSchedule>("POST", "/subscription_schedules", {
        body: new URLSearchParams({ from_subscription: subscription.id }),
      }));
    const current = schedule.current_phase ?? schedule.phases[0];
    if (!current?.end_date)
      throw new Error("the subscription has no current period to keep");
    const trialEnd = schedule.phases.find(
      (phase) => phase.start_date === current.start_date,
    )?.trial_end;
    await this.#call("POST", `/subscription_schedules/${schedule.id}`, {
      body: new URLSearchParams({
        end_behavior: "release",
        proration_behavior: "none",
        "phases[0][items][0][price]": price.id,
        "phases[0][items][0][quantity]": "1",
        "phases[0][start_date]": String(current.start_date),
        "phases[0][end_date]": String(current.end_date),
        // Left out, Stripe would end a running trial.
        ...(trialEnd ? { "phases[0][trial_end]": String(trialEnd) } : {}),
        ...priceData("phases[1][items][0][price_data]", plan),
        "phases[1][items][0][quantity]": "1",
        // One period on the new plan, then the schedule releases the subscription to renew as is.
        "phases[1][duration][interval]": plan.period ?? "month",
        "phases[1][duration][interval_count]": "1",
        "phases[1][metadata][productId]": plan.productId,
      }),
    });
  }

  async setWillRenew(
    subscriptionId: string,
    willRenew: boolean,
  ): Promise<void> {
    const subscription = await this.#subscription(subscriptionId);
    if (isCancelling(subscription) === !willRenew) return;
    // Turned off, this also clears a `cancel_at` that the portal set.
    const update = () =>
      this.#call("POST", pathOf(subscriptionId), {
        body: new URLSearchParams({
          cancel_at_period_end: String(!willRenew),
        }),
      });
    // Cancelling drops the scheduled change.
    if (willRenew) await update();
    else await this.#withoutSchedule(subscription, update);
  }

  /** Releases the schedule first, since Stripe refuses some updates next to one, and makes it again when the update fails. */
  async #withoutSchedule(
    subscription: StripeSubscription,
    update: () => Promise<unknown>,
    signal?: AbortSignal,
  ): Promise<void> {
    const schedule = openScheduleOf(subscription);
    // As the schedule holds it: the catalog may have dropped or repriced the plan since.
    const scheduled = scheduledPlan(subscription);
    try {
      if (schedule) await this.#release(schedule, signal);
      await update();
    } catch (error) {
      if (scheduled)
        await this.#scheduleAgain(subscription, scheduled).catch((lost) => {
          throw new Error(
            `${String(error)}; the scheduled change to ${scheduled.productId} was lost: ${String(lost)}`,
          );
        });
      throw error;
    }
  }

  /** Puts a released change back, unless it was never released or the update that seemed to fail went through. */
  async #scheduleAgain(before: StripeSubscription, plan: Plan): Promise<void> {
    const now = await this.#subscription(before.id);
    if (
      !openScheduleOf(now) &&
      !isCancelling(now) &&
      // renewNow moves the trial end; a subscription may also have been on trial before.
      (now.trial_end ?? null) === (before.trial_end ?? null)
    )
      await this.#schedulePlan(now, plan);
  }

  #subscription(
    subscriptionId: string,
    signal?: AbortSignal,
  ): Promise<StripeSubscription> {
    return this.#call<StripeSubscription>(
      "GET",
      `${pathOf(subscriptionId)}?expand[]=schedule.phases.items.price`,
      { signal },
    );
  }

  async #release(
    schedule: StripeSchedule,
    signal?: AbortSignal,
  ): Promise<void> {
    await this.#call("POST", `/subscription_schedules/${schedule.id}/release`, {
      signal,
    });
  }

  /** Ends the period now and waits for Stripe's own scheduler, which renews the subscription or ends a cancelled one. */
  async #renewNow(subscriptionId: string, pollMs: number): Promise<void> {
    // Stripe's scheduler takes from one to several minutes; one deadline covers the waits and the calls.
    const signal = AbortSignal.timeout(RENEWAL_LIMIT_MS);
    const since = Math.floor(Date.now() / 1000);
    await this.#endPeriod(subscriptionId, signal);
    while (!signal.aborted) {
      await new Promise((resolve) => setTimeout(resolve, pollMs));
      const now = await this.#call<StripeSubscription>(
        "GET",
        `${pathOf(subscriptionId)}?expand[]=latest_invoice`,
        { signal },
      );
      if (now.status === "canceled") return;
      const invoice = expanded(now.latest_invoice);
      if (
        invoice?.billing_reason === "subscription_cycle" &&
        invoice.created >= since
      )
        return this.#collect(invoice, signal);
    }
    throw new Error(`Stripe did not renew ${subscriptionId} in time`);
  }

  /** A trial ending in seconds ends the period without proration; a scheduled plan switch rides along, as at a real renewal. */
  async #endPeriod(subscriptionId: string, signal: AbortSignal): Promise<void> {
    const subscription = await this.#subscription(subscriptionId, signal);
    const to = scheduledPlan(subscription);
    const planSwitch = to && {
      "items[0][id]": itemOf(subscription).id,
      ...priceData("items[0][price_data]", to),
      "metadata[productId]": to.productId,
    };
    await this.#withoutSchedule(
      subscription,
      () =>
        this.#call("POST", pathOf(subscriptionId), {
          body: new URLSearchParams({
            trial_end: String(Math.floor(Date.now() / 1000) + 5),
            proration_behavior: "none",
            ...planSwitch,
          }),
          signal,
        }),
      signal,
    );
  }

  /** Stripe keeps a renewal invoice in draft for about an hour; this collects it now as Stripe would then. */
  async #collect(invoice: StripeInvoice, signal: AbortSignal): Promise<void> {
    const path = `/invoices/${invoice.id}`;
    if (invoice.status === "draft")
      await this.#call("POST", `${path}/finalize`, { signal });
    if (invoice.status !== "paid")
      await this.#call("POST", `${path}/pay`, { signal });
  }

  async createManagementUrl(
    customerId: string,
    returnUrl: string,
  ): Promise<string> {
    const configs = await this.#call<{ data: unknown[] }>(
      "GET",
      "/billing_portal/configurations?is_default=true&limit=1",
    );
    // A new sandbox has no portal settings yet; cancelling at the period end matches the stores.
    if (configs.data.length === 0) {
      await this.#call("POST", "/billing_portal/configurations", {
        body: new URLSearchParams({
          "features[subscription_cancel][enabled]": "true",
          "features[subscription_cancel][mode]": "at_period_end",
          "features[payment_method_update][enabled]": "true",
          "features[invoice_history][enabled]": "true",
        }),
      });
    }
    const portal = await this.#call<{ url: string }>(
      "POST",
      "/billing_portal/sessions",
      {
        body: new URLSearchParams({
          customer: customerId,
          return_url: returnUrl,
        }),
      },
    );
    return portal.url;
  }

  parseWebhook(
    rawBody: string,
    headers: Record<string, string | undefined>,
  ): WebhookNotice | null {
    if (
      !stripeSignature.isValid(
        headers["stripe-signature"],
        rawBody,
        this.#webhookSecret,
        Math.floor(Date.now() / 1000),
      )
    ) {
      throw new WebhookSignatureError("invalid Stripe-Signature");
    }
    const event = JSON.parse(rawBody) as StripeEvent;
    if (event.livemode) return null;
    const object = event.data.object;
    if (SESSION_EVENTS.includes(event.type))
      return { eventId: event.id, sessionId: object.id };
    if (PAYMENT_EVENTS.includes(event.type)) {
      return object.payment_intent
        ? { eventId: event.id, paymentId: object.payment_intent }
        : null;
    }
    if (!SUBSCRIPTION_EVENTS.includes(event.type)) return null;
    const subscriptionId = event.type.startsWith("customer.subscription.")
      ? object.id
      : (object.subscription ??
        object.released_subscription ??
        object.parent?.subscription_details?.subscription ??
        null);
    return subscriptionId ? { eventId: event.id, subscriptionId } : null;
  }

  /** Creates the sandbox product once, so every price and plan change names the same product. */
  #ensureProduct(product: CatalogProduct): Promise<void> {
    const id = stripeProductId(product.id);
    let ready = this.#products.get(id);
    if (!ready) {
      ready = this.#createMissingProduct(id, product.title);
      ready.catch(() => this.#products.delete(id));
      this.#products.set(id, ready);
    }
    return ready;
  }

  async #createMissingProduct(id: string, name: string): Promise<void> {
    try {
      await this.#call("GET", `/products/${id}`);
    } catch (error) {
      if (!hasStatus(error, 404)) throw error;
      await this.#call("POST", "/products", {
        body: new URLSearchParams({ id, name }),
        idempotencyKey: `openiap-product-${id}`,
      });
    }
  }

  #subscriptionEvidence(
    subscription: StripeSubscription,
  ): SubscriptionEvidence {
    if (subscription.livemode)
      throw new Error("refusing a live-mode Stripe subscription");
    const item = subscription.items.data[0];
    const next = nextPhaseOf(subscription);
    const nextPrice = expanded(next?.items[0]?.price);
    const periodEnd = periodEndOf(subscription);
    return {
      subscriptionId: subscription.id,
      customerId: idOf(subscription.customer),
      accountId: subscription.metadata?.accountId ?? null,
      productId: item ? this.#catalogId(item.price) : null,
      status: subscription.status,
      startedAt: subscription.start_date
        ? subscription.start_date * 1000
        : null,
      currentPeriodEnd: periodEnd ? periodEnd * 1000 : null,
      cancelAtPeriodEnd: isCancelling(subscription),
      pendingProductId: nextPrice && this.#catalogId(nextPrice),
      pendingAt: next ? next.start_date * 1000 : null,
    };
  }

  #catalogId(price: StripePrice): string | null {
    const id = idOf(price.product);
    return (
      this.#catalog.find((product) => stripeProductId(product.id) === id)?.id ??
      null
    );
  }

  async #call<T>(
    method: "GET" | "POST" | "DELETE",
    path: string,
    options: {
      body?: URLSearchParams;
      idempotencyKey?: string;
      signal?: AbortSignal;
    } = {},
  ): Promise<T> {
    const response = await this.#fetch(`${API}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.#secretKey}`,
        // Also on a bodyless POST (/expire, /release, /finalize, /pay): Stripe's API spec expects a form body type.
        ...(options.body || method === "POST"
          ? { "content-type": "application/x-www-form-urlencoded" }
          : {}),
        ...(options.idempotencyKey
          ? { "idempotency-key": options.idempotencyKey }
          : {}),
      },
      body: options.body,
      signal: requestSignal(options.signal),
    });
    // A proxy may answer with HTML; the parse error then stands in for Stripe's.
    const body = (await response.json().catch((error: unknown) => ({
      error: { message: String(error) },
    }))) as T & {
      error?: { type?: string; code?: string; message?: string };
    };
    if (!response.ok || body.error) {
      const error = body.error ?? {};
      throw new StripeError(
        response.status,
        `Stripe ${method} ${path.split("?")[0]} failed: ${response.status} ${error.type ?? ""} ${error.code ?? ""} ${error.message ?? ""}`.trim(),
      );
    }
    return body;
  }
}

function hasStatus(error: unknown, status: number): boolean {
  return error instanceof StripeError && error.status === status;
}

function pathOf(subscriptionId: string): string {
  return `/subscriptions/${encodeURIComponent(subscriptionId)}`;
}

/** This server sells one plan per subscription. */
function itemOf(subscription: StripeSubscription): StripeSubscriptionItem {
  const [item] = subscription.items.data;
  if (!item) throw new Error(`subscription ${subscription.id} has no item`);
  return item;
}

/** Newer API versions keep the period on the item. */
function periodEndOf(subscription: StripeSubscription): number | null {
  return (
    subscription.items.data[0]?.current_period_end ??
    subscription.current_period_end ??
    null
  );
}

/** Whether the subscription ends with its current period; one with a later `cancel_at` still renews before it. */
function isCancelling(subscription: StripeSubscription): boolean {
  if (subscription.cancel_at_period_end) return true;
  const { cancel_at: cancelAt } = subscription;
  return (
    typeof cancelAt === "number" &&
    cancelAt <= (periodEndOf(subscription) ?? cancelAt)
  );
}

function planOf(product: CatalogProduct): Plan {
  return {
    productId: product.id,
    stripeProduct: stripeProductId(product.id),
    currency: product.currency,
    priceMinor: product.priceMinor,
    period: product.subscriptionPeriod,
  };
}

/** The phase after the schedule's own current one, not after the wall clock: a test clock runs ahead of it. */
function nextPhaseOf(
  subscription: StripeSubscription,
): StripeSchedulePhase | undefined {
  const schedule = openScheduleOf(subscription);
  const currentEnd =
    schedule?.current_phase?.end_date ?? Math.floor(Date.now() / 1000);
  return schedule?.phases.find((phase) => phase.start_date >= currentEnd);
}

/** The plan waiting for the renewal; its price must be expanded. */
function scheduledPlan(subscription: StripeSubscription): Plan | null {
  const next = nextPhaseOf(subscription);
  const price = expanded(next?.items[0]?.price);
  // This server schedules only whole-amount recurring prices.
  if (!price?.recurring || price.unit_amount === null) return null;
  const stripeProduct =
    typeof price.product === "string" ? price.product : price.product.id;
  return {
    productId: next?.metadata?.productId ?? stripeProduct,
    stripeProduct,
    currency: price.currency,
    priceMinor: price.unit_amount,
    period: price.recurring.interval,
  };
}

/** Inline price; recurring for subscriptions. */
function priceData(prefix: string, plan: Plan): Record<string, string> {
  return {
    [`${prefix}[currency]`]: plan.currency.toLowerCase(),
    [`${prefix}[unit_amount]`]: String(plan.priceMinor),
    [`${prefix}[product]`]: plan.stripeProduct,
    ...(plan.period ? { [`${prefix}[recurring][interval]`]: plan.period } : {}),
  };
}

/** The subscription's expanded schedule while it can still change the plan. */
function openScheduleOf(
  subscription: StripeSubscription,
): StripeSchedule | null {
  const schedule = expanded(subscription.schedule);
  return schedule && ["active", "not_started"].includes(schedule.status)
    ? schedule
    : null;
}

/** The object, or null where Stripe answered with only its id. */
function expanded<T extends object>(
  value: T | string | null | undefined,
): T | null {
  return typeof value === "object" ? value : null;
}

function idOf(
  value: string | { id: string } | null | undefined,
): string | null {
  return typeof value === "string" ? value : (value?.id ?? null);
}

function paymentStatusOf(
  session: StripeSession,
): ProviderEvidence["paymentStatus"] {
  if (session.status === "expired") return "expired";
  if (session.status === "open") return "open";
  if (session.payment_status === "paid") return "paid";
  // A subscription checkout has no payment intent: its first invoice and the subscription decide.
  if (session.mode === "subscription") {
    const subscription = expanded(session.subscription);
    const invoice = expanded(subscription?.latest_invoice);
    if (invoice?.status === "paid") return "paid";
    if (
      invoice?.status === "void" ||
      invoice?.status === "uncollectible" ||
      subscription?.status === "incomplete_expired" ||
      subscription?.status === "canceled"
    ) {
      return "failed";
    }
    return !invoice &&
      (subscription?.status === "active" || subscription?.status === "trialing")
      ? "paid"
      : "processing";
  }
  // A zero total has no payment intent, and Stripe says to fulfil it.
  if (session.payment_status === "no_payment_required") return "paid";
  const intentStatus = expanded(session.payment_intent)?.status;
  return intentStatus === "canceled" ||
    intentStatus === "requires_payment_method"
    ? "failed"
    : "processing";
}
