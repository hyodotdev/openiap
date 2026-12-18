import { randomBytes } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";

import { isAccountId } from "../core/example-flows.ts";
import {
  TERMINAL_STATUSES,
  type ActiveSubscription,
  type PurchaseErrorCode,
  type EntitlementsResult,
  type PurchaseAttempt,
  type PurchaseWeb,
} from "../core/types.ts";
import { html, json, redirect, type HttpResult } from "./http.ts";
import {
  Ledger,
  reversed,
  snapshotOf,
  type AttemptRecord,
  type ConfirmOutcome,
  type Grant,
  type LedgerStore,
  type PurchaseRecord,
  type SubscriptionRecord,
} from "./ledger.ts";
import type { CatalogProduct, SubscriptionSnapshot } from "./model.ts";
import {
  WebhookSignatureError,
  type CheckoutProvider,
  type ProviderEvidence,
  type Reversal,
} from "./provider.ts";
import { toActiveSubscription, toCheckoutProduct, toPurchase } from "./wire.ts";

/** Names the app account a request acts for, from the app's own session; null refuses the request. */
export type Authenticate = (
  headers: Record<string, string | undefined>,
) => string | null | Promise<string | null>;

/** Told about one purchase, and the account's entitlements, as the change leaves them; until the hook returns, `GET /v1/entitlements` still answers without the change. Runs before the ledger records the change and again if the delivery is retried, so it must be idempotent. */
export type PurchaseHook = (
  purchase: PurchaseRecord,
  entitlements: EntitlementsResult,
) => void | Promise<void>;

export interface CheckoutServerOptions {
  publicUrl: string;
  store: LedgerStore;
  catalog: CatalogProduct[];
  provider: CheckoutProvider;
  authenticate: Authenticate;
  /** Pages served beside the API, by path. */
  assets?: ReadonlyMap<string, { contentType: string; body: string }>;
  /** Also accepts `http` loopback return URLs, which a desktop app's own listener needs. */
  allowLoopbackReturn?: boolean;
  /** A refund or dispute took a one-time purchase back; take back what the app handed out for it, such as consumed credit. */
  onPurchaseRevoked?: PurchaseHook;
  /** The seller won the dispute that had revoked a one-time purchase; hand back what `onPurchaseRevoked` took. */
  onPurchaseRestored?: PurchaseHook;
  log?: (line: string) => void;
}

const ACCOUNT_HEADER = "x-openiap-account";
/** Stripe's largest events are far below this. */
const MAX_BODY_BYTES = 1_000_000;

/** Any of these says a tunnel or proxy brought the request. */
const FORWARDED_HEADERS = [
  "forwarded",
  "via",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-real-ip",
];

/** Development only: trusts the account named in `x-openiap-account` on a request made to this computer. A proxy that hides itself cannot be told apart, so give it a `webhooksOnly` port. A deployed server reads its own session instead. */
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
  readonly #alert: (line: string) => void;
  /** The newest run of each key that has not finished. */
  readonly #turns = new Map<string, Promise<unknown>>();
  /** Provider reads begun, and the number of the newest one recorded for each subscription and open session. */
  #reads = 0;
  readonly #recordedReads = new Map<string, number>();

  constructor(options: CheckoutServerOptions) {
    this.#options = options;
    this.ledger = new Ledger(options.store);
    this.#log = options.log ?? (() => {});
    // Money taken with nothing granted must be seen even when no log was given.
    this.#alert = options.log ?? ((line) => console.error(line));
  }

  get publicUrl(): string {
    return this.#options.publicUrl;
  }

  /** Never throws: an unexpected failure is logged and answered with a fixed 500. */
  async handle(
    method: string,
    url: URL,
    headers: Record<string, string | undefined>,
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
    headers: Record<string, string | undefined>,
    body: string,
  ): Promise<HttpResult> {
    const { pathname } = url;
    const { provider, catalog, assets } = this.#options;
    const webhook = pathname.match(/^\/v1\/webhooks\/([a-z][a-z0-9_]*)$/);
    if (webhook && method === "POST")
      return this.#webhook(webhook[1], headers, body);
    if (pathname === "/checkout/return" && method === "GET")
      return this.#checkoutReturn(url);
    const asset = method === "GET" ? assets?.get(pathname) : undefined;
    if (asset) {
      return {
        status: 200,
        headers: { "content-type": asset.contentType },
        body: asset.body,
      };
    }
    if (pathname === "/v1/products" && method === "GET") {
      return json(200, {
        storeId: provider.storeId,
        products: catalog.map((product) =>
          toCheckoutProduct(product, provider.minorDigits?.(product.currency)),
        ),
        sandboxRenewal: Boolean(provider.renewNow),
      });
    }

    const accountId = await this.#options.authenticate(headers);
    if (!accountId) {
      return failure(401, "developer-error", "the request names no account");
    }
    if (method === "GET") return this.#get(accountId, pathname);
    if (method === "POST")
      return this.#post(accountId, pathname, headers, body);
    return failure(404, "developer-error", "not found");
  }

  async #get(accountId: string, pathname: string): Promise<HttpResult> {
    const attemptId = pathname.match(/^\/v1\/purchase-attempts\/([\w-]+)$/);
    if (attemptId) {
      const attempt = this.#ownAttempt(accountId, attemptId[1]);
      return attempt
        ? json(200, publicAttempt(await this.#refresh(attempt)))
        : failure(404, "developer-error", "unknown purchase attempt");
    }
    // Restore: a checkout paid after its window closed is confirmed here when no webhook said so.
    await Promise.all(
      this.ledger
        .unsettledAttempts(accountId)
        .map((attempt) => this.#refresh(attempt)),
    );
    switch (pathname) {
      case "/v1/purchases":
        return json(200, await this.#availablePurchases(accountId));
      case "/v1/subscriptions":
        return json(
          200,
          (await this.#activeSubscriptions(accountId)).map((snapshot) =>
            this.#toActiveSubscription(snapshot),
          ),
        );
      case "/v1/entitlements":
        return json(200, await this.#entitlements(accountId));
    }
    return failure(404, "developer-error", "not found");
  }

  async #post(
    accountId: string,
    pathname: string,
    headers: Record<string, string | undefined>,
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
    if (finish) {
      const held = this.ledger.purchase(finish[1]);
      // A client that credits on a successful finish must not hand out goods whose payment was taken back.
      if (held?.accountId === accountId && held.revocation && !held.isFinished)
        return failure(
          404,
          "item-not-owned",
          `the purchase is ${held.revocation}, so it cannot be finished`,
        );
      const purchase = this.ledger.finish(accountId, finish[1]);
      return purchase
        ? json(200, this.#toPurchase(purchase))
        : failure(404, "developer-error", "unknown purchase");
    }
    if (pathname === "/v1/subscriptions/renew-now")
      return this.#renewNow(accountId);

    type Input = Record<string, unknown>;
    const withBody: Record<string, (input: Input) => Promise<HttpResult>> = {
      "/v1/purchase-attempts": (input) =>
        this.#inTurn(`account ${accountId}`, () =>
          this.#createAttempt(accountId, headers["idempotency-key"], input),
        ),
      "/v1/subscriptions/change": (input) =>
        this.#changeSubscription(accountId, input),
      "/v1/subscriptions/auto-renew": (input) =>
        this.#setWillRenew(accountId, input),
      "/v1/subscriptions/manage": (input) =>
        this.#manageSubscriptions(accountId, input),
    };
    if (!Object.hasOwn(withBody, pathname))
      return failure(404, "developer-error", "not found");
    const input = parseObject(body);
    return input
      ? withBody[pathname](input)
      : failure(400, "developer-error", "the body must be a JSON object");
  }

  /** Runs with the same key go one after another: a second press finds the first one's attempt, and a later notice of a payment sees what the earlier one did. */
  #inTurn<T>(key: string, run: () => Promise<T>): Promise<T> {
    const turn = (this.#turns.get(key) ?? Promise.resolve()).then(run, run);
    this.#turns.set(key, turn);
    const done = (): void => {
      if (this.#turns.get(key) === turn) this.#turns.delete(key);
    };
    turn.then(done, done);
    return turn;
  }

  #ownAttempt(accountId: string, id: string): AttemptRecord | undefined {
    const attempt = this.ledger.attempt(id);
    return attempt?.accountId === accountId ? attempt : undefined;
  }

  async #entitlements(
    accountId: string,
    grants = this.ledger.grants(accountId),
  ): Promise<EntitlementsResult> {
    const subscriptions = await this.#activeSubscriptions(accountId);
    const productIds = new Set([
      ...grants.map((grant) => grant.productId),
      ...subscriptions.map((subscription) => subscription.productId),
    ]);
    return {
      userId: accountId,
      productIds: [...productIds],
      // The Commerce Protocol snapshot only; what the client contract adds stays on /v1/subscriptions.
      subscriptions: subscriptions.map(
        ({
          transactionId: _transactionId,
          environment: _environment,
          pendingProductId: _pendingProductId,
          pendingAt: _pendingAt,
          ...snapshot
        }) => snapshot,
      ),
    };
  }

  /** getAvailablePurchases: owned non-consumables, unfinished consumables, and the purchases of live subscriptions. */
  async #availablePurchases(accountId: string): Promise<PurchaseWeb[]> {
    const live = new Set(
      (await this.#activeSubscriptions(accountId)).map(
        (subscription) => subscription.transactionId,
      ),
    );
    return this.ledger
      .purchases(accountId)
      .filter((purchase) =>
        purchase.revocation
          ? false
          : purchase.productType === "consumable"
            ? !purchase.isFinished
            : purchase.productType === "non-consumable" ||
              live.has(purchase.id),
      )
      .map((purchase) => this.#toPurchase(purchase));
  }

  #toPurchase(record: PurchaseRecord): PurchaseWeb {
    return toPurchase(record, this.ledger.attempt(record.id)?.sessionId);
  }

  #toActiveSubscription(snapshot: SubscriptionSnapshot): ActiveSubscription {
    return toActiveSubscription(
      snapshot,
      this.ledger.attempt(snapshot.transactionId)?.sessionId,
    );
  }

  /** The account's subscriptions that still bill or can come back, after a re-read from the provider. */
  async #openSubscriptions(accountId: string): Promise<SubscriptionRecord[]> {
    await Promise.all(
      this.ledger.openSubscriptions(accountId).map(async (record) => {
        try {
          await this.#rereadSubscription(record.id);
        } catch (error) {
          this.#log(
            `subscription read failed for ${record.id}: ${String(error)}`,
          );
        }
      }),
    );
    return this.ledger.openSubscriptions(accountId);
  }

  /** Records the subscription as the provider reports it, unless a read that began later was recorded first; false when this ledger never sold it. */
  async #rereadSubscription(id: string): Promise<boolean> {
    this.#reads += 1;
    const read = this.#reads;
    const evidence = await this.#options.provider.retrieveSubscription(id);
    if (this.#isOvertaken(id, read)) return true;
    const known = this.ledger.updateSubscription(evidence);
    if (known) this.#recordRead(id, read);
    return known;
  }

  #recordRead(id: string, read: number): void {
    if (!this.#isOvertaken(id, read)) this.#recordedReads.set(id, read);
  }

  /** Whether a read of this subscription or session that began later was already recorded. */
  #isOvertaken(id: string, read: number): boolean {
    return (this.#recordedReads.get(id) ?? 0) > read;
  }

  /** getActiveSubscriptions: the re-read subscriptions that entitle now. */
  async #activeSubscriptions(
    accountId: string,
  ): Promise<SubscriptionSnapshot[]> {
    return (await this.#openSubscriptions(accountId))
      .map((record) => snapshotOf(record))
      .filter((snapshot) => snapshot.active);
  }

  /** The re-read subscription that change, auto-renew, renew-now, and a new subscribe act on: the entitling one, else the latest changed. */
  async #currentSubscription(
    accountId: string,
  ): Promise<
    { record: SubscriptionRecord; snapshot: SubscriptionSnapshot } | undefined
  > {
    return (await this.#openSubscriptions(accountId))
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
      if (!(await this.#rereadSubscription(record.id)))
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
    { productId }: Record<string, unknown>,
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
    if (!snapshot.active) {
      return failure(
        404,
        "item-not-owned",
        `the subscription to ${record.productId} is ${snapshot.state}; settle it on the management page before changing the plan`,
      );
    }
    // A renewal the provider still retries is unpaid: a plan change would grant more on the same failing card.
    if (snapshot.state !== "Active") {
      return failure(
        409,
        "purchase-error",
        `the subscription to ${record.productId} is ${snapshot.state}; settle its payment on the management page before changing the plan`,
      );
    }
    const from = record.productId;
    if (from === to.id && !record.pendingProductId) {
      return failure(409, "already-owned", `already subscribed to ${to.id}`);
    }
    const when =
      (to.subscriptionTier ?? 0) > (this.#product(from)?.subscriptionTier ?? 0)
        ? "now"
        : "renewal";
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
    { willRenew }: Record<string, unknown>,
  ): Promise<HttpResult> {
    if (typeof willRenew !== "boolean")
      return failure(400, "developer-error", "willRenew must be a boolean");
    const record = (await this.#currentSubscription(accountId))?.record;
    if (!record) return failure(404, "item-not-owned", "no subscription");
    return this.#atProvider(record, "the provider did not update renewal", () =>
      this.#options.provider.setWillRenew(record.id, willRenew),
    );
  }

  /** Sandbox only: runs the renewal now, then answers with the subscription as the provider reports it, or null once it ended. */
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

  /** deepLinkToSubscriptions: the provider's own management page for this account's customer. */
  async #manageSubscriptions(
    accountId: string,
    input: Record<string, unknown>,
  ): Promise<HttpResult> {
    if (input.returnUrl != null && typeof input.returnUrl !== "string")
      return failure(400, "developer-error", "returnUrl must be a string");
    const returnUrl =
      typeof input.returnUrl === "string"
        ? input.returnUrl
        : this.#options.publicUrl;
    const refused = this.#refuseReturnUrl(returnUrl);
    if (refused) return refused;
    const customerId = [
      ...this.ledger.openSubscriptions(accountId),
      ...this.ledger
        .subscriptions(accountId)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    ].find((record) => record.customerId)?.customerId;
    if (!customerId)
      return failure(404, "item-not-owned", "no subscription to manage");
    try {
      return json(200, {
        url: await this.#options.provider.createManagementUrl(
          customerId,
          returnUrl,
        ),
      });
    } catch (error) {
      this.#log(`management page failed: ${String(error)}`);
      return failure(
        502,
        "service-error",
        "the provider did not open management",
      );
    }
  }

  /** The 400 for a return URL this server will not send a browser to; null when it may. */
  #refuseReturnUrl(returnUrl: string): HttpResult | null {
    const { publicUrl, allowLoopbackReturn = false } = this.#options;
    return isAllowedReturnUrl(returnUrl, publicUrl, allowLoopbackReturn)
      ? null
      : failure(
          400,
          "developer-error",
          `returnUrl must be this server's origin${allowLoopbackReturn ? " or a loopback address" : ""}`,
        );
  }

  async #createAttempt(
    accountId: string,
    idempotencyKey: string | undefined,
    input: Record<string, unknown>,
  ): Promise<HttpResult> {
    if (typeof input.productId !== "string")
      return failure(400, "developer-error", "productId must be a string");
    if (idempotencyKey && idempotencyKey.length > 255)
      return failure(
        400,
        "developer-error",
        "Idempotency-Key is longer than 255 characters",
      );
    const product = this.#product(input.productId);
    if (!product) return failure(404, "item-unavailable", "unknown product");
    if (input.returnUrl != null && typeof input.returnUrl !== "string")
      return failure(400, "developer-error", "returnUrl must be a string");
    const returnUrl =
      typeof input.returnUrl === "string" ? input.returnUrl : null;
    const refused = returnUrl && this.#refuseReturnUrl(returnUrl);
    if (refused) return refused;

    if (idempotencyKey) {
      const existing = this.ledger.attemptByIdempotencyKey(
        accountId,
        idempotencyKey,
      );
      if (existing && existing.productId !== product.id) {
        return failure(
          409,
          "developer-error",
          "idempotency key was used for another product",
        );
      }
      if (existing)
        return json(200, publicAttempt(await this.#refresh(existing)));
    }
    // At most one checkout stays open per product, and per account for subscriptions, so this list does not grow.
    for (const open of this.ledger.openAttempts(accountId, product)) {
      let earlier = await this.#refresh(open);
      const sameOffer =
        earlier.productId === product.id &&
        earlier.productType === product.type &&
        earlier.priceMinor === product.priceMinor &&
        earlier.currency === product.currency;
      if (earlier.status === "pending" && sameOffer) {
        this.ledger.reuseAttempt(earlier, returnUrl, idempotencyKey);
        return json(200, publicAttempt(earlier));
      }
      if (earlier.status === "pending") earlier = await this.#close(earlier);
      if (!TERMINAL_STATUSES.has(earlier.status)) {
        return failure(
          409,
          "purchase-in-progress",
          "an earlier checkout is still open or its payment is being confirmed",
        );
      }
    }
    if (
      product.type === "non-consumable" &&
      this.ledger.grant(accountId, product.id)
    ) {
      return failure(
        409,
        "already-owned",
        "this account already owns the product",
      );
    }
    if (product.type === "subscription") {
      const current = await this.#currentSubscription(accountId);
      if (current) {
        // A subscription that does not entitle now can still be paid and come back, so a second one would bill twice.
        const { productId, state, active } = current.snapshot;
        return failure(
          409,
          "already-owned",
          !active
            ? `this account's subscription to ${productId} is ${state}; settle it on the management page instead of subscribing again`
            : productId === product.id
              ? "this account is already subscribed"
              : `this account is subscribed to ${productId}; change the plan instead`,
        );
      }
    }

    const id = `pa_${randomBytes(12).toString("hex")}`;
    const returnBase = new URL("/checkout/return", this.#options.publicUrl);
    returnBase.searchParams.set("attempt", id);
    const successUrl = `${returnBase.href}&result=success`;
    const cancelUrl = `${returnBase.href}&result=cancel`;
    let session;
    try {
      session = await this.#options.provider.createSession({
        attemptId: id,
        accountId,
        product,
        successUrl,
        cancelUrl,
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
      storeId: this.#options.provider.storeId,
      status: "pending",
      checkoutUrl: session.url,
      createdAt: now,
      updatedAt: now,
      sessionId: session.sessionId,
      returnUrl,
      idempotencyKey: idempotencyKey ?? null,
      productType: product.type,
      priceMinor: product.priceMinor,
      currency: product.currency,
    };
    this.ledger.addAttempt(attempt);
    this.#log(`attempt ${id} created for ${accountId}/${product.id}`);
    return json(201, publicAttempt(attempt));
  }

  async #cancelAttempt(accountId: string, id: string): Promise<HttpResult> {
    const attempt = this.#ownAttempt(accountId, id);
    if (!attempt)
      return failure(404, "developer-error", "unknown purchase attempt");
    const closed = await this.#close(attempt);
    if (TERMINAL_STATUSES.has(closed.status))
      return json(200, publicAttempt(closed));
    return closed.status === "processing"
      ? failure(409, "purchase-in-progress", "the payment is being confirmed")
      : failure(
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
    return this.#refresh(attempt);
  }

  /** Provider-API confirmation; it shares the webhook's grant path, so overlap grants once. */
  async #refresh(attempt: AttemptRecord): Promise<AttemptRecord> {
    if (TERMINAL_STATUSES.has(attempt.status)) return attempt;
    try {
      await this.#confirmSession(attempt.sessionId, "provider-api");
    } catch (error) {
      this.#log(`provider read failed for ${attempt.id}: ${String(error)}`);
    }
    return this.ledger.attempt(attempt.id) ?? attempt;
  }

  /** Reads a checkout and applies what the provider says; null when a later read was applied first. */
  async #confirmSession(
    sessionId: string,
    confirmedBy: Grant["confirmedBy"],
    source?: string,
  ): Promise<ConfirmOutcome | null> {
    const { provider } = this.#options;
    this.#reads += 1;
    const read = this.#reads;
    const evidence = await provider.retrieveSession(sessionId);
    // A paid checkout stays paid, so only an older report of an unpaid one can undo anything.
    if (evidence.paymentStatus !== "paid" && this.#isOvertaken(sessionId, read))
      return null;
    // The dispute that held this payment was won: the read began after the one that reported it.
    if (
      evidence.paymentStatus === "paid" &&
      evidence.reversal === "none" &&
      !this.#isOvertaken(sessionId, read)
    )
      this.ledger.holdReversal(sessionId, "none");
    const takenBack = this.ledger.takenBackSubscription(evidence);
    const unwanted = takenBack ?? this.ledger.refusedSubscription(evidence);
    if (unwanted) {
      // Billing stops before the attempt fails: once it failed, nothing would try this again.
      await provider.cancelSubscription(unwanted);
      this.#log(
        takenBack
          ? `subscription ${unwanted} ended: its payment was taken back before it was confirmed`
          : `subscription ${unwanted} ended: its checkout was paid but grants nothing`,
      );
    }
    const outcome = this.#confirm(evidence, confirmedBy, source);
    if (
      outcome.kind === "rejected" ||
      TERMINAL_STATUSES.has(outcome.attempt.status)
    )
      this.#recordedReads.delete(sessionId);
    else this.#recordRead(sessionId, read);
    return outcome;
  }

  #confirm(
    evidence: ProviderEvidence,
    confirmedBy: Grant["confirmedBy"],
    source: string = confirmedBy,
  ): ConfirmOutcome {
    const outcome = this.ledger.confirm(evidence, confirmedBy);
    if (outcome.kind === "rejected") {
      const line = `session ${evidence.sessionId} rejected (${source}): ${outcome.reason}`;
      if (evidence.paymentStatus === "paid")
        this.#alert(`REFUND NEEDED: paid ${line}`);
      else this.#log(line);
    }
    if (outcome.kind === "updated") {
      this.#log(
        `attempt ${outcome.attempt.id} -> ${outcome.attempt.status} (${source}, granted=${outcome.granted})`,
      );
    }
    if (outcome.kind === "refused") {
      this.#alert(
        `REFUND NEEDED: session ${evidence.sessionId} (${evidence.paymentStatus}) of attempt ${outcome.attempt.id} grants nothing: ${outcome.reason}; attempt is ${outcome.attempt.status} (${source})`,
      );
    }
    return outcome;
  }

  async #webhook(
    storeId: string,
    headers: Record<string, string | undefined>,
    body: string,
  ): Promise<HttpResult> {
    const { provider } = this.#options;
    if (storeId !== provider.storeId)
      return failure(404, "developer-error", "no provider for this store");
    let notice;
    try {
      notice = provider.parseWebhook(body, headers);
    } catch (error) {
      if (!(error instanceof WebhookSignatureError)) throw error;
      this.#log(`webhook rejected: ${error.message}`);
      return failure(400, "developer-error", "invalid signature");
    }
    if (!notice) return json(200, { ignored: true });
    const { eventId } = notice;
    if (this.ledger.isEventProcessed(storeId, eventId)) {
      this.#log(`webhook ${eventId} is a duplicate`);
      return json(200, { duplicate: true });
    }
    let answer;
    try {
      if ("subscriptionId" in notice) {
        answer = await this.#subscriptionNotice(eventId, notice.subscriptionId);
      } else if ("paymentId" in notice) {
        const { paymentId } = notice;
        answer = await this.#inTurn(`payment ${paymentId}`, () =>
          this.#paymentNotice(eventId, paymentId),
        );
      } else {
        answer = await this.#sessionNotice(eventId, notice.sessionId);
      }
    } catch (error) {
      // The event stays unrecorded, so the provider's retry runs all of it again.
      this.#log(`webhook ${eventId} failed: ${String(error)}`);
      return failure(
        502,
        "service-error",
        "the event was not applied; deliver it again",
      );
    }
    this.ledger.recordEvent(storeId, eventId);
    return json(200, answer);
  }

  async #sessionNotice(eventId: string, sessionId: string): Promise<object> {
    const outcome = await this.#confirmSession(
      sessionId,
      "webhook",
      `webhook ${eventId}`,
    );
    // A binding mismatch or a refused payment is permanent: acknowledge it so the provider stops retrying, but grant nothing.
    return outcome?.kind === "rejected" || outcome?.kind === "refused"
      ? { rejected: outcome.reason }
      : { received: true };
  }

  /** Renewals, cancellations, and plan changes: re-read the subscription; only one this ledger started is updated. */
  async #subscriptionNotice(
    eventId: string,
    subscriptionId: string,
  ): Promise<object> {
    if (!(await this.#rereadSubscription(subscriptionId)))
      return { ignored: true };
    const record = this.ledger.subscription(subscriptionId);
    this.#log(
      `subscription ${subscriptionId} ${record?.productId} ${record?.status} (webhook ${eventId}, renews=${!record?.cancelAtPeriodEnd})`,
    );
    return { received: true };
  }

  /** Refunds and disputes: re-read the payment, then revoke what it paid for, or give back what a won dispute had taken. */
  async #paymentNotice(eventId: string, paymentId: string): Promise<object> {
    const { provider } = this.#options;
    this.#reads += 1;
    const read = this.#reads;
    const { sessionId, subscriptionId, reversal } =
      await provider.retrievePayment(paymentId);
    const record = subscriptionId
      ? this.ledger.subscription(subscriptionId)
      : undefined;
    if (subscriptionId && !record) {
      this.ledger.holdReversal(subscriptionId, reversal);
    }
    if (record && !record.revocation && reversal !== "none") {
      // Billing stops before access does.
      await provider.cancelSubscription(record.id);
      this.ledger.reverseSubscription(record.id, reversal);
      this.#log(
        `purchase ${record.transactionId} revoked: ${reversal} (webhook ${eventId})`,
      );
    }
    const attempt = sessionId
      ? this.ledger.attemptBySession(sessionId)
      : undefined;
    if (!attempt) return { received: true };
    if (!TERMINAL_STATUSES.has(attempt.status)) {
      if (reversal === "none") {
        // A dispute won before the payment was confirmed: the attempt waited for this, and a fresh read of the checkout settles it.
        await this.#confirmSession(
          attempt.sessionId,
          "webhook",
          `webhook ${eventId}`,
        );
      } else {
        this.ledger.holdReversal(attempt.sessionId, reversal);
        this.#recordRead(attempt.sessionId, read);
      }
      return { received: true };
    }
    // Two purchases may grant one product: each hook must be told what the change before it left.
    await this.#inTurn(
      `product ${JSON.stringify([attempt.accountId, attempt.productId])}`,
      () => this.#applyReversal(eventId, attempt, reversal),
    );
    return { received: true };
  }

  async #applyReversal(
    eventId: string,
    attempt: AttemptRecord,
    reversal: Reversal,
  ): Promise<void> {
    const { onPurchaseRevoked, onPurchaseRestored } = this.#options;
    const before = this.ledger.purchase(attempt.id);
    const after = before && reversed(before, reversal);
    // A handoff still open had its hook run for a change that was never saved, so the app hears again where the purchase stands.
    if (
      after &&
      (Boolean(after.revocation) !== Boolean(before.revocation) ||
        this.ledger.isHandoffOpen(after.id))
    ) {
      this.ledger.beginHandoff(after.id);
      const hook = after.revocation ? onPurchaseRevoked : onPurchaseRestored;
      await hook?.(
        after,
        await this.#entitlements(
          after.accountId,
          this.ledger.grantsWith(after),
        ),
      );
      this.#log(
        `purchase ${after.id} ${after.revocation ? `revoked: ${after.revocation}` : "restored"} (webhook ${eventId})`,
      );
    }
    this.ledger.reversePayment(attempt, reversal);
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

export async function listen(
  app: CheckoutServer,
  port: number,
  host = "127.0.0.1",
  /** `webhooksOnly` is for a tunnel or proxy: the port answers the signed webhook routes and nothing else. */
  { webhooksOnly = false }: { webhooksOnly?: boolean } = {},
): Promise<{ server: Server; port: number }> {
  let bound = port;
  const server = createServer((request, response) => {
    void serve(app, bound, webhooksOnly, request, response);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
  bound = (server.address() as AddressInfo).port;
  return { server, port: bound };
}

const LOOPBACK_NAMES = ["localhost", "127.0.0.1", "[::1]"];

/** True without a Host header too: the in-process `handle` has none, and `listen` refuses such a request itself. */
export function isLoopbackHost(host: string | undefined): boolean {
  return (
    host === undefined ||
    LOOPBACK_NAMES.includes(host.trim().toLowerCase().replace(/:\d+$/, ""))
  );
}

/** The Host header names this server: the public URL's host, or a loopback name with the port it listens on. */
export function isAllowedHost(
  host: string | undefined,
  publicUrl: string,
  port: number,
): boolean {
  const named = host?.trim().toLowerCase();
  if (!named) return false;
  return (
    named === new URL(publicUrl).host ||
    LOOPBACK_NAMES.some((name) => named === `${name}:${port}`)
  );
}

async function serve(
  app: CheckoutServer,
  port: number,
  webhooksOnly: boolean,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    // An oversized body is read to its end but not kept, so the caller gets an answer.
    for await (const chunk of request) {
      size += (chunk as Buffer).length;
      if (size <= MAX_BODY_BYTES) chunks.push(chunk as Buffer);
    }
  } catch {
    response.destroy();
    return;
  }
  const headers: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(request.headers)) {
    headers[key] = Array.isArray(value) ? value.join(",") : value;
  }
  const url = parseUrl(request.url ?? "/");
  // A DNS-rebound page reaches this port under its own host name; webhooks are signed and may come through a tunnel.
  const webhook = url?.pathname.startsWith("/v1/webhooks/") ?? false;
  const foreignHost =
    !webhook && !isAllowedHost(headers.host, app.publicUrl, port);
  const result =
    webhooksOnly && !webhook
      ? failure(404, "developer-error", "this port takes webhooks only")
      : foreignHost
        ? failure(
            421,
            "developer-error",
            "the Host header does not name this server",
          )
        : !url
          ? failure(400, "developer-error", "the request target is not a URL")
          : size > MAX_BODY_BYTES
            ? failure(413, "developer-error", "the request body is too large")
            : await app.handle(
                request.method ?? "GET",
                url,
                headers,
                Buffer.concat(chunks).toString("utf8"),
              );
  response.writeHead(result.status, {
    "cache-control": "no-store",
    ...result.headers,
  });
  response.end(result.body);
}

/** Null for a target such as `//`, which `new URL` throws on. */
function parseUrl(target: string): URL | null {
  try {
    return new URL(target, "http://localhost");
  } catch {
    return null;
  }
}

function publicAttempt(attempt: AttemptRecord): PurchaseAttempt {
  const {
    id,
    accountId,
    productId,
    storeId,
    status,
    checkoutUrl,
    createdAt,
    updatedAt,
  } = attempt;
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

function failure(
  status: number,
  code: PurchaseErrorCode,
  message: string,
): HttpResult {
  return json(status, { code, message });
}

function parseObject(body: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(body);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function isAllowedReturnUrl(
  candidate: string,
  publicUrl: string,
  allowLoopback: boolean,
): boolean {
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return false;
  }
  if (url.origin === new URL(publicUrl).origin) return true;
  return (
    allowLoopback &&
    url.protocol === "http:" &&
    LOOPBACK_NAMES.includes(url.hostname)
  );
}
