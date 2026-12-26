import { TERMINAL_STATUSES, type EntitlementsResult } from "../core/types.ts";
import {
  snapshotOf,
  type AttemptRecord,
  type ConfirmOutcome,
  type Ledger,
  type SubscriptionRecord,
} from "./ledger.ts";
import type { SubscriptionSnapshot } from "./model.ts";
import type { CheckoutProvider, ProviderEvidence } from "./provider.ts";

/** Overlapping reads can end out of order: this tells whether one that began later was already recorded. */
class ReadOrder {
  #begun = 0;
  /** The newest recorded read of each subscription and open session. */
  readonly #recorded = new Map<string, number>();

  begin(): number {
    this.#begun += 1;
    return this.#begun;
  }

  isOvertaken(id: string, read: number): boolean {
    return (this.#recorded.get(id) ?? 0) > read;
  }

  record(id: string, read: number): void {
    if (!this.isOvertaken(id, read)) this.#recorded.set(id, read);
  }

  forget(id: string): void {
    this.#recorded.delete(id);
  }
}

/** Reads checkouts and subscriptions from the provider and records in the ledger what it says. */
export class ProviderReads {
  readonly order = new ReadOrder();
  readonly #ledger: Ledger;
  readonly #provider: CheckoutProvider;
  readonly #log: (line: string) => void;
  readonly #alert: (line: string) => void;

  constructor(options: {
    ledger: Ledger;
    provider: CheckoutProvider;
    log: (line: string) => void;
    /** For money taken with nothing granted. */
    alert: (line: string) => void;
  }) {
    this.#ledger = options.ledger;
    this.#provider = options.provider;
    this.#log = options.log;
    this.#alert = options.alert;
  }

  /** The attempt after a read of its checkout, or as last recorded when the provider cannot be read. */
  async refresh(attempt: AttemptRecord): Promise<AttemptRecord> {
    if (TERMINAL_STATUSES.has(attempt.status)) return attempt;
    try {
      await this.confirmSession(attempt.sessionId, "provider-api");
    } catch (error) {
      this.#log(`provider read failed for ${attempt.id}: ${String(error)}`);
    }
    return this.#ledger.attempt(attempt.id) ?? attempt;
  }

  /** Reads a checkout and applies what the provider says; null when a later read was applied first. `source` is for the log. */
  async confirmSession(
    sessionId: string,
    source: string,
  ): Promise<ConfirmOutcome | null> {
    const read = this.order.begin();
    const evidence = await this.#provider.retrieveSession(sessionId);
    const isPaid = evidence.paymentStatus === "paid";
    const isOvertaken = this.order.isOvertaken(sessionId, read);
    // A paid checkout stays paid, so only an older report of an unpaid one can undo anything.
    if (!isPaid && isOvertaken) return null;
    // The dispute that held this payment was won.
    if (isPaid && !isOvertaken && evidence.reversal === "none")
      this.#ledger.holdReversal(sessionId, "none");
    await this.#endUnwantedSubscription(evidence);
    const outcome = this.#ledger.confirm(evidence);
    this.#report(evidence, outcome, source);
    const isSettled =
      outcome.kind === "rejected" ||
      TERMINAL_STATUSES.has(outcome.attempt.status);
    if (isSettled) this.order.forget(sessionId);
    else this.order.record(sessionId, read);
    return outcome;
  }

  /** Billing stops before the attempt fails: once it failed, nothing would try this again. */
  async #endUnwantedSubscription(evidence: ProviderEvidence): Promise<void> {
    const unwanted = this.#ledger.unwantedSubscription(evidence);
    if (!unwanted) return;
    await this.#provider.cancelSubscription(unwanted);
    this.#log(`subscription ${unwanted} ended: its checkout grants nothing`);
  }

  #report(
    { sessionId, attemptId, paymentStatus }: ProviderEvidence,
    outcome: ConfirmOutcome,
    source: string,
  ): void {
    switch (outcome.kind) {
      case "unchanged":
        return;
      case "updated":
        return this.#log(
          `attempt ${outcome.attempt.id} -> ${outcome.attempt.status} (${source}, granted=${outcome.granted})`,
        );
      case "refused":
        return this.#alert(
          `REFUND NEEDED: session ${sessionId} (${paymentStatus}) of attempt ${outcome.attempt.id} grants nothing: ${outcome.reason}; attempt is ${outcome.attempt.status} (${source})`,
        );
      case "rejected": {
        const line = `${paymentStatus} session ${sessionId} rejected (${source}): ${outcome.reason}`;
        // Something else on the same provider account may have sold it; then the money is not this server's to refund.
        const isOurs = attemptId || this.#ledger.attemptBySession(sessionId);
        if (paymentStatus === "paid" && isOurs)
          this.#alert(`REFUND NEEDED: ${line}`);
        else this.#log(line);
      }
    }
  }

  /** Records the subscription as the provider reports it; false when this ledger never sold it. */
  async rereadSubscription(id: string): Promise<boolean> {
    const read = this.order.begin();
    const evidence = await this.#provider.retrieveSubscription(id);
    if (this.order.isOvertaken(id, read)) return true;
    const isKnown = this.#ledger.updateSubscription(evidence);
    if (isKnown) this.order.record(id, read);
    return isKnown;
  }

  /** The account's subscriptions that still bill or can come back, after a re-read. */
  async openSubscriptions(accountId: string): Promise<SubscriptionRecord[]> {
    await Promise.all(
      this.#ledger.openSubscriptions(accountId).map(async ({ id }) => {
        try {
          await this.rereadSubscription(id);
        } catch (error) {
          this.#log(`subscription read failed for ${id}: ${String(error)}`);
        }
      }),
    );
    return this.#ledger.openSubscriptions(accountId);
  }

  /** The re-read subscriptions that entitle now. */
  async activeSubscriptions(
    accountId: string,
  ): Promise<SubscriptionSnapshot[]> {
    return (await this.openSubscriptions(accountId))
      .map((record) => snapshotOf(record))
      .filter((snapshot) => snapshot.active);
  }

  async entitlements(
    accountId: string,
    ownedProducts = this.#ledger.ownedProducts(accountId),
  ): Promise<EntitlementsResult> {
    const subscriptions = await this.activeSubscriptions(accountId);
    const plans = subscriptions.map((subscription) => subscription.productId);
    return {
      userId: accountId,
      productIds: [...new Set([...ownedProducts, ...plans])],
      // The Commerce Protocol snapshot only; what the client contract adds stays on /v1/subscriptions.
      subscriptions: subscriptions.map(
        ({
          transactionId: _transactionId,
          pendingProductId: _pendingProductId,
          pendingAt: _pendingAt,
          ...snapshot
        }) => snapshot,
      ),
    };
  }
}
