import {callStoreOn, json} from './native';
import type {IapModule} from '../src';
import type {MutationField, PurchaseIOS, QueryField} from './types';
import {decodeApplePurchases} from './utils/availablePurchases';
import type {PurchaseErrorProps} from './utils/errorMapping';

const callIOS = <T>(
  operation: string,
  call: (iap: IapModule) => Promise<unknown>,
  context?: PurchaseErrorProps,
): Promise<T> => callStoreOn<T>('ios', operation, call, context);

const required = (value: string, operation: string, name: string): string => {
  if (!value) throw new Error(`${operation} requires ${name}`);
  return value;
};

const purchases = async (list: Promise<unknown>): Promise<PurchaseIOS[]> =>
  decodeApplePurchases(await list);

/** Whether an item from the store is an iOS product. */
export function isProductIOS<T extends {platform?: string}>(
  item: unknown,
): item is T & {platform: 'ios'} {
  return (
    item != null &&
    typeof item === 'object' &&
    'platform' in item &&
    item.platform === 'ios'
  );
}

/**
 * Sync purchases with the App Store. It can ask the user to sign in.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/sync-ios}
 */
export const syncIOS: MutationField<'syncIOS'> = () =>
  callIOS('syncIOS', (iap) => iap.syncIOS());

/**
 * Whether this device allows purchases; false while Screen Time or MDM blocks
 * them. Needs no connection.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/can-make-payments-ios}
 */
export const canMakePaymentsIOS: QueryField<'canMakePaymentsIOS'> = () =>
  callIOS('canMakePaymentsIOS', (iap) => iap.canMakePaymentsIOS());

/**
 * Finish every pending transaction. For tests only.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/clear-transaction-ios}
 */
export const clearTransactionIOS: MutationField<'clearTransactionIOS'> = () =>
  callIOS('clearTransactionIOS', (iap) => iap.clearTransactionIOS());

/**
 * The promoted product the user tapped in the App Store, or null.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/get-promoted-product-ios}
 */
export const getPromotedProductIOS: QueryField<'getPromotedProductIOS'> = () =>
  callIOS('getPromotedProductIOS', (iap) => iap.getPromotedProductIOS());

/**
 * Transactions that are not finished yet.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/get-pending-transactions-ios}
 */
export const getPendingTransactionsIOS: QueryField<
  'getPendingTransactionsIOS'
> = () =>
  purchases(
    callIOS('getPendingTransactionsIOS', (iap) =>
      iap.getPendingTransactionsIOS(),
    ),
  );

/**
 * Every StoreKit transaction of the user, finished or not.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/get-all-transactions-ios}
 */
export const getAllTransactionsIOS: QueryField<'getAllTransactionsIOS'> = () =>
  purchases(
    callIOS('getAllTransactionsIOS', (iap) => iap.getAllTransactionsIOS()),
  );

/**
 * The transaction that entitles the user to a product now, or null.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/current-entitlement-ios}
 */
export const currentEntitlementIOS: QueryField<
  'currentEntitlementIOS'
> = async (sku) =>
  callIOS(
    'currentEntitlementIOS',
    (iap) =>
      iap.currentEntitlementIOS(
        required(sku, 'currentEntitlementIOS', 'a SKU'),
      ),
    {productId: sku},
  );

/**
 * The newest verified transaction of a product, or null.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/latest-transaction-ios}
 */
export const latestTransactionIOS: QueryField<'latestTransactionIOS'> = async (
  sku,
) =>
  callIOS(
    'latestTransactionIOS',
    (iap) =>
      iap.latestTransactionIOS(required(sku, 'latestTransactionIOS', 'a SKU')),
    {productId: sku},
  );

/**
 * StoreKit's status objects of a subscription.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/subscription-status-ios}
 */
export const subscriptionStatusIOS: QueryField<
  'subscriptionStatusIOS'
> = async (sku) =>
  callIOS('subscriptionStatusIOS', (iap) =>
    iap.subscriptionStatusIOS(required(sku, 'subscriptionStatusIOS', 'a SKU')),
  );

/**
 * Whether the user can still get the introductory offer of a subscription group.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/is-eligible-for-intro-offer-ios}
 */
export const isEligibleForIntroOfferIOS: QueryField<
  'isEligibleForIntroOfferIOS'
> = async (groupId) =>
  callIOS('isEligibleForIntroOfferIOS', (iap) =>
    iap.isEligibleForIntroOfferIOS(
      required(groupId, 'isEligibleForIntroOfferIOS', 'a groupId'),
    ),
  );

/**
 * Whether StoreKit verified the product's newest transaction on the device.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/is-transaction-verified-ios}
 */
export const isTransactionVerifiedIOS: QueryField<
  'isTransactionVerifiedIOS'
> = async (sku) =>
  callIOS('isTransactionVerifiedIOS', (iap) =>
    iap.isTransactionVerifiedIOS(
      required(sku, 'isTransactionVerifiedIOS', 'a SKU'),
    ),
  );

/**
 * The signed form (JWS) of a product's newest transaction, for your server.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/get-transaction-jws-ios}
 */
export const getTransactionJwsIOS: QueryField<'getTransactionJwsIOS'> = async (
  sku,
) =>
  callIOS('getTransactionJwsIOS', (iap) =>
    iap.getTransactionJwsIOS(required(sku, 'getTransactionJwsIOS', 'a SKU')),
  );

/**
 * The app's receipt as base64, for your server. Never verify it in the app.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/get-receipt-data-ios}
 */
export const getReceiptDataIOS: QueryField<'getReceiptDataIOS'> = () =>
  callIOS('getReceiptDataIOS', (iap) => iap.getReceiptDataIOS());

/**
 * Sync with the App Store, then read the receipt. Use it after a first
 * purchase, when `getReceiptDataIOS` can be empty. It can ask the user to sign
 * in.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/get-receipt-data-ios}
 */
export const requestReceiptRefreshIOS = (): Promise<string> =>
  callIOS('requestReceiptRefreshIOS', async (iap) => {
    await iap.syncIOS();
    return (await iap.getReceiptDataIOS()) ?? '';
  });

/**
 * The transaction that got the user the app, or null below iOS 16.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/get-app-transaction-ios}
 */
export const getAppTransactionIOS: QueryField<'getAppTransactionIOS'> = () =>
  callIOS('getAppTransactionIOS', (iap) => iap.getAppTransactionIOS());

/**
 * Show the refund request sheet of a product.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/begin-refund-request-ios}
 */
export const beginRefundRequestIOS: MutationField<
  'beginRefundRequestIOS'
> = async (sku) =>
  callIOS('beginRefundRequestIOS', (iap) =>
    iap.beginRefundRequestIOS(required(sku, 'beginRefundRequestIOS', 'a SKU')),
  );

/**
 * Show the subscription management sheet. Resolves the subscriptions that
 * changed when the user closes it.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/show-manage-subscriptions-ios}
 */
export const showManageSubscriptionsIOS: MutationField<
  'showManageSubscriptionsIOS'
> = () =>
  purchases(
    callIOS('showManageSubscriptionsIOS', (iap) =>
      iap.showManageSubscriptionsIOS(),
    ),
  );

/**
 * Open the App Store's subscription management sheet.
 * `deepLinkToSubscriptions` does the same on both platforms.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/deep-link-to-subscriptions}
 */
export const deepLinkToSubscriptionsIOS = (): Promise<void> =>
  callIOS('deepLinkToSubscriptionsIOS', (iap) =>
    iap.deepLinkToSubscriptions(json({})),
  );

/**
 * Whether the external purchase notice can show (iOS 17.4+).
 *
 * @deprecated Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 2.0.0.
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/can-present-external-purchase-notice-ios}
 */
export const canPresentExternalPurchaseNoticeIOS: QueryField<
  'canPresentExternalPurchaseNoticeIOS'
> = () =>
  callIOS('canPresentExternalPurchaseNoticeIOS', (iap) =>
    iap.canPresentExternalPurchaseNoticeIOS(),
  );

/**
 * Show the external purchase notice (iOS 17.4+).
 *
 * @deprecated Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 2.0.0.
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/present-external-purchase-notice-sheet-ios}
 */
export const presentExternalPurchaseNoticeSheetIOS: MutationField<
  'presentExternalPurchaseNoticeSheetIOS'
> = () =>
  callIOS('presentExternalPurchaseNoticeSheetIOS', (iap) =>
    iap.presentExternalPurchaseNoticeSheetIOS(),
  );

/**
 * Open an external purchase link.
 *
 * @deprecated Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 2.0.0.
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/present-external-purchase-link-ios}
 */
export const presentExternalPurchaseLinkIOS: MutationField<
  'presentExternalPurchaseLinkIOS'
> = async (url) =>
  callIOS('presentExternalPurchaseLinkIOS', (iap) =>
    iap.presentExternalPurchaseLinkIOS(
      required(url, 'presentExternalPurchaseLinkIOS', 'a URL'),
    ),
  );

/**
 * Whether the app may use custom external purchase links (iOS 18.1+).
 *
 * @deprecated Use isExternalPurchaseLinkAvailable instead. Scheduled for removal in client protocol 2.0.0.
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/is-eligible-for-external-purchase-custom-link-ios}
 */
export const isEligibleForExternalPurchaseCustomLinkIOS: QueryField<
  'isEligibleForExternalPurchaseCustomLinkIOS'
> = () =>
  callIOS('isEligibleForExternalPurchaseCustomLinkIOS', (iap) =>
    iap.isEligibleForExternalPurchaseCustomLinkIOS(),
  );

/**
 * The token to report external purchases to Apple from your server (iOS 18.1+).
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/get-external-purchase-custom-link-token-ios}
 */
export const getExternalPurchaseCustomLinkTokenIOS: QueryField<
  'getExternalPurchaseCustomLinkTokenIOS'
> = async (tokenType) =>
  callIOS('getExternalPurchaseCustomLinkTokenIOS', (iap) =>
    iap.getExternalPurchaseCustomLinkTokenIOS(
      required(
        tokenType,
        'getExternalPurchaseCustomLinkTokenIOS',
        'a tokenType',
      ),
    ),
  );

/**
 * Show the notice before a custom external purchase link (iOS 18.1+).
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/apis/ios/show-external-purchase-custom-link-notice-ios}
 */
export const showExternalPurchaseCustomLinkNoticeIOS: MutationField<
  'showExternalPurchaseCustomLinkNoticeIOS'
> = async (noticeType) =>
  callIOS('showExternalPurchaseCustomLinkNoticeIOS', (iap) =>
    iap.showExternalPurchaseCustomLinkNoticeIOS(
      required(
        noticeType,
        'showExternalPurchaseCustomLinkNoticeIOS',
        "a noticeType ('browser')",
      ),
    ),
  );
