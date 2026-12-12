import type { SubscriptionStatusSnapshot } from "../core/types.ts";

export type CatalogProductType =
  | "consumable"
  | "non-consumable"
  | "subscription";

/** What the server sells: the provider charges it, and the client receives it as a Client Protocol product. */
export interface CatalogProduct {
  id: string;
  title: string;
  description: string;
  type: CatalogProductType;
  displayPrice: string;
  currency: string;
  /** The price in the currency's minor unit; a payment of any other amount grants nothing. */
  priceMinor: number;
  /** Subscriptions only: the billing period and the tier that orders upgrades. */
  subscriptionPeriod?: "month" | "year";
  subscriptionTier?: number;
}

/** One subscription as the server holds it: the Commerce Protocol snapshot plus what the client contract adds. */
export interface SubscriptionSnapshot extends SubscriptionStatusSnapshot {
  willRenew: boolean;
  updatedAt: number;
  /** The purchase that started it. */
  transactionId: string;
  environment: string;
  /** A downgrade waiting for the renewal date. */
  pendingProductId?: string;
  pendingAt?: number;
}
