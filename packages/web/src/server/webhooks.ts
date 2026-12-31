import { TERMINAL_STATUSES, type EntitlementsResult } from "../core/types.ts";
import { failure, json, type HttpResult, type RequestHeaders } from "./http.ts";
import {
  reversed,
  type AttemptRecord,
  type Ledger,
  type PurchaseRecord,
} from "./ledger.ts";
import {
  WebhookSignatureError,
  type CheckoutProvider,
  type Reversal,
  type WebhookNotice,
} from "./provider.ts";
import type { ProviderReads } from "./provider-reads.ts";
import { Turns } from "./turns.ts";

/** Told about one purchase, and the account's entitlements, as the change will leave them. Runs before the change is saved, and again when the delivery is retried, so it must be idempotent. */
export type PurchaseHook = (
  purchase: PurchaseRecord,
  entitlements: EntitlementsResult,
) => void | Promise<void>;

export interface PurchaseHooks {
  /** A refund or dispute took a one-time purchase back; take back what the app handed out for it, such as consumed credit. */
  onPurchaseRevoked?: PurchaseHook;
  /** The seller won the dispute that had revoked a one-time purchase; hand back what `onPurchaseRevoked` took. */
  onPurchaseRestored?: PurchaseHook;
}

/** Handles the provider's signed events. An event only names what to read again; what that read says is applied. */
export class Webhooks {
  readonly #ledger: Ledger;
  readonly #provider: CheckoutProvider;
  readonly #reads: ProviderReads;
  readonly #hooks: PurchaseHooks;
  readonly #log: (line: string) => void;
  readonly #turns = new Turns();

  constructor(options: {
    ledger: Ledger;
    provider: CheckoutProvider;
    reads: ProviderReads;
    hooks: PurchaseHooks;
    log: (line: string) => void;
  }) {
    this.#ledger = options.ledger;
    this.#provider = options.provider;
    this.#reads = options.reads;
    this.#hooks = options.hooks;
    this.#log = options.log;
  }

  async handle(
    storeId: string,
    headers: RequestHeaders,
    body: string,
  ): Promise<HttpResult> {
    if (storeId !== this.#provider.storeId)
      return failure(404, "developer-error", "no provider for this store");
    let notice: WebhookNotice | null;
    try {
      notice = this.#provider.parseWebhook(body, headers);
    } catch (error) {
      if (!(error instanceof WebhookSignatureError)) throw error;
      this.#log(`webhook rejected: ${error.message}`);
      return failure(400, "developer-error", "invalid signature");
    }
    if (!notice) return json(200, { ignored: true });
    const { eventId } = notice;
    if (this.#ledger.isEventProcessed(storeId, eventId)) {
      this.#log(`webhook ${eventId} is a duplicate`);
      return json(200, { duplicate: true });
    }
    let answer: object;
    try {
      answer = await this.#apply(notice);
    } catch (error) {
      // The event stays unrecorded, so the provider's retry runs all of it again.
      this.#log(`webhook ${eventId} failed: ${String(error)}`);
      return failure(
        502,
        "service-error",
        "the event was not applied; deliver it again",
      );
    }
    this.#ledger.recordEvent(storeId, eventId);
    return json(200, answer);
  }

  async #apply(notice: WebhookNotice): Promise<object> {
    const source = `webhook ${notice.eventId}`;
    if ("subscriptionId" in notice)
      return this.#subscriptionNotice(source, notice.subscriptionId);
    if ("sessionId" in notice)
      return this.#sessionNotice(source, notice.sessionId);
    const { paymentId } = notice;
    // A later notice of a payment must see what the earlier one did.
    await this.#turns.run(`payment ${paymentId}`, () =>
      this.#paymentNotice(source, paymentId),
    );
    return { received: true };
  }

  async #sessionNotice(source: string, sessionId: string): Promise<object> {
    const outcome = await this.#reads.confirmSession(sessionId, source);
    // A refusal is permanent: it is acknowledged, so the provider stops retrying.
    return outcome?.kind === "rejected" || outcome?.kind === "refused"
      ? { rejected: outcome.reason }
      : { received: true };
  }

  /** Renewals, cancellations, and plan changes. */
  async #subscriptionNotice(
    source: string,
    subscriptionId: string,
  ): Promise<object> {
    if (!(await this.#reads.rereadSubscription(subscriptionId)))
      return { ignored: true };
    const record = this.#ledger.subscription(subscriptionId);
    this.#log(
      `subscription ${subscriptionId} ${record?.productId} ${record?.status} (${source}, renews=${!record?.cancelAtPeriodEnd})`,
    );
    return { received: true };
  }

  /** Refunds and disputes: takes back what the payment paid for, or gives back what a won dispute had taken. */
  async #paymentNotice(source: string, paymentId: string): Promise<void> {
    const read = this.#reads.order.begin();
    const { sessionId, subscriptionId, reversal } =
      await this.#provider.retrievePayment(paymentId);
    if (subscriptionId)
      await this.#reverseSubscription(source, subscriptionId, reversal);
    const attempt = sessionId
      ? this.#ledger.attemptBySession(sessionId)
      : undefined;
    if (!attempt) return;
    if (TERMINAL_STATUSES.has(attempt.status)) {
      // Two purchases may cover one product: each hook must be told what the change before it left.
      const product = JSON.stringify([attempt.accountId, attempt.productId]);
      await this.#turns.run(`product ${product}`, () =>
        this.#reversePurchase(source, attempt, reversal),
      );
      return;
    }
    if (reversal === "none") {
      // The dispute was won before the payment was confirmed: a fresh read of the checkout settles it.
      await this.#reads.confirmSession(attempt.sessionId, source);
      return;
    }
    this.#ledger.holdReversal(attempt.sessionId, reversal);
    this.#reads.order.record(attempt.sessionId, read);
  }

  async #reverseSubscription(
    source: string,
    subscriptionId: string,
    reversal: Reversal,
  ): Promise<void> {
    const record = this.#ledger.subscription(subscriptionId);
    if (!record) {
      this.#ledger.holdReversal(subscriptionId, reversal);
      return;
    }
    const { id, transactionId } = record;
    if (!record.revocation && reversal !== "none") {
      // Billing stops before access does; the mark refuses a finish meanwhile.
      this.#ledger.beginHandoff(transactionId);
      await this.#provider.cancelSubscription(id);
      this.#log(`purchase ${transactionId} revoked: ${reversal} (${source})`);
    }
    this.#ledger.reverseSubscription(id, reversal);
  }

  async #reversePurchase(
    source: string,
    attempt: AttemptRecord,
    reversal: Reversal,
  ): Promise<void> {
    const before = this.#ledger.purchase(attempt.id);
    if (before) {
      const after = reversed(before, reversal);
      const isChanged =
        Boolean(after.revocation) !== Boolean(before.revocation);
      // An open handoff means a hook ran for a change that was never saved, so the app is told again.
      if (isChanged || this.#ledger.isHandoffOpen(after.id))
        await this.#handOff(source, after);
    }
    this.#ledger.reversePayment(attempt, reversal);
  }

  async #handOff(source: string, purchase: PurchaseRecord): Promise<void> {
    const { onPurchaseRevoked, onPurchaseRestored } = this.#hooks;
    const { id, accountId, revocation } = purchase;
    this.#ledger.beginHandoff(id);
    const hook = revocation ? onPurchaseRevoked : onPurchaseRestored;
    if (hook) {
      const owned = this.#ledger.ownedProducts(accountId, purchase);
      await hook(purchase, await this.#reads.entitlements(accountId, owned));
    }
    this.#log(
      `purchase ${id} ${revocation ? `revoked: ${revocation}` : "restored"} (${source})`,
    );
  }
}
