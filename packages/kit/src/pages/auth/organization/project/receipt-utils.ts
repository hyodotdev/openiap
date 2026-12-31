import {
  Apple,
  CreditCard,
  Headset,
  Monitor,
  Play,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import type { BadgeVariant } from "@/components/Badge";
import { HarmonizedPurchaseState } from "@/convex";

export const FALLBACK_VALUE = "—";

export const storeIndicatorConfig = {
  apple: {
    icon: Apple,
    label: "App Store",
  },
  google: {
    icon: Play,
    label: "Google Play",
  },
  horizon: {
    icon: Headset,
    label: "Meta Horizon",
  },
  amazon: {
    icon: ShoppingBag,
    label: "Amazon Appstore",
  },
  microsoft: {
    icon: Monitor,
    label: "Microsoft Store",
  },
  stripe: {
    icon: CreditCard,
    label: "Stripe",
  },
  paddle: {
    icon: Wallet,
    label: "Paddle",
  },
} as const;

export type StoreIndicatorKey = keyof typeof storeIndicatorConfig;

export function isStoreIndicatorKey(value: string): value is StoreIndicatorKey {
  return Object.prototype.hasOwnProperty.call(storeIndicatorConfig, value);
}

export const NO_PRODUCT_REASON =
  "The store returned no product for this purchase, usually because it did not recognize the receipt.";

export function formatReceiptDate(
  timestamp?: number | null,
  options: Intl.DateTimeFormatOptions = {
    dateStyle: "medium",
    timeStyle: "short",
  },
) {
  if (!timestamp) {
    return FALLBACK_VALUE;
  }

  try {
    return new Intl.DateTimeFormat(undefined, options).format(
      new Date(timestamp),
    );
  } catch {
    return new Date(timestamp).toLocaleString();
  }
}

const stateLabelMap: Record<HarmonizedPurchaseState, string> = {
  [HarmonizedPurchaseState.ENTITLED]: "Entitled",
  [HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT]: "Pending acknowledgment",
  [HarmonizedPurchaseState.PENDING]: "Pending",
  [HarmonizedPurchaseState.CANCELED]: "Canceled",
  [HarmonizedPurchaseState.EXPIRED]: "Expired",
  [HarmonizedPurchaseState.READY_TO_CONSUME]: "Ready to consume",
  [HarmonizedPurchaseState.CONSUMED]: "Consumed",
  [HarmonizedPurchaseState.UNKNOWN]: "Unknown",
  [HarmonizedPurchaseState.INAUTHENTIC]: "Inauthentic",
};

const stateVariantMap: Record<HarmonizedPurchaseState, BadgeVariant> = {
  [HarmonizedPurchaseState.ENTITLED]: "success",
  [HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT]: "warning",
  [HarmonizedPurchaseState.PENDING]: "warning",
  [HarmonizedPurchaseState.CANCELED]: "danger",
  [HarmonizedPurchaseState.EXPIRED]: "danger",
  [HarmonizedPurchaseState.READY_TO_CONSUME]: "primary",
  [HarmonizedPurchaseState.CONSUMED]: "secondary",
  [HarmonizedPurchaseState.UNKNOWN]: "outline",
  [HarmonizedPurchaseState.INAUTHENTIC]: "danger",
};

export function getPurchaseStateDisplay(
  state?: HarmonizedPurchaseState | null,
): { label: string; variant: BadgeVariant } {
  const normalized = state ?? HarmonizedPurchaseState.UNKNOWN;
  return {
    label: stateLabelMap[normalized] ?? "Unknown",
    variant: stateVariantMap[normalized] ?? "outline",
  };
}

export const PURCHASE_SORT_FIELDS = [
  "_creationTime",
  "updatedAt",
  "verificationDurationMs",
] as const;
export type PurchaseSortField = (typeof PURCHASE_SORT_FIELDS)[number];

/** The sort columns `getReceiptsByProject` honors with these filters set. */
export function sortablePurchaseFields(filters: {
  requestIp?: string;
  /** Filters served by an index that only orders by creation time. */
  creationOrdered: readonly unknown[];
}): readonly PurchaseSortField[] {
  if (filters.requestIp) return [];
  return filters.creationOrdered.some((value) => value !== undefined)
    ? ["_creationTime"]
    : PURCHASE_SORT_FIELDS;
}
