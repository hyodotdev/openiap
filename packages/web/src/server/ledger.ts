import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import {
  TERMINAL_STATUSES,
  type PurchaseAttempt,
  type PurchaseAttemptStatus,
  type SubscriptionState,
} from "../core/types.ts";
import type {
  CatalogProduct,
  CatalogProductType,
  SubscriptionSnapshot,
} from "./model.ts";
import type {
  ProviderEvidence,
  ProviderSubscriptionStatus,
  Reversal,
  SubscriptionEvidence,
} from "./provider.ts";

/** Why a purchase no longer counts; set from the provider's own report of the payment. */
export type Revocation = Exclude<Reversal, "none">;

export interface AttemptRecord extends PurchaseAttempt {
  sessionId: string;
  returnUrl: string | null;
  idempotencyKey: string | null;
  /** Keys of later requests that were answered with this attempt. */
  laterIdempotencyKeys?: string[];
  /** What the checkout sells, as the catalog had it when the attempt was created; the payment is checked against this. */
  productType: CatalogProductType;
  priceMinor: number;
  currency: string;
}

/** One confirmed payment; `id` is the attempt id. */
export interface PurchaseRecord {
  id: string;
  accountId: string;
  /** A subscription's purchase follows its plan changes. */
  productId: string;
  productType: CatalogProductType;
  /** The payment provider's storeId. */
  store: string;
  transactionDate: number;
  /** False until finishTransaction; a finished consumable is consumed and leaves the available purchases. */
  isFinished: boolean;
  isAutoRenewing: boolean;
  revocation?: Revocation;
  revokedAt?: number;
}

export interface SubscriptionRecord {
  /** The provider's subscription id. */
  id: string;
  accountId: string;
  productId: string;
  customerId: string | null;
  status: ProviderSubscriptionStatus;
  startedAt: number | null;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
  pendingProductId: string | null;
  pendingAt: number | null;
  /** The purchase (attempt) that started it. */
  transactionId: string;
  storeId: string;
  /** When the provider's report of it last changed. */
  updatedAt: number;
  /** Permanent: a subscription whose latest payment was taken back is ended at the provider. */
  revocation?: Revocation;
}

export interface LedgerState {
  attempts: Record<string, AttemptRecord>;
  purchases: Record<string, PurchaseRecord>;
  subscriptions: Record<string, SubscriptionRecord>;
  /** Keyed by `${storeId}:${eventId}`. */
  events: Record<string, number>;
  /** Payments taken back before their purchase or subscription existed, by session or subscription id. */
  reversals: Record<string, Revocation>;
  /** Purchases being taken back or given back, until that change is saved, by purchase id. */
  handoffs: Record<string, true>;
}

export type ConfirmOutcome =
  | { kind: "rejected"; reason: string }
  | { kind: "unchanged"; attempt: AttemptRecord }
  | { kind: "updated"; attempt: AttemptRecord; granted: boolean }
  /** The provider took, or is taking, a payment this attempt never grants: the attempt is failed and the payment needs a refund. */
  | { kind: "refused"; attempt: AttemptRecord; reason: string };

/** How long an unpaid checkout is handed out and re-read, and how long a payment may stay `processing`. */
export const SETTLE_LIMIT_MS = 7 * 24 * 60 * 60 * 1000;

/** Repeat requests against one open attempt: enough for retries, bounded so a caller cannot grow the ledger. */
const LATER_KEYS_KEPT = 20;

/** Where the ledger is kept. One server process owns it; several instances need a store with its own locking. */
export interface LedgerStore {
  load(): Partial<LedgerState>;
  /** Called after every change; the next `load` must see all of it, also after the process crashes. */
  save(state: LedgerState): void;
}

/** `ledger.json` in a directory, replaced whole on every change. On Windows a power loss may bring the previous file back. */
export function fileLedgerStore(dataDir: string): LedgerStore {
  mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, "ledger.json");
  return {
    load() {
      try {
        return JSON.parse(readFileSync(file, "utf8")) as Partial<LedgerState>;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        return {};
      }
    },
    save(state) {
      const temp = `${file}.tmp`;
      writeFileSync(temp, JSON.stringify(state, null, 2), { flush: true });
      // Syncing the directory makes the rename survive a power loss; Node cannot do that on Windows.
      const directory =
        process.platform === "win32" ? null : openSync(dataDir, "r");
      try {
        renameSync(temp, file);
        if (directory !== null) fsyncSync(directory);
      } finally {
        if (directory !== null) closeSync(directory);
      }
    },
  };
}

/** Single owner of attempts, purchases, subscriptions, and processed events. Records are replaced, never edited, and a change is seen only once it is saved. */
export class Ledger {
  readonly #store: LedgerStore;
  /** What the store is known to hold; null after a failed save, until the store is read again. */
  #saved: LedgerState | null;

  constructor(store: LedgerStore) {
    this.#store = store;
    this.#saved = stateFrom(store.load());
  }

  /** Throws while the store cannot be read after a failed save: working from the earlier state could undo what that save wrote. */
  get #state(): LedgerState {
    return (this.#saved ??= stateFrom(this.#store.load()));
  }

  attemptBySession(sessionId: string): AttemptRecord | undefined {
    return Object.values(this.#state.attempts).find(
      (attempt) => attempt.sessionId === sessionId,
    );
  }

  attempt(id: string): AttemptRecord | undefined {
    return this.#state.attempts[id];
  }

  attemptByIdempotencyKey(
    accountId: string,
    key: string,
  ): AttemptRecord | undefined {
    return Object.values(this.#state.attempts).find(
      (attempt) =>
        attempt.accountId === accountId &&
        (attempt.idempotencyKey === key ||
          attempt.laterIdempotencyKeys?.includes(key)),
    );
  }

  /** The account's unfinished attempts that a new one for `product` would compete with: the same product, or any plan for a subscription. */
  openAttempts(accountId: string, product: CatalogProduct): AttemptRecord[] {
    return Object.values(this.#state.attempts).filter(
      (attempt) =>
        attempt.accountId === accountId &&
        this.#canSettle(attempt) &&
        (attempt.productId === product.id ||
          (product.type === "subscription" &&
            attempt.productType === "subscription")),
    );
  }

  /** The account's attempts that its reads ask the provider about. */
  unsettledAttempts(accountId: string, now = Date.now()): AttemptRecord[] {
    return Object.values(this.#state.attempts).filter(
      (attempt) =>
        attempt.accountId === accountId &&
        this.#canSettle(attempt) &&
        !isStale(attempt, now),
    );
  }

  /** False too while a dispute holds the payment: only its outcome settles that. */
  #canSettle(attempt: AttemptRecord): boolean {
    return (
      !TERMINAL_STATUSES.has(attempt.status) &&
      this.#state.reversals[attempt.sessionId] !== "disputed"
    );
  }

  purchase(id: string): PurchaseRecord | undefined {
    return this.#state.purchases[id];
  }

  purchases(accountId: string): PurchaseRecord[] {
    return Object.values(this.#state.purchases).filter(
      (purchase) => purchase.accountId === accountId,
    );
  }

  /** The non-consumables the account owns. `changed` stands in for its stored record, to ask what a change not saved yet will leave. */
  ownedProducts(accountId: string, changed?: PurchaseRecord): string[] {
    const owned = this.purchases(accountId)
      .map((purchase) => (purchase.id === changed?.id ? changed : purchase))
      .filter(
        (purchase) =>
          purchase.productType === "non-consumable" && !purchase.revocation,
      )
      .map((purchase) => purchase.productId);
    return [...new Set(owned)];
  }

  /** finishTransaction: a consumable is consumed, anything else is acknowledged. */
  finish(purchase: PurchaseRecord): PurchaseRecord {
    if (purchase.isFinished) return purchase;
    const finished = { ...purchase, isFinished: true };
    this.#commit({
      purchases: { ...this.#state.purchases, [purchase.id]: finished },
    });
    return finished;
  }

  subscription(id: string): SubscriptionRecord | undefined {
    return this.#state.subscriptions[id];
  }

  subscriptions(accountId: string): SubscriptionRecord[] {
    return Object.values(this.#state.subscriptions).filter(
      (subscription) => subscription.accountId === accountId,
    );
  }

  /** The account's subscriptions that still bill or can come back: neither revoked nor ended. */
  openSubscriptions(accountId: string): SubscriptionRecord[] {
    return this.subscriptions(accountId).filter(
      (record) => !record.revocation && stateOf(record) !== "Expired",
    );
  }

  saveAttempt(attempt: AttemptRecord): void {
    this.#commit({
      attempts: { ...this.#state.attempts, [attempt.id]: attempt },
    });
  }

  /** Gives an open attempt to a later request: its return goes to where that request came from, and that request's key finds it too. */
  reuseAttempt(
    attempt: AttemptRecord,
    returnUrl: string | null,
    idempotencyKey: string | undefined,
  ): void {
    const laterKeys = attempt.laterIdempotencyKeys ?? [];
    const isKeyKnown =
      !idempotencyKey ||
      idempotencyKey === attempt.idempotencyKey ||
      laterKeys.includes(idempotencyKey);
    if (isKeyKnown) {
      if (attempt.returnUrl !== returnUrl)
        this.saveAttempt({ ...attempt, returnUrl });
      return;
    }
    this.saveAttempt({
      ...attempt,
      returnUrl,
      laterIdempotencyKeys: [...laterKeys, idempotencyKey].slice(
        -LATER_KEYS_KEPT,
      ),
    });
  }

  isEventProcessed(storeId: string, eventId: string): boolean {
    return Boolean(this.#state.events[`${storeId}:${eventId}`]);
  }

  /** Recorded only after processing succeeds, so a failed delivery can be retried. */
  recordEvent(storeId: string, eventId: string): void {
    this.#commit({
      events: { ...this.#state.events, [`${storeId}:${eventId}`]: Date.now() },
    });
  }

  /** The only path that moves an attempt or grants; webhook and provider-API reads both land here. */
  confirm(evidence: ProviderEvidence): ConfirmOutcome {
    const attempt = this.#state.attempts[evidence.attemptId ?? ""];
    if (!attempt) return { kind: "rejected", reason: "unknown attempt" };
    if (!isBoundTo(attempt, evidence)) {
      return {
        kind: "rejected",
        reason: "session is bound to another attempt",
      };
    }
    const held = this.#heldFor(evidence);
    if (held && !TERMINAL_STATUSES.has(attempt.status))
      this.holdReversal(
        evidence.subscription?.subscriptionId ?? attempt.sessionId,
        held,
      );
    // The money already went back, or is in dispute, so there is nothing to refund.
    const isTakenBack = held && evidence.paymentStatus === "paid";
    const refusal = isTakenBack ? null : this.#refusalOf(attempt, evidence);
    if (refusal)
      return { kind: "refused", attempt: this.#fail(attempt), reason: refusal };

    const status = nextStatus(
      attempt.status,
      isTakenBack ? heldStatus(attempt, held) : evidence.paymentStatus,
    );
    if (status === attempt.status) return { kind: "unchanged", attempt };
    const updated = moved(attempt, status);
    const granted = status === "succeeded";
    this.#commit({
      attempts: { ...this.#state.attempts, [updated.id]: updated },
      ...(granted ? this.#grant(updated, evidence.subscription) : {}),
    });
    return { kind: "updated", attempt: updated, granted };
  }

  #fail(attempt: AttemptRecord): AttemptRecord {
    if (TERMINAL_STATUSES.has(attempt.status)) return attempt;
    const failed = moved(attempt, "failed");
    this.saveAttempt(failed);
    return failed;
  }

  /** The subscription of a paid checkout that grants nothing: the ledger never adopts it, so the caller must end its billing. */
  unwantedSubscription(evidence: ProviderEvidence): string | null {
    const attempt = this.#state.attempts[evidence.attemptId ?? ""];
    const id = evidence.subscription?.subscriptionId;
    if (!attempt || !id || !isBoundTo(attempt, evidence)) return null;
    if (evidence.paymentStatus !== "paid" || this.#state.subscriptions[id])
      return null;
    const isTakenBack =
      !TERMINAL_STATUSES.has(attempt.status) && this.#heldFor(evidence);
    return isTakenBack || this.#refusalOf(attempt, evidence) ? id : null;
  }

  /** Why a payment that went through grants nothing and needs a refund, or why one still going through is given up; null when it may proceed. */
  #refusalOf(
    attempt: AttemptRecord,
    {
      paymentStatus,
      productId,
      amountMinor,
      currency,
      subscription,
    }: ProviderEvidence,
  ): string | null {
    if (attempt.status === "succeeded") return null;
    if (paymentStatus === "processing") {
      const isOverdue =
        attempt.status === "processing" &&
        Date.now() - attempt.updatedAt > SETTLE_LIMIT_MS;
      return isOverdue ? "the payment did not settle within a week" : null;
    }
    // The rest waits until it is paid: a failed attempt is not read again, and a subscription it started would keep billing.
    if (paymentStatus !== "paid") return null;
    if (productId !== attempt.productId)
      return "the checkout sold another product";
    if (
      amountMinor !== attempt.priceMinor ||
      currency?.toLowerCase() !== attempt.currency.toLowerCase()
    )
      return "amount or currency mismatch";
    if (
      attempt.productType === "subscription" &&
      (subscription?.accountId !== attempt.accountId ||
        subscription.productId !== attempt.productId)
    )
      return "the subscription is bound to another account or plan";
    if (TERMINAL_STATUSES.has(attempt.status))
      return `paid after the attempt ended ${attempt.status}`;
    // A won dispute gave the product back while this checkout was being paid.
    if (
      attempt.productType === "non-consumable" &&
      this.ownedProducts(attempt.accountId).includes(attempt.productId)
    )
      return "the account already owns the product";
    return null;
  }

  /** Why this payment no longer counts, from a notice that came first or from the evidence itself. */
  #heldFor(evidence: ProviderEvidence): Revocation | undefined {
    const { reversals } = this.#state;
    const held =
      reversals[evidence.sessionId] ??
      reversals[evidence.subscription?.subscriptionId ?? ""];
    const { reversal } = evidence;
    if (held === "refunded" || !reversal || reversal === "none") return held;
    return reversal;
  }

  /** A re-read of a subscription this ledger already holds; an unknown subscription is never adopted. */
  updateSubscription(evidence: SubscriptionEvidence): boolean {
    const record = this.#state.subscriptions[evidence.subscriptionId];
    if (!record) return false;
    if (evidence.accountId && evidence.accountId !== record.accountId) {
      return false;
    }
    const reported = {
      ...subscriptionFields(evidence),
      productId: evidence.productId ?? record.productId,
    };
    const unchanged = Object.entries(reported).every(
      ([field, value]) => Reflect.get(record, field) === value,
    );
    if (unchanged) return true;
    this.#replaceSubscription({ ...record, ...reported });
    return true;
  }

  /** Saved before a revoke or restore begins: until its change is saved the purchase cannot be finished, and the next notice settles where it stands. */
  beginHandoff(purchaseId: string): void {
    if (this.isHandoffOpen(purchaseId)) return;
    this.#commit({ handoffs: { ...this.#state.handoffs, [purchaseId]: true } });
  }

  isHandoffOpen(purchaseId: string): boolean {
    return this.#state.handoffs[purchaseId] === true;
  }

  /** Applies the provider's report of a one-time payment and ends its handoff; before the purchase exists the report is held instead. */
  reversePayment(attempt: AttemptRecord, reversal: Reversal): void {
    const purchase = this.#state.purchases[attempt.id];
    if (!purchase) return this.holdReversal(attempt.sessionId, reversal);
    const next = reversed(purchase, reversal);
    if (next === purchase && !this.isHandoffOpen(purchase.id)) return;
    const { [purchase.id]: _done, ...handoffs } = this.#state.handoffs;
    this.#commit({
      purchases: { ...this.#state.purchases, [purchase.id]: next },
      handoffs,
    });
  }

  /** Remembers a payment taken back before its purchase or subscription existed, so `confirm` grants nothing for it; a dispute won later lifts the hold. */
  holdReversal(id: string, reversal: Reversal): void {
    const held = this.#state.reversals[id];
    if (held === "refunded" || (held ?? "none") === reversal) return;
    const reversals = { ...this.#state.reversals };
    if (reversal === "none") delete reversals[id];
    else reversals[id] = reversal;
    this.#commit({ reversals });
  }

  /** Applies the provider's report of a subscription's latest payment and ends its handoff; the first revocation stays. */
  reverseSubscription(subscriptionId: string, reversal: Reversal): void {
    const record = this.#state.subscriptions[subscriptionId];
    if (!record) return;
    const { [record.transactionId]: _done, ...handoffs } = this.#state.handoffs;
    if (!record.revocation && reversal !== "none")
      this.#replaceSubscription({ ...record, revocation: reversal }, handoffs);
    else if (this.isHandoffOpen(record.transactionId))
      this.#commit({ handoffs });
  }

  /** Saves a changed subscription and what its purchase repeats of it: the plan, whether it renews, and whether it was taken back. */
  #replaceSubscription(
    changed: SubscriptionRecord,
    handoffs = this.#state.handoffs,
  ): void {
    const record = { ...changed, updatedAt: Date.now() };
    const purchase = this.#state.purchases[record.transactionId];
    this.#commit({
      subscriptions: { ...this.#state.subscriptions, [record.id]: record },
      handoffs,
      ...(purchase
        ? {
            purchases: {
              ...this.#state.purchases,
              [purchase.id]: {
                ...purchase,
                productId: record.productId,
                isAutoRenewing: snapshotOf(record).willRenew,
                ...(record.revocation && { revocation: record.revocation }),
              },
            },
          }
        : {}),
    });
  }

  /** What a confirmed attempt adds. */
  #grant(
    attempt: AttemptRecord,
    evidence: SubscriptionEvidence | null,
  ): Partial<LedgerState> {
    const purchase: PurchaseRecord = {
      id: attempt.id,
      accountId: attempt.accountId,
      productId: attempt.productId,
      productType: attempt.productType,
      store: attempt.storeId,
      transactionDate: attempt.updatedAt,
      isFinished: false,
      isAutoRenewing: false,
    };
    if (attempt.productType !== "subscription" || !evidence)
      return {
        purchases: { ...this.#state.purchases, [purchase.id]: purchase },
      };
    const record: SubscriptionRecord = {
      id: evidence.subscriptionId,
      accountId: attempt.accountId,
      productId: attempt.productId,
      ...subscriptionFields(evidence),
      transactionId: attempt.id,
      storeId: attempt.storeId,
      updatedAt: attempt.updatedAt,
    };
    purchase.isAutoRenewing = snapshotOf(record).willRenew;
    return {
      purchases: { ...this.#state.purchases, [purchase.id]: purchase },
      subscriptions: { ...this.#state.subscriptions, [record.id]: record },
    };
  }

  /** Saves the change first. A failed save leaves the ledger as the store now has it, with or without the change, so a retry does only what is missing. */
  #commit(change: Partial<LedgerState>): void {
    const next = { ...this.#state, ...change };
    this.#saved = null;
    this.#store.save(next);
    this.#saved = next;
  }
}

/** What a store loaded, with the parts an older ledger lacks; anything that is not a ledger is refused rather than written over. */
function stateFrom(loaded: Partial<LedgerState>): LedgerState {
  const state: LedgerState = {
    attempts: {},
    purchases: {},
    subscriptions: {},
    events: {},
    reversals: {},
    handoffs: {},
    ...loaded,
  };
  for (const part of [loaded, ...Object.values(state)]) {
    if (typeof part !== "object" || part === null || Array.isArray(part))
      throw new Error("the store holds something that is not a ledger");
  }
  return state;
}

/** Whether an unpaid checkout is too old to hand out again: the account's reads no longer ask about it. */
export function isStale(attempt: AttemptRecord, now = Date.now()): boolean {
  return (
    attempt.status === "pending" && now - attempt.createdAt > SETTLE_LIMIT_MS
  );
}

/** Whether the provider's session is this attempt's own checkout, for its own account. */
function isBoundTo(
  attempt: AttemptRecord,
  evidence: ProviderEvidence,
): boolean {
  return (
    attempt.sessionId === evidence.sessionId &&
    attempt.accountId === evidence.accountId
  );
}

function moved(
  attempt: AttemptRecord,
  status: PurchaseAttemptStatus,
): AttemptRecord {
  return { ...attempt, status, updatedAt: Date.now() };
}

/** A payment taken back before it was confirmed fails its attempt, but a one-time payment in dispute waits: the seller can still win it. */
function heldStatus(
  attempt: AttemptRecord,
  held: Revocation,
): ProviderEvidence["paymentStatus"] {
  return held === "disputed" && attempt.productType !== "subscription"
    ? "processing"
    : "failed";
}

/** A one-time purchase as the provider's report of its payment leaves it: a refund is final, a dispute can be won back. */
export function reversed(
  purchase: PurchaseRecord,
  reversal: Reversal,
): PurchaseRecord {
  if (purchase.productType === "subscription") return purchase;
  if (reversal === "none") {
    if (purchase.revocation !== "disputed") return purchase;
    const {
      revocation: _revocation,
      revokedAt: _revokedAt,
      ...restored
    } = purchase;
    return restored;
  }
  if (purchase.revocation === "refunded" || purchase.revocation === reversal) {
    return purchase;
  }
  return { ...purchase, revocation: reversal, revokedAt: Date.now() };
}

/** Commerce Protocol state and gate for one record at `now` (SPEC.md 2.3: Active and InGracePeriod entitle until expiresAt). */
export function snapshotOf(
  record: SubscriptionRecord,
  now = Date.now(),
): SubscriptionSnapshot {
  const state = stateOf(record);
  const expiresAt = record.currentPeriodEnd ?? undefined;
  const entitling = state === "Active" || state === "InGracePeriod";
  const willRenew = entitling && !record.cancelAtPeriodEnd;
  return {
    productId: record.productId,
    state,
    active: entitling && (expiresAt === undefined || now < expiresAt),
    ...(expiresAt === undefined ? {} : { expiresAt }),
    ...(willRenew && expiresAt !== undefined ? { renewsAt: expiresAt } : {}),
    willRenew,
    ...(record.startedAt === null ? {} : { startedAt: record.startedAt }),
    updatedAt: record.updatedAt,
    transactionId: record.transactionId,
    ...(record.pendingProductId
      ? {
          pendingProductId: record.pendingProductId,
          ...(record.pendingAt === null ? {} : { pendingAt: record.pendingAt }),
        }
      : {}),
  };
}

function stateOf({
  status,
  revocation,
}: SubscriptionRecord): SubscriptionState {
  if (revocation) return revocation === "refunded" ? "Refunded" : "Revoked";
  switch (status) {
    case "active":
    case "trialing":
      return "Active";
    // The provider still retries the renewal: access stays until the period it already moved to ends.
    case "past_due":
      return "InGracePeriod";
    // Retries are over and the invoice stays open: no access until it is paid.
    case "unpaid":
      return "InBillingRetry";
    case "paused":
      return "Paused";
    case "canceled":
    case "incomplete_expired":
      return "Expired";
    case "incomplete":
      return "Unknown";
  }
}

function subscriptionFields(
  evidence: SubscriptionEvidence,
): Pick<
  SubscriptionRecord,
  | "customerId"
  | "status"
  | "startedAt"
  | "currentPeriodEnd"
  | "cancelAtPeriodEnd"
  | "pendingProductId"
  | "pendingAt"
> {
  return {
    customerId: evidence.customerId,
    status: evidence.status,
    startedAt: evidence.startedAt,
    currentPeriodEnd: evidence.currentPeriodEnd,
    cancelAtPeriodEnd: evidence.cancelAtPeriodEnd,
    pendingProductId: evidence.pendingProductId,
    pendingAt: evidence.pendingAt,
  };
}

function nextStatus(
  current: PurchaseAttemptStatus,
  payment: ProviderEvidence["paymentStatus"],
): PurchaseAttemptStatus {
  if (TERMINAL_STATUSES.has(current)) return current;
  switch (payment) {
    case "paid":
      return "succeeded";
    case "processing":
      return "processing";
    case "expired":
      return "cancelled";
    case "failed":
      return "failed";
    case "open":
      // A payment that fell back to open can be made again in the same checkout.
      return "pending";
  }
}
