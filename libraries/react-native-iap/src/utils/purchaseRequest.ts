// Purchase request rules shared by every React Native package. Edit the
// react-native-iap copy; `bun run sync` in specs/client mirrors it to the others.
import {ErrorCode} from '../types';
import {createPurchaseError} from './errorMapping';

const SUBSCRIPTION_ONLY_FIELDS = [
  'subscriptionOffers',
  'subscriptionProductReplacementParams',
  'purchaseToken',
  'originalExternalTransactionId',
];

/** Throws when a Google request carries options of the other product type. */
export function assertAndroidOptionsMatchType(
  request: object,
  type: 'in-app' | 'subs',
): void {
  const fields = request as Record<string, unknown>;
  const mismatched =
    type === 'subs' ? ['offerToken'] : SUBSCRIPTION_ONLY_FIELDS;
  if (mismatched.some((field) => fields[field] != null)) {
    throw createPurchaseError({
      code: ErrorCode.DeveloperError,
      message:
        'Invalid request for Android. Purchase options must match the selected product type.',
    });
  }
}
