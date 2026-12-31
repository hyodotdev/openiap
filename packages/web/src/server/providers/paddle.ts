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
  type Reversal,
  type SubscriptionEvidence,
  type WebhookNotice,
} from "../provider.ts";
import { hmacSignature } from "../signature.ts";
import { PADDLE_CHECKOUT_PAGE } from "./paddle-checkout-page.ts";

const API = "https://sandbox-api.paddle.com";
/** Where the server serves the page that opens Paddle's checkout. */
export const PADDLE_CHECKOUT_PATH = "/paddle/checkout";

/** Events of a transaction; one from a checkout is the session, one a subscription made only says "re-read it". */
const TRANSACTION_EVENTS = new Set([
  "transaction.paid",
  "transaction.completed",
  "transaction.payment_failed",
  "transaction.past_due",
  "transaction.canceled",
]);
/** Events that only say "re-read this subscription". */
const SUBSCRIPTION_EVENTS = new Set([
  "subscription.created",
  "subscription.activated",
  "subscription.updated",
  "subscription.canceled",
  "subscription.past_due",
  "subscription.paused",
  "subscription.resumed",
  "subscription.trialing",
]);
/** Events that only say "re-read this payment": a refund or chargeback, created or decided. */
const PAYMENT_EVENTS = new Set(["adjustment.created", "adjustment.updated"]);
/** Payment attempts that are neither settled nor waiting for the buyer. */
const PENDING_PAYMENTS = new Set([
  "authorized",
  "authorized_flagged",
  "pending_no_action_required",
]);
/** Billed states; a draft or cancelled transaction bills nothing. */
const BILLED_STATUSES = "billed,paid,completed,past_due";
/** Origins that bill the plan; a one-off charge or a payment-method update does not. */
const PLAN_ORIGINS = "api,web,subscription_recurring,subscription_update";

type CustomData = Record<string, unknown> | null;

interface PaddlePrice {
  id: string;
  custom_data: CustomData;
  /** Null for a one-time price. */
  billing_cycle: object | null;
}

interface PaddleItem {
  quantity: number;
  price: PaddlePrice;
}

interface PaddleTransaction {
  id: string;
  status:
    | "draft"
    | "ready"
    | "billed"
    | "paid"
    | "completed"
    | "canceled"
    | "past_due";
  subscription_id: string | null;
  custom_data: CustomData;
  currency_code: string | null;
  items: PaddleItem[];
  details?: { totals?: { total: string; currency_code: string } } | null;
  /** Newest first. */
  payments?: Array<{ status: string }>;
}

interface PaddleSubscription {
  id: string;
  status: "active" | "canceled" | "past_due" | "paused" | "trialing";
  customer_id: string | null;
  custom_data: CustomData;
  started_at: string | null;
  next_billed_at: string | null;
  canceled_at: string | null;
  current_billing_period: { starts_at: string; ends_at: string } | null;
  scheduled_change: {
    action: "cancel" | "pause" | "resume";
    effective_at: string;
  } | null;
  items: PaddleItem[];
}

interface PaddleAdjustment {
  id: string;
  action: string;
  type: "full" | "partial" | null;
  status: "pending_approval" | "approved" | "rejected" | "reversed";
  created_at?: string | null;
  totals?: { total: string } | null;
}

interface PaddleEvent {
  event_id: string;
  event_type: string;
  data: {
    id: string;
    /** On a transaction. */
    origin?: string;
    subscription_id?: string | null;
    /** On an adjustment. */
    transaction_id?: string;
  };
}

/** A refund of the whole amount made in Paddle's dashboard is typed `partial`, so the approved refunds are summed too. */
function isFullyRefunded(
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
function isChargedBack(adjustments: PaddleAdjustment[]): boolean {
  const newest = (actions: Set<string>): number =>
    Math.max(
      ...adjustments
        .filter(
          (adjustment) =>
            adjustment.status === "approved" && actions.has(adjustment.action),
        )
        .map((adjustment) => toMs(adjustment.created_at) ?? 0),
    );
  return newest(CHARGEBACKS) > newest(CHARGEBACK_REVERSALS);
}

/** A refund in full outlasts any chargeback. */
function reversalOf(
  transaction: PaddleTransaction,
  adjustments: PaddleAdjustment[],
): Reversal {
  if (isFullyRefunded(transaction, adjustments)) return "refunded";
  return isChargedBack(adjustments) ? "disputed" : "none";
}

/** Paddle's `ts=<unix>;h1=<hex hmac of "ts:body">` scheme; its SDKs allow five seconds, this allows five minutes as for Stripe. */
export const paddleSignature = hmacSignature({
  time: "ts",
  digest: "h1",
  separator: ";",
  join: ":",
});

/** Paddle Billing in the sandbox only: Paddle marks no object or event as live, so the sandbox key and the sandbox host are the boundary. */
export class PaddleCheckoutProvider implements CheckoutProvider {
  readonly storeId = "paddle" satisfies (typeof StoreIds)["Paddle"];
  readonly environment = "sandbox";
  readonly #apiKey: string;
  readonly #webhookSecret: string;
  readonly #clientToken: string;
  readonly #checkoutUrl: string;
  readonly #fetch: typeof fetch;
  readonly #catalog: CatalogProduct[];

  constructor(options: {
    apiKey: string;
    webhookSecret: string;
    /** Paddle.js needs a client-side token to open the checkout. */
    clientToken: string;
    /** This server's PADDLE_CHECKOUT_PATH page, as the buyer's browser reaches it. */
    checkoutUrl: string;
    catalog: CatalogProduct[];
    fetch?: typeof fetch;
  }) {
    // Keys made before May 2025 name no environment, so only the pdl_sdbx_ format is accepted.
    if (!options.apiKey.startsWith("pdl_sdbx_apikey_")) {
      throw new Error(
        "PADDLE_API_KEY must be a sandbox key (pdl_sdbx_apikey_)",
      );
    }
    if (!options.webhookSecret.startsWith("pdl_ntfset_")) {
      throw new Error(
        "PADDLE_WEBHOOK_SECRET must be a pdl_ntfset_ endpoint secret key",
      );
    }
    if (!/^test_[A-Za-z0-9]+$/.test(options.clientToken)) {
      throw new Error(
        "PADDLE_CLIENT_TOKEN must be a sandbox client-side token: test_, then letters and digits",
      );
    }
    this.#apiKey = options.apiKey;
    this.#webhookSecret = options.webhookSecret;
    this.#clientToken = options.clientToken;
    this.#checkoutUrl = options.checkoutUrl;
    this.#catalog = options.catalog;
    this.#fetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  /** The page behind `checkoutUrl`: it loads Paddle.js in sandbox mode and opens the transaction named in `_ptxn`. */
  checkoutPage(): { contentType: string; body: string } {
    return {
      contentType: "text/html; charset=utf-8",
      body: PADDLE_CHECKOUT_PAGE.replace(
        "__PADDLE_CLIENT_TOKEN__",
        this.#clientToken,
      ),
    };
  }

  async createSession(
    request: CheckoutSessionRequest,
  ): Promise<CheckoutSession> {
    const { product } = request;
    const transaction = await this.#call<PaddleTransaction>(
      "POST",
      "/transactions",
      {
        items: [inlineItem(product)],
        currency_code: product.currency.toUpperCase(),
        collection_mode: "automatic",
        // Paddle copies a transaction's custom data to the subscription it creates, so that carries the binding too.
        custom_data: {
          attemptId: request.attemptId,
          accountId: request.accountId,
          productId: product.id,
        },
      },
    );
    // Paddle hosts the payment form but not a page for it: the buyer opens this server's page, which runs Paddle.js.
    const url = new URL(this.#checkoutUrl);
    url.searchParams.set("_ptxn", transaction.id);
    url.searchParams.set("success", request.successUrl);
    url.searchParams.set("cancel", request.cancelUrl);
    return { sessionId: transaction.id, url: url.href };
  }

  async retrieveSession(sessionId: string): Promise<ProviderEvidence> {
    const transaction = await this.#call<PaddleTransaction>(
      "GET",
      `/transactions/${encodeURIComponent(sessionId)}`,
    );
    const custom = transaction.custom_data ?? {};
    const item =
      transaction.items.length === 1 ? transaction.items[0] : undefined;
    const product =
      item?.quantity === 1 ? this.#productOf(item.price) : undefined;
    const subscription = transaction.subscription_id
      ? await this.retrieveSubscription(transaction.subscription_id)
      : null;
    const totals = transaction.details?.totals;
    // Asked of the prices, not the catalog: Paddle also starts a subscription for a plan the catalog lacks.
    const isRecurring = transaction.items.some(
      ({ price }) => price.billing_cycle,
    );
    const paymentStatus = paymentStatusOf(
      transaction,
      isRecurring && !subscription,
    );
    return {
      sessionId: transaction.id,
      attemptId: text(custom.attemptId),
      accountId: text(custom.accountId),
      // A checkout edited in the browser, in its items or with a hold this adapter puts only on subscriptions, names no product.
      productId:
        product &&
        product.id === custom.productId &&
        !custom.heldProductId &&
        !custom.heldUntil
          ? product.id
          : null,
      // The inline price is tax-inclusive, so the total charged is the catalog price in every country.
      amountMinor: totals ? Number(totals.total) : null,
      currency: totals?.currency_code ?? transaction.currency_code,
      paymentStatus,
      subscription,
      reversal:
        paymentStatus === "paid"
          ? reversalOf(transaction, await this.#adjustments(transaction.id))
          : "none",
    };
  }

  /** Paddle cancels a draft or ready transaction when `status` is the only field sent, and refuses a paid one. */
  async cancelSession(sessionId: string): Promise<void> {
    await this.#call(
      "PATCH",
      `/transactions/${encodeURIComponent(sessionId)}`,
      { status: "canceled" },
    );
  }

  async retrieveSubscription(
    subscriptionId: string,
  ): Promise<SubscriptionEvidence> {
    return this.#subscriptionEvidence(await this.#subscription(subscriptionId));
  }

  async retrievePayment(paymentId: string): Promise<PaymentEvidence> {
    const transaction = await this.#call<PaddleTransaction>(
      "GET",
      `/transactions/${encodeURIComponent(paymentId)}`,
    );
    const reversal = reversalOf(
      transaction,
      await this.#adjustments(transaction.id),
    );
    const subscriptionId = transaction.subscription_id;
    if (!subscriptionId)
      return { sessionId: transaction.id, subscriptionId: null, reversal };
    return {
      sessionId: null,
      subscriptionId: (await this.#isLatestBilled(
        transaction.id,
        subscriptionId,
      ))
        ? subscriptionId
        : null,
      reversal,
    };
  }

  /** Every adjustment of a transaction: Paddle lists at most 50 at a time, and refunds are summed. */
  async #adjustments(transactionId: string): Promise<PaddleAdjustment[]> {
    const all: PaddleAdjustment[] = [];
    let after = "";
    for (;;) {
      const page = await this.#page<PaddleAdjustment[]>(
        "GET",
        `/adjustments?transaction_id=${encodeURIComponent(transactionId)}&per_page=50${after}`,
      );
      all.push(...page.data);
      const last = page.data.at(-1);
      if (!page.hasMore || !last) return all;
      after = `&after=${encodeURIComponent(last.id)}`;
    }
  }

  /** Whether this transaction is the newest one that billed the plan; an earlier period's or an extra's is not. */
  async #isLatestBilled(
    transactionId: string,
    subscriptionId: string,
  ): Promise<boolean> {
    const query = new URLSearchParams({
      subscription_id: subscriptionId,
      status: BILLED_STATUSES,
      origin: PLAN_ORIGINS,
      order_by: "billed_at[DESC]",
      per_page: "1",
    });
    const latest = await this.#call<Array<{ id: string }>>(
      "GET",
      `/transactions?${query}`,
    );
    return latest[0]?.id === transactionId;
  }

  async cancelSubscription(subscriptionId: string): Promise<void> {
    const subscription = await this.#subscription(subscriptionId);
    // Paddle refuses to cancel twice.
    if (subscription.status === "canceled") return;
    await this.#call("POST", `${pathOf(subscriptionId)}/cancel`, {
      effective_from: "immediately",
    });
  }

  async changeSubscription(
    subscriptionId: string,
    to: CatalogProduct,
    when: "now" | "renewal",
  ): Promise<void> {
    const subscription = await this.#subscription(subscriptionId);
    // Paddle keeps one scheduled change, so the plan cannot change next to a cancel.
    if (isCancelling(subscription))
      throw new Error(
        `subscription ${subscriptionId} has a scheduled cancel; turn renewal back on before changing the plan`,
      );
    const billed = this.#billedPlan(subscription);
    const held = this.#held(subscription);
    const current = held?.product ?? billed;
    // Choosing the current plan again only drops the waiting change.
    if (current?.id === to.id) {
      if (held) await this.#replacePlan(subscription, held.product, null);
      else await this.#keepDate(subscription);
      return;
    }
    if (when === "now") return this.#switchNow(subscription, to);
    // Without a catalog plan to keep until the renewal, the swap would take effect now.
    if (!current)
      throw new Error(`subscription ${subscriptionId} bills no catalog plan`);
    const waits =
      held && billed?.id === to.id && !subscription.custom_data?.droppingHeld;
    // A change that already waits may only miss its date, after an update that failed halfway.
    if (waits) await this.#keepDate(subscription);
    else await this.#replacePlan(subscription, to, current.id);
  }

  /** Switches with a prorated charge; a refused switch leaves a waiting change in place. */
  async #switchNow(
    subscription: PaddleSubscription,
    to: CatalogProduct,
  ): Promise<void> {
    const held = this.#held(subscription);
    const waiting = this.#billedPlan(subscription);
    try {
      // Paddle prorates from the plan it bills, so the plan the buyer paid for comes back first.
      const paid = held
        ? await this.#replacePlan(subscription, held.product, null)
        : await this.#keepDate(subscription);
      await this.#call("PATCH", pathOf(subscription.id), {
        items: [inlineItem(to)],
        proration_billing_mode: "prorated_immediately",
        // The charge starts a period of its own, so the date kept for an earlier change no longer counts.
        custom_data: {
          ...paid.custom_data,
          productId: to.id,
          heldUntil: null,
        },
      });
    } catch (error) {
      if (held && waiting)
        await this.#holdAgain(subscription.id, held.product, waiting).catch(
          (lost) => {
            throw new Error(
              `${String(error)}; the change to ${waiting.id} at the renewal was lost: ${String(lost)}`,
            );
          },
        );
      throw error;
    }
  }

  /** Puts a waiting change back after a refused switch, unless the switch that seemed to fail went through. */
  async #holdAgain(
    subscriptionId: string,
    current: CatalogProduct,
    waiting: CatalogProduct,
  ): Promise<void> {
    const now = await this.#subscription(subscriptionId);
    if (this.#billedPlan(now)?.id === current.id)
      await this.#replacePlan(now, waiting, current.id);
  }

  /** Swaps the plan now, unbilled, and keeps the paid-through date; the buyer keeps `heldProductId` until then. */
  async #replacePlan(
    subscription: PaddleSubscription,
    to: CatalogProduct,
    heldProductId: string | null,
  ): Promise<PaddleSubscription> {
    // A scheduled cancel or pause hangs on the billing date this moves, so the change is refused rather than risked.
    if (subscription.scheduled_change) {
      throw new Error(
        `subscription ${subscription.id} has a scheduled ${subscription.scheduled_change.action}; Paddle cannot also hold a plan change for the renewal`,
      );
    }
    const paidThrough =
      keptDate(subscription) ?? subscription.current_billing_period?.ends_at;
    if (!paidThrough)
      throw new Error("the subscription has no current period to keep");
    const updated = await this.#call<PaddleSubscription>(
      "PATCH",
      pathOf(subscription.id),
      {
        next_billed_at: paidThrough,
        proration_billing_mode: "do_not_bill",
        items: [inlineItem(to)],
        // An explicit null clears a marker whether Paddle merges or replaces custom data.
        custom_data: {
          ...subscription.custom_data,
          productId: to.id,
          heldProductId,
          heldUntil: paidThrough,
          droppingHeld: null,
        },
      },
    );
    // Until the date is back the new plan bills too early, so a failure is tried once more.
    return this.#keepDate(updated, paidThrough).catch(() =>
      this.#keepDate(updated, paidThrough),
    );
  }

  /** Puts the paid-through date back, since Paddle restarts the period for a new billing interval. */
  async #keepDate(
    subscription: PaddleSubscription,
    paidThrough = keptDate(subscription),
  ): Promise<PaddleSubscription> {
    if (
      !paidThrough ||
      subscription.scheduled_change ||
      toMs(subscription.next_billed_at) === toMs(paidThrough)
    )
      return subscription;
    return this.#call<PaddleSubscription>("PATCH", pathOf(subscription.id), {
      next_billed_at: paidThrough,
      proration_billing_mode: "do_not_bill",
    });
  }

  async setWillRenew(
    subscriptionId: string,
    willRenew: boolean,
  ): Promise<void> {
    const subscription = await this.#subscription(subscriptionId);
    if (willRenew) return this.#resume(subscription);
    if (isCancelling(subscription)) return;
    // A waiting change stays in place until Paddle took the cancel, and is not reported after that.
    await this.#keepDate(subscription);
    await this.#call("POST", `${pathOf(subscriptionId)}/cancel`, {
      effective_from: "next_billing_period",
    });
  }

  /** Takes a cancel back, and with it the change that waited for the renewal, as Stripe drops it. */
  async #resume(subscription: PaddleSubscription): Promise<void> {
    const held = this.#held(subscription);
    let dropping = Boolean(subscription.custom_data?.droppingHeld);
    let renewing = subscription;
    if (isCancelling(subscription)) {
      // Paddle takes the cancel back only on its own, so a mark lets a retry finish the drop.
      if (held && !dropping)
        await this.#call("PATCH", pathOf(subscription.id), {
          custom_data: { ...subscription.custom_data, droppingHeld: true },
        });
      dropping = true;
      renewing = await this.#call<PaddleSubscription>(
        "PATCH",
        pathOf(subscription.id),
        { scheduled_change: null },
      );
    }
    if (held && dropping) await this.#replacePlan(renewing, held.product, null);
    else await this.#keepDate(renewing);
  }

  /** Paddle's customer portal, signed in as the customer; it has no return URL to send the buyer back to. */
  async createManagementUrl(
    customerId: string,
    _returnUrl: string,
  ): Promise<string> {
    const portal = await this.#call<{
      urls: { general: { overview: string } };
    }>(
      "POST",
      `/customers/${encodeURIComponent(customerId)}/portal-sessions`,
      {},
    );
    return portal.urls.general.overview;
  }

  parseWebhook(
    rawBody: string,
    headers: Record<string, string | undefined>,
  ): WebhookNotice | null {
    if (
      !paddleSignature.isValid(
        headers["paddle-signature"],
        rawBody,
        this.#webhookSecret,
        Math.floor(Date.now() / 1000),
      )
    ) {
      throw new WebhookSignatureError("invalid Paddle-Signature");
    }
    const event = JSON.parse(rawBody) as PaddleEvent;
    const eventId = event.event_id;
    const { data } = event;
    if (SUBSCRIPTION_EVENTS.has(event.event_type))
      return { eventId, subscriptionId: data.id };
    if (PAYMENT_EVENTS.has(event.event_type))
      return data.transaction_id
        ? { eventId, paymentId: data.transaction_id }
        : null;
    if (!TRANSACTION_EVENTS.has(event.event_type)) return null;
    // A renewal, plan change, or one-time charge belongs to its subscription, not to a checkout.
    if (data.origin?.startsWith("subscription_"))
      return data.subscription_id
        ? { eventId, subscriptionId: data.subscription_id }
        : null;
    return { eventId, sessionId: data.id };
  }

  #subscription(subscriptionId: string): Promise<PaddleSubscription> {
    return this.#call<PaddleSubscription>("GET", pathOf(subscriptionId));
  }

  #subscriptionEvidence(
    subscription: PaddleSubscription,
  ): SubscriptionEvidence {
    const billed = this.#billedPlan(subscription);
    const held = this.#held(subscription);
    const cancelling = isCancelling(subscription);
    // A cancelled subscription renews on no plan, so a change still held is not reported.
    const waiting = cancelling ? null : held;
    return {
      subscriptionId: subscription.id,
      customerId: subscription.customer_id,
      accountId: text(subscription.custom_data?.accountId),
      productId: (held?.product ?? billed)?.id ?? null,
      // Paddle's five states carry the names the server already uses.
      status: subscription.status,
      startedAt: toMs(subscription.started_at),
      // A cancelled subscription has no period left; it ended when it was cancelled.
      currentPeriodEnd: toMs(
        subscription.current_billing_period?.ends_at ??
          subscription.canceled_at,
      ),
      cancelAtPeriodEnd: cancelling,
      pendingProductId: (waiting && billed?.id) ?? null,
      pendingAt: waiting?.until ?? null,
    };
  }

  /** The plan Paddle bills at the next renewal. */
  #billedPlan(subscription: PaddleSubscription): CatalogProduct | undefined {
    const [item] = subscription.items;
    return item && this.#productOf(item.price);
  }

  /** The plan the buyer keeps until the renewal, while a change made by `#replacePlan` waits for it. */
  #held(
    subscription: PaddleSubscription,
  ): { product: CatalogProduct; until: number } | null {
    const custom = subscription.custom_data ?? {};
    const until = toMs(keptDate(subscription));
    const product = this.#catalog.find(
      (entry) => entry.id === custom.heldProductId,
    );
    return product && until !== null ? { product, until } : null;
  }

  #productOf(price: PaddlePrice): CatalogProduct | undefined {
    const id = price.custom_data?.productId;
    return this.#catalog.find((product) => product.id === id);
  }

  async #call<T>(
    method: "GET" | "POST" | "PATCH",
    path: string,
    body?: unknown,
  ): Promise<T> {
    return (await this.#page<T>(method, path, body)).data;
  }

  async #page<T>(
    method: "GET" | "POST" | "PATCH",
    path: string,
    body?: unknown,
  ): Promise<{ data: T; hasMore: boolean }> {
    const response = await this.#fetch(`${API}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.#apiKey}`,
        "paddle-version": "1",
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: requestSignal(),
    });
    // A proxy may answer with HTML; the parse error then stands in for Paddle's.
    const payload = (await response
      .json()
      .catch((error: unknown) => ({ error: { detail: String(error) } }))) as {
      data?: T;
      meta?: { pagination?: { has_more?: boolean } };
      error?: { type?: string; code?: string; detail?: string };
    };
    if (!response.ok || payload.data === undefined) {
      const error = payload.error ?? {};
      throw new Error(
        `Paddle ${method} ${path.split("?")[0]} failed: ${response.status} ${error.type ?? ""} ${error.code ?? ""} ${error.detail ?? ""}`.trim(),
      );
    }
    return {
      data: payload.data,
      hasMore: payload.meta?.pagination?.has_more === true,
    };
  }
}

/** One inline (non-catalog) item, so the sandbox needs no products or prices; recurring for subscriptions. */
function inlineItem(product: CatalogProduct): Record<string, unknown> {
  return {
    quantity: 1,
    price: {
      description: product.id,
      name: product.title,
      unit_price: {
        amount: String(product.priceMinor),
        currency_code: product.currency.toUpperCase(),
      },
      // Tax-inclusive: the buyer pays the catalog price, and Paddle takes the tax out of it.
      tax_mode: "internal",
      billing_cycle: product.subscriptionPeriod
        ? { interval: product.subscriptionPeriod, frequency: 1 }
        : null,
      quantity: { minimum: 1, maximum: 1 },
      // The only link from a Paddle price back to the catalog.
      custom_data: { productId: product.id },
      product: {
        name: product.title,
        description: product.description,
        tax_category: "standard",
      },
    },
  };
}

function isCancelling(subscription: PaddleSubscription): boolean {
  return subscription.scheduled_change?.action === "cancel";
}

function pathOf(subscriptionId: string): string {
  return `/subscriptions/${encodeURIComponent(subscriptionId)}`;
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** The paid-through date `#replacePlan` wrote down, while it is still ahead. */
function keptDate(subscription: PaddleSubscription): string | null {
  const until = text(subscription.custom_data?.heldUntil);
  return Date.now() < (toMs(until) ?? 0) ? until : null;
}

function toMs(value: string | null | undefined): number | null {
  const ms = Date.parse(value ?? "");
  return Number.isNaN(ms) ? null : ms;
}

function paymentStatusOf(
  transaction: PaddleTransaction,
  awaitsSubscription: boolean,
): ProviderEvidence["paymentStatus"] {
  switch (transaction.status) {
    case "paid":
    case "completed":
      // Paddle creates the subscription after the payment; until then there is nothing to grant.
      return awaitsSubscription ? "processing" : "paid";
    case "canceled":
      return "expired";
    case "past_due":
      return "failed";
    default:
      // A declined card leaves the transaction open: the buyer can pay again in the same checkout.
      return PENDING_PAYMENTS.has(transaction.payments?.[0]?.status ?? "")
        ? "processing"
        : "open";
  }
}
