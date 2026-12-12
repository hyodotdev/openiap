/**
 * Type Bridge Utilities
 *
 * Converts the loose Nitro shapes coming from native into the strongly typed
 * structures that our generated TypeScript types expect.
 */

import type {
  NitroProduct,
  NitroPurchase,
  NitroRenewalInfoIOS,
  NitroSubscriptionStatus,
} from '../specs/RnIap.nitro';
import type {
  IapPlatform,
  IapStore,
  PaymentModeIOS,
  ProductType,
  ProductTypeIOS,
  PurchaseState,
  SubscriptionPeriodIOS,
  Product,
  ProductOrSubscription,
  ProductSubscription,
  Purchase,
  PurchaseAndroid,
  PurchaseIOS,
  RenewalInfoIOS,
  SubscriptionStatusIOS,
} from '../types';
import {resolveStoreId} from '../types';
import {RnIapConsole} from './debug';

// The native bridges report Apple and Android stores only.
type StorePlatform = Exclude<IapPlatform, 'web' | 'windows'>;
const PLATFORM_IOS: StorePlatform = 'ios';
const PLATFORM_ANDROID: StorePlatform = 'android';
const STORE_UNKNOWN: IapStore = 'unknown';
const STORE_APPLE: IapStore = 'apple';
const STORE_GOOGLE: IapStore = 'google';
const STORE_HORIZON: IapStore = 'horizon';
const STORE_AMAZON: IapStore = 'amazon';
const PRODUCT_TYPE_SUBS: ProductType = 'subs';
const PRODUCT_TYPE_IN_APP: ProductType = 'in-app';
const PURCHASE_STATE_PENDING: PurchaseState = 'pending';
const PURCHASE_STATE_PURCHASED: PurchaseState = 'purchased';
const PURCHASE_STATE_UNKNOWN: PurchaseState = 'unknown';
const PAYMENT_MODE_EMPTY: PaymentModeIOS = 'empty';
const PAYMENT_MODE_FREE_TRIAL: PaymentModeIOS = 'free-trial';
const PAYMENT_MODE_PAY_AS_YOU_GO: PaymentModeIOS = 'pay-as-you-go';
const PAYMENT_MODE_PAY_UP_FRONT: PaymentModeIOS = 'pay-up-front';
const SUBSCRIPTION_PERIOD_DAY: SubscriptionPeriodIOS = 'day';
const SUBSCRIPTION_PERIOD_WEEK: SubscriptionPeriodIOS = 'week';
const SUBSCRIPTION_PERIOD_MONTH: SubscriptionPeriodIOS = 'month';
const SUBSCRIPTION_PERIOD_YEAR: SubscriptionPeriodIOS = 'year';
const SUBSCRIPTION_PERIOD_EMPTY: SubscriptionPeriodIOS = 'empty';
const DEFAULT_JSON_REPR = '{}';

type Nullable<T> = T | null | undefined;

function normalizePlatform(value?: Nullable<string>): StorePlatform {
  return value?.toLowerCase() === PLATFORM_IOS
    ? PLATFORM_IOS
    : PLATFORM_ANDROID;
}

function normalizeStore(value?: Nullable<string>): IapStore {
  switch (value?.toLowerCase()) {
    case 'apple':
      return STORE_APPLE;
    case 'google':
      return STORE_GOOGLE;
    case 'horizon':
      return STORE_HORIZON;
    case 'amazon':
      return STORE_AMAZON;
    default:
      return STORE_UNKNOWN;
  }
}

function normalizeProductType(value?: Nullable<string>): ProductType {
  return value?.toLowerCase() === PRODUCT_TYPE_SUBS
    ? PRODUCT_TYPE_SUBS
    : PRODUCT_TYPE_IN_APP;
}

function normalizeProductTypeIOS(value?: Nullable<string>): ProductTypeIOS {
  switch ((value ?? '').toLowerCase()) {
    case 'consumable':
      return 'consumable';
    case 'nonconsumable':
    case 'non_consumable':
    case 'non-consumable':
      return 'non-consumable';
    case 'autorenewablesubscription':
    case 'auto_renewable_subscription':
    case 'auto-renewable-subscription':
    case 'autorenewable':
      return 'auto-renewable-subscription';
    case 'nonrenewingsubscription':
    case 'non_renewing_subscription':
    case 'non-renewing-subscription':
      return 'non-renewing-subscription';
    case 'subscriptionbundle':
    case 'subscription_bundle':
    case 'subscription-bundle':
      return 'subscription-bundle';
    case 'subscriptionsuite':
    case 'subscription_suite':
    case 'subscription-suite':
      return 'subscription-suite';
    default:
      if (value) {
        RnIapConsole.warn(
          `[react-native-iap] Unknown iOS product type "${value}", defaulting to NonConsumable.`,
        );
      }
      return 'non-consumable';
  }
}

function normalizePaymentMode(value?: Nullable<string>): PaymentModeIOS {
  switch ((value ?? '').toUpperCase()) {
    case 'FREE_TRIAL':
    case 'FREETRIAL':
    case 'FREE-TRIAL':
      return PAYMENT_MODE_FREE_TRIAL;
    case 'PAY_AS_YOU_GO':
    case 'PAYASYOUGO':
    case 'PAY-AS-YOU-GO':
      return PAYMENT_MODE_PAY_AS_YOU_GO;
    case 'PAY_UP_FRONT':
    case 'PAYUPFRONT':
    case 'PAY-UP-FRONT':
      return PAYMENT_MODE_PAY_UP_FRONT;
    default:
      return PAYMENT_MODE_EMPTY;
  }
}

function normalizeSubscriptionPeriod(
  value?: Nullable<string>,
): SubscriptionPeriodIOS | null {
  switch ((value ?? '').toUpperCase()) {
    case 'DAY':
      return SUBSCRIPTION_PERIOD_DAY;
    case 'WEEK':
      return SUBSCRIPTION_PERIOD_WEEK;
    case 'MONTH':
      return SUBSCRIPTION_PERIOD_MONTH;
    case 'YEAR':
      return SUBSCRIPTION_PERIOD_YEAR;
    default:
      return SUBSCRIPTION_PERIOD_EMPTY;
  }
}

function normalizePurchaseState(state: unknown): PurchaseState {
  if (typeof state === 'string') {
    switch (state.toLowerCase()) {
      case PURCHASE_STATE_PURCHASED:
      case 'restored': // Restored purchases are treated as purchased
        return PURCHASE_STATE_PURCHASED;
      case PURCHASE_STATE_PENDING:
      case 'deferred': // Deferred is treated as pending
        return PURCHASE_STATE_PENDING;
      default:
        return PURCHASE_STATE_UNKNOWN;
    }
  }

  if (typeof state === 'number') {
    switch (state) {
      case 1:
        return PURCHASE_STATE_PURCHASED;
      case 2:
        return PURCHASE_STATE_PENDING;
      default:
        return PURCHASE_STATE_UNKNOWN;
    }
  }

  return PURCHASE_STATE_UNKNOWN;
}

function toNullableString(value: unknown): string | null {
  if (value == null) return null;
  return String(value);
}

function toNullableNumber(value: unknown): number | null {
  if (value == null) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toNullableBoolean(value: unknown): boolean | null {
  if (value == null) return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return value.toLowerCase() === 'true';
  return null;
}

function convertNitroRenewalInfoToRenewalInfoIOS(
  renewalInfo: NitroRenewalInfoIOS,
): RenewalInfoIOS {
  return {
    autoRenewPreference: toNullableString(renewalInfo.autoRenewPreference),
    bundleOriginalTransactionId: toNullableString(
      renewalInfo.bundleOriginalTransactionId,
    ),
    bundleProductId: toNullableString(renewalInfo.bundleProductId),
    bundleSubscriptionGroupId: toNullableString(
      renewalInfo.bundleSubscriptionGroupId,
    ),
    commitmentInfo: renewalInfo.commitmentInfo ?? null,
    expirationReason: toNullableString(renewalInfo.expirationReason),
    gracePeriodExpirationDate: toNullableNumber(
      renewalInfo.gracePeriodExpirationDate,
    ),
    isInBillingRetry: toNullableBoolean(renewalInfo.isInBillingRetry),
    jsonRepresentation: toNullableString(renewalInfo.jsonRepresentation),
    pendingUpgradeProductId: toNullableString(
      renewalInfo.pendingUpgradeProductId,
    ),
    priceIncreaseStatus: toNullableString(renewalInfo.priceIncreaseStatus),
    renewalBillingPlanType: renewalInfo.renewalBillingPlanType ?? null,
    renewalDate: toNullableNumber(renewalInfo.renewalDate),
    renewalOfferId: toNullableString(renewalInfo.renewalOfferId),
    renewalOfferType: toNullableString(renewalInfo.renewalOfferType),
    willAutoRenew: renewalInfo.willAutoRenew ?? false,
    willUnbundle: toNullableBoolean(renewalInfo.willUnbundle),
  };
}

/**
 * Convert NitroProduct (from native) to generated Product type
 */
export function convertNitroProductToProduct(
  nitroProduct: NitroProduct,
): Product {
  const platform = normalizePlatform(nitroProduct.platform);
  const type = normalizeProductType(nitroProduct.type);

  const base: any = {
    id: nitroProduct.id,
    title: nitroProduct.title,
    description: nitroProduct.description,
    type,
    displayName: nitroProduct.displayName ?? null,
    displayPrice: nitroProduct.displayPrice ?? '',
    currency: nitroProduct.currency ?? '',
    price: toNullableNumber(nitroProduct.price),
    debugDescription: nitroProduct.debugDescription ?? null,
    platform,
  };

  if (platform === PLATFORM_IOS) {
    const iosProduct: any = {
      ...base,
      displayNameIOS: nitroProduct.displayName ?? nitroProduct.title,
      isFamilyShareableIOS: Boolean(nitroProduct.isFamilyShareableIOS ?? false),
      jsonRepresentationIOS:
        nitroProduct.jsonRepresentationIOS ?? DEFAULT_JSON_REPR,
      typeIOS: normalizeProductTypeIOS(nitroProduct.typeIOS),
    };

    iosProduct.introductoryPriceAsAmountIOS = toNullableString(
      nitroProduct.introductoryPriceAsAmountIOS,
    );
    iosProduct.introductoryPriceIOS = toNullableString(
      nitroProduct.introductoryPriceIOS,
    );
    iosProduct.introductoryPriceNumberOfPeriodsIOS = toNullableString(
      nitroProduct.introductoryPriceNumberOfPeriodsIOS,
    );
    iosProduct.introductoryPricePaymentModeIOS = normalizePaymentMode(
      nitroProduct.introductoryPricePaymentModeIOS,
    );
    iosProduct.introductoryPriceSubscriptionPeriodIOS =
      normalizeSubscriptionPeriod(
        nitroProduct.introductoryPriceSubscriptionPeriodIOS,
      );
    iosProduct.subscriptionGroupIdIOS = toNullableString(
      nitroProduct.subscriptionGroupIdIOS,
    );
    iosProduct.subscriptionPeriodNumberIOS = toNullableString(
      nitroProduct.subscriptionPeriodNumberIOS,
    );
    iosProduct.subscriptionPeriodUnitIOS = normalizeSubscriptionPeriod(
      nitroProduct.subscriptionPeriodUnitIOS,
    );

    if (nitroProduct.pricingTermsIOS) {
      try {
        const parsed = JSON.parse(nitroProduct.pricingTermsIOS);
        iosProduct.pricingTermsIOS = Array.isArray(parsed) ? parsed : null;
      } catch {
        iosProduct.pricingTermsIOS = null;
      }
    } else {
      iosProduct.pricingTermsIOS = null;
    }

    if (nitroProduct.bundledSubscriptionsIOS) {
      try {
        const parsed = JSON.parse(nitroProduct.bundledSubscriptionsIOS);
        iosProduct.bundledSubscriptionsIOS = Array.isArray(parsed)
          ? parsed
          : null;
      } catch {
        iosProduct.bundledSubscriptionsIOS = null;
      }
    } else {
      iosProduct.bundledSubscriptionsIOS = null;
    }

    // Parse standardized subscriptionOffers (cross-platform, OpenIAP 1.3.10+)
    if (nitroProduct.subscriptionOffers) {
      try {
        iosProduct.subscriptionOffers = JSON.parse(
          nitroProduct.subscriptionOffers,
        );
      } catch {
        iosProduct.subscriptionOffers = null;
      }
    } else {
      iosProduct.subscriptionOffers = null;
    }

    return iosProduct as Product;
  }

  const androidProduct: any = {
    ...base,
    nameAndroid: nitroProduct.nameAndroid ?? nitroProduct.title,
    // Product status (Billing Library 8.0+, OpenIAP 1.3.14+)
    productStatusAndroid: nitroProduct.productStatusAndroid ?? null,
  };

  // Parse standardized subscriptionOffers (cross-platform, OpenIAP 1.3.10+)
  if (nitroProduct.subscriptionOffers) {
    try {
      androidProduct.subscriptionOffers = JSON.parse(
        nitroProduct.subscriptionOffers,
      );
    } catch {
      androidProduct.subscriptionOffers = null;
    }
  } else {
    androidProduct.subscriptionOffers = null;
  }

  if (type === PRODUCT_TYPE_SUBS) {
    // Ensure subscriptionOffers is always an array for subscriptions (non-nullable in ProductSubscriptionAndroid)
    if (!Array.isArray(androidProduct.subscriptionOffers)) {
      androidProduct.subscriptionOffers = [];
    }
  } else if (nitroProduct.discountOffers) {
    try {
      androidProduct.discountOffers = JSON.parse(nitroProduct.discountOffers);
    } catch {
      androidProduct.discountOffers = null;
    }
  } else {
    androidProduct.discountOffers = null;
  }

  return androidProduct as Product;
}

/**
 * Convert Product to ProductSubscription (type-safe casting helper)
 */
export function convertProductToProductSubscription(
  product: Product,
): ProductSubscription;
// The public overload keeps the shipped cast contract; an in-app input is copied through with a warning.
export function convertProductToProductSubscription(
  product: ProductOrSubscription,
): ProductOrSubscription {
  if (product.type !== PRODUCT_TYPE_SUBS) {
    RnIapConsole.warn(
      'Converting non-subscription product to ProductSubscription:',
      product.id,
    );
  }

  return {...product};
}

/**
 * Convert NitroPurchase (from native) to generated Purchase type
 */
export function convertNitroPurchaseToPurchase(
  nitroPurchase: NitroPurchase,
  platform = nitroPurchase.platform,
): Purchase {
  let purchaseState = normalizePurchaseState(
    nitroPurchase.purchaseState ?? nitroPurchase.purchaseStateAndroid,
  );

  // Fallback for unknown purchase state
  if (
    purchaseState === PURCHASE_STATE_UNKNOWN &&
    nitroPurchase.purchaseStateAndroid != null
  ) {
    purchaseState = normalizePurchaseState(nitroPurchase.purchaseStateAndroid);
  }

  const store = normalizeStore(nitroPurchase.store);

  if (
    store === STORE_APPLE ||
    (store === STORE_UNKNOWN && platform === 'ios')
  ) {
    const transactionId = toNullableString(nitroPurchase.transactionId);
    if (transactionId == null) {
      throw new Error('Apple purchase is missing transactionId');
    }

    const iosPurchase: PurchaseIOS = {
      id: nitroPurchase.id,
      productId: nitroPurchase.productId,
      transactionDate: nitroPurchase.transactionDate ?? Date.now(),
      purchaseToken: nitroPurchase.purchaseToken ?? null,
      store,
      storeId: resolveStoreId(nitroPurchase.storeId, store),
      quantity: nitroPurchase.quantity ?? 1,
      purchaseState,
      isAutoRenewing: Boolean(nitroPurchase.isAutoRenewing),
      currentPlanId: toNullableString(nitroPurchase.currentPlanId),
      ids: nitroPurchase.ids ?? null,
      transactionId,
      advancedCommerceInfoIOS: nitroPurchase.advancedCommerceInfoIOS ?? null,
      billingPlanTypeIOS: nitroPurchase.billingPlanTypeIOS ?? null,
      bundleOriginalTransactionIdIOS: toNullableString(
        nitroPurchase.bundleOriginalTransactionIdIOS,
      ),
      bundleProductIdIOS: toNullableString(nitroPurchase.bundleProductIdIOS),
      bundleSubscriptionGroupIdIOS: toNullableString(
        nitroPurchase.bundleSubscriptionGroupIdIOS,
      ),
      bundleTransactionIdIOS: toNullableString(
        nitroPurchase.bundleTransactionIdIOS,
      ),
      commitmentInfoIOS: nitroPurchase.commitmentInfoIOS ?? null,
      quantityIOS: toNullableNumber(nitroPurchase.quantityIOS),
      originalTransactionDateIOS: toNullableNumber(
        nitroPurchase.originalTransactionDateIOS,
      ),
      originalTransactionIdentifierIOS: toNullableString(
        nitroPurchase.originalTransactionIdentifierIOS,
      ),
      previousOriginalTransactionIdIOS: toNullableString(
        nitroPurchase.previousOriginalTransactionIdIOS,
      ),
      appAccountToken: toNullableString(nitroPurchase.appAccountToken),
      appBundleIdIOS: toNullableString(nitroPurchase.appBundleIdIOS),
      countryCodeIOS: toNullableString(nitroPurchase.countryCodeIOS),
      currencyCodeIOS: toNullableString(nitroPurchase.currencyCodeIOS),
      currencySymbolIOS: toNullableString(nitroPurchase.currencySymbolIOS),
      environmentIOS: toNullableString(nitroPurchase.environmentIOS),
      expirationDateIOS: toNullableNumber(nitroPurchase.expirationDateIOS),
      isUpgradedIOS: toNullableBoolean(nitroPurchase.isUpgradedIOS),
      offerIOS: nitroPurchase.offerIOS
        ? (() => {
            try {
              return JSON.parse(nitroPurchase.offerIOS!);
            } catch {
              return null;
            }
          })()
        : null,
      ownershipTypeIOS: toNullableString(nitroPurchase.ownershipTypeIOS),
      reasonIOS: toNullableString(nitroPurchase.reasonIOS),
      reasonStringRepresentationIOS: toNullableString(
        nitroPurchase.reasonStringRepresentationIOS,
      ),
      revocationDateIOS: toNullableNumber(nitroPurchase.revocationDateIOS),
      revocationReasonIOS: toNullableString(nitroPurchase.revocationReasonIOS),
      revocationTypeIOS: toNullableString(nitroPurchase.revocationTypeIOS),
      storefrontCountryCodeIOS: toNullableString(
        nitroPurchase.storefrontCountryCodeIOS,
      ),
      subscriptionGroupIdIOS: toNullableString(
        nitroPurchase.subscriptionGroupIdIOS,
      ),
      transactionReasonIOS: toNullableString(
        nitroPurchase.transactionReasonIOS,
      ),
      webOrderLineItemIdIOS: toNullableString(
        nitroPurchase.webOrderLineItemIdIOS,
      ),
      renewalInfoIOS: nitroPurchase.renewalInfoIOS
        ? convertNitroRenewalInfoToRenewalInfoIOS(nitroPurchase.renewalInfoIOS)
        : null,
    };
    return iosPurchase;
  }

  const explicitAndroidTransactionId = toNullableString(
    nitroPurchase.transactionId,
  );
  const legacyAndroidId = toNullableString(nitroPurchase.id);
  const androidPurchaseToken = toNullableString(
    nitroPurchase.purchaseToken ?? nitroPurchase.purchaseTokenAndroid,
  );
  const androidTransactionId =
    explicitAndroidTransactionId ??
    (legacyAndroidId != null &&
    (store !== STORE_GOOGLE || legacyAndroidId !== androidPurchaseToken)
      ? legacyAndroidId
      : null);

  // Amazon identity metadata must never leak onto other stores' purchases.
  const amazonUserId =
    nitroPurchase.userIdAmazon != null && store === STORE_AMAZON
      ? toNullableString(nitroPurchase.userIdAmazon)
      : null;
  const amazonUserMarketplace =
    nitroPurchase.userMarketplaceAmazon != null && store === STORE_AMAZON
      ? toNullableString(nitroPurchase.userMarketplaceAmazon)
      : null;

  const androidPurchase: PurchaseAndroid = {
    id: nitroPurchase.id,
    productId: nitroPurchase.productId,
    transactionDate: nitroPurchase.transactionDate ?? Date.now(),
    purchaseToken:
      nitroPurchase.purchaseToken ?? nitroPurchase.purchaseTokenAndroid ?? null,
    store,
    storeId: resolveStoreId(nitroPurchase.storeId, store),
    quantity: nitroPurchase.quantity ?? 1,
    purchaseState,
    isAutoRenewing: Boolean(nitroPurchase.isAutoRenewing),
    currentPlanId: toNullableString(nitroPurchase.currentPlanId),
    ids: nitroPurchase.ids ?? null,
    // Android id falls back to purchaseToken when Play has no orderId, so do
    // not synthesize a transactionId from it.
    transactionId: androidTransactionId,
    autoRenewingAndroid: toNullableBoolean(
      nitroPurchase.autoRenewingAndroid === undefined
        ? nitroPurchase.isAutoRenewing
        : nitroPurchase.autoRenewingAndroid,
    ),
    dataAndroid: toNullableString(nitroPurchase.dataAndroid),
    signatureAndroid: toNullableString(nitroPurchase.signatureAndroid),
    isAcknowledgedAndroid: toNullableBoolean(
      nitroPurchase.isAcknowledgedAndroid,
    ),
    packageNameAndroid: toNullableString(nitroPurchase.packageNameAndroid),
    obfuscatedAccountIdAndroid: toNullableString(
      nitroPurchase.obfuscatedAccountIdAndroid,
    ),
    obfuscatedProfileIdAndroid: toNullableString(
      nitroPurchase.obfuscatedProfileIdAndroid,
    ),
    developerPayloadAndroid: toNullableString(
      nitroPurchase.developerPayloadAndroid,
    ),
    isSuspendedAndroid: toNullableBoolean(nitroPurchase.isSuspendedAndroid),
    pendingPurchaseUpdateAndroid:
      nitroPurchase.pendingPurchaseUpdateAndroid ?? null,
    userIdAmazon: amazonUserId,
    userMarketplaceAmazon: amazonUserMarketplace,
  };

  return androidPurchase;
}

/**
 * Convert Nitro subscription status (iOS) to generated type
 */
export function convertNitroSubscriptionStatusToSubscriptionStatusIOS(
  nitro: NitroSubscriptionStatus,
): SubscriptionStatusIOS {
  return {
    state: nitro.state,
    renewalInfo: nitro.renewalInfo
      ? convertNitroRenewalInfoToRenewalInfoIOS(nitro.renewalInfo)
      : undefined,
  };
}

/**
 * Validate that a NitroProduct has the expected shape
 */
export function validateNitroProduct(nitroProduct: NitroProduct): boolean {
  if (!nitroProduct || typeof nitroProduct !== 'object') {
    return false;
  }

  const required = ['id', 'title', 'description', 'type', 'platform'];
  for (const field of required) {
    if (
      !(field in nitroProduct) ||
      nitroProduct[field as keyof NitroProduct] == null
    ) {
      RnIapConsole.error(
        `NitroProduct missing required field: ${field}`,
        nitroProduct,
      );
      return false;
    }
  }

  return true;
}

/**
 * Validate that a NitroPurchase has the expected shape
 */
export function validateNitroPurchase(nitroPurchase: NitroPurchase): boolean {
  if (!nitroPurchase || typeof nitroPurchase !== 'object') {
    return false;
  }

  const invalidField = (field: string): false => {
    RnIapConsole.error(`NitroPurchase has invalid required field: ${field}`);
    return false;
  };
  if (typeof nitroPurchase.id !== 'string' || !nitroPurchase.id) {
    return invalidField('id');
  }
  if (typeof nitroPurchase.productId !== 'string' || !nitroPurchase.productId) {
    return invalidField('productId');
  }
  if (
    typeof nitroPurchase.transactionDate !== 'number' ||
    !Number.isFinite(nitroPurchase.transactionDate)
  ) {
    return invalidField('transactionDate');
  }
  if (typeof nitroPurchase.store !== 'string' || !nitroPurchase.store) {
    return invalidField('store');
  }
  if (
    typeof nitroPurchase.purchaseState !== 'string' ||
    !nitroPurchase.purchaseState
  ) {
    return invalidField('purchaseState');
  }
  if (
    typeof nitroPurchase.quantity !== 'number' ||
    !Number.isInteger(nitroPurchase.quantity)
  ) {
    return invalidField('quantity');
  }
  if (typeof nitroPurchase.isAutoRenewing !== 'boolean') {
    return invalidField('isAutoRenewing');
  }
  if (
    nitroPurchase.store === 'apple' &&
    (typeof nitroPurchase.transactionId !== 'string' ||
      !nitroPurchase.transactionId)
  ) {
    return invalidField('transactionId');
  }
  const candidate = nitroPurchase as unknown as Record<string, unknown>;
  if (
    candidate.ids != null &&
    (!Array.isArray(candidate.ids) ||
      candidate.ids.some((id) => typeof id !== 'string'))
  ) {
    return invalidField('ids');
  }
  for (const field of [
    'pendingPurchaseUpdateAndroid',
    'renewalInfoIOS',
    'commitmentInfoIOS',
    'advancedCommerceInfoIOS',
  ]) {
    const nested = candidate[field];
    if (
      nested != null &&
      (typeof nested !== 'object' || Array.isArray(nested))
    ) {
      return invalidField(field);
    }
  }
  if (candidate.offerIOS != null) {
    if (typeof candidate.offerIOS !== 'string') {
      return invalidField('offerIOS');
    }
    try {
      const offer = JSON.parse(candidate.offerIOS);
      if (offer == null || typeof offer !== 'object' || Array.isArray(offer)) {
        return invalidField('offerIOS');
      }
    } catch {
      return invalidField('offerIOS');
    }
  }

  return true;
}

/**
 * Development helper to check that type conversions stay valid
 */
export function checkTypeSynchronization(): {
  isSync: boolean;
  issues: string[];
} {
  const issues: string[] = [];

  try {
    const testNitroProduct: NitroProduct = {
      id: 'test',
      title: 'Test',
      description: 'Test product',
      type: 'in-app',
      platform: PLATFORM_IOS,
      displayPrice: '$1.00',
      currency: 'USD',
      price: 1,
      introductoryPricePaymentModeIOS: PAYMENT_MODE_EMPTY,
    };

    const converted = convertNitroProductToProduct(testNitroProduct);
    if (!converted.id || !converted.title) {
      issues.push('Type conversion failed');
    }
  } catch (error) {
    issues.push(`Type conversion error: ${String(error)}`);
  }

  return {
    isSync: issues.length === 0,
    issues,
  };
}
