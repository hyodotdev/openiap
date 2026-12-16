import type { StoreIds } from "@hyodotdev/openiap-client-protocol";

import type { CatalogProduct } from "../model.ts";
import {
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
  latest_charge: { refunded: boolean; disputed: boolean } | string | null;
}

interface StripePrice {
  id: string;
  product: string | { id: string };
}

interface StripeSubscriptionItem {
  id: string;
  price: StripePrice;
  current_period_end?: number;
}

interface StripeSchedulePhase {
  start_date: number;
  end_date: number | null;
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
  payment_intent: { status: string } | string | null;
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
      parent?: { subscription_details?: { subscription?: string } } | null;
      /** On a charge and on a dispute. */
      payment_intent?: string | null;
    };
  };
}

/** Stripe product ids allow only [A-Za-z0-9_-], so catalog ids map to `dev_hyo_martie_premium`-style ids. */
export function stripeProductId(productId: string): string {
  return productId.replace(/[^A-Za-z0-9_-]/g, "_");
}

/** Stripe Checkout and Billing in test mode only: live keys and live objects are refused. */
export class StripeCheckoutProvider implements CheckoutProvider {
  readonly storeId = "stripe" satisfies (typeof StoreIds)["Stripe"];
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
      ...priceData("line_items[0][price_data]", product),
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
      {
        body: form,
        idempotencyKey: `openiap-attempt-${request.attemptId}`,
      },
    );
    if (!session.url)
      throw new Error("Stripe returned a session without a url");
    return { sessionId: session.id, url: session.url };
  }

  async retrieveSession(sessionId: string): Promise<ProviderEvidence> {
    const session = await this.#call<StripeSession>(
      "GET",
      `/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=payment_intent&expand[]=subscription&expand[]=subscription.latest_invoice`,
    );
    if (session.livemode)
      throw new Error("refusing a live-mode Stripe session");
    const metadata = session.metadata ?? {};
    const attemptId =
      session.client_reference_id &&
      session.client_reference_id === metadata.attemptId
        ? session.client_reference_id
        : null;
    return {
      sessionId: session.id,
      attemptId,
      accountId: metadata.accountId ?? null,
      productId: metadata.productId ?? null,
      amountMinor: session.amount_total,
      currency: session.currency,
      paymentStatus: paymentStatusOf(session),
      subscription:
        typeof session.subscription === "object" && session.subscription
          ? this.#subscriptionEvidence(session.subscription)
          : null,
    };
  }

  /** Stripe refuses to expire a session that is paid or already expired. */
  async cancelSession(sessionId: string): Promise<void> {
    await this.#call(
      "POST",
      `/checkout/sessions/${encodeURIComponent(sessionId)}/expire`,
    );
  }

  /** Stripe keeps ISK and UGX as two-decimal amounts although ISO 4217 gives them none. */
  minorDigits(currency: string): number | undefined {
    return ["ISK", "UGX"].includes(currency.toUpperCase()) ? 2 : undefined;
  }

  async retrieveSubscription(
    subscriptionId: string,
  ): Promise<SubscriptionEvidence> {
    const subscription = await this.#call<StripeSubscription>(
      "GET",
      `/subscriptions/${encodeURIComponent(subscriptionId)}?expand[]=schedule.phases.items.price`,
    );
    return this.#subscriptionEvidence(subscription);
  }

  async retrievePayment(paymentId: string): Promise<PaymentEvidence> {
    const id = encodeURIComponent(paymentId);
    const intent = await this.#call<StripePaymentIntent>(
      "GET",
      `/payment_intents/${id}?expand[]=latest_charge`,
    );
    if (intent.livemode) throw new Error("refusing a live-mode Stripe payment");
    const charge =
      typeof intent.latest_charge === "object" ? intent.latest_charge : null;
    let reversal: Reversal = charge?.refunded ? "refunded" : "none";
    if (reversal === "none" && charge?.disputed) {
      reversal = (await this.#disputeStands(id)) ? "disputed" : "none";
    }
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

  /** False once the merchant won the dispute or an inquiry closed. */
  async #disputeStands(paymentId: string): Promise<boolean> {
    let disputes;
    try {
      disputes = await this.#call<{ data: Array<{ status: string }> }>(
        "GET",
        `/disputes?payment_intent=${paymentId}&limit=1`,
      );
    } catch (error) {
      // A key without dispute access (a claimable sandbox's) cannot see one won, so the charge's own flag stands.
      if (String(error).includes(" 403 ")) return true;
      throw error;
    }
    return !["won", "warning_closed"].includes(disputes.data[0]?.status ?? "");
  }

  /** The subscription, if this invoice is its latest; an earlier period's invoice names none. */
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
    const subscription = await this.#call<StripeSubscription>(
      "GET",
      `/subscriptions/${encodeURIComponent(subscriptionId)}`,
    );
    return idOf(subscription.latest_invoice ?? null) === invoice.id
      ? subscriptionId
      : null;
  }

  async cancelSubscription(subscriptionId: string): Promise<void> {
    const subscription = await this.#call<StripeSubscription>(
      "GET",
      `/subscriptions/${encodeURIComponent(subscriptionId)}`,
    );
    // Stripe refuses to cancel twice.
    if (subscription.status === "canceled") return;
    await this.#call(
      "DELETE",
      `/subscriptions/${encodeURIComponent(subscriptionId)}`,
    );
  }

  async changeSubscription(
    subscriptionId: string,
    to: CatalogProduct,
    when: "now" | "renewal",
  ): Promise<void> {
    await this.#ensureProduct(to);
    const subscription = await this.#withSchedule(subscriptionId);
    const scheduled = openScheduleOf(subscription);
    const item = subscription.items.data[0];
    if (!item) throw new Error(`subscription ${subscriptionId} has no item`);
    // Choosing the current plan again only drops the scheduled change.
    if (this.#catalogId(item.price) === to.id) {
      if (scheduled) await this.#release(scheduled);
      return;
    }
    if (when === "now") {
      await this.#call("POST", `/subscriptions/${subscriptionId}`, {
        body: new URLSearchParams({
          "items[0][id]": item.id,
          ...priceData("items[0][price_data]", to),
          proration_behavior: "always_invoice",
          "metadata[productId]": to.id,
        }),
      });
      // Dropped only once the switch went through, so a refused one leaves the scheduled change in place.
      if (scheduled) await this.#release(scheduled);
      return;
    }
    // An earlier scheduled change is replaced in its own schedule, so it stays until the new one is accepted.
    const schedule =
      scheduled ??
      (await this.#call<StripeSchedule>("POST", "/subscription_schedules", {
        body: new URLSearchParams({ from_subscription: subscriptionId }),
      }));
    const current = schedule.current_phase ?? schedule.phases[0];
    if (!current?.end_date)
      throw new Error("the subscription has no current period to keep");
    await this.#call("POST", `/subscription_schedules/${schedule.id}`, {
      body: new URLSearchParams({
        end_behavior: "release",
        proration_behavior: "none",
        "phases[0][items][0][price]": item.price.id,
        "phases[0][items][0][quantity]": "1",
        "phases[0][start_date]": String(current.start_date),
        "phases[0][end_date]": String(current.end_date),
        ...priceData("phases[1][items][0][price_data]", to),
        "phases[1][items][0][quantity]": "1",
        // One period on the new plan, then the schedule releases the subscription to renew as is.
        "phases[1][duration][interval]": to.subscriptionPeriod ?? "month",
        "phases[1][duration][interval_count]": "1",
        "phases[1][metadata][productId]": to.id,
      }),
    });
  }

  async setWillRenew(
    subscriptionId: string,
    willRenew: boolean,
  ): Promise<void> {
    // Stripe refuses cancel_at_period_end on a scheduled subscription; cancelling drops the scheduled change.
    if (!willRenew) await this.#releaseSchedule(subscriptionId);
    await this.#call("POST", `/subscriptions/${subscriptionId}`, {
      body: new URLSearchParams({
        cancel_at_period_end: String(!willRenew),
      }),
    });
  }

  /** Releases the subscription's open schedule, if any. */
  async #releaseSchedule(subscriptionId: string): Promise<void> {
    const schedule = openScheduleOf(await this.#withSchedule(subscriptionId));
    if (schedule) await this.#release(schedule);
  }

  #withSchedule(subscriptionId: string): Promise<StripeSubscription> {
    return this.#call<StripeSubscription>(
      "GET",
      `/subscriptions/${encodeURIComponent(subscriptionId)}?expand[]=schedule`,
    );
  }

  async #release(schedule: StripeSchedule): Promise<void> {
    await this.#call("POST", `/subscription_schedules/${schedule.id}/release`);
  }

  /** Moves the period end to now; Stripe's own scheduler then renews (on the scheduled plan if any) or ends the subscription. */
  async #renewNow(subscriptionId: string, pollMs: number): Promise<void> {
    const path = `/subscriptions/${encodeURIComponent(subscriptionId)}`;
    const subscription = await this.#call<StripeSubscription>(
      "GET",
      `${path}?expand[]=schedule.phases.items.price`,
    );
    const item = subscription.items.data[0];
    if (!item) throw new Error(`subscription ${subscriptionId} has no item`);
    const pending = this.#subscriptionEvidence(subscription).pendingProductId;
    const to = this.#catalog.find((product) => product.id === pending);
    await this.#releaseSchedule(subscriptionId);
    const since = Math.floor(Date.now() / 1000);
    // A trial ending in seconds ends the period without proration; the plan switch rides along, as at a real renewal.
    await this.#call("POST", path, {
      body: new URLSearchParams({
        trial_end: String(since + 5),
        proration_behavior: "none",
        ...(to
          ? {
              "items[0][id]": item.id,
              ...priceData("items[0][price_data]", to),
              "metadata[productId]": to.id,
            }
          : {}),
      }),
    });
    // Stripe's scheduler takes from one to several minutes; one deadline covers the waits and the calls.
    const signal = AbortSignal.timeout(RENEWAL_LIMIT_MS);
    while (!signal.aborted) {
      await new Promise((resolve) => setTimeout(resolve, pollMs));
      const now = await this.#call<StripeSubscription>(
        "GET",
        `${path}?expand[]=latest_invoice`,
        { signal },
      );
      if (now.status === "canceled") return;
      const invoice =
        typeof now.latest_invoice === "object" ? now.latest_invoice : null;
      if (
        invoice?.billing_reason === "subscription_cycle" &&
        invoice.created >= since
      ) {
        // Stripe keeps a renewal invoice in draft for about an hour; collect it now as it would then.
        const invoicePath = `/invoices/${invoice.id}`;
        if (invoice.status === "draft")
          await this.#call("POST", `${invoicePath}/finalize`, { signal });
        if (invoice.status !== "paid")
          await this.#call("POST", `${invoicePath}/pay`, { signal });
        return;
      }
    }
    throw new Error(`Stripe did not renew ${subscriptionId} in time`);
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
        object.parent?.subscription_details?.subscription ??
        null);
    return subscriptionId ? { eventId: event.id, subscriptionId } : null;
  }

  /** Creates the sandbox product once, so every price and plan change names the same product. */
  #ensureProduct(product: CatalogProduct): Promise<void> {
    const id = stripeProductId(product.id);
    let ready = this.#products.get(id);
    if (!ready) {
      ready = (async () => {
        try {
          await this.#call("GET", `/products/${id}`);
        } catch (error) {
          if (!String(error).includes("404")) throw error;
          await this.#call("POST", "/products", {
            body: new URLSearchParams({ id, name: product.title }),
            idempotencyKey: `openiap-product-${id}`,
          });
        }
      })();
      ready.catch(() => this.#products.delete(id));
      this.#products.set(id, ready);
    }
    return ready;
  }

  #subscriptionEvidence(
    subscription: StripeSubscription,
  ): SubscriptionEvidence {
    if (subscription.livemode)
      throw new Error("refusing a live-mode Stripe subscription");
    const item = subscription.items.data[0];
    const live = openScheduleOf(subscription);
    // The schedule's own current phase, not the wall clock: a test clock runs ahead of it.
    const currentEnd =
      live?.current_phase?.end_date ?? Math.floor(Date.now() / 1000);
    const next = live?.phases.find((phase) => phase.start_date >= currentEnd);
    const nextPrice = next?.items[0]?.price;
    const periodEnd =
      item?.current_period_end ?? subscription.current_period_end;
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
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      pendingProductId:
        nextPrice && typeof nextPrice === "object"
          ? this.#catalogId(nextPrice)
          : null,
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
      signal: options.signal,
    });
    const body = (await response.json()) as T & {
      error?: { type?: string; code?: string; message?: string };
    };
    if (!response.ok) {
      const error = body.error ?? {};
      throw new Error(
        `Stripe ${method} ${path.split("?")[0]} failed: ${response.status} ${error.type ?? ""} ${error.code ?? ""} ${error.message ?? ""}`.trim(),
      );
    }
    return body;
  }
}

/** Inline price for one catalog product; recurring for subscriptions. */
function priceData(
  prefix: string,
  product: CatalogProduct,
): Record<string, string> {
  return {
    [`${prefix}[currency]`]: product.currency.toLowerCase(),
    [`${prefix}[unit_amount]`]: String(product.priceMinor),
    [`${prefix}[product]`]: stripeProductId(product.id),
    ...(product.subscriptionPeriod
      ? { [`${prefix}[recurring][interval]`]: product.subscriptionPeriod }
      : {}),
  };
}

/** The subscription's expanded schedule while it can still change the plan. */
function openScheduleOf(
  subscription: StripeSubscription,
): StripeSchedule | null {
  const { schedule } = subscription;
  return typeof schedule === "object" &&
    schedule &&
    ["active", "not_started"].includes(schedule.status)
    ? schedule
    : null;
}

function idOf(value: string | { id: string } | null): string | null {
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
    const subscription =
      typeof session.subscription === "object" ? session.subscription : null;
    const invoice =
      typeof subscription?.latest_invoice === "object"
        ? subscription.latest_invoice
        : null;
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
  const intent = session.payment_intent;
  const intentStatus =
    typeof intent === "object" && intent ? intent.status : null;
  return intentStatus === "canceled" ||
    intentStatus === "requires_payment_method"
    ? "failed"
    : "processing";
}
