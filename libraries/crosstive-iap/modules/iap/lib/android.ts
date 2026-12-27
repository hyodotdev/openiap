import type {IapModule} from '../src';
import {callStoreOn, json} from './native';
import type {
  BillingProgramAndroid,
  BillingProgramInformationDialogParamsAndroid,
  BillingProgramReportingDetailsAndroid,
  DeepLinkOptions,
  DeveloperBillingTypeAndroid,
  GetBillingChoiceInfoParamsAndroid,
  MutationCreateBillingProgramReportingDetailsAndroidArgs,
  MutationField,
  QueryField,
} from './types';

const callAndroid = <T>(
  operation: string,
  call: (iap: IapModule) => Promise<unknown>,
): Promise<T> => callStoreOn<T>('android', operation, call);

/** Whether an item from the store is an Android product. */
export function isProductAndroid<T extends {platform?: string}>(
  item: unknown,
): item is T & {platform: 'android'} {
  return (
    item != null &&
    typeof item === 'object' &&
    'platform' in item &&
    item.platform === 'android'
  );
}

/**
 * Acknowledge a purchase the user keeps. `finishTransaction` does this for you.
 *
 * @platform Android
 * @see {@link https://openiap.dev/docs/apis/android/acknowledge-purchase-android}
 */
export const acknowledgePurchaseAndroid: MutationField<
  'acknowledgePurchaseAndroid'
> = async (purchaseToken) => {
  await callAndroid('acknowledgePurchaseAndroid', (iap) =>
    iap.acknowledgePurchaseAndroid(purchaseToken),
  );
  return true;
};

/**
 * Consume a purchase so the user can buy it again. `finishTransaction` with
 * `isConsumable: true` does this for you.
 *
 * @platform Android
 * @see {@link https://openiap.dev/docs/apis/android/consume-purchase-android}
 */
export const consumePurchaseAndroid: MutationField<
  'consumePurchaseAndroid'
> = async (purchaseToken) => {
  await callAndroid('consumePurchaseAndroid', (iap) =>
    iap.consumePurchaseAndroid(purchaseToken),
  );
  return true;
};

/**
 * Open Google Play's page for managing a subscription.
 * `deepLinkToSubscriptions` does the same on both platforms.
 *
 * @param options `skuAndroid` and `packageNameAndroid` name the subscription.
 *
 * @platform Android
 * @see {@link https://openiap.dev/docs/apis/deep-link-to-subscriptions}
 */
export const deepLinkToSubscriptionsAndroid = (
  options?: DeepLinkOptions | null,
): Promise<void> =>
  callAndroid('deepLinkToSubscriptionsAndroid', (iap) =>
    iap.deepLinkToSubscriptions(json(options ?? {})),
  );

/**
 * Whether a billing program is available to this user.
 *
 * @platform Android
 * @see {@link https://openiap.dev/docs/apis/android/is-billing-program-available-android}
 */
export const isBillingProgramAvailableAndroid: MutationField<
  'isBillingProgramAvailableAndroid'
> = (program) =>
  callAndroid('isBillingProgramAvailableAndroid', (iap) =>
    iap.isBillingProgramAvailableAndroid(program),
  );

const createBillingProgramReportingDetailsAndroidField: MutationField<
  'createBillingProgramReportingDetailsAndroid'
> = ({program, developerBillingType}) =>
  callAndroid('createBillingProgramReportingDetailsAndroid', (iap) =>
    iap.createBillingProgramReportingDetailsAndroid(
      program,
      developerBillingType,
    ),
  );

/**
 * The token to report a transaction made outside Google Play.
 *
 * @platform Android
 * @see {@link https://openiap.dev/docs/apis/android/create-billing-program-reporting-details-android}
 */
export function createBillingProgramReportingDetailsAndroid(
  args: MutationCreateBillingProgramReportingDetailsAndroidArgs,
): Promise<BillingProgramReportingDetailsAndroid>;
export function createBillingProgramReportingDetailsAndroid(
  program: BillingProgramAndroid,
  developerBillingType?: DeveloperBillingTypeAndroid | null,
): Promise<BillingProgramReportingDetailsAndroid>;
export function createBillingProgramReportingDetailsAndroid(
  programOrArgs:
    | BillingProgramAndroid
    | MutationCreateBillingProgramReportingDetailsAndroidArgs,
  developerBillingType?: DeveloperBillingTypeAndroid | null,
): Promise<BillingProgramReportingDetailsAndroid> {
  return createBillingProgramReportingDetailsAndroidField(
    typeof programOrArgs === 'string'
      ? {program: programOrArgs, developerBillingType}
      : programOrArgs,
  );
}

/**
 * Play's assets and texts for a Billing Choice screen you draw yourself.
 *
 * @platform Android
 * @see {@link https://openiap.dev/docs/apis/android/get-billing-choice-info-android}
 */
export const getBillingChoiceInfoAndroid: QueryField<
  'getBillingChoiceInfoAndroid'
> = ({billingProgram, playBillingChoiceImageLayout, userLocale}) =>
  callAndroid('getBillingChoiceInfoAndroid', (iap) =>
    iap.getBillingChoiceInfoAndroid(
      json({
        billingProgram: billingProgram ?? 'billing-choice',
        playBillingChoiceImageLayout:
          playBillingChoiceImageLayout ?? 'rectangular-four-by-one',
        userLocale: userLocale ?? null,
      } satisfies GetBillingChoiceInfoParamsAndroid),
    ),
  );

/**
 * Open an external link of a billing program.
 *
 * @platform Android
 * @see {@link https://openiap.dev/docs/apis/android/launch-external-link-android}
 */
export const launchExternalLinkAndroid: MutationField<
  'launchExternalLinkAndroid'
> = (params) =>
  callAndroid('launchExternalLinkAndroid', (iap) =>
    iap.launchExternalLinkAndroid(json(params)),
  );

/**
 * Show the notice Google requires before an Alternative Billing Only checkout.
 *
 * @platform Android
 * @see {@link https://openiap.dev/docs/apis/android/show-alternative-billing-only-information-dialog-android}
 */
export const showAlternativeBillingOnlyInformationDialogAndroid: MutationField<
  'showAlternativeBillingOnlyInformationDialogAndroid'
> = () =>
  callAndroid('showAlternativeBillingOnlyInformationDialogAndroid', (iap) =>
    iap.showAlternativeBillingOnlyInformationDialogAndroid(),
  );

/**
 * Show the notice Google requires before a Billing Choice screen you draw
 * yourself.
 *
 * @platform Android
 * @see {@link https://openiap.dev/docs/apis/android/show-billing-program-information-dialog-android}
 */
export const showBillingProgramInformationDialogAndroid: MutationField<
  'showBillingProgramInformationDialogAndroid'
> = (params) =>
  callAndroid('showBillingProgramInformationDialogAndroid', (iap) =>
    iap.showBillingProgramInformationDialogAndroid(
      json({
        ...params,
        billingProgram: params.billingProgram ?? 'billing-choice',
      } satisfies BillingProgramInformationDialogParamsAndroid),
    ),
  );

/**
 * Show Play's messages about payment problems and price changes.
 *
 * @platform Android
 * @see {@link https://openiap.dev/docs/apis/android/show-in-app-messages-android}
 */
export const showInAppMessagesAndroid: MutationField<
  'showInAppMessagesAndroid'
> = (params) =>
  callAndroid('showInAppMessagesAndroid', (iap) =>
    iap.showInAppMessagesAndroid(json(params)),
  );
