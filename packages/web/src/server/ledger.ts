import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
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
}

export type ConfirmOutcome =
  | { kind: "rejected"; reason: string }
  | { kind: "unchanged"; attempt: AttemptRecord }
  | { kind: "updated"; attempt: AttemptRecord; granted: boolean }
  /** The provider took, or is taking, a payment this attempt never grants: the attempt is failed and the payment needs a refund. */
  | { kind: "refused"; attempt: AttemptRecord; reason: string };

/** A checkout lasts at most a day and bank debits settle within days; a payment still unsettled a week after checkout is failed. */
export const PROCESSING_LIMIT_MS = 7 * 24 * 60 * 60 * 1000;

/** Where the ledger is kept. One server process owns it; several instances need a store with its own locking. */
export interface LedgerStore {
  load(): Partial<LedgerState>;
  /** Called after every change; must be durable before it returns. */
  save(state: LedgerState): void;
}

/** `ledger.json` in a directory, replaced atomically on every change. */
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
      writeFileSync(temp, JSON.stringify(state, null, 2));
      renameSync(temp, file);
    },
  };
}

/** Single owner of attempts, grants, purchases, subscriptions, and processed events; persisted so restarts re-read them. */
export class Ledger {
  readonly #store: LedgerStore;
  readonly #state: LedgerState;

  constructor(store: LedgerStore) {
    this.#store = store;
    this.#state = {
      attempts: {},
      grants: {},
      purchases: {},
      subscriptions: {},
      events: {},
      reversals: {},
      ...store.load(),
    };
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
        attempt.accountId === accountId && attempt.idempotencyKey === key,
    );
  }

  /** The account's unfinished attempts a new one for `product` would compete with: the same product, or any plan for a subscription. */
  openAttempts(accountId: string, product: CatalogProduct): AttemptRecord[] {
    return Object.values(this.#state.attempts).filter(
      (attempt) =>
        attempt.accountId === accountId &&
        !TERMINAL_STATUSES.has(attempt.status) &&
        (attempt.productId === product.id ||
          (product.type === "subscription" &&
            attempt.productType === "subscription")),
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
    if (!purchase.isFinished) {
      purchase.isFinished = true;
      this.#save();
    }
    return purchase;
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
    this.#state.attempts[attempt.id] = attempt;
    this.#save();
  }

  /** Points an open attempt's return at the window or process that asked for it again. */
  setReturnUrl(attemptId: string, returnUrl: string | null): void {
    const attempt = this.#state.attempts[attemptId];
    if (!attempt || attempt.returnUrl === returnUrl) return;
    attempt.returnUrl = returnUrl;
    this.#save();
  }

  isEventProcessed(storeId: string, eventId: string): boolean {
    return Boolean(this.#state.events[`${storeId}:${eventId}`]);
  }

  /** Recorded only after processing succeeds, so a failed delivery can be retried. */
  recordEvent(storeId: string, eventId: string): void {
    this.#state.events[`${storeId}:${eventId}`] = Date.now();
    this.#save();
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
    const held =
      this.#state.reversals[evidence.sessionId] ??
      (subscription
        ? this.#state.reversals[subscription.subscriptionId]
        : undefined);
    const refusal = paid && held ? null : refusalOf(attempt, evidence);
    if (refusal) {
      if (!TERMINAL_STATUSES.has(attempt.status)) {
        attempt.status = "failed";
        attempt.updatedAt = Date.now();
        this.#save();
      }
      return { kind: "refused", attempt, reason: refusal };
    }
    // A payment already taken back grants nothing: its attempt fails instead.
    const next = nextStatus(
      attempt.status,
      paid && held ? "failed" : evidence.paymentStatus,
    );
    if (next === attempt.status) return { kind: "unchanged", attempt };
    attempt.status = next;
    attempt.updatedAt = Date.now();
    const granted =
      next === "succeeded" &&
      this.#grantOnce(attempt, subscription, confirmedBy);
    this.#save();
    return { kind: "updated", attempt, granted };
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
    Object.assign(record, reported, { updatedAt: Date.now() });
    const purchase = this.#state.purchases[record.transactionId];
    if (purchase) purchase.productId = record.productId;
    this.#save();
    return true;
  }

  /** Applies the provider's report of a one-time payment; before the purchase exists the report is held instead. */
  reversePayment(attempt: AttemptRecord, reversal: Reversal): void {
    const purchase = this.#state.purchases[attempt.id];
    const next = purchase && reversed(purchase, reversal);
    if (!next) this.holdReversal(attempt.sessionId, reversal);
    if (!next || next === purchase) return;
    this.#state.purchases[attempt.id] = next;
    const key = grantKey(next.accountId, next.productId);
    if (next.revocation) {
      if (this.#state.grants[key]?.attemptId === attempt.id) {
        delete this.#state.grants[key];
      }
    } else if (next.productType === "non-consumable") {
      this.#state.grants[key] ??= grantOf(attempt, "provider-api");
    }
    this.#save();
  }

  /** Remembers a payment taken back before its purchase or subscription existed, so `confirm` fails its attempt; a dispute won before then lifts the hold. */
  holdReversal(id: string, reversal: Reversal): void {
    const held = this.#state.reversals[id];
    if (held === "refunded" || (held ?? "none") === reversal) return;
    if (reversal === "none") delete this.#state.reversals[id];
    else this.#state.reversals[id] = reversal;
    this.#save();
  }

  /** Marks a subscription this ledger holds as taken back; the first reason stays. */
  reverseSubscription(subscriptionId: string, revocation: Revocation): void {
    const record = this.#state.subscriptions[subscriptionId];
    if (!record || record.revocation) return;
    record.revocation = revocation;
    record.updatedAt = Date.now();
    this.#save();
  }

  #grantOnce(
    attempt: AttemptRecord,
    subscription: SubscriptionEvidence | null,
    confirmedBy: Grant["confirmedBy"],
  ): boolean {
    const { productType } = attempt;
    if (productType === "non-consumable") {
      const key = grantKey(attempt.accountId, attempt.productId);
      if (this.#state.grants[key]) return false;
      this.#state.grants[key] = grantOf(attempt, confirmedBy);
    }
    if (productType === "subscription" && subscription) {
      this.#state.subscriptions[subscription.subscriptionId] = {
        id: subscription.subscriptionId,
        accountId: attempt.accountId,
        productId: attempt.productId,
        ...subscriptionFields(subscription),
        transactionId: attempt.id,
        storeId: attempt.storeId,
        updatedAt: attempt.updatedAt,
      };
    }
    this.#state.purchases[attempt.id] = {
      id: attempt.id,
      accountId: attempt.accountId,
      productId: attempt.productId,
      productType,
      store: attempt.storeId,
      transactionDate: attempt.updatedAt,
      purchaseState: "purchased",
      quantity: 1,
      isFinished: false,
      isAutoRenewing: productType === "subscription",
    };
    return true;
  }

  #save(): void {
    this.#store.save(this.#state);
  }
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
