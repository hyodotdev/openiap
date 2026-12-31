import {Platform} from 'react-native';
import {isProductAndroid} from './android';
import {isProductIOS} from './ios';
import {forgetSeenTransactions} from './listeners';
import {callStore, json, storePlatform} from './native';
import {currentPlatform} from './store';
import {
  ErrorCode,
  resolveStoreId,
  type DeepLinkOptions,
  type MutationField,
  type Product,
  type ProductRequest,
  type ProductSubscription,
  type Purchase,
  type PurchaseOptions,
  type QueryField,
  type VerifyPurchaseWithProviderResult,
} from './types';
import {
  decodeAndroidPurchases,
  decodeApplePurchases,
} from './utils/availablePurchases';
import {createPurchaseError} from './utils/errorMapping';
import {showFirstPurchaseNotice} from './utils/firstPurchaseNotice';
import {markRequested} from './utils/purchaseFlowBinding';
import {assertAndroidOptionsMatchType} from './utils/purchaseRequest';

/**
 * Connect to the store. Call it before any other operation; `useIAP` does it
 * for you.
 *
 * @param config Android billing options, such as `enableBillingProgramAndroid`.
 *
 * @see {@link https://openiap.dev/docs/apis/init-connection}
 */
export const initConnection: MutationField<'initConnection'> = (config) =>
  callStore((iap) => iap.initConnection(json(config)));

/**
 * Close the store connection.
 *
 * @see {@link https://openiap.dev/docs/apis/end-connection}
 */
export const endConnection: MutationField<'endConnection'> = async () => {
  const ended = await callStore<boolean>((iap) => iap.endConnection());
  if (ended) forgetSeenTransactions();
  return ended;
};

/**
 * Load products or subscriptions by SKU. SKUs the store does not know are left
 * out of the result.
 *
 * @param request `skus` and an optional `type`: `'in-app'` (default), `'subs'`
 *   or `'all'`.
 *
 * @example
 * ```ts
 * const products = await fetchProducts({
 *   skus: ['com.app.coins_100', 'com.app.premium'],
 *   type: 'in-app',
 * });
 * ```
 *
 * @see {@link https://openiap.dev/docs/apis/fetch-products}
 */
export const fetchProducts: QueryField<'fetchProducts'> = async (request) => {
  const {skus} = request;
  const type = request.type ?? 'in-app';
  if (!Array.isArray(skus) || skus.length === 0) {
    throw createPurchaseError({
      code: ErrorCode.EmptySkuList,
      message: 'No SKUs provided',
    });
  }

  const items = await callStore<(Product | ProductSubscription)[]>(
    (iap) => iap.fetchProducts(json({skus, type} satisfies ProductRequest)),
    {productIds: skus, productType: type},
  );
  const isOwn = storePlatform() === 'ios' ? isProductIOS : isProductAndroid;
  // The result type names one list per product type; `type` picked which.
  return items.filter(
    (item) => isOwn(item) && skus.includes(item.id),
  ) as Product[];
};

/**
 * Purchases the user owns now, and ones that are not finished yet.
 *
 * @see {@link https://openiap.dev/docs/apis/get-available-purchases}
 */
export const getAvailablePurchases: QueryField<
  'getAvailablePurchases'
> = async (options) => {
  const purchases = await callStore((iap) =>
    iap.getAvailablePurchases(
      json({
        alsoPublishToEventListenerIOS:
          options?.alsoPublishToEventListenerIOS ?? false,
        onlyIncludeActiveItemsIOS: options?.onlyIncludeActiveItemsIOS ?? true,
        includeSuspendedAndroid: options?.includeSuspendedAndroid ?? false,
      } satisfies PurchaseOptions),
    ),
  );
  return storePlatform() === 'ios'
    ? decodeApplePurchases(purchases)
    : decodeAndroidPurchases(purchases);
};

/**
 * The user's active subscriptions.
 *
 * @param subscriptionIds Limits the result to these product ids.
 *
 * @see {@link https://openiap.dev/docs/apis/get-active-subscriptions}
 */
export const getActiveSubscriptions: QueryField<'getActiveSubscriptions'> = (
  subscriptionIds,
) => callStore((iap) => iap.getActiveSubscriptions(subscriptionIds));

/**
 * Whether the user has an active subscription.
 *
 * @param subscriptionIds Checks only these product ids.
 *
 * @see {@link https://openiap.dev/docs/apis/has-active-subscriptions}
 */
export const hasActiveSubscriptions: QueryField<'hasActiveSubscriptions'> = (
  subscriptionIds,
) => callStore((iap) => iap.hasActiveSubscriptions(subscriptionIds));

/**
 * The country code of the user's store.
 *
 * @see {@link https://openiap.dev/docs/apis/get-storefront}
 */
export const getStorefront: QueryField<'getStorefront'> = async () => {
  const platform = currentPlatform();
  if (!platform) {
    throw createPurchaseError({
      code: ErrorCode.FeatureNotSupported,
      message: `Storefront lookup is not supported on ${Platform.OS}.`,
    });
  }
  const storefront = await callStore<string>((iap) => iap.getStorefront());
  if (!storefront.trim()) {
    throw createPurchaseError({
      code: ErrorCode.ServiceError,
      message: 'Storefront lookup returned no country code.',
      platform,
    });
  }
  return storefront;
};

const requestHelp = (field: string, store: string): string =>
  `Invalid request for ${store}. ${field}\n\n` +
  'Expected format:\n' +
  '  requestPurchase({\n' +
  '    request: {\n' +
  '      apple: { sku: "product_id" },\n' +
  '      google: { skus: ["product_id"] }\n' +
  '    },\n' +
  '    type: "in-app"\n' +
  '  })\n\n' +
  'See: https://openiap.dev/docs/apis/request-purchase';

/**
 * Start a purchase. The result arrives through `purchaseUpdatedListener` and
 * `purchaseErrorListener`, or the callbacks of `useIAP`; do not rely on the
 * return value.
 *
 * @param args `type` is `'in-app'` or `'subs'`; `request` holds `apple.sku` and
 *   `google.skus`. `google.subscriptionOffers` names the subscription offer to
 *   sell; without it, the store sells the first.
 *
 * @example
 * ```ts
 * await requestPurchase({
 *   request: {
 *     apple: {sku: 'com.app.premium'},
 *     google: {skus: ['com.app.premium']},
 *   },
 *   type: 'in-app',
 * });
 * ```
 *
 * @see {@link https://openiap.dev/docs/apis/request-purchase}
 */
export const requestPurchase: MutationField<'requestPurchase'> = async ({
  request,
  type,
}) => {
  const platform = storePlatform();
  const productType = type ?? 'in-app';
  // The type rules it out; JavaScript callers can still send it.
  if ((productType as string) === 'all') {
    throw createPurchaseError({
      code: ErrorCode.DeveloperError,
      message: 'Product type all is only supported for product queries.',
    });
  }

  const {apple, google} = request;
  let productIds: string[];
  let own: object;
  if (platform === 'ios') {
    if (!apple?.sku) {
      throw createPurchaseError({
        code: ErrorCode.EmptySkuList,
        message: requestHelp(
          'The `sku` property is required and must be a string.',
          'Apple',
        ),
      });
    }
    productIds = [apple.sku];
    own = {apple};
  } else {
    // JavaScript callers can pass anything.
    const skus: unknown = google?.skus;
    if (
      !google ||
      !Array.isArray(skus) ||
      skus.length === 0 ||
      skus.some((sku) => typeof sku !== 'string' || !sku.trim())
    ) {
      throw createPurchaseError({
        code: ErrorCode.EmptySkuList,
        message: requestHelp(
          'The `skus` property is required and must contain only non-empty strings.',
          'Google',
        ),
      });
    }
    assertAndroidOptionsMatchType(google, productType);
    productIds = google.skus;
    own = {google};
  }

  const unmark = markRequested(productIds);
  try {
    const bought = await callStore<Purchase | Purchase[] | null>(
      (iap) =>
        iap.requestPurchase(
          json(
            productType === 'subs'
              ? {type: productType, requestSubscription: own}
              : {type: productType, requestPurchase: own},
          ),
        ),
      {productId: productIds[0], productIds, productType},
    );
    return bought ?? (productType === 'subs' ? [] : null);
  } catch (error) {
    unmark();
    throw error;
  }
};

/**
 * Finish a purchase after you verified it. An Android purchase that is not
 * finished within 3 days is refunded; an iOS one comes back on every launch.
 *
 * @param args.isConsumable `true` for products the user can buy again.
 *
 * @see {@link https://openiap.dev/docs/apis/finish-transaction}
 */
export const finishTransaction: MutationField<'finishTransaction'> = async ({
  purchase,
  isConsumable,
}) => {
  const consumable = isConsumable ?? false;
  const {productId, purchaseToken} = purchase;

  // Google, Amazon and Horizon finish by token; other stores need the purchase.
  if (storePlatform() === 'android' && purchase.store !== 'unknown') {
    if (!purchaseToken) {
      throw createPurchaseError({
        code: ErrorCode.DeveloperError,
        message: 'Purchase token is required to finish transaction',
        productId,
        platform: 'android',
      });
    }
    await callStore(
      (iap) =>
        consumable
          ? iap.consumePurchaseAndroid(purchaseToken)
          : iap.acknowledgePurchaseAndroid(purchaseToken),
      {productId},
    );
  } else {
    await callStore(
      (iap) => iap.finishTransaction(json(purchase), consumable),
      {productId},
    );
  }

  showFirstPurchaseNotice(purchase);
};

/**
 * Ask the store to restore the user's purchases, then read them with
 * `getAvailablePurchases`. iOS can ask the user to sign in.
 *
 * @see {@link https://openiap.dev/docs/apis/restore-purchases}
 */
export const restorePurchases: MutationField<'restorePurchases'> = async () => {
  await callStore((iap) => iap.restorePurchases());
  // A restore that cannot be read back is a failure.
  await getAvailablePurchases();
};

/**
 * Open the store's page for managing subscriptions.
 *
 * @param options Android needs `skuAndroid` and `packageNameAndroid`; iOS
 *   ignores them.
 *
 * @see {@link https://openiap.dev/docs/apis/deep-link-to-subscriptions}
 */
export const deepLinkToSubscriptions: MutationField<
  'deepLinkToSubscriptions'
> = (options) =>
  callStore((iap) =>
    iap.deepLinkToSubscriptions(
      json({
        skuAndroid: options?.skuAndroid,
        packageNameAndroid: options?.packageNameAndroid,
      } satisfies DeepLinkOptions),
    ),
  );

/**
 * Open the store's screen for offer codes. It returns a purchase only when the
 * store reports it at once, so read `getAvailablePurchases` when the app
 * becomes active again.
 *
 * @see {@link https://openiap.dev/docs/apis/open-redeem-offer-code}
 */
export const openRedeemOfferCode: MutationField<'openRedeemOfferCode'> = () =>
  callStore((iap) => iap.openRedeemOfferCode());

/**
 * Whether `openExternalPurchaseLink` can open a link on this device and store.
 *
 * @see {@link https://openiap.dev/docs/apis/is-external-purchase-link-available}
 */
export const isExternalPurchaseLinkAvailable: QueryField<
  'isExternalPurchaseLinkAvailable'
> = () => callStore((iap) => iap.isExternalPurchaseLinkAvailable());

/**
 * Show the store's notice, open the link when the user continues, and return
 * the token your server reports.
 *
 * @see {@link https://openiap.dev/docs/apis/open-external-purchase-link}
 */
export const openExternalPurchaseLink: MutationField<
  'openExternalPurchaseLink'
> = (request) =>
  callStore((iap) => iap.openExternalPurchaseLink(json(request)));

/**
 * Verify a purchase with the store.
 *
 * @see {@link https://openiap.dev/docs/features/validation#verify-purchase}
 */
export const verifyPurchase: MutationField<'verifyPurchase'> = (options) =>
  callStore((iap) => iap.verifyPurchase(json(options)));

/**
 * Verify a purchase with a provider such as IAPKit.
 *
 * @see {@link https://openiap.dev/docs/features/validation#verify-purchase-with-provider}
 */
export const verifyPurchaseWithProvider: MutationField<
  'verifyPurchaseWithProvider'
> = async (options) => {
  // The native module would verify the request without these payloads.
  if (
    options.iapkit?.stripe ||
    options.iapkit?.paddle ||
    options.iapkit?.microsoft
  ) {
    throw createPurchaseError({
      code: ErrorCode.FeatureNotSupported,
      message:
        'This SDK cannot verify Stripe, Paddle or Microsoft Store purchases',
    });
  }
  const result = await callStore<VerifyPurchaseWithProviderResult>((iap) =>
    iap.verifyPurchaseWithProvider(json(options)),
  );
  if (!result.iapkit) return result;

  const {clientPayload, productId, ...iapkit} = result.iapkit;
  return {
    ...result,
    iapkit: {
      ...iapkit,
      storeId: resolveStoreId(iapkit.storeId, iapkit.store),
      ...(clientPayload == null ? {} : {clientPayload}),
      ...(productId == null ? {} : {productId}),
    },
  };
};

/**
 * Check that the user got this app from its store. Send an Android integrity
 * token to your server.
 *
 * @see {@link https://openiap.dev/docs/apis/verify-app-ownership}
 */
export const verifyAppOwnership: QueryField<'verifyAppOwnership'> = async (
  options,
) => {
  if (!currentPlatform()) {
    return {status: 'unknown', reason: 'unsupported', storeId: 'unknown'};
  }
  return callStore((iap) => iap.verifyAppOwnership(json(options ?? {})));
};
