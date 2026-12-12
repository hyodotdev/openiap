import type {
  ActiveSubscription,
  ErrorCode,
  ProductSubscriptionWeb,
  ProductSubscriptionWindows,
  ProductWeb,
  ProductWindows,
  PurchaseWeb,
  PurchaseWindows,
  SubscriptionPeriod,
} from "@hyodotdev/openiap-client-protocol";

// Products, purchases, subscriptions and error codes are Client Protocol types; the rest of this file is this package's own.
export type {
  ActiveSubscription,
  ProductSubscriptionWeb,
  ProductSubscriptionWindows,
  ProductWeb,
  ProductWindows,
  PurchaseWeb,
  PurchaseWindows,
  SubscriptionPeriod,
};

/** What a checkout server lists: a one-time product or a subscription plan. */
export type CheckoutProduct = ProductWeb | ProductSubscriptionWeb;

/** How the app was distributed; selects the adapter, not the operating system. */
export type DistributionChannel = "web" | "desktop-direct" | "microsoft-store";

/** Who takes the payment: the platform's own store, or the app's own checkout where the platform has no store. */
export type BillingRoute = "store" | "direct";

export type Support = "supported" | "unsupported";

export interface AdapterCapabilities {
  nonConsumable: Support;
  consumable: Support;
  subscription: Support;
  /** Upgrade now, downgrade at renewal, and turning auto-renew back on. */
  subscriptionChange: Support;
  offerCode: Support;
  /** A store's approved outside payment; only a `store` route can offer it. */
  alternativeBilling: Support;
  appOwnership: Support;
  /** How a reinstalled app finds earlier purchases. */
  restore: "server-requery" | "store-ownership";
  /** Store evidence the client can hand to a server, if any. */
  clientReceipt: Support;
  purchaseUi: "hosted-checkout" | "store-sheet";
}

export interface AdapterDescriptor {
  /** Client Protocol storeId pattern: ^[a-z][a-z0-9_]*$ */
  storeId: string;
  channel: DistributionChannel;
  billingRoute: BillingRoute;
  capabilities: AdapterCapabilities;
}

export type PurchaseAttemptStatus =
  | "pending"
  | "processing"
  | "succeeded"
  /** The buyer left the checkout: what the Client Protocol reports as `user-cancelled`. */
  | "cancelled"
  | "failed";

/** One trip through hosted checkout; a succeeded attempt's id is its purchase's id. */
export interface PurchaseAttempt {
  id: string;
  accountId: string;
  productId: string;
  storeId: string;
  status: PurchaseAttemptStatus;
  checkoutUrl: string;
  createdAt: number;
  updatedAt: number;
}

/** Commerce Protocol `SubscriptionState`. */
export type SubscriptionState =
  | "Active"
  | "InGracePeriod"
  | "InBillingRetry"
  | "Paused"
  | "Expired"
  | "Revoked"
  | "Refunded"
  | "Unknown";

/** Commerce Protocol `SubscriptionStatusSnapshot` (timestamps in epoch ms). */
export interface SubscriptionStatusSnapshot {
  productId: string;
  state: SubscriptionState;
  active: boolean;
  expiresAt?: number;
  renewsAt?: number;
  willRenew?: boolean;
  startedAt?: number;
  updatedAt?: number;
}

/** Commerce Protocol `EntitlementsResult`, returned unchanged by the checkout server. */
export interface EntitlementsResult {
  userId: string;
  productIds: string[];
  subscriptions: SubscriptionStatusSnapshot[];
}

/** The Client Protocol `ErrorCode` values this package produces, as the wire carries them. */
export const PURCHASE_ERROR_CODES = [
  "user-cancelled",
  "already-owned",
  "item-unavailable",
  "item-not-owned",
  "purchase-in-progress",
  "network-error",
  "service-error",
  "developer-error",
  "feature-not-supported",
  "purchase-verification-failed",
  "purchase-error",
] as const satisfies readonly `${ErrorCode}`[];

export type PurchaseErrorCode = (typeof PURCHASE_ERROR_CODES)[number];

export function isPurchaseErrorCode(code: unknown): code is PurchaseErrorCode {
  return PURCHASE_ERROR_CODES.some((known) => known === code);
}

/** The thrown form of the Client Protocol `PurchaseError`: the same `code` and `message`. */
export class PurchaseError extends Error {
  readonly code: PurchaseErrorCode;

  constructor(code: PurchaseErrorCode, message: string) {
    super(message);
    this.name = "PurchaseError";
    this.code = code;
  }
}

export const TERMINAL_STATUSES: ReadonlySet<PurchaseAttemptStatus> = new Set([
  "succeeded",
  "cancelled",
  "failed",
]);
