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

export interface Grant {
  accountId: string;
  productId: string;
  storeId: string;
  attemptId: string;
  grantedAt: number;
  confirmedBy: "webhook" | "provider-api";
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
  purchaseState: "purchased";
  quantity: number;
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
  /** Keyed by `${accountId}\n${productId}`: a non-consumable is granted at most once. */
  grants: Record<string, Grant>;
  purchases: Record<string, PurchaseRecord>;
  subscriptions: Record<string, SubscriptionRecord>;
  /** Keyed by `${storeId}:${eventId}`. */
  events: Record<string, number>;
  /** Payments taken back before their purchase or subscription existed, by session or subscription id. */
  reversals: Record<string, Revocation>;
  /** One-time purchases whose hook began and whose change is not saved yet, by purchase id. */
  handoffs: Record<string, true>;
}

export type ConfirmOutcome =
  | { kind: "rejected"; reason: string }
  | { kind: "unchanged"; attempt: AttemptRecord }
  | { kind: "updated"; attempt: AttemptRecord; granted: boolean }
  /** The provider took, or is taking, a payment this attempt never grants: the attempt is failed and the payment needs a refund. */
  | { kind: "refused"; attempt: AttemptRecord; reason: string };

/** A checkout lasts at most a day and bank debits settle within days; a payment still unsettled a week after checkout is failed. */
export const PROCESSING_LIMIT_MS = 7 * 24 * 60 * 60 * 1000;

/** Repeat requests against one open attempt: enough for retries, bounded so a caller cannot grow the ledger. */
const LATER_KEYS_KEPT = 20;

/** Where the ledger is kept. One server process owns it; several instances need a store with its own locking. */
export interface LedgerStore {
  load(): Partial<LedgerState>;
  /** Called after every change; the next `load` must see all of it, also after the process crashes. Whether it survives a power loss is for each store to say. */
  save(state: LedgerState): void;
}

/** `ledger.json` in a directory, replaced atomically on every change. It survives a power loss except on Windows, where the previous file may come back, whole: use a database where that must not happen. */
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
      // Syncing the directory makes the rename survive a power loss; Node has no call for that on Windows. Opened first, so a directory that cannot be synced fails before the file is replaced.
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

/** Single owner of attempts, grants, purchases, subscriptions, and processed events. Records are replaced, never edited, and a change is seen only once it is saved. */
export class Ledger {
  readonly #store: LedgerStore;
  /** What the store is known to hold; null after a failed save, until the store is read again. */
  #saved: LedgerState | null;

  constructor(store: LedgerStore) {
    this.#store = store;
    this.#saved = stateFrom(store.load());
  }

  /** Throws while the store cannot be read after a failed save: an answer or a change made from the earlier state could undo what that save wrote. */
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

  /** The account's unfinished attempts a new one for `product` would compete with: the same product, or any plan for a subscription. One paid but held by a dispute does not. */
  openAttempts(accountId: string, product: CatalogProduct): AttemptRecord[] {
    return Object.values(this.#state.attempts).filter(
      (attempt) =>
        attempt.accountId === accountId &&
        !TERMINAL_STATUSES.has(attempt.status) &&
        this.#state.reversals[attempt.sessionId] !== "disputed" &&
        (attempt.productId === product.id ||
          (product.type === "subscription" &&
            attempt.productType === "subscription")),
    );
  }

  /** The account's attempts a provider read can still settle: unfinished, not held by a dispute, and younger than the limit for an unsettled payment. */
  unsettledAttempts(accountId: string, now = Date.now()): AttemptRecord[] {
    return Object.values(this.#state.attempts).filter(
      (attempt) =>
        attempt.accountId === accountId &&
        !TERMINAL_STATUSES.has(attempt.status) &&
        this.#state.reversals[attempt.sessionId] !== "disputed" &&
        now - attempt.createdAt <= PROCESSING_LIMIT_MS,
    );
  }

  grant(accountId: string, productId: string): Grant | undefined {
    return this.#state.grants[grantKey(accountId, productId)];
  }

  grants(accountId: string): Grant[] {
    return Object.values(this.#state.grants).filter(
      (grant) => grant.accountId === accountId,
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

  /** finishTransaction: a consumable is consumed, anything else is acknowledged. */
  finish(accountId: string, purchaseId: string): PurchaseRecord | undefined {
    const purchase = this.#state.purchases[purchaseId];
    if (!purchase || purchase.accountId !== accountId) return undefined;
    if (purchase.isFinished) return purchase;
    const finished = { ...purchase, isFinished: true };
    this.#commit({
      purchases: { ...this.#state.purchases, [purchaseId]: finished },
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
      (record) => !record.revocation && stateOf(record.status) !== "Expired",
    );
  }

  addAttempt(attempt: AttemptRecord): void {
    this.#commit({
      attempts: { ...this.#state.attempts, [attempt.id]: attempt },
    });
  }

  /** Gives an open attempt to a later request: its return goes to the window or process that asked again, and that request's key finds it too. */
  reuseAttempt(
    attempt: AttemptRecord,
    returnUrl: string | null,
    idempotencyKey: string | undefined,
  ): void {
    const later = attempt.laterIdempotencyKeys ?? [];
    // A key the attempt already answers to adds nothing, and only the newest ones are kept.
    const known =
      !idempotencyKey ||
      idempotencyKey === attempt.idempotencyKey ||
      later.includes(idempotencyKey);
    if (attempt.returnUrl === returnUrl && known) return;
    this.addAttempt({
      ...attempt,
      returnUrl,
      ...(known
        ? {}
        : {
            laterIdempotencyKeys: [...later, idempotencyKey].slice(
              -LATER_KEYS_KEPT,
            ),
          }),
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
  confirm(
    evidence: ProviderEvidence,
    confirmedBy: Grant["confirmedBy"],
  ): ConfirmOutcome {
    const attempt = evidence.attemptId
      ? this.#state.attempts[evidence.attemptId]
      : undefined;
    if (!attempt) return { kind: "rejected", reason: "unknown attempt" };
    if (
      attempt.sessionId !== evidence.sessionId ||
      attempt.accountId !== evidence.accountId ||
      attempt.productId !== evidence.productId
    ) {
      return {
        kind: "rejected",
        reason: "session is bound to another attempt",
      };
    }
    const subscription = evidence.subscription;
    const paid = evidence.paymentStatus === "paid";
    const held = this.#heldFor(evidence);
    if (held && !TERMINAL_STATUSES.has(attempt.status))
      this.holdReversal(
        subscription?.subscriptionId ?? attempt.sessionId,
        held,
      );
    const refusal =
      paid && held
        ? null
        : (refusalOf(attempt, evidence) ??
          (paid && this.#isOwnedThroughAnother(attempt)
            ? "the account already owns the product"
            : null));
    if (refusal) {
      if (TERMINAL_STATUSES.has(attempt.status))
        return { kind: "refused", attempt, reason: refusal };
      const failed = moved(attempt, "failed");
      this.addAttempt(failed);
      return { kind: "refused", attempt: failed, reason: refusal };
    }
    const next = nextStatus(
      attempt.status,
      paid && held ? heldStatus(attempt, held) : evidence.paymentStatus,
    );
    if (next === attempt.status) return { kind: "unchanged", attempt };
    const updated = moved(attempt, next);
    const granted =
      next === "succeeded"
        ? this.#grant(updated, subscription, confirmedBy)
        : null;
    this.#commit({
      attempts: { ...this.#state.attempts, [updated.id]: updated },
      ...granted,
    });
    return { kind: "updated", attempt: updated, granted: granted !== null };
  }

  /** The subscription of a checkout whose payment was taken back before it was confirmed: it grants nothing, so it must stop billing. Null when the evidence is not this account's and plan's. */
  takenBackSubscription(evidence: ProviderEvidence): string | null {
    const attempt = this.#state.attempts[evidence.attemptId ?? ""];
    const { subscription } = evidence;
    return attempt &&
      subscription &&
      attempt.sessionId === evidence.sessionId &&
      !TERMINAL_STATUSES.has(attempt.status) &&
      evidence.paymentStatus === "paid" &&
      subscription.accountId === attempt.accountId &&
      subscription.productId === attempt.productId &&
      this.#heldFor(evidence)
      ? subscription.subscriptionId
      : null;
  }

  /** The subscription of a paid checkout that grants nothing: the ledger never adopts it, so nothing else would stop its billing. */
  refusedSubscription(evidence: ProviderEvidence): string | null {
    const attempt = this.#state.attempts[evidence.attemptId ?? ""];
    const id = evidence.subscription?.subscriptionId;
    return attempt &&
      id &&
      attempt.sessionId === evidence.sessionId &&
      attempt.accountId === evidence.accountId &&
      evidence.paymentStatus === "paid" &&
      !this.#state.subscriptions[id] &&
      refusalOf(attempt, evidence)
      ? id
      : null;
  }

  /** Why this payment no longer counts, from a notice that came first or from the evidence itself. */
  #heldFor(evidence: ProviderEvidence): Revocation | undefined {
    const { reversals } = this.#state;
    const held =
      reversals[evidence.sessionId] ??
      reversals[evidence.subscription?.subscriptionId ?? ""];
    return held === "refunded" ||
      !evidence.reversal ||
      evidence.reversal === "none"
      ? held
      : evidence.reversal;
  }

  /** Whether an open attempt for a non-consumable is too late: a won dispute gave the product back while it was being paid. */
  #isOwnedThroughAnother(attempt: AttemptRecord): boolean {
    return (
      attempt.productType === "non-consumable" &&
      !TERMINAL_STATUSES.has(attempt.status) &&
      this.grant(attempt.accountId, attempt.productId) !== undefined
    );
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

  /** Written down before a revoke or restore hook runs: if the change is never saved, the next notice still tells the app where the purchase stands. */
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
    const next = purchase && reversed(purchase, reversal);
    if (!next) this.holdReversal(attempt.sessionId, reversal);
    if (!next || (next === purchase && !this.isHandoffOpen(attempt.id))) return;
    const { [attempt.id]: _done, ...handoffs } = this.#state.handoffs;
    this.#commit({ ...this.#withPurchase(next), handoffs });
  }

  /** The account's grants as `purchase` would leave them once recorded, for a hook that runs before that. */
  grantsWith(purchase: PurchaseRecord): Grant[] {
    return Object.values(this.#withPurchase(purchase).grants).filter(
      (grant) => grant.accountId === purchase.accountId,
    );
  }

  /** The purchases and grants once a revoked or restored one-time purchase is recorded. */
  #withPurchase(
    next: PurchaseRecord,
  ): Pick<LedgerState, "purchases" | "grants"> {
    const purchases = { ...this.#state.purchases, [next.id]: next };
    const key = grantKey(next.accountId, next.productId);
    const grants = { ...this.#state.grants };
    if (next.revocation) {
      if (grants[key]?.attemptId === next.id) delete grants[key];
    }
    if (next.productType === "non-consumable" && !grants[key]) {
      // A dispute won after the product was bought again leaves two purchases; the other one still entitles.
      const valid = Object.values(purchases).find(
        (other) =>
          !other.revocation &&
          other.productType === next.productType &&
          other.accountId === next.accountId &&
          other.productId === next.productId,
      );
      const source = valid && this.#state.attempts[valid.id];
      if (source) grants[key] = grantOf(source, "provider-api");
    }
    return { purchases, grants };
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

  /** Marks a subscription this ledger holds as taken back; the first reason stays. */
  reverseSubscription(subscriptionId: string, revocation: Revocation): void {
    const record = this.#state.subscriptions[subscriptionId];
    if (!record || record.revocation) return;
    this.#replaceSubscription({ ...record, revocation });
  }

  /** Saves a changed subscription and what its purchase repeats of it: the plan and whether it renews. */
  #replaceSubscription(changed: SubscriptionRecord): void {
    const record = { ...changed, updatedAt: Date.now() };
    const purchase = this.#state.purchases[record.transactionId];
    this.#commit({
      subscriptions: { ...this.#state.subscriptions, [record.id]: record },
      ...(purchase
        ? {
            purchases: {
              ...this.#state.purchases,
              [purchase.id]: {
                ...purchase,
                productId: record.productId,
                isAutoRenewing: snapshotOf(record).willRenew,
              },
            },
          }
        : {}),
    });
  }

  /** What a confirmed attempt adds. */
  #grant(
    attempt: AttemptRecord,
    subscription: SubscriptionEvidence | null,
    confirmedBy: Grant["confirmedBy"],
  ): Partial<LedgerState> {
    const { productType } = attempt;
    const added: Partial<LedgerState> = {};
    if (productType === "non-consumable") {
      added.grants = {
        ...this.#state.grants,
        [grantKey(attempt.accountId, attempt.productId)]: grantOf(
          attempt,
          confirmedBy,
        ),
      };
    }
    let isAutoRenewing = false;
    if (productType === "subscription" && subscription) {
      const record: SubscriptionRecord = {
        id: subscription.subscriptionId,
        accountId: attempt.accountId,
        productId: attempt.productId,
        ...subscriptionFields(subscription),
        transactionId: attempt.id,
        storeId: attempt.storeId,
        updatedAt: attempt.updatedAt,
      };
      isAutoRenewing = snapshotOf(record).willRenew;
      added.subscriptions = {
        ...this.#state.subscriptions,
        [record.id]: record,
      };
    }
    const purchase: PurchaseRecord = {
      id: attempt.id,
      accountId: attempt.accountId,
      productId: attempt.productId,
      productType,
      store: attempt.storeId,
      transactionDate: attempt.updatedAt,
      purchaseState: "purchased",
      quantity: 1,
      isFinished: false,
      isAutoRenewing,
    };
    added.purchases = { ...this.#state.purchases, [purchase.id]: purchase };
    return added;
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
    grants: {},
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

function grantOf(
  attempt: AttemptRecord,
  confirmedBy: Grant["confirmedBy"],
): Grant {
  return {
    accountId: attempt.accountId,
    productId: attempt.productId,
    storeId: attempt.storeId,
    attemptId: attempt.id,
    grantedAt: attempt.updatedAt,
    confirmedBy,
  };
}

/** Commerce Protocol state and gate for one record at `now` (SPEC.md 2.3: Active and InGracePeriod entitle until expiresAt). */
export function snapshotOf(
  record: SubscriptionRecord,
  now = Date.now(),
): SubscriptionSnapshot {
  const state = record.revocation
    ? record.revocation === "refunded"
      ? "Refunded"
      : "Revoked"
    : stateOf(record.status);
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
    environment: "sandbox",
    ...(record.pendingProductId
      ? {
          pendingProductId: record.pendingProductId,
          ...(record.pendingAt === null ? {} : { pendingAt: record.pendingAt }),
        }
      : {}),
  };
}

function stateOf(status: ProviderSubscriptionStatus): SubscriptionState {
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

/** Why a payment that went through, or is going through, grants nothing and needs a refund; null when it may proceed. */
function refusalOf(
  attempt: AttemptRecord,
  evidence: ProviderEvidence,
  now = Date.now(),
): string | null {
  const { paymentStatus, subscription } = evidence;
  const paid = paymentStatus === "paid";
  if (
    attempt.status === "succeeded" ||
    (!paid && paymentStatus !== "processing")
  )
    return null;
  if (
    evidence.amountMinor !== attempt.priceMinor ||
    evidence.currency?.toLowerCase() !== attempt.currency.toLowerCase()
  ) {
    return "amount or currency mismatch";
  }
  if (
    attempt.productType === "subscription" &&
    paid &&
    (subscription?.accountId !== attempt.accountId ||
      subscription.productId !== attempt.productId)
  ) {
    return "the subscription is bound to another account or plan";
  }
  if (paid && TERMINAL_STATUSES.has(attempt.status))
    return `paid after the attempt ended ${attempt.status}`;
  if (!paid && now - attempt.createdAt > PROCESSING_LIMIT_MS)
    return "the payment is still unsettled a week after checkout";
  return null;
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

function grantKey(accountId: string, productId: string): string {
  return `${accountId}\n${productId}`;
}
