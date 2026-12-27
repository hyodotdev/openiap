import {Platform} from 'react-native';
import {getPendingTransactionsIOS} from './ios';
import {purchaseErrorListener, purchaseUpdatedListener} from './listeners';
import {
  finishTransaction,
  getAvailablePurchases,
  verifyPurchaseWithProvider,
} from './operations';
import {
  createDeviceConfirmationIOS,
  createIapkitConfirmation,
  type IapkitConfirmationOptions,
} from './purchase-flow-confirmers';
import type {
  PurchaseFlow,
  PurchaseFlowOptions,
  PurchaseFlowPurchase,
} from './purchase-flow-core';
import type {Purchase} from './types';
import {
  createSdkPurchaseFlow,
  type PurchaseFlowSdk,
  type SdkPurchaseFlowOptions,
} from './utils/purchaseFlowBinding';

// The active-only iOS list leaves out consumables and expired subscriptions.
const getOwnedPurchases = () =>
  getAvailablePurchases({onlyIncludeActiveItemsIOS: false});

const purchaseFlowSdk: PurchaseFlowSdk = {
  finishTransaction,
  getAvailablePurchases: getOwnedPurchases,
  getPendingTransactionsIOS:
    Platform.OS === 'ios' ? getPendingTransactionsIOS : undefined,
  purchaseUpdatedListener: (listener) =>
    purchaseUpdatedListener(listener, {dedupeTransactionIOS: false}),
  purchaseErrorListener,
};

/**
 * Create a purchase flow: it confirms every purchase, finishes it, and recovers
 * purchases that an earlier run left unfinished. Pass it to `useIAP`.
 *
 * @see {@link https://openiap.dev/docs/features/validation#purchase-flow}
 */
export function createPurchaseFlow(
  options: SdkPurchaseFlowOptions,
): PurchaseFlow<Purchase>;
export function createPurchaseFlow<P extends PurchaseFlowPurchase>(
  options: PurchaseFlowOptions<P>,
): PurchaseFlow<P>;
export function createPurchaseFlow(
  options: SdkPurchaseFlowOptions,
): PurchaseFlow<Purchase> {
  return createSdkPurchaseFlow(purchaseFlowSdk, options);
}

/** Confirms purchases with IAPKit; pass it as `confirmWithBackend`. */
export const confirmWithIapkit = (
  options: IapkitConfirmationOptions<Purchase>,
): PurchaseFlowOptions<Purchase>['confirmWithBackend'] =>
  createIapkitConfirmation(verifyPurchaseWithProvider, options);

/**
 * Confirms iOS purchases with StoreKit's own check on the device, for apps
 * without a server; pass it as `confirmWithBackend`.
 */
export const confirmOnDeviceIOS = (
  options: {
    /** Unlock the purchase; it is finished only after this resolves. */
    grant?: (
      purchase: Purchase,
      context: {isConsumable: boolean},
    ) => Promise<void>;
  } = {},
): PurchaseFlowOptions<Purchase>['confirmWithBackend'] =>
  createDeviceConfirmationIOS<Purchase>(getPendingTransactionsIOS, {
    ...options,
    getTransactionHistoryIOS: getOwnedPurchases,
  });
