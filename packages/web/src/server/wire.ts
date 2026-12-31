import type {
  ActiveSubscription,
  ProductSubscriptionWeb,
  ProductWeb,
  PurchaseWeb,
} from "../core/types.ts";
import type { PurchaseRecord } from "./ledger.ts";
import type { CatalogProduct, SubscriptionSnapshot } from "./model.ts";

// The server's own records as the Client Protocol types the client receives.

/** A union member as it goes on the wire: `__typename` names the generated type, so Kotlin, Swift, and C# decoders pick the right one. */
export type Typed<T, Name extends string> = T & { __typename: Name };

export type WireProduct =
  | Typed<ProductWeb, "ProductWeb">
  | Typed<ProductSubscriptionWeb, "ProductSubscriptionWeb">;

/** `minorDigits` is the provider's exponent for the currency where it differs from ISO 4217. */
export function toCheckoutProduct(
  product: CatalogProduct,
  minorDigits = isoMinorDigits(product.currency),
): WireProduct {
  const common = {
    id: product.id,
    title: product.title,
    description: product.description,
    displayName: product.title,
    displayPrice: product.displayPrice,
    currency: product.currency,
    price: product.priceMinor / 10 ** minorDigits,
    platform: "web",
  } as const;
  if (product.type !== "subscription") {
    return {
      __typename: "ProductWeb",
      ...common,
      type: "in-app",
      isConsumableWeb: product.type === "consumable",
    };
  }
  return {
    __typename: "ProductSubscriptionWeb",
    ...common,
    type: "subs",
    subscriptionPeriodWeb: {
      unit: product.subscriptionPeriod ?? "unknown",
      value: 1,
    },
    ...(product.subscriptionTier === undefined
      ? {}
      : { subscriptionTierWeb: product.subscriptionTier }),
  };
}

/** `sessionId` is the provider's checkout reference (Stripe `cs_…`, Paddle `txn_…`), which a verification service reads the payment from. */
export function toPurchase(
  record: PurchaseRecord,
  sessionId?: string,
): Typed<PurchaseWeb, "PurchaseWeb"> {
  return {
    __typename: "PurchaseWeb",
    id: record.id,
    transactionId: record.id,
    productId: record.productId,
    transactionDate: record.transactionDate,
    store: storeOf(record.store),
    storeId: record.store,
    quantity: 1,
    purchaseState: "purchased",
    isAutoRenewing: record.isAutoRenewing,
    isFinishedWeb: record.isFinished,
    // A web plan is its catalog product, the same id `toActiveSubscription` reports.
    ...(record.productType === "subscription"
      ? { currentPlanId: record.productId }
      : {}),
    ...(sessionId ? { purchaseToken: sessionId } : {}),
  };
}

/** Stripe and Paddle have an IapStore case; any other payment provider is unknown with its own id. */
function storeOf(storeId: string): PurchaseWeb["store"] {
  return storeId === "stripe" || storeId === "paddle" ? storeId : "unknown";
}

/** `sessionId` is the checkout reference of the purchase that started it, the same `purchaseToken` its `PurchaseWeb` carries. */
export function toActiveSubscription(
  snapshot: SubscriptionSnapshot,
  environment: string,
  sessionId?: string,
): ActiveSubscription {
  return {
    productId: snapshot.productId,
    // A web plan is its catalog product, as on iOS.
    currentPlanId: snapshot.productId,
    ...(sessionId ? { purchaseToken: sessionId } : {}),
    isActive: snapshot.active,
    transactionId: snapshot.transactionId,
    transactionDate: snapshot.startedAt ?? snapshot.updatedAt,
    ...(snapshot.expiresAt === undefined
      ? {}
      : { expirationDateWeb: snapshot.expiresAt }),
    willRenewWeb: snapshot.willRenew,
    ...(snapshot.pendingProductId
      ? { pendingProductIdWeb: snapshot.pendingProductId }
      : {}),
    environmentWeb: environment,
  };
}

// ISO 4217 currencies in use whose minor unit is not a hundredth. Intl is no source: it gives display digits, 0 for HUF.
const ZERO_DECIMAL =
  "BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF".split(" ");
const THREE_DECIMAL = "BHD IQD JOD KWD LYD OMR TND".split(" ");

function isoMinorDigits(currency: string): number {
  const code = currency.toUpperCase();
  if (ZERO_DECIMAL.includes(code)) return 0;
  return THREE_DECIMAL.includes(code) ? 3 : 2;
}
