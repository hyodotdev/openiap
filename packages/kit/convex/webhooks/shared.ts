// Pure normalizers from Apple ASN v2 and Google RTDN payloads to IAPKit's
// private persisted lifecycle-event shape. Framework-free (no "use node",
// Convex or store SDK imports) so it runs in Convex, vitest and the Hono
// server; `apple.ts` and `google.ts` verify and decode, then call in here.
//
// Mapping SSOT: `knowledge/external/webhook-mapping.md`.

import type { DataProvenance } from "../commerce/contract";
import type { ReceiptEnvironment } from "../purchases/shared";

export const WEBHOOK_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

// Store notification body cap, shared by the Bun edge and the ingest actions.
export const MAX_WEBHOOK_BODY_BYTES = 256 * 1024;

// ---------------------------------------------------------------------------
// Private IAPKit lifecycle literals. These are not part of the OpenIAP
// native or framework SDK contract.
// ---------------------------------------------------------------------------

export type WebhookEventType =
  | "SubscriptionStarted"
  | "SubscriptionRenewed"
  | "SubscriptionExpired"
  | "SubscriptionInGracePeriod"
  | "SubscriptionInBillingRetry"
  | "SubscriptionRecovered"
  | "SubscriptionCanceled"
  | "SubscriptionUncanceled"
  | "SubscriptionRevoked"
  | "SubscriptionPriceChange"
  | "SubscriptionProductChanged"
  | "SubscriptionPaused"
  | "SubscriptionResumed"
  | "SubscriptionDeferred"
  | "SubscriptionPauseScheduleChanged"
  | "SubscriptionPendingPurchaseCanceled"
  | "SubscriptionPriceStepUpConsentChanged"
  | "PurchaseRefunded"
  | "PurchaseConsumptionRequest"
  | "TestNotification"
  | "ReceiptRechecked";

export type WebhookEventSource =
  | "AppleAppStoreServerNotificationsV2"
  | "GooglePlayRealTimeDeveloperNotifications"
  | "AmazonRealTimeNotifications"
  | "AmazonRvsReconciliation";

export type WebhookEventEnvironment = "Production" | "Sandbox" | "Xcode";

export type SubscriptionState =
  | "Active"
  | "InGracePeriod"
  | "InBillingRetry"
  | "Expired"
  | "Revoked"
  | "Refunded"
  | "Paused"
  | "Unknown";

export type WebhookCancellationReason =
  | "UserCanceled"
  | "BillingError"
  | "PriceIncreaseDeclined"
  | "ProductUnavailable"
  | "Refunded"
  | "Other";

export type IapPlatform = "IOS" | "Android";

// Result returned by the pure normalizers. The action layer fills in
// persistence-only fields such as id, projectId, receivedAt, and
// rawSignedPayload.
export type NormalizedWebhookEvent = {
  type: WebhookEventType;
  source: WebhookEventSource;
  platform: IapPlatform;
  environment: WebhookEventEnvironment;
  /** The store sent no environment; `environment` is the Production default. */
  environmentDefaulted?: boolean;
  // TestNotification carries no transaction; all other event types
  // populate this. The purchaseToken-or-throw guard lives in the
  // platform-specific normalizers (normalizeAppleEvent /
  // normalizeGoogleEvent).
  purchaseToken: string | undefined;
  linkedPurchaseToken?: string;
  /** Store transaction/order id. Never use a purchase token as this value. */
  transactionId?: string;
  originalTransactionId?: string;
  applicationId?: string;
  productKind?: "subscription" | "one_time";
  productId?: string;
  effectiveImmediately?: boolean;
  subscriptionState?: SubscriptionState;
  expiresAt?: number;
  renewsAt?: number;
  willRenew?: boolean;
  cancellationReason?: WebhookCancellationReason;
  currency?: string;
  priceAmountMicros?: number;
  amountProvenance?: DataProvenance;
  /** The transaction's period is a free trial; unset when the store did not say. */
  freeTrial?: boolean;
  /** Apple REFUND_REVERSED. State handling treats it as a start; analytics must not. */
  refundReversal?: boolean;
  /** Apple SUBSCRIBED/RESUBSCRIBE: a start for state handling, a reactivation for analytics. */
  resubscribe?: boolean;
  /** A Google replacement Play charged at once; analytics only. */
  replacementCharged?: boolean;
  purchaseDate?: number;
  revocationDate?: number;
  snapshotObservedAt?: number;
  occurredAt: number;
  // Stable per-notification identifier used for idempotency. ASN v2
  // `notificationUUID` or RTDN `messageId`.
  sourceNotificationId: string;
};

export function resolvePubSubOidcAudiences(
  requestUrl: string,
  configuredAudience: string,
): string[] {
  const audiences = new Set(
    configuredAudience
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
  let request: URL;
  try {
    request = new URL(requestUrl);
  } catch {
    return Array.from(audiences);
  }

  for (const raw of Array.from(audiences)) {
    let configured: URL;
    try {
      configured = new URL(raw);
    } catch {
      continue;
    }
    const configuredIsOriginOnly =
      configured.pathname === "/" && !configured.search && !configured.hash;
    if (!configuredIsOriginOnly || configured.host !== request.host) continue;
    audiences.add(configured.origin);
    audiences.add(`${configured.origin}/`);
    audiences.add(`${configured.origin}${request.pathname}`);
    if (request.search) {
      audiences.add(`${configured.origin}${request.pathname}${request.search}`);
    }
  }
  return Array.from(audiences);
}

export function isUnauthenticatedPubSubAllowed(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return (
    env.KIT_ALLOW_UNAUTHENTICATED_PUBSUB === "1" &&
    (env.APP_ENV === "development" || env.APP_ENV === "test")
  );
}

// ---------------------------------------------------------------------------
// Apple ASN v2
// ---------------------------------------------------------------------------

// Subset of the @apple/app-store-server-library types we care about,
// re-declared as plain shapes so this file can be imported from non-
// node Convex contexts (the SDK itself imports node:crypto).

export type AppleAsnPayload = {
  notificationType: string;
  subtype?: string | null;
  notificationUUID: string;
  signedDate: number;
  data?: AppleAsnData | null;
};

export type AppleAsnData = {
  environment?: string | null;
  bundleId?: string | null;
  appAppleId?: number | null;
  signedTransactionInfo?: string | null;
  signedRenewalInfo?: string | null;
};

// Decoded JWS payloads — Apple's library exposes these via verifier
// methods. Only the fields the normalizer reads are listed.
export type AppleDecodedTransaction = {
  originalTransactionId?: string | null;
  transactionId?: string | null;
  type?: string | null;
  productId?: string | null;
  expiresDate?: number | null;
  purchaseDate?: number | null;
  revocationDate?: number | null;
  revocationReason?: number | null;
  currency?: string | null;
  // Milliunits (1/1000 of a unit; Apple says milliunits, not millicents): $9.99
  // is 9990, and ×1000 gives micros.
  // https://developer.apple.com/documentation/appstoreserverapi/jwstransactiondecodedpayload/price
  price?: number | null;
  // 1 introductory, 2 promotional, 3 offer code, 4 win-back.
  // https://developer.apple.com/documentation/appstoreserverapi/offertype
  offerType?: number | null;
  // FREE_TRIAL, PAY_AS_YOU_GO or PAY_UP_FRONT.
  // https://developer.apple.com/documentation/appstoreserverapi/offerdiscounttype
  offerDiscountType?: string | null;
};

export type AppleDecodedRenewalInfo = {
  autoRenewStatus?: number | null;
  autoRenewProductId?: string | null;
  expirationIntent?: number | null;
  gracePeriodExpiresDate?: number | null;
  isInBillingRetryPeriod?: boolean | null;
  renewalDate?: number | null;
  currency?: string | null;
  renewalPrice?: number | null;
  recentSubscriptionStartDate?: number | null;
};

const APPLE_ENV_MAP: Record<string, WebhookEventEnvironment> = {
  Production: "Production",
  Sandbox: "Sandbox",
  Xcode: "Xcode",
  // Apple's docs show capitalized values, but defensive lower-case
  // handling avoids spurious "Unknown" mappings if Apple ever ships
  // a sandbox quirk.
  production: "Production",
  sandbox: "Sandbox",
  xcode: "Xcode",
};

function mapAppleEnvironment(
  value: string | null | undefined,
): WebhookEventEnvironment {
  if (!value) {
    return "Production";
  }
  return APPLE_ENV_MAP[value] ?? "Production";
}

// Maps (notificationType, subtype) -> IAPKit's internal event type. Returns
// null when the combination has no state-machine mapping yet (for example,
// OFFER_REDEEMED or RENEWAL_EXTENDED); normalization rejects it and the
// receiver acknowledges the unsupported notification without storing it.
export function mapAppleNotificationType(
  notificationType: string,
  subtype?: string | null,
): WebhookEventType | null {
  switch (notificationType) {
    case "SUBSCRIBED":
      // INITIAL_BUY and RESUBSCRIBE both surface as SubscriptionStarted;
      // analytics read `resubscribe` instead.
      return "SubscriptionStarted";
    case "DID_RENEW":
      // BILLING_RECOVERY subtype indicates the subscription is back from
      // a failure state, not a routine renewal.
      return subtype === "BILLING_RECOVERY"
        ? "SubscriptionRecovered"
        : "SubscriptionRenewed";
    case "EXPIRED":
      return "SubscriptionExpired";
    case "DID_FAIL_TO_RENEW":
      return subtype === "GRACE_PERIOD"
        ? "SubscriptionInGracePeriod"
        : "SubscriptionInBillingRetry";
    case "GRACE_PERIOD_EXPIRED":
      // Grace period ended with no successful renewal — the subscription
      // is now in billing retry / on hold.
      return "SubscriptionInBillingRetry";
    case "DID_CHANGE_RENEWAL_STATUS":
      if (subtype === "AUTO_RENEW_DISABLED") {
        return "SubscriptionCanceled";
      }
      if (subtype === "AUTO_RENEW_ENABLED") {
        return "SubscriptionUncanceled";
      }
      return null;
    case "DID_CHANGE_RENEWAL_PREF":
      return "SubscriptionProductChanged";
    case "PRICE_INCREASE":
      return "SubscriptionPriceChange";
    case "REVOKE":
      return "SubscriptionRevoked";
    case "REFUND":
      return "PurchaseRefunded";
    case "REFUND_REVERSED":
      // Refund reversed means the user retains their purchase — surface
      // as a fresh "Started" so consumers re-grant entitlement. Analytics
      // read `refundReversal` instead and count no new subscription.
      return "SubscriptionStarted";
    case "CONSUMPTION_REQUEST":
      return "PurchaseConsumptionRequest";
    case "TEST":
      return "TestNotification";
    default:
      return null;
  }
}

function mapAppleCancellationReason(
  notificationType: string,
  subtype: string | null | undefined,
  renewalInfo: AppleDecodedRenewalInfo | null | undefined,
): WebhookCancellationReason | undefined {
  if (notificationType === "REFUND") {
    return "Refunded";
  }
  // REVOKE also covers Family Sharing loss. Apple does not state why, so omit
  // unconditionally — renewal info riding the notification must not smuggle an
  // expirationIntent-derived reason onto a revocation.
  if (notificationType === "REVOKE") {
    return undefined;
  }
  if (
    notificationType === "DID_CHANGE_RENEWAL_STATUS" &&
    subtype === "AUTO_RENEW_DISABLED"
  ) {
    return "UserCanceled";
  }
  return appleExpirationIntentReason(renewalInfo?.expirationIntent);
}

/**
 * Apple `expirationIntent`: 1 customer canceled, 2 billing error, 3 price
 * increase declined, 4 product unavailable at renewal, 5 unknown.
 */
export function appleExpirationIntentReason(
  expirationIntent: number | null | undefined,
): WebhookCancellationReason | undefined {
  switch (expirationIntent) {
    case 1:
      return "UserCanceled";
    case 2:
      return "BillingError";
    case 3:
      return "PriceIncreaseDeclined";
    case 4:
      return "ProductUnavailable";
    case 5:
      return "Other";
    default:
      return undefined;
  }
}

function deriveAppleSubscriptionState(
  type: WebhookEventType,
): SubscriptionState | undefined {
  switch (type) {
    case "SubscriptionStarted":
    case "SubscriptionRenewed":
    case "SubscriptionRecovered":
    case "SubscriptionUncanceled":
    case "SubscriptionResumed":
    case "SubscriptionPriceChange":
    case "SubscriptionProductChanged":
      return "Active";
    case "SubscriptionInGracePeriod":
      return "InGracePeriod";
    case "SubscriptionInBillingRetry":
      return "InBillingRetry";
    case "SubscriptionExpired":
      return "Expired";
    case "SubscriptionRevoked":
      return "Revoked";
    case "SubscriptionCanceled":
      // User turned off auto-renew — access continues until expiry, so
      // the subscription is still Active until the period ends.
      return "Active";
    case "PurchaseRefunded":
      return "Refunded";
    case "SubscriptionPaused":
      return "Paused";
    default:
      return undefined;
  }
}

// Only an introductory offer (`offerType` 1) is a free trial: a free
// promotional, offer-code or win-back period is not. Payloads that predate
// `offerDiscountType` mark a free intro period with price 0.
export function appleTransactionIsFreeTrial(
  transaction: AppleDecodedTransaction | null | undefined,
): boolean | undefined {
  if (!transaction) return undefined;
  if (transaction.offerType !== 1) return false;
  if (transaction.offerDiscountType != null) {
    return transaction.offerDiscountType === "FREE_TRIAL";
  }
  return typeof transaction.price === "number"
    ? transaction.price === 0
    : undefined;
}

export type NormalizeAppleInput = {
  payload: AppleAsnPayload;
  transaction?: AppleDecodedTransaction | null;
  renewalInfo?: AppleDecodedRenewalInfo | null;
};

export class WebhookNormalizationError extends Error {
  constructor(
    message: string,
    readonly code:
      | "UnknownEventType"
      | "MissingPurchaseToken"
      | "MissingNotificationId",
  ) {
    super(message);
    this.name = "WebhookNormalizationError";
  }
}

export function normalizeAppleAsn(
  input: NormalizeAppleInput,
): NormalizedWebhookEvent {
  const { payload, transaction, renewalInfo } = input;

  if (!payload.notificationUUID) {
    throw new WebhookNormalizationError(
      "Apple ASN v2 payload is missing notificationUUID",
      "MissingNotificationId",
    );
  }

  const type = mapAppleNotificationType(
    payload.notificationType,
    payload.subtype ?? null,
  );

  if (type === null) {
    throw new WebhookNormalizationError(
      `Unsupported Apple notificationType: ${payload.notificationType} / subtype: ${payload.subtype ?? "<none>"}`,
      "UnknownEventType",
    );
  }

  // A TestNotification has no purchaseToken: leave it undefined, not a
  // placeholder that would pollute by-token lookups. Dedup ignores the token.
  const purchaseToken =
    transaction?.originalTransactionId ??
    transaction?.transactionId ??
    undefined;

  if (!purchaseToken && type !== "TestNotification") {
    throw new WebhookNormalizationError(
      "Apple ASN v2 payload missing originalTransactionId for non-test notification",
      "MissingPurchaseToken",
    );
  }

  // Price: milliunits × 1000 = micros, matching Google's priceAmountMicros.
  const immediateUpgrade =
    type === "SubscriptionProductChanged" && payload.subtype === "UPGRADE";
  const usesNextBillingTerms =
    (type === "SubscriptionProductChanged" && !immediateUpgrade) ||
    type === "SubscriptionPriceChange";
  const priceMilliunits = usesNextBillingTerms
    ? renewalInfo?.renewalPrice
    : transaction?.price;
  const currency = usesNextBillingTerms
    ? renewalInfo?.currency
    : transaction?.currency;
  const priceAmountMicros =
    typeof priceMilliunits === "number" ? priceMilliunits * 1000 : undefined;
  const willRenew =
    renewalInfo?.autoRenewStatus === 1
      ? true
      : renewalInfo?.autoRenewStatus === 0
        ? false
        : undefined;

  return {
    type,
    source: "AppleAppStoreServerNotificationsV2",
    platform: "IOS",
    environment: mapAppleEnvironment(payload.data?.environment ?? null),
    purchaseToken,
    transactionId: transaction?.transactionId ?? undefined,
    originalTransactionId: transaction?.originalTransactionId ?? undefined,
    applicationId: payload.data?.bundleId ?? undefined,
    productKind:
      transaction?.type === "Auto-Renewable Subscription"
        ? "subscription"
        : transaction?.type
          ? "one_time"
          : undefined,
    productId:
      type === "SubscriptionProductChanged"
        ? immediateUpgrade
          ? (transaction?.productId ??
            renewalInfo?.autoRenewProductId ??
            undefined)
          : (renewalInfo?.autoRenewProductId ??
            transaction?.productId ??
            undefined)
        : (transaction?.productId ?? undefined),
    ...(immediateUpgrade ? { effectiveImmediately: true } : {}),
    subscriptionState: deriveAppleSubscriptionState(type),
    // A grace notification without its deadline must not reuse the elapsed
    // paid-period end. Omission keeps access until a later store fact resolves
    // the boundary, as the Commerce Protocol requires.
    expiresAt:
      type === "SubscriptionInGracePeriod" &&
      renewalInfo?.gracePeriodExpiresDate == null
        ? undefined
        : Math.max(
            transaction?.expiresDate ?? 0,
            renewalInfo?.gracePeriodExpiresDate ?? 0,
          ) || undefined,
    renewsAt: renewalInfo?.renewalDate ?? undefined,
    willRenew,
    cancellationReason: mapAppleCancellationReason(
      payload.notificationType,
      payload.subtype ?? null,
      renewalInfo ?? null,
    ),
    currency: currency ?? undefined,
    priceAmountMicros,
    amountProvenance:
      priceAmountMicros === undefined ? undefined : ("store" as const),
    freeTrial: appleTransactionIsFreeTrial(transaction),
    ...(payload.notificationType === "REFUND_REVERSED"
      ? { refundReversal: true }
      : {}),
    ...(payload.notificationType === "SUBSCRIBED" &&
    payload.subtype === "RESUBSCRIBE"
      ? { resubscribe: true }
      : {}),
    purchaseDate: transaction?.purchaseDate ?? undefined,
    revocationDate: transaction?.revocationDate ?? undefined,
    occurredAt: payload.signedDate,
    sourceNotificationId: payload.notificationUUID,
  };
}

// ---------------------------------------------------------------------------
// Google RTDN
// ---------------------------------------------------------------------------

// RTDN payload shape — see
// https://developer.android.com/google/play/billing/rtdn-reference

export type GoogleRtdnPayload = {
  // Pub/Sub message id (used for idempotency).
  messageId: string;
  // ISO-8601 string from Pub/Sub publishTime; we accept either that or
  // the RTDN body's `eventTimeMillis` and prefer the latter.
  publishTimeMs?: number;
  packageName?: string;
  eventTimeMillis: number;
  subscriptionNotification?: GoogleSubscriptionNotification | null;
  oneTimeProductNotification?: GoogleOneTimeProductNotification | null;
  voidedPurchaseNotification?: GoogleVoidedPurchaseNotification | null;
  testNotification?: GoogleTestNotification | null;
};

export type GoogleSubscriptionNotification = {
  version?: string;
  // RTDN numeric type — see SUBSCRIPTION_NOTIFICATION_TYPE in the
  // mapping doc.
  notificationType: number;
  purchaseToken: string;
  /** Legacy field; current RTDN resolves product identity through the API. */
  subscriptionId?: string;
};

export type GoogleOneTimeProductNotification = {
  version?: string;
  notificationType: number;
  purchaseToken: string;
  sku: string;
};

export type GoogleVoidedPurchaseNotification = {
  version?: string;
  purchaseToken: string;
  orderId?: string;
  productType?: number;
  refundType?: number;
};

export type GoogleTestNotification = {
  version: string;
};

// Optional supplemental data, fetched separately by the action via
// `androidpublisher.purchases.subscriptionsv2.get` because RTDN does
// not embed expiry / price information.
export type GoogleSubscriptionInfo = {
  snapshotObservedAt?: number;
  productId?: string;
  environment?: ReceiptEnvironment;
  /** subscriptionsv2 returned a bundle that the singular canonical model cannot split. */
  ambiguousLineItems?: boolean;
  linkedPurchaseToken?: string;
  expiryTimeMillis?: number;
  // Auto-renewing plans expose the next renewal time inline; one-off
  // prepaid plans don't carry one.
  autoRenewingPlanRenewsTimeMillis?: number;
  willRenew?: boolean;
  state?: string;
  cancelReason?: string;
  currency?: string;
  priceAmountMicros?: number;
  amountProvenance?: DataProvenance;
  /** From the line item's offer and the synced Play catalog; see google.ts. */
  freeTrial?: boolean;
  /** A replacement Play charged at once; see google.ts. */
  replacementCharged?: boolean;
};

// RTDN numeric codes per
// https://developer.android.com/google/play/billing/rtdn-reference#sub
// Codes 9, 11, 20 and 22 carry scheduling or consent metadata. Code 18
// schedules cancellation but leaves access active through the commitment.
const GOOGLE_SUB_TYPE_MAP: Record<number, WebhookEventType | null> = {
  1: "SubscriptionRecovered", // SUBSCRIPTION_RECOVERED
  2: "SubscriptionRenewed", // SUBSCRIPTION_RENEWED
  3: "SubscriptionCanceled", // SUBSCRIPTION_CANCELED
  4: "SubscriptionStarted", // SUBSCRIPTION_PURCHASED
  5: "SubscriptionInBillingRetry", // SUBSCRIPTION_ON_HOLD
  6: "SubscriptionInGracePeriod", // SUBSCRIPTION_IN_GRACE_PERIOD
  7: "SubscriptionUncanceled", // SUBSCRIPTION_RESTARTED — auto-renew re-enabled
  8: "SubscriptionPriceChange", // SUBSCRIPTION_PRICE_CHANGE_CONFIRMED
  9: "SubscriptionDeferred", // SUBSCRIPTION_DEFERRED
  10: "SubscriptionPaused", // SUBSCRIPTION_PAUSED
  11: "SubscriptionPauseScheduleChanged", // SUBSCRIPTION_PAUSE_SCHEDULE_CHANGED
  12: "SubscriptionRevoked", // SUBSCRIPTION_REVOKED
  13: "SubscriptionExpired", // SUBSCRIPTION_EXPIRED
  17: "SubscriptionProductChanged", // SUBSCRIPTION_ITEMS_CHANGED
  18: "SubscriptionCanceled", // SUBSCRIPTION_CANCELLATION_SCHEDULED
  // 8 and 19 are distinct Play notifications that both mean the price changed.
  19: "SubscriptionPriceChange", // SUBSCRIPTION_PRICE_CHANGE_UPDATED
  20: "SubscriptionPendingPurchaseCanceled", // SUBSCRIPTION_PENDING_PURCHASE_CANCELED
  22: "SubscriptionPriceStepUpConsentChanged", // SUBSCRIPTION_PRICE_STEP_UP_CONSENT_UPDATED
};

const GOOGLE_ONE_TIME_TYPE_MAP: Record<number, WebhookEventType | null> = {
  // ONE_TIME_PRODUCT_PURCHASED — initial purchase. We re-use Started
  // since openiap doesn't currently distinguish one-time activation.
  1: "SubscriptionStarted",
  2: "PurchaseRefunded", // ONE_TIME_PRODUCT_CANCELED
};

export function mapGoogleSubscriptionNotificationType(
  notificationType: number,
): WebhookEventType | null {
  return GOOGLE_SUB_TYPE_MAP[notificationType] ?? null;
}

export function mapGoogleOneTimeNotificationType(
  notificationType: number,
): WebhookEventType | null {
  return GOOGLE_ONE_TIME_TYPE_MAP[notificationType] ?? null;
}

function deriveGoogleSubscriptionState(
  type: WebhookEventType,
  info: GoogleSubscriptionInfo | null | undefined,
): SubscriptionState | undefined {
  if (info?.state) {
    // androidpublisher.subscriptionsv2 state values:
    //   SUBSCRIPTION_STATE_ACTIVE, SUBSCRIPTION_STATE_CANCELED,
    //   SUBSCRIPTION_STATE_IN_GRACE_PERIOD, SUBSCRIPTION_STATE_ON_HOLD,
    //   SUBSCRIPTION_STATE_PAUSED, SUBSCRIPTION_STATE_EXPIRED,
    //   SUBSCRIPTION_STATE_PENDING.
    switch (info.state) {
      case "SUBSCRIPTION_STATE_ACTIVE":
        return "Active";
      case "SUBSCRIPTION_STATE_CANCELED":
        // Auto-renew off but still has access until expiry — Active.
        return "Active";
      case "SUBSCRIPTION_STATE_IN_GRACE_PERIOD":
        return "InGracePeriod";
      case "SUBSCRIPTION_STATE_ON_HOLD":
        return "InBillingRetry";
      case "SUBSCRIPTION_STATE_PAUSED":
        return "Paused";
      case "SUBSCRIPTION_STATE_EXPIRED":
        return "Expired";
    }
  }
  // Fallback when subscriptionsv2 was not fetched (e.g. action didn't
  // have credentials yet, or this is a one-time / test notification).
  switch (type) {
    case "SubscriptionStarted":
    case "SubscriptionRenewed":
    case "SubscriptionRecovered":
    case "SubscriptionResumed":
    case "SubscriptionUncanceled":
    case "SubscriptionPriceChange":
    case "SubscriptionProductChanged":
      return "Active";
    case "SubscriptionInGracePeriod":
      return "InGracePeriod";
    case "SubscriptionInBillingRetry":
      return "InBillingRetry";
    case "SubscriptionExpired":
      return "Expired";
    case "SubscriptionRevoked":
      return "Revoked";
    case "SubscriptionPaused":
      return "Paused";
    case "SubscriptionCanceled":
      return "Active";
    case "PurchaseRefunded":
      return "Refunded";
    default:
      return undefined;
  }
}

function mapGoogleCancellationReason(
  type: WebhookEventType,
  info: GoogleSubscriptionInfo | null | undefined,
): WebhookCancellationReason | undefined {
  if (type === "PurchaseRefunded" || type === "SubscriptionRevoked") {
    return "Refunded";
  }
  if (info?.cancelReason) {
    switch (info.cancelReason) {
      case "USER_CANCELED":
        return "UserCanceled";
      case "BILLING_ERROR":
      case "SYSTEM_INITIATED_CANCELLATION":
        return "BillingError";
      case "NEW_PRICE_REJECTED":
        return "PriceIncreaseDeclined";
      case "DEVELOPER_CANCELED":
        return "ProductUnavailable";
      default:
        return "Other";
    }
  }
  return undefined;
}

export type NormalizeGoogleInput = {
  payload: GoogleRtdnPayload;
  subscriptionInfo?: GoogleSubscriptionInfo | null;
};

export function normalizeGoogleRtdn(
  input: NormalizeGoogleInput,
): NormalizedWebhookEvent {
  const { payload, subscriptionInfo } = input;

  if (!payload.messageId) {
    throw new WebhookNormalizationError(
      "Google RTDN payload missing messageId",
      "MissingNotificationId",
    );
  }

  // Determine the event flavor first — RTDN messages carry exactly one
  // of (subscriptionNotification | oneTimeProductNotification |
  // voidedPurchaseNotification | testNotification).
  let type: WebhookEventType | null = null;
  let purchaseToken: string | null = null;
  let productId: string | undefined;
  let transactionId: string | undefined;
  let productKind: NormalizedWebhookEvent["productKind"];

  if (payload.testNotification) {
    type = "TestNotification";
    // RTDN test payloads carry no purchaseToken — leave it null so the
    // optional schema column stays empty, matching the Apple side.
    purchaseToken = null;
  } else if (payload.subscriptionNotification) {
    type = mapGoogleSubscriptionNotificationType(
      payload.subscriptionNotification.notificationType,
    );
    purchaseToken = payload.subscriptionNotification.purchaseToken;
    productId =
      subscriptionInfo?.productId ??
      payload.subscriptionNotification.subscriptionId;
    productKind = "subscription";
  } else if (payload.oneTimeProductNotification) {
    type = mapGoogleOneTimeNotificationType(
      payload.oneTimeProductNotification.notificationType,
    );
    purchaseToken = payload.oneTimeProductNotification.purchaseToken;
    productId = payload.oneTimeProductNotification.sku;
    productKind = "one_time";
  } else if (payload.voidedPurchaseNotification) {
    const productType = payload.voidedPurchaseNotification.productType;
    if (productType !== 1 && productType !== 2) {
      throw new WebhookNormalizationError(
        "Unsupported Google voided purchase productType",
        "UnknownEventType",
      );
    }
    // VOIDED_PURCHASE always means the purchase was refunded /
    // chargebacked — collapse to PurchaseRefunded regardless of code.
    type = "PurchaseRefunded";
    purchaseToken = payload.voidedPurchaseNotification.purchaseToken;
    transactionId = payload.voidedPurchaseNotification.orderId;
    productKind = productType === 1 ? "subscription" : "one_time";
  }

  if (type === null) {
    throw new WebhookNormalizationError(
      "Unsupported Google RTDN payload variant",
      "UnknownEventType",
    );
  }
  if (!purchaseToken && type !== "TestNotification") {
    throw new WebhookNormalizationError(
      "Google RTDN payload missing purchaseToken",
      "MissingPurchaseToken",
    );
  }

  // RTDN omits test-purchase metadata; the verified store fetch supplies it.
  // Without one (a voided purchase, or no service account) it is unknown.
  const environmentDefaulted =
    !payload.testNotification && subscriptionInfo?.environment === undefined;
  const environment: WebhookEventEnvironment = payload.testNotification
    ? "Sandbox"
    : (subscriptionInfo?.environment ?? "Production");

  return {
    type,
    source: "GooglePlayRealTimeDeveloperNotifications",
    platform: "Android",
    environment,
    ...(environmentDefaulted ? { environmentDefaulted } : {}),
    purchaseToken: purchaseToken ?? undefined,
    linkedPurchaseToken: subscriptionInfo?.linkedPurchaseToken,
    transactionId,
    applicationId: payload.packageName,
    productKind,
    productId,
    subscriptionState: deriveGoogleSubscriptionState(
      type,
      subscriptionInfo ?? null,
    ),
    // No Apple-style grace case needed: Play extends expiryTime through grace
    // and back-dates it on account hold, so one field answers both.
    expiresAt: subscriptionInfo?.expiryTimeMillis,
    renewsAt: subscriptionInfo?.autoRenewingPlanRenewsTimeMillis,
    willRenew: subscriptionInfo?.willRenew,
    cancellationReason: mapGoogleCancellationReason(
      type,
      subscriptionInfo ?? null,
    ),
    currency: subscriptionInfo?.currency,
    priceAmountMicros: subscriptionInfo?.priceAmountMicros,
    amountProvenance: subscriptionInfo?.amountProvenance,
    freeTrial: subscriptionInfo?.freeTrial,
    replacementCharged: subscriptionInfo?.replacementCharged,
    snapshotObservedAt: subscriptionInfo?.snapshotObservedAt,
    occurredAt: payload.eventTimeMillis,
    sourceNotificationId: payload.messageId,
  };
}
