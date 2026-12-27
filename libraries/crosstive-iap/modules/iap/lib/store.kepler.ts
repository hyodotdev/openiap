// The store on Amazon Vega OS. It has no Crosstive runtime, so Amazon's own
// JavaScript library takes the place of the native module.
import {PurchasingService} from '@amazon-devices/keplerscript-appstore-iap-lib';
import type {IapModule} from '../src';
import {
  ErrorCode,
  type AppOwnershipVerificationResult,
  type ExternalPurchaseLinkResult,
  type IapPlatform,
  type ProductRequest,
  type RequestPurchaseAndroidProps,
  type VerifyPurchaseWithProviderProps,
} from './types';
import {
  createPurchaseError,
  type PurchaseErrorProps,
} from './utils/errorMapping';
import {createVegaModule, type VegaPurchasingService} from './vega-adapter';

const vega = createVegaModule(PurchasingService as VegaPurchasingService);

// As in `callStore`: the module's `Json` is the JSON form of a schema type.
const from = <T>(value: unknown): T => value as T;
const to = from<never>;

// What `requestPurchase` in operations.ts sends to the module on Android.
type NativePurchaseRequest = {type: 'in-app' | 'subs'} & Partial<
  Record<
    'requestPurchase' | 'requestSubscription',
    {google: Pick<RequestPurchaseAndroidProps, 'skus'>}
  >
>;

const supported: Partial<IapModule> = {
  initConnection: () => vega.initConnection(),
  endConnection: () => vega.endConnection(),
  fetchProducts: async (request) => {
    const {skus, type} = from<ProductRequest>(request);
    return to(await vega.fetchProducts(type ?? 'in-app', skus));
  },
  requestPurchase: async (request) => {
    const {type, requestPurchase, requestSubscription} =
      from<NativePurchaseRequest>(request);
    const skus = (requestSubscription ?? requestPurchase)?.google.skus;
    return to(await vega.requestPurchase({skus, type}));
  },
  // `getAvailablePurchases` reads Amazon's receipts; there is nothing to sync.
  restorePurchases: async () => {},
  getAvailablePurchases: async () => to(await vega.getAvailableItems()),
  getActiveSubscriptions: async (ids) =>
    to(await vega.getActiveSubscriptions(ids)),
  hasActiveSubscriptions: (ids) => vega.hasActiveSubscriptions(ids),
  acknowledgePurchaseAndroid: (token) => vega.acknowledgePurchaseAndroid(token),
  consumePurchaseAndroid: (token) => vega.consumePurchaseAndroid(token),
  getStorefront: () => vega.getStorefront(),
  verifyPurchaseWithProvider: async (options) =>
    to(
      await vega.verifyPurchaseWithProvider(
        from<VerifyPurchaseWithProviderProps>(options),
      ),
    ),
  // Vega OS has no ownership check, offer codes, or external purchase links.
  verifyAppOwnership: async () =>
    to({
      status: 'unknown',
      reason: 'unsupported',
      storeId: 'amazon',
    } satisfies AppOwnershipVerificationResult),
  openRedeemOfferCode: async () => null,
  isExternalPurchaseLinkAvailable: async () => false,
  openExternalPurchaseLink: async () =>
    to({
      status: 'unavailable',
      platform: 'android',
    } satisfies ExternalPurchaseLinkResult),
  onPurchaseUpdated: (listener) =>
    vega.addListener('purchase-updated', listener),
  onPurchaseError: (listener) => vega.addListener('purchase-error', listener),
};

const unsupported = (name: string) =>
  name.startsWith('on')
    ? // An event Vega OS never sends.
      () => ({remove: () => {}})
    : async () => {
        throw createPurchaseError({
          code: ErrorCode.FeatureNotSupported,
          message: `${name} is not supported on Vega OS.`,
          platform: 'android',
        });
      };

export const Iap = new Proxy(supported, {
  get: (module, name: string) =>
    module[name as keyof IapModule] ?? unsupported(name),
}) as IapModule;

/** Whether the app runs on Amazon Vega OS. */
export const isVegaOS = (): boolean => true;

/** Vega OS purchases have the Android form, as on Fire OS. */
export const currentPlatform = (): IapPlatform => 'android';

/** What the store said about a failure. */
export const storeFailure = (error: unknown): PurchaseErrorProps =>
  error instanceof Error
    ? {...error, message: error.message}
    : {message: String(error)};
