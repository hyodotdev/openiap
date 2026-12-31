import { randomBytes } from "node:crypto";

import { isAccountId } from "../core/example-flows.ts";
import {
  TERMINAL_STATUSES,
  type ActiveSubscription,
  type PurchaseAttempt,
  type PurchaseWeb,
} from "../core/types.ts";
import { isAllowedReturnUrl, isLoopbackHost } from "./hosts.ts";
import {
  failure,
  html,
  json,
  redirect,
  type HttpResult,
  type RequestHeaders,
} from "./http.ts";
import {
  isStale,
  Ledger,
  snapshotOf,
  type AttemptRecord,
  type LedgerStore,
  type PurchaseRecord,
  type SubscriptionRecord,
} from "./ledger.ts";
import type { CatalogProduct, SubscriptionSnapshot } from "./model.ts";
import type { CheckoutProvider, CheckoutSession } from "./provider.ts";
import { ProviderReads } from "./provider-reads.ts";
import { Turns } from "./turns.ts";
import { Webhooks, type PurchaseHooks } from "./webhooks.ts";
import { toActiveSubscription, toCheckoutProduct, toPurchase } from "./wire.ts";

/** Names the app account a request acts for, from the app's own session; null refuses the request. */
export type Authenticate = (
  headers: RequestHeaders,
) => string | null | Promise<string | null>;

export interface CheckoutServerOptions extends PurchaseHooks {
  publicUrl: string;
  store: LedgerStore;
  catalog: CatalogProduct[];
  provider: CheckoutProvider;
  authenticate: Authenticate;
  /** Pages served beside the API, by path. */
  assets?: ReadonlyMap<string, { contentType: string; body: string }>;
  /** Also accepts `http` loopback return URLs, which a desktop app's own listener needs. */
  allowLoopbackReturn?: boolean;
  log?: (line: string) => void;
}

/** A request's parsed JSON body. */
type Input = Record<string, unknown>;

const ACCOUNT_HEADER = "x-openiap-account";

/** Any of these says a tunnel or proxy brought the request. */
const FORWARDED_HEADERS = [
  "forwarded",
  "via",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-real-ip",
];

/** Development only: trusts the account named in `x-openiap-account` on a request made to this computer. Give a tunnel or proxy a `webhooksOnly` port, since one that adds no header cannot be told apart. */
export const devAccountHeader: Authenticate = (headers) => {
  if (FORWARDED_HEADERS.some((name) => headers[name])) return null;
  if (!isLoopbackHost(headers.host)) return null;
  const accountId = headers[ACCOUNT_HEADER];
  return accountId && isAccountId(accountId) ? accountId : null;
};

/** Hosted-checkout server: creates attempts, confirms with the provider, grants once, revokes on refund or dispute. */
export class CheckoutServer {
  readonly ledger: Ledger;
  readonly #options: CheckoutServerOptions;
  readonly #log: (line: string) => void;
  readonly #reads: ProviderReads;
  readonly #webhooks: Webhooks;
  readonly #turns = new Turns();

  constructor(options: CheckoutServerOptions) {
    const { publicUrl, provider, log = () => {} } = options;
    if (!/^https?:\/\//i.test(publicUrl) || !URL.canParse(publicUrl))
      throw new Error(`publicUrl must be an http or https URL: ${publicUrl}`);
    const ledger = new Ledger(options.store);
    this.#options = options;
    this.ledger = ledger;
    this.#log = log;
    this.#reads = new ProviderReads({
      ledger,
      provider,
      log,
      // Money taken with nothing granted must be seen even when no log was given.
      alert: options.log ?? ((line) => console.error(line)),
    });
    this.#webhooks = new Webhooks({
      ledger,
      provider,
      reads: this.#reads,
      hooks: options,
      log,
    });
  }

  get publicUrl(): string {
    return this.#options.publicUrl;
  }

  /** Never throws: an unexpected failure is logged and answered with a fixed 500. */
  async handle(
    method: string,
    url: URL,
    headers: RequestHeaders,
    body: string,
  ): Promise<HttpResult> {
    try {
      return await this.#route(method, url, headers, body);
    } catch (error) {
      this.#log(`${method} ${url.pathname} failed: ${String(error)}`);
      return failure(500, "service-error", "internal error");
    }
  }

  async #route(
    method: string,
    url: URL,
    headers: RequestHeaders,
    body: string,
  ): Promise<HttpResult> {
    const { pathname } = url;
    const webhook = pathname.match(/^\/v1\/webhooks\/([a-z][a-z0-9_]*)$/);
    if (webhook && method === "POST")
      return this.#webhooks.handle(webhook[1], headers, body);
    if (method === "GET") {
      if (pathname === "/checkout/return") return this.#checkoutReturn(url);
      if (pathname === "/v1/products") return this.#products();
      const asset = this.#options.assets?.get(pathname);
      if (asset) {
        return {
          status: 200,
          headers: { "content-type": asset.contentType },
          body: asset.body,
        };
      }
    }

    const accountId = await this.#options.authenticate(headers);
    if (!accountId)
      return failure(401, "developer-error", "the request names no account");
    if (method === "GET") return this.#get(accountId, pathname);
    if (method === "POST")
      return this.#post(accountId, pathname, headers, body);
    return notFound();
  }

  #products(): HttpResult {
    const { catalog, provider } = this.#options;
    return json(200, {
      storeId: provider.storeId,
      products: catalog.map((product) =>
        toCheckoutProduct(product, provider.minorDigits?.(product.currency)),
      ),
      sandboxRenewal: Boolean(provider.renewNow),
    });
  }

  async #get(accountId: string, pathname: string): Promise<HttpResult> {
    const attemptId = pathname.match(/^\/v1\/purchase-attempts\/([\w-]+)$/);
    if (attemptId) return this.#readAttempt(accountId, attemptId[1]);

    const reads: Partial<Record<string, () => Promise<unknown>>> = {
      "/v1/purchases": () => this.#availablePurchases(accountId),
      "/v1/subscriptions": () => this.#subscriptions(accountId),
      "/v1/entitlements": () => this.#reads.entitlements(accountId),
    };
    const read = reads[pathname];
    if (!read) return notFound();
    // Restore: a checkout paid after its window closed is confirmed here when no webhook said so.
    await Promise.all(
      this.ledger
        .unsettledAttempts(accountId)
        .map((attempt) => this.#reads.refresh(attempt)),
    );
    return json(200, await read());
  }

  async #post(
    accountId: string,
    pathname: string,
    headers: RequestHeaders,
    body: string,
  ): Promise<HttpResult> {
    // A cross-site form cannot send this type, so a cookie session is not open to forged requests.
    if (!/^application\/json\b/i.test(headers["content-type"] ?? "")) {
      return failure(
        415,
        "developer-error",
        "POST needs content-type: application/json",
      );
    }
    const cancel = pathname.match(
      /^\/v1\/purchase-attempts\/([\w-]+)\/cancel$/,
    );
    if (cancel) return this.#cancelAttempt(accountId, cancel[1]);
    const finish = pathname.match(/^\/v1\/purchases\/([\w-]+)\/finish$/);
    if (finish) return this.#finish(accountId, finish[1]);
    // Not in turn with the actions below: a sandbox renewal can take minutes.
    if (pathname === "/v1/subscriptions/renew-now")
      return this.#renewNow(accountId);

    // One after another for each account: a second press must see what the first one did.
    const inTurn = (work: () => Promise<HttpResult>) =>
      this.#turns.run(accountId, work);
    const actions: Partial<
      Record<string, (input: Input) => Promise<HttpResult>>
    > = {
      "/v1/purchase-attempts": (input) =>
        inTurn(() =>
          this.#createAttempt(accountId, headers["idempotency-key"], input),
        ),
      "/v1/subscriptions/change": (input) =>
        inTurn(() => this.#changeSubscription(accountId, input)),
      "/v1/subscriptions/auto-renew": (input) =>
        inTurn(() => this.#setWillRenew(accountId, input)),
      "/v1/subscriptions/manage": (input) =>
        this.#manageSubscriptions(accountId, input),
    };
    const action = actions[pathname];
    if (!action) return notFound();
    const input = parseObject(body);
    return input
      ? action(input)
      : failure(400, "developer-error", "the body must be a JSON object");
  }

  /** getAvailablePurchases: owned non-consumables, unfinished consumables, and the purchases of live subscriptions. */
  async #availablePurchases(accountId: string): Promise<PurchaseWeb[]> {
    const subscriptions = await this.#reads.activeSubscriptions(accountId);
    const live = new Set(
      subscriptions.map((subscription) => subscription.transactionId),
    );
    const isAvailable = (purchase: PurchaseRecord): boolean => {
      if (purchase.revocation) return false;
      if (purchase.productType === "consumable") return !purchase.isFinished;
      return purchase.productType === "non-consumable" || live.has(purchase.id);
    };
    return this.ledger
      .purchases(accountId)
      .filter(isAvailable)
      .map((purchase) => this.#toPurchase(purchase));
  }

  /** getActiveSubscriptions. */
  async #subscriptions(accountId: string): Promise<ActiveSubscription[]> {
    return (await this.#reads.activeSubscriptions(accountId)).map((snapshot) =>
      this.#toActiveSubscription(snapshot),
    );
  }

  #toPurchase(record: PurchaseRecord): PurchaseWeb {
    return toPurchase(record, this.ledger.attempt(record.id)?.sessionId);
  }

  #toActiveSubscription(snapshot: SubscriptionSnapshot): ActiveSubscription {
    return toActiveSubscription(
      snapshot,
      this.#options.provider.environment,
      this.ledger.attempt(snapshot.transactionId)?.sessionId,
    );
  }

  /** A client may credit the buyer on a successful finish, so a purchase that was or is being taken back is refused. */
  #finish(accountId: string, id: string): HttpResult {
    const held = this.ledger.purchase(id);
    if (held?.accountId !== accountId)
      return failure(404, "developer-error", "unknown purchase");
    const isTakenBack = held.revocation || this.ledger.isHandoffOpen(id);
    if (isTakenBack && !held.isFinished) {
      return failure(
        404,
        "item-not-owned",
        `the purchase is ${held.revocation ?? "being taken back"}, so it cannot be finished`,
      );
    }
    return json(200, this.#toPurchase(this.ledger.finish(held)));
  }

  /** The re-read subscription that change, auto-renew, renew-now, and a new subscribe act on: the entitling one, else the latest changed. */
  async #currentSubscription(
    accountId: string,
  ): Promise<
    { record: SubscriptionRecord; snapshot: SubscriptionSnapshot } | undefined
  > {
    return (await this.#reads.openSubscriptions(accountId))
      .map((record) => ({ record, snapshot: snapshotOf(record) }))
      .sort(
        (a, b) =>
          Number(b.snapshot.active) - Number(a.snapshot.active) ||
          b.record.updatedAt - a.record.updatedAt,
      )
      .at(0);
  }

  /** Runs one change on a subscription at the provider, then answers with it as the provider now reports it. */
  async #atProvider(
    record: SubscriptionRecord,
    refusal: string,
    change: () => Promise<void>,
    answer: (after: SubscriptionSnapshot) => unknown = (after) =>
      this.#toActiveSubscription(after),
  ): Promise<HttpResult> {
    try {
      await change();
    } catch (error) {
      this.#log(`${refusal} (${record.id}): ${String(error)}`);
      return failure(502, "service-error", refusal);
    }
    try {
      if (!(await this.#reads.rereadSubscription(record.id)))
        throw new Error("the provider names another account");
    } catch (error) {
      this.#log(`read after a change failed (${record.id}): ${String(error)}`);
      return failure(
        502,
        "service-error",
        "the provider made the change, but the subscription could not be read back; read it again before another change",
      );
    }
    return json(
      200,
      answer(snapshotOf(this.ledger.subscription(record.id) ?? record)),
    );
  }

  /** Upgrades switch now with a prorated charge; downgrades wait for the renewal date, like the stores. */
  async #changeSubscription(
    accountId: string,
    { productId }: Input,
  ): Promise<HttpResult> {
    if (typeof productId !== "string")
      return failure(400, "developer-error", "productId must be a string");
    const to = this.#product(productId);
    if (to?.type !== "subscription")
      return failure(404, "item-unavailable", "unknown subscription product");
    const current = await this.#currentSubscription(accountId);
    if (!current)
      return failure(404, "item-not-owned", "no subscription to change");
    const { record, snapshot } = current;
    const from = record.productId;
    if (!snapshot.active) {
      return failure(
        404,
        "item-not-owned",
        inactiveMessage(snapshot, "before changing the plan"),
      );
    }
    // A renewal the provider still retries is unpaid: a plan change would grant more on the same failing card.
    if (snapshot.state !== "Active") {
      return failure(
        409,
        "purchase-error",
        `the subscription to ${from} is ${snapshot.state}; settle its payment on the management page before changing the plan`,
      );
    }
    // A plan change could resume the billing the buyer stopped.
    if (!snapshot.willRenew) {
      return failure(
        409,
        "purchase-error",
        `the subscription to ${from} is set to cancel; turn renewal back on before changing the plan`,
      );
    }
    if (from === to.id && !record.pendingProductId)
      return failure(409, "already-owned", `already subscribed to ${to.id}`);
    const isUpgrade =
      (to.subscriptionTier ?? 0) > (this.#product(from)?.subscriptionTier ?? 0);
    const when = isUpgrade ? "now" : "renewal";
    return this.#atProvider(
      record,
      "the provider did not change the plan",
      async () => {
        await this.#options.provider.changeSubscription(record.id, to, when);
        this.#log(`subscription ${record.id} ${from} -> ${to.id} (${when})`);
      },
    );
  }

  async #setWillRenew(
    accountId: string,
    { willRenew }: Input,
  ): Promise<HttpResult> {
    if (typeof willRenew !== "boolean")
      return failure(400, "developer-error", "willRenew must be a boolean");
    const record = (await this.#currentSubscription(accountId))?.record;
    if (!record) return failure(404, "item-not-owned", "no subscription");
    return this.#atProvider(record, "the provider did not update renewal", () =>
      this.#options.provider.setWillRenew(record.id, willRenew),
    );
  }

  /** Sandbox only: answers with the renewed subscription, or null once it ended. */
  async #renewNow(accountId: string): Promise<HttpResult> {
    const { provider } = this.#options;
    const renew = provider.renewNow;
    if (!renew)
      return failure(404, "developer-error", "sandbox renewal is off");
    const record = (await this.#currentSubscription(accountId))?.record;
    if (!record) return failure(404, "item-not-owned", "no subscription");
    return this.#atProvider(
      record,
      "the provider did not renew",
      () => renew.call(provider, record.id),
      (after) => {
        this.#log(
          `subscription ${record.id} renewed: ${after.productId} ${after.state}`,
        );
        return {
          subscription: after.active ? this.#toActiveSubscription(after) : null,
        };
      },
    );
  }

  /** deepLinkToSubscriptions: the provider's own management page for this account's customer, also after its subscription ended. */
  async #manageSubscriptions(
    accountId: string,
    input: Input,
  ): Promise<HttpResult> {
    const refused = this.#refuseReturnUrl(input.returnUrl);
    if (refused) return refused;
    const { provider, publicUrl } = this.#options;
    const returnUrl = stringOrNull(input.returnUrl) ?? publicUrl;
    const customerId = [
      ...this.ledger.openSubscriptions(accountId),
      ...this.ledger
        .subscriptions(accountId)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    ].find((record) => record.customerId)?.customerId;
    if (!customerId)
      return failure(404, "item-not-owned", "no subscription to manage");
    try {
      const url = await provider.createManagementUrl(customerId, returnUrl);
      return json(200, { url });
    } catch (error) {
      this.#log(`management page failed: ${String(error)}`);
      return failure(
        502,
        "service-error",
        "the provider did not open management",
      );
    }
  }

  /** The 400 for a return URL this server will not send a browser to; null when it may, or when none was sent. */
  #refuseReturnUrl(returnUrl: unknown): HttpResult | null {
    if (returnUrl === undefined || returnUrl === null) return null;
    if (typeof returnUrl !== "string")
      return failure(400, "developer-error", "returnUrl must be a string");
    const { publicUrl, allowLoopbackReturn = false } = this.#options;
    if (isAllowedReturnUrl(returnUrl, publicUrl, allowLoopbackReturn))
      return null;
    return failure(
      400,
      "developer-error",
      `returnUrl must be this server's origin${allowLoopbackReturn ? " or a loopback address" : ""}`,
    );
  }

  async #createAttempt(
    accountId: string,
    idempotencyKey: string | undefined,
    input: Input,
  ): Promise<HttpResult> {
    if (typeof input.productId !== "string")
      return failure(400, "developer-error", "productId must be a string");
    if (idempotencyKey && idempotencyKey.length > 255) {
      return failure(
        400,
        "developer-error",
        "Idempotency-Key is longer than 255 characters",
      );
    }
    const product = this.#product(input.productId);
    if (!product) return failure(404, "item-unavailable", "unknown product");
    const refused = this.#refuseReturnUrl(input.returnUrl);
    if (refused) return refused;
    const returnUrl = stringOrNull(input.returnUrl);

    if (idempotencyKey) {
      const same = this.ledger.attemptByIdempotencyKey(
        accountId,
        idempotencyKey,
      );
      if (same) return this.#repeatAttempt(same, product);
    }
    // At most one checkout stays open per product, and per account for subscriptions, so this list does not grow.
    for (const open of this.ledger.openAttempts(accountId, product)) {
      const earlier = await this.#reads.refresh(open);
      if (canReuse(earlier, product)) {
        this.ledger.reuseAttempt(earlier, returnUrl, idempotencyKey);
        return json(200, publicAttempt(earlier));
      }
      const ended =
        earlier.status === "pending" ? await this.#close(earlier) : earlier;
      if (!TERMINAL_STATUSES.has(ended.status)) {
        return failure(
          409,
          "purchase-in-progress",
          "an earlier checkout is still open or its payment is being confirmed",
        );
      }
    }
    return (
      (await this.#refuseOwned(accountId, product)) ??
      this.#openCheckout(accountId, product, returnUrl, idempotencyKey ?? null)
    );
  }

  /** Answers a request sent again with the same key. */
  async #repeatAttempt(
    attempt: AttemptRecord,
    product: CatalogProduct,
  ): Promise<HttpResult> {
    if (attempt.productId !== product.id) {
      return failure(
        409,
        "developer-error",
        "idempotency key was used for another product",
      );
    }
    const current = await this.#reads.refresh(attempt);
    return json(
      200,
      publicAttempt(isStale(current) ? await this.#close(current) : current),
    );
  }

  /** The 409 for a product the account already has; null when it may buy it. */
  async #refuseOwned(
    accountId: string,
    product: CatalogProduct,
  ): Promise<HttpResult | null> {
    if (product.type === "consumable") return null;
    if (product.type === "non-consumable") {
      if (!this.ledger.ownedProducts(accountId).includes(product.id))
        return null;
      return failure(
        409,
        "already-owned",
        "this account already owns the product",
      );
    }
    const current = await this.#currentSubscription(accountId);
    if (!current) return null;
    const { productId, active } = current.snapshot;
    let message = `this account is subscribed to ${productId}; change the plan instead`;
    if (productId === product.id)
      message = "this account is already subscribed";
    // It can still be paid and come back, so a second one would bill twice.
    if (!active)
      message = inactiveMessage(
        current.snapshot,
        "instead of subscribing again",
      );
    return failure(409, "already-owned", message);
  }

  async #openCheckout(
    accountId: string,
    product: CatalogProduct,
    returnUrl: string | null,
    idempotencyKey: string | null,
  ): Promise<HttpResult> {
    const { provider, publicUrl } = this.#options;
    const id = `pa_${randomBytes(12).toString("hex")}`;
    const returnBase = new URL("/checkout/return", publicUrl);
    returnBase.searchParams.set("attempt", id);
    let session: CheckoutSession;
    try {
      session = await provider.createSession({
        attemptId: id,
        accountId,
        product,
        successUrl: `${returnBase.href}&result=success`,
        cancelUrl: `${returnBase.href}&result=cancel`,
      });
    } catch (error) {
      this.#log(`createSession failed: ${String(error)}`);
      return failure(
        502,
        "service-error",
        "the payment provider did not create a checkout",
      );
    }
    const now = Date.now();
    const attempt: AttemptRecord = {
      id,
      accountId,
      productId: product.id,
      storeId: provider.storeId,
      status: "pending",
      checkoutUrl: session.url,
      createdAt: now,
      updatedAt: now,
      sessionId: session.sessionId,
      returnUrl,
      idempotencyKey,
      productType: product.type,
      priceMinor: product.priceMinor,
      currency: product.currency,
    };
    this.ledger.saveAttempt(attempt);
    this.#log(`attempt ${id} created for ${accountId}/${product.id}`);
    return json(201, publicAttempt(attempt));
  }

  #ownAttempt(accountId: string, id: string): AttemptRecord | undefined {
    const attempt = this.ledger.attempt(id);
    return attempt?.accountId === accountId ? attempt : undefined;
  }

  async #readAttempt(accountId: string, id: string): Promise<HttpResult> {
    const attempt = this.#ownAttempt(accountId, id);
    if (!attempt)
      return failure(404, "developer-error", "unknown purchase attempt");
    return json(200, publicAttempt(await this.#reads.refresh(attempt)));
  }

  async #cancelAttempt(accountId: string, id: string): Promise<HttpResult> {
    const attempt = this.#ownAttempt(accountId, id);
    if (!attempt)
      return failure(404, "developer-error", "unknown purchase attempt");
    const closed = await this.#close(attempt);
    if (TERMINAL_STATUSES.has(closed.status))
      return json(200, publicAttempt(closed));
    if (closed.status === "processing") {
      return failure(
        409,
        "purchase-in-progress",
        "the payment is being confirmed",
      );
    }
    return failure(
      502,
      "service-error",
      "the provider did not close the checkout",
    );
  }

  /** Closes an unpaid checkout at the provider, then re-reads it: a payment that got in first still confirms. */
  async #close(attempt: AttemptRecord): Promise<AttemptRecord> {
    if (TERMINAL_STATUSES.has(attempt.status)) return attempt;
    try {
      await this.#options.provider.cancelSession(attempt.sessionId);
    } catch (error) {
      this.#log(`checkout of ${attempt.id} was not closed: ${String(error)}`);
    }
    return this.#reads.refresh(attempt);
  }

  /** The browser lands here after checkout; it never changes state, it only routes the app back to re-query. */
  #checkoutReturn(url: URL): HttpResult {
    const attempt = this.ledger.attempt(url.searchParams.get("attempt") ?? "");
    const cancelled = url.searchParams.get("result") === "cancel";
    if (attempt?.returnUrl) {
      const target = new URL(attempt.returnUrl);
      target.searchParams.set("attempt", attempt.id);
      target.searchParams.set("result", cancelled ? "cancel" : "success");
      return redirect(target.href);
    }
    return html(
      200,
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Return to the app</title></head><body style="font:16px system-ui;max-width:28rem;margin:3rem auto"><h1>Return to the app</h1><p>The app confirms ${cancelled ? "the cancellation" : "your purchase"} with the server. You can close this tab.</p></body></html>`,
    );
  }

  #product(productId: string): CatalogProduct | undefined {
    return this.#options.catalog.find((entry) => entry.id === productId);
  }
}

function notFound(): HttpResult {
  return failure(404, "developer-error", "not found");
}

/** Whether an open checkout still sells what the catalog offers now, and is recent enough to hand out again. */
function canReuse(attempt: AttemptRecord, product: CatalogProduct): boolean {
  return (
    attempt.status === "pending" &&
    !isStale(attempt) &&
    attempt.productId === product.id &&
    attempt.productType === product.type &&
    attempt.priceMinor === product.priceMinor &&
    attempt.currency === product.currency
  );
}

/** Why an open subscription gives no access now; `when` ends the advice to settle it. */
function inactiveMessage(
  { productId, state }: SubscriptionSnapshot,
  when: string,
): string {
  if (state === "Active")
    return `the paid period of the subscription to ${productId} is over, and the provider has not renewed or ended it yet; try again later`;
  return `the subscription to ${productId} is ${state}; settle it on the management page ${when}`;
}

function publicAttempt({
  id,
  accountId,
  productId,
  storeId,
  status,
  checkoutUrl,
  createdAt,
  updatedAt,
}: AttemptRecord): PurchaseAttempt {
  return {
    id,
    accountId,
    productId,
    storeId,
    status,
    checkoutUrl,
    createdAt,
    updatedAt,
  };
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function parseObject(body: string): Input | null {
  try {
    const value: unknown = JSON.parse(body);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Input)
      : null;
  } catch {
    return null;
  }
}
