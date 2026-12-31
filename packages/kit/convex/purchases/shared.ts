import { v, Infer } from "convex/values";
import { internal } from "../_generated/api";
import { ActionCtx } from "../_generated/server";
import { Id } from "../_generated/dataModel";
import type { purchaseStoreValidator } from "../schema";
import { InvalidApiKeyError, type DirectStore } from "./errors";
import { receiptEnvironmentValidator } from "../utils/validation";
import {
  harmonizedPurchaseStateValidator,
  HarmonizedPurchaseState,
} from "./purchaseState";

// Copied from @apple/app-store-server-library, which requires Node.
export enum AppStoreTransactionReason {
  PURCHASE = "PURCHASE",
  RENEWAL = "RENEWAL",
}

export enum AppStoreProductType {
  AUTO_RENEWABLE_SUBSCRIPTION = "Auto-Renewable Subscription",
  NON_CONSUMABLE = "Non-Consumable",
  CONSUMABLE = "Consumable",
  NON_RENEWING_SUBSCRIPTION = "Non-Renewing Subscription",
}

export enum PurchaseType {
  NON_CONSUMABLE = "NON_CONSUMABLE",
  SUB = "SUBSCRIPTION",
  CONSUMABLE = "CONSUMABLE",
  UNKNOWN = "UNKNOWN",
}

export const googlePlayReceiptDataValidator = v.object({
  transactionId: v.string(),
  packageName: v.string(),
  productId: v.string(),
  purchaseToken: v.string(),
  purchaseDate: v.number(),
  quantity: v.number(),
  type: v.union(v.literal("Subscription"), v.literal("InApp")),
  environment: v.optional(receiptEnvironmentValidator),
  orderId: v.optional(v.string()),
  subscriptionState: v.optional(v.string()),
  purchaseState: v.optional(v.string()),
  acknowledgementState: v.optional(v.string()),
  consumptionState: v.optional(v.string()),
  expiryTime: v.optional(v.number()),
  renewsAt: v.optional(v.number()),
  willRenew: v.optional(v.boolean()),
  currency: v.optional(v.string()),
  priceAmountMicros: v.optional(v.number()),
  // The account id the app set at checkout (obfuscatedAccountId).
  obfuscatedAccountId: v.optional(v.string()),
});

export type GooglePlayReceiptData = Infer<
  typeof googlePlayReceiptDataValidator
>;

export type ReceiptEnvironment = Infer<typeof receiptEnvironmentValidator>;

export function googlePlayEnvironment(
  testPurchase: unknown,
): ReceiptEnvironment {
  return testPurchase != null ? "Sandbox" : "Production";
}

export const appStoreReceiptDataValidator = v.object({
  transactionId: v.optional(v.string()),
  originalTransactionId: v.optional(v.string()),
  bundleId: v.optional(v.string()),
  productId: v.optional(v.string()),
  purchaseDate: v.optional(v.number()),
  originalPurchaseDate: v.optional(v.number()),
  quantity: v.optional(v.number()),
  type: v.optional(v.string()),
  price: v.optional(v.number()),
  currency: v.optional(v.string()),
  environment: receiptEnvironmentValidator,
  storefront: v.optional(v.string()),
  storefrontId: v.optional(v.string()),
  webOrderLineItemId: v.optional(v.string()),
  subscriptionGroupIdentifier: v.optional(v.string()),
  expiresDate: v.optional(v.number()),
  gracePeriodExpiresDate: v.optional(v.number()),
  revocationDate: v.optional(v.number()),
  revocationReason: v.optional(v.number()),
  isUpgraded: v.optional(v.boolean()),
  deviceVerification: v.optional(v.string()),
  deviceVerificationNonce: v.optional(v.string()),
  inAppOwnershipType: v.optional(v.string()),
  signedDate: v.optional(v.number()),
  transactionReason: v.optional(v.string()),
  appTransactionId: v.optional(v.string()),
  // The account token the app set at checkout.
  appAccountToken: v.optional(v.string()),
  failureReason: v.optional(
    v.object({
      code: v.string(),
      message: v.string(),
      details: v.optional(v.any()),
    }),
  ),
});

export type AppStoreReceiptData = Infer<typeof appStoreReceiptDataValidator>;

export type ReceiptResponse = Infer<typeof receiptResponseValidator>;

export type PurchaseStore = Infer<typeof purchaseStoreValidator>;

/** Hosted checkout and the Microsoft Store save a normalized response with these fields. */
export function isDirectStore(store: string): store is DirectStore {
  return store === "stripe" || store === "paddle" || store === "microsoft";
}

// Apple reports four environments; a receipt row stores the pair. Anything that
// is not Production is a non-production purchase, so it narrows to Sandbox
// rather than being cast — the cast would fail this validator at the boundary.
export function narrowAppleEnvironment(
  value: string | null | undefined,
): "Sandbox" | "Production" {
  return value === "Production" ? "Production" : "Sandbox";
}

export const purchaseTypeValidator = v.union(
  v.literal("NON_CONSUMABLE"),
  v.literal("SUBSCRIPTION"),
  v.literal("CONSUMABLE"),
  v.literal("UNKNOWN"),
);

export const receiptResponseValidator = v.object({
  isValid: v.boolean(),
  state: harmonizedPurchaseStateValidator,
  productId: v.optional(v.string()),
  environment: v.optional(receiptEnvironmentValidator),
  // Internal hint that overrides whether a rejected state is settled; the HTTP
  // route consumes it without returning it. True settles Google's revoked
  // token, which maps to UNKNOWN; false keeps a subscription Play can still
  // revive retryable even after its expiry maps it to EXPIRED.
  stableRejection: v.optional(v.boolean()),
  // Store identifiers named as commerce events name them. /v1 returns them
  // only when the request sets includeTransactionDetails.
  transactionDetails: v.optional(
    v.object({
      transactionId: v.optional(v.string()),
      originalTransactionId: v.optional(v.string()),
      expiresAt: v.optional(v.number()),
      appAccountToken: v.optional(v.string()),
      obfuscatedAccountId: v.optional(v.string()),
    }),
  ),
});

export type TransactionDetails = NonNullable<
  ReceiptResponse["transactionDetails"]
>;

// Amazon asks developers to revisit every active receipt within 72 hours.
// Rows become due at 48 hours; this is a scheduling cadence, not a completion
// guarantee, because the bounded worker's backlog and retries add delay.
export const AMAZON_RECONCILE_INTERVAL_MS = 48 * 60 * 60 * 1_000;
export const AMAZON_RECONCILE_BATCH_LIMIT = 20;
export const AMAZON_RECONCILE_LEASE_MS = 12 * 60 * 1_000;
export const AMAZON_RECONCILE_RETRY_MS = 60 * 60 * 1_000;

export async function getProjectByApiKey(
  ctx: ActionCtx,
  apiKey: string,
  requiredAccess: "client" | "admin" = "client",
) {
  const project = await ctx.runQuery(
    internal.projects.internal.getProjectByApiKey,
    { apiKey, requiredAccess },
  );

  if (!project) {
    throw new InvalidApiKeyError();
  }

  return project;
}

// Call after the request's local checks, so malformed input cannot drain the
// project's budget, and before the first store call or receipt write.
export async function assertVerificationAdmission(
  ctx: ActionCtx,
  projectId: Id<"projects">,
): Promise<void> {
  await ctx.runMutation(internal.purchases.verificationAdmission.consume, {
    projectId,
  });
}

// An entitlements read pays once, one token per bound purchase it rechecks.
export async function assertEntitlementRecheckAdmission(
  ctx: ActionCtx,
  projectId: Id<"projects">,
  cost: number,
): Promise<void> {
  await ctx.runMutation(internal.purchases.verificationAdmission.consume, {
    projectId,
    bucket: "entitlementRecheck",
    cost,
  });
}

// A recheck re-asks the store about a purchase IAPKit already holds. Its caller
// pays the entitlement-recheck bucket, so the verify path skips admission.
export type RecheckOptions = { recheck?: boolean };

function normalizeAppStoreTransactionReason(
  reason?: string,
): AppStoreTransactionReason | undefined {
  if (!reason) {
    return undefined;
  }

  const normalizedReason = reason as AppStoreTransactionReason;

  if (
    normalizedReason === AppStoreTransactionReason.PURCHASE ||
    normalizedReason === AppStoreTransactionReason.RENEWAL
  ) {
    return normalizedReason;
  }

  return undefined;
}

function normalizeAppStoreProductType(
  type?: string,
): AppStoreProductType | undefined {
  if (!type) {
    return undefined;
  }

  const normalizedType = type as AppStoreProductType;

  if (
    normalizedType === AppStoreProductType.CONSUMABLE ||
    normalizedType === AppStoreProductType.NON_CONSUMABLE ||
    normalizedType === AppStoreProductType.AUTO_RENEWABLE_SUBSCRIPTION ||
    normalizedType === AppStoreProductType.NON_RENEWING_SUBSCRIPTION
  ) {
    return normalizedType;
  }

  return undefined;
}

export function mapToAppStoreReceiptResponse(
  receiptData: AppStoreReceiptData,
): ReceiptResponse {
  const state = mapAppStorePurchaseState(
    receiptData.transactionReason,
    receiptData.expiresDate,
    normalizeAppStoreProductType(receiptData.type),
    receiptData.revocationDate,
    receiptData.isUpgraded,
  );

  return {
    isValid: isValidState(state),
    state,
    environment: receiptData.environment,
    ...(receiptData.productId ? { productId: receiptData.productId } : {}),
  };
}

// Play returns these to ACTIVE on the same token (a fixed payment, a resume, a
// late renewal), so a rejection read in one of them is never final.
const REVIVABLE_GOOGLE_SUBSCRIPTION_STATES = new Set([
  "SUBSCRIPTION_STATE_ACTIVE",
  "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
  "SUBSCRIPTION_STATE_ON_HOLD",
  "SUBSCRIPTION_STATE_PAUSED",
  "SUBSCRIPTION_STATE_PENDING",
]);

export function mapToGooglePlayReceiptResponse(
  receiptData: GooglePlayReceiptData,
  catalogProductType?: CatalogProductType | null,
): ReceiptResponse {
  const state = mapGooglePlayPurchaseState(receiptData, catalogProductType);
  const isValid = isValidState(state);
  const revivable =
    !isValid &&
    receiptData.type === "Subscription" &&
    REVIVABLE_GOOGLE_SUBSCRIPTION_STATES.has(
      receiptData.subscriptionState?.toUpperCase() ?? "",
    );

  return {
    isValid,
    state,
    productId: receiptData.productId,
    ...(receiptData.environment
      ? { environment: receiptData.environment }
      : {}),
    ...(revivable ? { stableRejection: false } : {}),
  };
}

export function applyExpectedProductId(
  receiptResponse: ReceiptResponse,
  expectedProductId?: string,
): ReceiptResponse {
  if (
    expectedProductId === undefined ||
    receiptResponse.productId === expectedProductId
  ) {
    return receiptResponse;
  }

  // A product mismatch is settled whatever the store state, so no hint stays.
  const { stableRejection: _storeHint, ...verdict } = receiptResponse;
  return {
    ...verdict,
    isValid: false,
    state: HarmonizedPurchaseState.INAUTHENTIC,
  };
}

function isAcknowledged(acknowledgementState?: string): boolean {
  const normalized = acknowledgementState?.toUpperCase();

  if (!normalized) {
    return false;
  }

  if (normalized.includes("NOT_ACKNOWLEDGED")) {
    return false;
  }

  return normalized.includes("ACKNOWLEDGED");
}

function hasConsumptionFlag(consumptionState?: string): boolean {
  if (!consumptionState) {
    return false;
  }

  const normalized = consumptionState.toUpperCase();

  switch (normalized) {
    case "CONSUMPTION_STATE_CONSUMED":
    case "CONSUMED":
      return true;
    case "CONSUMPTION_STATE_YET_TO_BE_CONSUMED":
    case "CONSUMPTION_STATE_NOT_CONSUMED":
    case "CONSUMPTION_STATE_UNSPECIFIED":
    case "CONSUMPTION_STATE_UNKNOWN":
    case "NOT_CONSUMED":
      return false;
    default:
      return matchesConsumedToken(normalized);
  }
}

// Fallback for Google states the switch does not list (future `*_CONSUMED`
// variants): match a `_CONSUMED` suffix or the whole token, never a substring
// like RECONSUMED; `_NOT_CONSUMED` and `YET_TO_BE_CONSUMED` are negative.
function matchesConsumedToken(normalized: string): boolean {
  const isConsumedToken =
    normalized.endsWith("_CONSUMED") || normalized === "CONSUMED";
  const isNotConsumedToken =
    normalized.endsWith("_NOT_CONSUMED") ||
    normalized === "NOT_CONSUMED" ||
    normalized.includes("YET_TO_BE_CONSUMED");
  return isConsumedToken && !isNotConsumedToken;
}

// Project catalog product type, as stored in the `products` table. The Play
// Developer API response alone cannot distinguish consumable from
// non-consumable inapp purchases, so callers that know the project's synced
// catalog can pass the type through to disambiguate.
export type CatalogProductType =
  | "Subscription"
  | "NonConsumable"
  | "Consumable";

export function mapGooglePlayPurchaseState(
  receipt: Pick<
    GooglePlayReceiptData,
    | "type"
    | "subscriptionState"
    | "purchaseState"
    | "acknowledgementState"
    | "consumptionState"
    | "expiryTime"
  >,
  catalogProductType?: CatalogProductType | null,
): HarmonizedPurchaseState {
  if (receipt.type === "Subscription") {
    if (receipt.expiryTime && receipt.expiryTime < Date.now()) {
      return HarmonizedPurchaseState.EXPIRED;
    }

    const subscriptionState = receipt.subscriptionState?.toUpperCase();

    switch (subscriptionState) {
      case "SUBSCRIPTION_STATE_EXPIRED":
        return HarmonizedPurchaseState.EXPIRED;
      case "SUBSCRIPTION_STATE_PENDING":
      case "SUBSCRIPTION_STATE_ON_HOLD":
      case "SUBSCRIPTION_STATE_PAUSED":
        return HarmonizedPurchaseState.PENDING;
      case "SUBSCRIPTION_STATE_ACTIVE":
      case "SUBSCRIPTION_STATE_CANCELED":
      case "SUBSCRIPTION_STATE_IN_GRACE_PERIOD":
        // Play dates every plan that has started; no date is never access.
        if (receipt.expiryTime === undefined) {
          return HarmonizedPurchaseState.UNKNOWN;
        }
        return isAcknowledged(receipt.acknowledgementState)
          ? HarmonizedPurchaseState.ENTITLED
          : HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT;
      default:
        // A state this switch does not list never entitles, acknowledged or not.
        return HarmonizedPurchaseState.UNKNOWN;
    }
  }

  const purchaseState = receipt.purchaseState?.toUpperCase();

  if (purchaseState?.includes("PURCHASED")) {
    if (hasConsumptionFlag(receipt.consumptionState)) {
      return HarmonizedPurchaseState.CONSUMED;
    }

    // A consumable "finishes" by being consumed, not acknowledged, so an
    // unconsumed catalog-known consumable is awaiting fulfillment — mirror
    // the App Store consumable mapping instead of reporting a state the
    // client flow (verify before finishTransaction) can never clear.
    if (catalogProductType === "Consumable") {
      return HarmonizedPurchaseState.READY_TO_CONSUME;
    }

    return isAcknowledged(receipt.acknowledgementState)
      ? HarmonizedPurchaseState.ENTITLED
      : HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT;
  }

  if (purchaseState?.includes("PENDING")) {
    return HarmonizedPurchaseState.PENDING;
  }

  if (
    purchaseState?.includes("CANCELED") ||
    purchaseState?.includes("CANCELLED")
  ) {
    return HarmonizedPurchaseState.CANCELED;
  }

  return HarmonizedPurchaseState.UNKNOWN;
}

export function mapAppStorePurchaseState(
  transactionReason?: string,
  expiresDate?: number,
  type?: AppStoreProductType,
  revocationDate?: number,
  isUpgraded?: boolean,
): HarmonizedPurchaseState {
  // An upgrade ends the replaced transaction at once, whatever its expiresDate.
  if (revocationDate !== undefined || isUpgraded) {
    return HarmonizedPurchaseState.CANCELED;
  }

  if (expiresDate && expiresDate < Date.now()) {
    return HarmonizedPurchaseState.EXPIRED;
  }

  switch (normalizeAppStoreTransactionReason(transactionReason)) {
    case AppStoreTransactionReason.PURCHASE:
      // For consumables, they're ready to be consumed after purchase
      if (type === AppStoreProductType.CONSUMABLE) {
        return HarmonizedPurchaseState.READY_TO_CONSUME;
      }
      return HarmonizedPurchaseState.ENTITLED;
    case AppStoreTransactionReason.RENEWAL:
      return HarmonizedPurchaseState.ENTITLED;
    default: {
      // A verified transaction with a reason value kit does not know:
      // fail closed instead of inheriting the absent-reason grant below.
      const unrecognizedReason = transactionReason?.trim();
      if (unrecognizedReason) {
        console.warn("[app-store] unrecognized transactionReason", {
          transactionReason: unrecognizedReason,
        });
        return HarmonizedPurchaseState.UNKNOWN;
      }
      // For App Store, if we have a valid transaction, it's generally purchased
      // For consumables without explicit transaction reason, assume ready to consume
      if (type === AppStoreProductType.CONSUMABLE) {
        return HarmonizedPurchaseState.READY_TO_CONSUME;
      }
      return HarmonizedPurchaseState.ENTITLED;
    }
  }
}

export function mapToPurchaseType(
  platformType?: string,
  state?: HarmonizedPurchaseState,
): PurchaseType {
  // If we have state information that indicates consumable
  if (
    state === HarmonizedPurchaseState.READY_TO_CONSUME ||
    state === HarmonizedPurchaseState.CONSUMED
  ) {
    return PurchaseType.CONSUMABLE;
  }

  // Map platform-specific types
  if (!platformType) {
    return PurchaseType.UNKNOWN;
  }

  const lowerType = platformType.toLowerCase();

  // Google Play types
  if (lowerType === "subscription") {
    return PurchaseType.SUB;
  }
  if (lowerType === "inapp") {
    // For Google Play InApp products, we can't determine consumable vs non-consumable
    // from the type alone - we need to rely on the state parameter.
    // If state doesn't indicate consumable, default to NON_CONSUMABLE
    return PurchaseType.NON_CONSUMABLE;
  }

  // App Store types
  if (
    lowerType === "auto-renewable subscription" ||
    lowerType.includes("subscription")
  ) {
    return PurchaseType.SUB;
  }
  if (lowerType === "consumable") {
    return PurchaseType.CONSUMABLE;
  }
  if (lowerType === "non-consumable" || lowerType.includes("purchase")) {
    return PurchaseType.NON_CONSUMABLE;
  }

  return PurchaseType.UNKNOWN;
}

export function isConsumableState(state: HarmonizedPurchaseState): boolean {
  return (
    state === HarmonizedPurchaseState.READY_TO_CONSUME ||
    state === HarmonizedPurchaseState.CONSUMED
  );
}

export function canBeConsumed(state: HarmonizedPurchaseState): boolean {
  return state === HarmonizedPurchaseState.READY_TO_CONSUME;
}

export function isConsumed(state: HarmonizedPurchaseState): boolean {
  return state === HarmonizedPurchaseState.CONSUMED;
}

export function needsAcknowledgment(state: HarmonizedPurchaseState): boolean {
  return state === HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT;
}

export function isValidState(state: HarmonizedPurchaseState): boolean {
  return (
    state === HarmonizedPurchaseState.ENTITLED ||
    state === HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT ||
    state === HarmonizedPurchaseState.READY_TO_CONSUME
  );
}

/**
 * Google Play's stable `orderId` from a stored receipt response, the secondary
 * dedup key in `savePurchaseInternal`. Null for other stores (Apple's
 * `originalTransactionId` and Horizon's `(userId, sku)` are already stable),
 * before Google assigns one (pending acknowledgement), or when the payload does
 * not parse. Lives here so the backfill migration and the write path share it
 * without a Node-only import.
 */
export function extractOrderIdFromRemoteResponse(
  store: PurchaseStore,
  remoteResponse?: string | null,
  expectedProductId?: string,
): string | null {
  if (store !== "google" || !remoteResponse) {
    return null;
  }

  try {
    const parsed = JSON.parse(remoteResponse);
    if (!parsed || typeof parsed !== "object") {
      return null;
    }

    // Products V2 and legacy products API: orderId is at the top level
    // once the purchase is acknowledged. Pending-acknowledgement rows
    // legitimately have no orderId and must stay dedup-only by
    // purchaseToken until the next verify call surfaces one.
    if (
      "orderId" in parsed &&
      typeof (parsed as { orderId?: unknown }).orderId === "string" &&
      (parsed as { orderId: string }).orderId.length > 0
    ) {
      return (parsed as { orderId: string }).orderId;
    }

    // Subscriptions V2: `latestOrderId`, else the line item's
    // `latestSuccessfulOrderId`, selected the way android.ts's
    // mapSubscriptionResponseToReceiptData selects it.
    if ("lineItems" in parsed && Array.isArray(parsed.lineItems)) {
      const lineItem = selectGoogleSubscriptionLineItem(
        parsed.lineItems.filter(isRecord),
        expectedProductId,
      );
      if (
        lineItem &&
        "latestSuccessfulOrderId" in lineItem &&
        typeof lineItem.latestSuccessfulOrderId === "string" &&
        lineItem.latestSuccessfulOrderId.length > 0
      ) {
        return lineItem.latestSuccessfulOrderId;
      }
    }

    if (
      "latestOrderId" in parsed &&
      typeof (parsed as { latestOrderId?: unknown }).latestOrderId ===
        "string" &&
      (parsed as { latestOrderId: string }).latestOrderId.length > 0
    ) {
      return (parsed as { latestOrderId: string }).latestOrderId;
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Best-effort product id from a stored receipt response, or null. Shared by
 * `savePurchaseInternal`, the read path and the backfill migration.
 */
export function extractProductIdFromRemoteResponse(
  store: PurchaseStore,
  remoteResponse?: string | null,
  expectedProductId?: string,
): string | null {
  if (!remoteResponse) {
    return null;
  }

  try {
    const parsed = JSON.parse(remoteResponse);

    if (parsed && typeof parsed === "object") {
      if (
        store === "apple" &&
        "productId" in parsed &&
        typeof (parsed as { productId?: unknown }).productId === "string"
      ) {
        return (parsed as { productId: string }).productId;
      }

      if (store === "google") {
        if (
          "productLineItem" in parsed &&
          Array.isArray(parsed.productLineItem)
        ) {
          const productLineItem = selectGoogleProductLineItem(
            parsed.productLineItem,
            expectedProductId,
          );
          if (
            productLineItem &&
            typeof productLineItem === "object" &&
            "productId" in productLineItem &&
            typeof productLineItem.productId === "string"
          ) {
            return productLineItem.productId;
          }
        }

        if ("lineItems" in parsed && Array.isArray(parsed.lineItems)) {
          const lineItem = selectGoogleSubscriptionLineItem(
            parsed.lineItems.filter(isRecord),
            expectedProductId,
          );
          if (
            lineItem &&
            "productId" in lineItem &&
            typeof lineItem.productId === "string"
          ) {
            return lineItem.productId;
          }
        }
      }

      if (
        store === "horizon" &&
        // Meta's verify_entitlement returns only `{ success, grant_time }`, so
        // the horizon action stores the SKU under `sku`.
        "sku" in parsed &&
        typeof (parsed as { sku?: unknown }).sku === "string"
      ) {
        return (parsed as { sku: string }).sku;
      }

      if (
        (store === "amazon" || isDirectStore(store)) &&
        "productId" in parsed &&
        typeof (parsed as { productId?: unknown }).productId === "string"
      ) {
        return (parsed as { productId: string }).productId;
      }
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Sandbox or Production from a stored receipt response, or null when the
 * response does not say. Shared by `savePurchaseInternal` and the read path.
 */
export function extractEnvironmentFromRemoteResponse(
  store: PurchaseStore,
  remoteResponse?: string | null,
): ReceiptEnvironment | null {
  if (
    !remoteResponse ||
    (store !== "apple" && store !== "google" && !isDirectStore(store))
  ) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(remoteResponse);
    if (!isRecord(parsed)) {
      return null;
    }

    if (isDirectStore(store)) {
      return parsed.environment === "Sandbox" ||
        parsed.environment === "Production"
        ? parsed.environment
        : null;
    }

    if (store === "apple") {
      return typeof parsed.environment === "string"
        ? narrowAppleEnvironment(parsed.environment)
        : null;
    }

    // Only a purchase Google returned can tell; an error body has neither list.
    if (Array.isArray(parsed.lineItems)) {
      return googlePlayEnvironment(parsed.testPurchase);
    }
    if (Array.isArray(parsed.productLineItem)) {
      return googlePlayEnvironment(parsed.testPurchaseContext);
    }
  } catch {
    return null;
  }

  return null;
}

function selectGoogleProductLineItem(
  lineItems: unknown[],
  expectedProductId?: string,
): Record<string, unknown> | null {
  let fallback: Record<string, unknown> | null = null;

  for (const lineItem of lineItems) {
    if (!isRecord(lineItem)) continue;
    fallback ??= lineItem;
    if (
      expectedProductId !== undefined &&
      lineItem.productId === expectedProductId
    ) {
      return lineItem;
    }
  }

  return fallback;
}

/** The product a Google line item replaced, and how. */
export function replacementMetadata(item: unknown): {
  productId?: string;
  mode?: string;
} {
  const replacement = (item as { itemReplacement?: unknown } | null)
    ?.itemReplacement;
  if (!replacement || typeof replacement !== "object") return {};
  const productId = (replacement as { productId?: unknown }).productId;
  const mode = (replacement as { replacementMode?: unknown }).replacementMode;
  return {
    ...(typeof productId === "string" ? { productId } : {}),
    ...(typeof mode === "string" ? { mode } : {}),
  };
}

function googleExpiryOf({ expiryTime }: { expiryTime?: unknown }): number {
  return typeof expiryTime === "string" ? Date.parse(expiryTime) : NaN;
}

/**
 * The product a stored Google subscription is on now. Once its plan has ended,
 * that is the one active plan that names it as replaced; none or several leave
 * the stored product. Call it after the store read, whose wait a plan can start in.
 */
export function currentGoogleProductId(
  lineItems: { productId?: string | null; expiryTime?: string | null }[],
  storedProductId: string,
): string {
  const now = Date.now();
  const stored = lineItems.filter((item) => item.productId === storedProductId);
  if (!stored.some((item) => googleExpiryOf(item) <= now)) {
    return storedProductId;
  }
  const successors = lineItems.filter(
    (item) =>
      googleExpiryOf(item) > now &&
      replacementMetadata(item).productId === storedProductId,
  );
  return (
    (successors.length === 1 ? successors[0].productId : undefined) ??
    storedProductId
  );
}

/**
 * Picks the line item a Google subscription verification is about: the expected
 * product when the caller names one, else the one that ends last. A deferred
 * plan change lists the new plan with no expiryTime until it starts, so an
 * undated item is never picked over a dated one. A stored response is read again
 * later, so the choice never depends on the clock.
 */
export function selectGoogleSubscriptionLineItem<
  T extends { productId?: unknown; expiryTime?: unknown },
>(lineItems: T[], expectedProductId?: string): T | undefined {
  const dated = lineItems.filter((item) =>
    Number.isFinite(googleExpiryOf(item)),
  );
  const expected =
    expectedProductId === undefined
      ? undefined
      : (dated.length > 0 ? dated : lineItems).find(
          (item) => item.productId === expectedProductId,
        );
  return (
    expected ??
    dated.reduce<T | undefined>(
      (latest, item) =>
        latest && googleExpiryOf(latest) >= googleExpiryOf(item)
          ? latest
          : item,
      undefined,
    ) ??
    lineItems[0]
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}
