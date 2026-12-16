import type {
  AppOwnershipStatus,
  StoreIds,
} from "@hyodotdev/openiap-client-protocol";

import { periodLabel, type ProductKind } from "../../core/example-flows.ts";
import type {
  ActiveSubscription,
  ProductSubscriptionWindows,
  ProductWindows,
  PurchaseWindows,
} from "../../core/types.ts";
import type { ShopProduct, ShopPurchase, ShopSubscription } from "./shops.ts";

// The shell's Store bridge returns the Rust crate's shapes; this file turns them into Client Protocol values, then into the screens' view.

/** The Microsoft Store's id in the Client Protocol store registry. */
export const STORE_ID = "microsoft" satisfies (typeof StoreIds)["Microsoft"];

/** An add-on as the `store_products` command returns it. */
export interface BridgeProduct {
  id: string;
  storeId: string;
  title: string;
  description: string;
  displayPrice: string;
  currency: string;
  type: ProductKind;
  subscriptionPeriod:
    | ProductSubscriptionWindows["subscriptionPeriodWindows"]
    | null;
  /** Consumables only: who keeps the balance, the Store or the developer. */
  consumableManagedBy?: "store" | "developer" | null;
}

/** A license as the `store_ownership` command returns it. */
export interface BridgeLicense {
  productId: string;
  storeId: string;
  isActive: boolean;
  expiresAt: number | null;
}

/** A consumable the account owns but the app has not reported fulfilled, as `store_unfulfilled` returns it. */
export interface BridgeUnfulfilled {
  productId: string;
  storeId: string;
  quantity: number;
}

export type StoreProduct = ProductWindows | ProductSubscriptionWindows;

export function productOf(product: BridgeProduct): StoreProduct {
  const common = {
    id: product.id,
    title: product.title,
    description: product.description,
    displayName: product.title,
    displayPrice: product.displayPrice,
    currency: product.currency,
    platform: "windows" as const,
    storeProductIdWindows: product.storeId,
  };
  return product.type === "subscription"
    ? {
        ...common,
        type: "subs",
        // The crate reports a period for every subscription; this only guards the bridge's nullable type.
        subscriptionPeriodWindows: product.subscriptionPeriod ?? {
          unit: "unknown",
          value: 1,
        },
      }
    : {
        ...common,
        type: "in-app",
        isConsumableWindows: product.type === "consumable",
      };
}

/** Drops a license's `/SKU` suffix, as the crate's `product_store_id` does: `9NBLGGH4R315/0010` becomes `9NBLGGH4R315`. */
export function productStoreId(storeId: string): string {
  return storeId.trim().split("/")[0].trim();
}

/** A license counts while the Store marks it active and its expiry, if any, is still ahead. */
export function isLiveLicense(license: BridgeLicense, now: number): boolean {
  return (
    license.isActive && (license.expiresAt === null || license.expiresAt > now)
  );
}

function purchaseOf(
  product: StoreProduct,
  fields: Pick<
    PurchaseWindows,
    | "id"
    | "transactionDate"
    | "isFinishedWindows"
    | "expirationDateWindows"
    | "quantity"
  >,
): PurchaseWindows {
  return {
    ...fields,
    productId: product.id,
    transactionId: null,
    purchaseToken: null,
    store: STORE_ID,
    storeId: STORE_ID,
    purchaseState: "purchased",
    isAutoRenewing: product.type === "subs",
  };
}

/** A purchase the Store sheet just completed; `id` is the add-on's 12-character Store ID, or a consumable's tracking id. */
export function sessionPurchase(
  product: StoreProduct,
  id: string,
  now: number,
  quantity = 1,
): PurchaseWindows {
  return purchaseOf(product, {
    id,
    quantity,
    transactionDate: now,
    isFinishedWindows: false,
    expirationDateWindows: null,
  });
}

/** An owned add-on read back from its Store license, under the same id `sessionPurchase` gave it. */
export function licensePurchase(
  product: StoreProduct,
  license: BridgeLicense,
): PurchaseWindows {
  return purchaseOf(product, {
    id: productStoreId(license.storeId),
    quantity: 1,
    // PurchaseWindows: 0 for a license read back from the Store.
    transactionDate: 0,
    isFinishedWindows: true,
    expirationDateWindows: license.expiresAt,
  });
}

/** A consumable the Store still holds for the app to fulfil; its id is the tracking id the fulfilment reuses. */
export function unfulfilledPurchase(
  product: StoreProduct,
  unfulfilled: BridgeUnfulfilled,
  trackingId: string,
): PurchaseWindows {
  return purchaseOf(product, {
    id: trackingId,
    quantity: unfulfilled.quantity,
    transactionDate: 0,
    isFinishedWindows: false,
    expirationDateWindows: null,
  });
}

export function subscriptionOf(license: BridgeLicense): ActiveSubscription {
  return {
    productId: license.productId,
    isActive: license.isActive,
    currentPlanId: license.productId,
    // The Store issues no transaction id or purchase date; the add-on's Store ID stands in, as the purchase's id, and 0 as for PurchaseWindows.
    transactionId: productStoreId(license.storeId),
    transactionDate: 0,
    expirationDateWindows: license.expiresAt,
  };
}

function kindOf(product: StoreProduct): ProductKind {
  if (product.type === "subs") return "subscription";
  return product.isConsumableWindows ? "consumable" : "non-consumable";
}

export function shopProduct(product: StoreProduct): ShopProduct {
  return {
    id: product.id,
    title: product.title,
    description: product.description,
    type: kindOf(product),
    displayPrice: product.displayPrice,
    currency: product.currency,
    ...(product.type === "subs"
      ? { subscriptionPeriod: periodLabel(product.subscriptionPeriodWindows) }
      : {}),
  };
}

export function shopPurchase(
  product: StoreProduct,
  purchase: PurchaseWindows,
): ShopPurchase {
  return {
    id: purchase.id,
    productId: purchase.productId,
    productType: kindOf(product),
    store: purchase.storeId,
    transactionDate: purchase.transactionDate,
    purchaseState: purchase.purchaseState,
    quantity: purchase.quantity,
    isFinished: purchase.isFinishedWindows,
    isAutoRenewing: purchase.isAutoRenewing,
  };
}

export function shopSubscription(
  subscription: ActiveSubscription,
): ShopSubscription {
  return {
    productId: subscription.productId,
    active: subscription.isActive,
    ...(subscription.expirationDateWindows == null
      ? {}
      : { expiresAt: subscription.expirationDateWindows }),
    transactionId: subscription.transactionId,
    // The Store has no sandbox.
    environment: "production",
  };
}

/** The app's own license as the App Ownership screen reports it; reason is display text, not a protocol value. */
export interface AppOwnership {
  status: AppOwnershipStatus;
  storeId: string;
  reason: string | null;
}

/** `store_app_license` answers Licensed, Trial, Unlicensed or Unknown; a trial is licensed, with the reason saying so. */
export function appOwnershipOf(license: string): AppOwnership {
  switch (license) {
    case "Licensed":
      return { status: "licensed", storeId: STORE_ID, reason: null };
    case "Trial":
      return { status: "licensed", storeId: STORE_ID, reason: "trial license" };
    case "Unlicensed":
      return { status: "unlicensed", storeId: STORE_ID, reason: null };
    default:
      return { status: "unknown", storeId: STORE_ID, reason: null };
  }
}

interface Fulfillment {
  trackingId: string;
  /** The id went to the Store at least once, so the Store may have recorded it. */
  sent: boolean;
  /** The quantity it was sent with; an entry an earlier build stored has none. */
  quantity?: number;
}

/** Tracking ids of consumables not yet fulfilled, per add-on Store ID, kept across restarts so a retry reuses its id. */
export class FulfillmentLog {
  readonly #storage: Pick<Storage, "getItem" | "setItem">;
  readonly #key: string;
  readonly #newId: () => string;

  constructor(
    storage: Pick<Storage, "getItem" | "setItem">,
    newId: () => string = () => crypto.randomUUID(),
    key = "openiap.storeFulfillment",
  ) {
    this.#storage = storage;
    this.#newId = newId;
    this.#key = key;
  }

  /** The id for a purchase the Store sheet just completed: an unsent one is reused, a sent one belonged to an earlier purchase. */
  forNewPurchase(storeId: string): string {
    const entry = this.#read()[storeId];
    return entry && !entry.sent ? entry.trackingId : this.#start(storeId);
  }

  /** The id for an unfulfilled consumable found later: the one already given out, or a new one. */
  forUnfulfilled(storeId: string): string {
    return this.#read()[storeId]?.trackingId ?? this.#start(storeId);
  }

  /** Records that the id goes to the Store now, for this quantity. */
  send(storeId: string, trackingId: string, quantity: number): void {
    const entries = this.#read();
    entries[storeId] = { trackingId, sent: true, quantity };
    this.#write(entries);
  }

  /** The add-on's report that went to the Store and is not settled yet, under whatever id; null when there is none. */
  outstanding(
    storeId: string,
  ): { trackingId: string; quantity?: number } | null {
    const entry = this.#read()[storeId];
    return entry?.sent ? entry : null;
  }

  /** The Store confirmed the fulfilment, and nothing else is left to report. */
  done(storeId: string): void {
    const entries = this.#read();
    delete entries[storeId];
    this.#write(entries);
  }

  #start(storeId: string): string {
    const entries = this.#read();
    const trackingId = this.#newId();
    entries[storeId] = { trackingId, sent: false };
    this.#write(entries);
    return trackingId;
  }

  #read(): Record<string, Fulfillment> {
    try {
      const parsed: unknown = JSON.parse(
        this.#storage.getItem(this.#key) ?? "{}",
      );
      return typeof parsed === "object" && parsed !== null
        ? (parsed as Record<string, Fulfillment>)
        : {};
    } catch {
      return {};
    }
  }

  #write(entries: Record<string, Fulfillment>): void {
    this.#storage.setItem(this.#key, JSON.stringify(entries));
  }
}
