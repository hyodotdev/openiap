import type {Subscription} from 'crosstive';
import {Platform} from 'react-native';
import {currentPlatform, Iap} from './store';
import type {
  DeveloperProvidedBillingDetailsAndroid,
  Product,
  Purchase,
  PurchaseUpdatedListenerOptions,
  UserChoiceBillingDetails,
} from './types';
import {
  purchaseErrorFromEvent,
  type PurchaseError,
  type PurchaseErrorProps,
} from './utils/errorMapping';

// As in `callStore`, the caller names the schema type whose JSON form it gets.
const payload = <T>(event: unknown): T => event as T;

// StoreKit replays transactions, so each listener drops the ids it has seen.
const SEEN_LIMIT = 512;
let connection = {seen: new Set<string>()};

const remember = (seen: Set<string>, id: string): void => {
  seen.add(id);
  // A set keeps insertion order, so the first value is the oldest.
  const [oldest] = seen;
  if (seen.size > SEEN_LIMIT && oldest !== undefined) seen.delete(oldest);
};

/** A closed connection forgets its transactions; the next one reports them again. */
export const forgetSeenTransactions = (): void => {
  connection = {seen: new Set()};
};

/**
 * Listen for successful purchases, renewals and unfinished transactions.
 * Finish each one with `finishTransaction` after you verified it.
 *
 * @param options iOS hides StoreKit's replays of the same transaction id; pass
 *   `dedupeTransactionIOS: false` to receive them.
 *
 * @see {@link https://openiap.dev/docs/events/purchase-updated-listener}
 */
export const purchaseUpdatedListener = (
  listener: (purchase: Purchase) => void,
  options?: PurchaseUpdatedListenerOptions | null,
): Subscription => {
  let current = connection;
  let seen = new Set(current.seen);

  return Iap.onPurchaseUpdated((event) => {
    const purchase = payload<Purchase>(event);
    if (Platform.OS === 'ios' && purchase.id) {
      if (current !== connection) {
        current = connection;
        seen = new Set();
      }
      const isReplay = seen.has(purchase.id);
      remember(seen, purchase.id);
      remember(current.seen, purchase.id);
      if (isReplay && options?.dedupeTransactionIOS !== false) return;
    }
    listener(purchase);
  });
};

/**
 * Listen for purchases that failed or that the user cancelled.
 *
 * @see {@link https://openiap.dev/docs/events/purchase-error-listener}
 */
export const purchaseErrorListener = (
  listener: (error: PurchaseError) => void,
): Subscription =>
  Iap.onPurchaseError((event) =>
    listener(purchaseErrorFromEvent(payload<PurchaseErrorProps>(event))),
  );

/**
 * Listen for subscriptions with a payment problem.
 *
 * @see {@link https://openiap.dev/docs/events/subscription-billing-issue-listener}
 */
export const subscriptionBillingIssueListener = (
  listener: (purchase: Purchase) => void,
): Subscription =>
  Iap.onSubscriptionBillingIssue((event) => listener(payload(event)));

// The native module has no such event on the other platform; say so once here
// instead of leaving the listener silent.
const listenOn = (
  platform: 'ios' | 'android',
  name: string,
  listen: () => Subscription,
): Subscription => {
  if (currentPlatform() === platform) return listen();
  const label = platform === 'ios' ? 'iOS' : 'Android';
  console.warn(`[crosstive-iap] ${name} is only available on ${label}`);
  return {remove: () => {}};
};

/**
 * Listen for promoted products tapped in the App Store. A tap that started the
 * app reaches the first listener.
 *
 * @platform iOS
 * @see {@link https://openiap.dev/docs/events/ios/promoted-product-listener-ios}
 */
export const promotedProductListenerIOS = (
  listener: (product: Product) => void,
): Subscription =>
  listenOn('ios', 'promotedProductListenerIOS', () =>
    Iap.onPromotedProductIOS((event) => listener(payload(event))),
  );

/**
 * Listen for users who choose alternative billing in the User Choice dialog.
 *
 * @platform Android
 * @see {@link https://openiap.dev/docs/events/android/user-choice-billing-listener-android}
 */
export const userChoiceBillingListenerAndroid = (
  listener: (details: UserChoiceBillingDetails) => void,
): Subscription =>
  listenOn('android', 'userChoiceBillingListenerAndroid', () =>
    Iap.onUserChoiceBillingAndroid((event) => listener(payload(event))),
  );

/**
 * Listen for users who choose your billing in an External Payments or Billing
 * Choice flow.
 *
 * @platform Android
 * @see {@link https://openiap.dev/docs/events/android/developer-provided-billing-listener-android}
 */
export const developerProvidedBillingListenerAndroid = (
  listener: (details: DeveloperProvidedBillingDetailsAndroid) => void,
): Subscription =>
  listenOn('android', 'developerProvidedBillingListenerAndroid', () =>
    Iap.onDeveloperProvidedBillingAndroid((event) => listener(payload(event))),
  );
