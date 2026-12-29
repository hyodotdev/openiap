import {getVegaIapModule as getVegaAdapter} from './vega';
import {ErrorCode} from './types';
import {
  type PurchaseFlow,
  type PurchaseFlowOptions,
  type PurchaseFlowPurchase,
} from './purchase-flow-core';
import {
  createIapkitConfirmation,
  type IapkitConfirmationOptions,
} from './purchase-flow-confirmers';
import {
  createSdkPurchaseFlow,
  markRequested,
  type PurchaseFlowSdk,
  type SdkPurchaseFlowOptions,
} from './utils/purchaseFlowBinding';
import type {
  AppOwnershipVerificationResult,
  MutationField,
  Product,
  ProductQueryType,
  ProductRequest,
  ProductSubscription,
  Purchase,
  PurchaseError,
  PurchaseUpdatedListenerOptions,
  QueryField,
  RequestPurchasePropsByPlatforms,
  RequestSubscriptionPropsByPlatforms,
} from './types';
import type {
  NitroAvailablePurchasesOptions,
  NitroFinishTransactionParams,
  NitroProduct,
  NitroPurchase,
  NitroPurchaseRequest,
  RnIap,
} from './specs/RnIap.nitro';
import {
  convertNitroProductToProduct,
  convertNitroPurchaseToPurchase,
  convertProductToProductSubscription,
  validateNitroProduct,
  validateNitroPurchase,
} from './utils/type-bridge';
import {convertAndroidPurchasesOrThrow} from './utils/available-purchases';
import {
  createPurchaseError,
  purchaseErrorFromEvent,
  type PurchaseErrorProps,
} from './utils/errorMapping';

export * from './types';
export * from './utils/error';
export {getUserFriendlyErrorMessage} from './utils/errorMapping';
export {isVegaOS} from './vega';
// The first-purchase flag is internal, as in the main entry.
export const getVegaIapModule = (): Omit<
  RnIap,
  'claimFirstPurchaseNotice'
> | null => getVegaAdapter();
export {useIAP, type UseIapOptions} from './hooks/useIAP';
export {kitApi, KitApiError, resolveLocalizedPayload} from './kit-api';
export type {
  EntitlementsResponse,
  KitApiOptions,
  KitClientPayloadCache,
  KitClientPayloadOptions,
  KitClientPayloadResponse,
  KitLocalizedClientPayload,
  KitLocalizedClientPayloadOptions,
  KitLocalizedPayloadOptions,
  KitProduct,
  KitProductClientPayload,
  KitProductOffer,
  KitProductPlatform,
  KitProductsOptions,
  KitProductsResponse,
  KitSubscription,
  StatusResponse,
} from './kit-api';
export {
  describePurchaseFlowStatus,
  toPurchaseConfirmationRequest,
} from './purchase-flow-core';
export type {
  PurchaseConfirmation,
  PurchaseConfirmationRequest,
  PurchaseFlow,
  PurchaseFlowGuidance,
  PurchaseFlowGuidanceKey,
  PurchaseFlowOptions,
  PurchaseFlowOutcome,
  PurchaseFlowPurchase,
  PurchaseFlowStatus,
  RecoverPurchasesOptions,
} from './purchase-flow-core';
export type {IapkitConfirmationOptions} from './purchase-flow-confirmers';
export type {SdkPurchaseFlowOptions} from './utils/purchaseFlowBinding';

/** Product type accepted by the Amazon Vega entry point. */
export type ProductTypeInput = 'in-app' | 'subs';

export interface EventSubscription {
  remove(): void;
}

type VegaModuleExtras = {
  acknowledgePurchaseAndroid(purchaseToken: string): Promise<boolean>;
  consumePurchaseAndroid(purchaseToken: string): Promise<boolean>;
  restorePurchases?: () => Promise<void>;
};

const unsupported = (feature: string): never => {
  throw new Error(`${feature} is not supported on Amazon Vega.`);
};

const getModule = () => {
  const module = getVegaAdapter();
  if (!module) {
    throw new Error(
      'Amazon Vega IAP module is unavailable. Install @amazon-devices/keplerscript-appstore-iap-lib in the Vega app target and build with the React Native for Vega kepler platform.',
    );
  }
  return module;
};

const getVegaModule = () =>
  getModule() as ReturnType<typeof getModule> & VegaModuleExtras;

const normalizeProductQueryType = (
  type?: ProductQueryType | ProductTypeInput | null,
): ProductTypeInput | 'all' => {
  if (type == null || type === 'in-app') return 'in-app';
  if (type === 'subs') return 'subs';
  if (type === 'all') return 'all';
  throw new Error(
    `Unsupported product type: ${String(type)}. Use in-app, subs, or all.`,
  );
};

const mapProducts = (
  nitroProducts: NitroProduct[],
  type: ProductTypeInput | 'all',
) => {
  const converted = nitroProducts
    .filter(validateNitroProduct)
    .map(convertNitroProductToProduct);

  if (type === 'subs') {
    return converted.map(convertProductToProductSubscription);
  }

  return converted;
};

export const isNitroReady = (): boolean => false;
export const isTVOS = (): boolean => false;
export const isMacOS = (): boolean => false;
export const isStandardIOS = (): boolean => false;

// The adapter drops its listeners in endConnection. The app's stay here and
// reattach on the next initConnection, as in the main entry.
type VegaListener = {attach: () => () => void; detach?: () => void};
const vegaListeners = new Set<VegaListener>();

const addVegaListener = (attach: VegaListener['attach']): EventSubscription => {
  const entry: VegaListener = {attach, detach: attach()};
  vegaListeners.add(entry);
  return {
    remove: () => {
      if (vegaListeners.delete(entry)) entry.detach?.();
    },
  };
};

export const initConnection: MutationField<'initConnection'> = async (
  config,
) => {
  // Before connecting, so an endConnection called meanwhile still drops them.
  for (const entry of vegaListeners) entry.detach ??= entry.attach();
  return getModule().initConnection(config ?? null);
};

export const endConnection: MutationField<'endConnection'> = async () => {
  const ending = getModule().endConnection();
  // The adapter has dropped them by now; one added while it finishes stays attached.
  for (const entry of vegaListeners) entry.detach = undefined;
  return ending;
};

export const fetchProducts = async (
  request: Omit<ProductRequest, 'type'> & {
    type?: ProductQueryType | ProductTypeInput | null;
  },
): ReturnType<QueryField<'fetchProducts'>> => {
  const {skus, type} = request;
  const normalizedType = normalizeProductQueryType(type);
  const nitroProducts = await getModule().fetchProducts(skus, normalizedType);
  return mapProducts(nitroProducts, normalizedType) as
    Product[] | ProductSubscription[];
};

export const requestPurchase: MutationField<'requestPurchase'> = async (
  request,
) => {
  const unmark = markRequested(request.request.google?.skus ?? []);
  try {
    return await requestPurchaseFromStore(request);
  } catch (error) {
    unmark();
    throw error;
  }
};

const requestPurchaseFromStore: MutationField<'requestPurchase'> = async (
  request,
) => {
  const type = normalizeProductQueryType(request.type);
  if (type === 'all') {
    throw createPurchaseError({
      code: ErrorCode.DeveloperError,
      message: 'Product type all is only supported for product queries.',
    });
  }
  const perPlatformRequest = request.request as
    | RequestPurchasePropsByPlatforms
    | RequestSubscriptionPropsByPlatforms
    | undefined;
  const androidRequest = perPlatformRequest?.google;

  if (!androidRequest?.skus?.length) {
    throw new Error(
      'Invalid request for Amazon Vega. `request.google.skus` must be a non-empty array.',
    );
  }

  const nitroRequest: NitroPurchaseRequest = {
    type,
    google: androidRequest,
  };
  const result = await getModule().requestPurchase(nitroRequest);
  if (!Array.isArray(result)) return null;
  const purchases = result as unknown as NitroPurchase[];
  return convertAndroidPurchasesOrThrow(purchases);
};

export const getAvailablePurchases: QueryField<
  'getAvailablePurchases'
> = async (options) => {
  const nitroOptions: NitroAvailablePurchasesOptions = {
    android: {
      includeSuspended: options?.includeSuspendedAndroid ?? false,
    },
  };
  return getModule()
    .getAvailablePurchases(nitroOptions)
    .then(convertAndroidPurchasesOrThrow);
};

export const finishTransaction: MutationField<'finishTransaction'> = async (
  args,
) => {
  const token = args.purchase.purchaseToken ?? undefined;
  if (!token) {
    throw new Error('purchaseToken required to finish Amazon Vega transaction');
  }

  const params: NitroFinishTransactionParams = {
    android: {
      purchaseToken: token,
      isConsumable: args.isConsumable ?? false,
    },
  };
  await getModule().finishTransaction(params);
};

export const restorePurchases: MutationField<'restorePurchases'> = async () => {
  await getVegaModule().restorePurchases?.();
};

export const getActiveSubscriptions: QueryField<
  'getActiveSubscriptions'
> = async (args) => {
  return getModule().getActiveSubscriptions(args ?? undefined);
};

export const hasActiveSubscriptions: QueryField<
  'hasActiveSubscriptions'
> = async (args) => {
  return getModule().hasActiveSubscriptions(args ?? undefined);
};

export const purchaseUpdatedListener = (
  listener: (purchase: Purchase) => void,
  options?: PurchaseUpdatedListenerOptions | null,
): EventSubscription =>
  addVegaListener(() => {
    const token = getModule().addPurchaseUpdatedListener((purchase) => {
      if (validateNitroPurchase(purchase)) {
        listener(convertNitroPurchaseToPurchase(purchase));
      }
    }, options ?? undefined);
    return () => getModule().removePurchaseUpdatedListener(token);
  });

export const purchaseErrorListener = (
  listener: (error: PurchaseError) => void,
): EventSubscription => {
  const nativeListener = (error: PurchaseErrorProps) => {
    listener(
      purchaseErrorFromEvent({
        ...error,
        code: error.code ?? ErrorCode.ServiceError,
        message: error.message ?? 'Amazon Vega purchase failed',
      }),
    );
  };

  return addVegaListener(() => {
    getModule().addPurchaseErrorListener(nativeListener);
    return () => getModule().removePurchaseErrorListener(nativeListener);
  });
};

export const getStorefront: QueryField<'getStorefront'> = async () => {
  return getModule().getStorefront();
};

export const verifyPurchaseWithProvider: MutationField<
  'verifyPurchaseWithProvider'
> = async (params) => {
  return getModule().verifyPurchaseWithProvider(params) as ReturnType<
    MutationField<'verifyPurchaseWithProvider'>
  >;
};

export const verifyPurchase: MutationField<'verifyPurchase'> = async () =>
  unsupported('verifyPurchase');
export const syncIOS: MutationField<'syncIOS'> = async () =>
  unsupported('syncIOS');
export const verifyAppOwnership: QueryField<'verifyAppOwnership'> = async (
  options,
) =>
  JSON.parse(
    await getModule().verifyAppOwnership(JSON.stringify(options ?? {})),
  ) as AppOwnershipVerificationResult;
export const getAppTransactionIOS: QueryField<
  'getAppTransactionIOS'
> = async () => null;
export const getPromotedProductIOS: QueryField<
  'getPromotedProductIOS'
> = async () => null;

export const showManageSubscriptionsIOS: MutationField<
  'showManageSubscriptionsIOS'
> = async () => [];
// Amazon Vega has no offer-code redemption surface.
export const openRedeemOfferCode: MutationField<
  'openRedeemOfferCode'
> = async () => null;
// Amazon Vega has no external purchase link program.
export const isExternalPurchaseLinkAvailable: QueryField<
  'isExternalPurchaseLinkAvailable'
> = async () => false;
export const openExternalPurchaseLink: MutationField<
  'openExternalPurchaseLink'
> = async () => ({platform: 'android', status: 'unavailable'});
/** @deprecated Use openExternalPurchaseLink instead. Scheduled for removal in client protocol 2.0.0. */
export const presentExternalPurchaseLinkIOS: MutationField<
  'presentExternalPurchaseLinkIOS'
> = async () => unsupported('presentExternalPurchaseLinkIOS');
export const deepLinkToSubscriptions: MutationField<
  'deepLinkToSubscriptions'
> = async () => unsupported('deepLinkToSubscriptions');
export const promotedProductListenerIOS = (): EventSubscription => ({
  remove: () => {},
});

export const acknowledgePurchaseAndroid: MutationField<
  'acknowledgePurchaseAndroid'
> = async (purchaseToken) => {
  return getVegaModule().acknowledgePurchaseAndroid(purchaseToken);
};
export const consumePurchaseAndroid: MutationField<
  'consumePurchaseAndroid'
> = async (purchaseToken) => {
  return getVegaModule().consumePurchaseAndroid(purchaseToken);
};

export const isBillingProgramAvailableAndroid: MutationField<
  'isBillingProgramAvailableAndroid'
> = async () => unsupported('isBillingProgramAvailableAndroid');
export const getBillingChoiceInfoAndroid: QueryField<
  'getBillingChoiceInfoAndroid'
> = async () => unsupported('getBillingChoiceInfoAndroid');
export const launchExternalLinkAndroid: MutationField<
  'launchExternalLinkAndroid'
> = async () => unsupported('launchExternalLinkAndroid');
export const createBillingProgramReportingDetailsAndroid: MutationField<
  'createBillingProgramReportingDetailsAndroid'
> = async () => unsupported('createBillingProgramReportingDetailsAndroid');
export const showBillingProgramInformationDialogAndroid: MutationField<
  'showBillingProgramInformationDialogAndroid'
> = async () => unsupported('showBillingProgramInformationDialogAndroid');
export const showAlternativeBillingOnlyInformationDialogAndroid: MutationField<
  'showAlternativeBillingOnlyInformationDialogAndroid'
> = async () =>
  unsupported('showAlternativeBillingOnlyInformationDialogAndroid');

export const showInAppMessagesAndroid: MutationField<
  'showInAppMessagesAndroid'
> = async () => unsupported('showInAppMessagesAndroid');
export const userChoiceBillingListenerAndroid = (): EventSubscription => ({
  remove: () => {},
});
export const developerProvidedBillingListenerAndroid =
  (): EventSubscription => ({
    remove: () => {},
  });
export const subscriptionBillingIssueListener = (): EventSubscription => ({
  remove: () => {},
});

const purchaseFlowSdk: PurchaseFlowSdk = {
  finishTransaction: (args) => finishTransaction(args),
  getAvailablePurchases: () => getAvailablePurchases(),
  getPendingTransactionsIOS: undefined,
  purchaseUpdatedListener: (listener) => purchaseUpdatedListener(listener),
  purchaseErrorListener: (listener) => purchaseErrorListener(listener),
};

/**
 * Creates the app's purchase flow on Amazon Vega. Create one per signed-in
 * account, dispose it when the account changes, and pass it to
 * `useIAP({purchaseFlow})`.
 * @see {@link https://kit.openiap.dev/docs/purchase-flow}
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

/**
 * Confirms purchases with IAPKit from the app, for apps without a backend:
 * pass it as `confirmWithBackend` with a publishable key. Credit consumables
 * in `grant`, which runs before the purchase is consumed.
 */
export function confirmWithIapkit(
  options: IapkitConfirmationOptions<Purchase>,
): PurchaseFlowOptions<Purchase>['confirmWithBackend'] {
  return createIapkitConfirmation(verifyPurchaseWithProvider, options);
}
