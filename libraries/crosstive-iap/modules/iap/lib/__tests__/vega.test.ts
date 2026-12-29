// The public API on Vega OS: every module runs on store.kepler.ts.
import * as iap from '..';
import {Iap as nativeIap} from './fixtures/iap';
import {PurchasingService as amazon} from './fixtures/vega';
import {Platform} from './fixtures/react-native';

jest.mock('../store', () => jest.requireActual('../store.kepler'));

const buy = () =>
  iap.requestPurchase({
    request: {google: {skus: ['coins_100']}},
    type: 'in-app',
  });

beforeEach(() => {
  Platform.OS = 'kepler';
  jest.clearAllMocks();
});

it('says that it runs on Vega OS', () => {
  expect(iap.isVegaOS()).toBe(true);
});

it('never touches the native module', async () => {
  await iap.initConnection();
  await iap.getAvailablePurchases();
  await iap.endConnection();
  expect(nativeIap.initConnection).not.toHaveBeenCalled();
  expect(nativeIap.getAvailablePurchases).not.toHaveBeenCalled();
  expect(nativeIap.endConnection).not.toHaveBeenCalled();
});

it('loads products of the requested type', async () => {
  const skus = ['coins_100', 'premium_monthly'];
  const ids = async (type?: 'in-app' | 'subs' | 'all') =>
    (await iap.fetchProducts({skus, type}))?.map(({id}) => id);

  expect(await ids()).toEqual(['coins_100']);
  expect(await ids('subs')).toEqual(['premium_monthly']);
  expect(await ids('all')).toEqual(skus);
});

it('buys, reports and finishes a consumable', async () => {
  const onPurchase = jest.fn();
  const subscription = iap.purchaseUpdatedListener(onPurchase);

  const [purchase] = (await buy()) as iap.Purchase[];
  expect(purchase).toMatchObject({
    productId: 'coins_100',
    store: 'amazon',
    purchaseToken: 'receipt-1',
  });
  expect(onPurchase).toHaveBeenCalledWith(purchase);

  await iap.finishTransaction({purchase: purchase!, isConsumable: true});
  expect(amazon.notifyFulfillment).toHaveBeenCalledWith({
    fulfillmentResult: 1,
    receiptId: 'receipt-1',
  });

  subscription.remove();
  await buy();
  expect(onPurchase).toHaveBeenCalledTimes(1);
});

it('sends a subscription request to Amazon', async () => {
  await iap.requestPurchase({
    request: {google: {skus: ['premium_monthly']}},
    type: 'subs',
  });
  expect(amazon.purchase).toHaveBeenCalledWith({sku: 'premium_monthly'});
});

it('rejects a cancelled purchase and tells the error listener', async () => {
  amazon.purchase.mockResolvedValueOnce({responseCode: 4});
  amazon.getPurchaseUpdates.mockResolvedValueOnce({
    responseCode: 1,
    receiptList: [],
  });
  const onError = jest.fn();
  const subscription = iap.purchaseErrorListener(onError);

  const error = await buy().then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(Error);
  expect(error).toMatchObject({
    code: iap.ErrorCode.UserCancelled,
    productId: 'coins_100',
    platform: 'android',
  });
  expect(onError).toHaveBeenCalledTimes(1);
  expect(onError.mock.calls[0][0]).toMatchObject({
    code: iap.ErrorCode.UserCancelled,
  });
  subscription.remove();
});

it('keeps the message of a failure without a code', async () => {
  amazon.getPurchaseUpdates.mockRejectedValueOnce(new Error('service died'));
  await expect(iap.getAvailablePurchases()).rejects.toMatchObject({
    message: 'service died',
    platform: 'android',
  });
});

it('restores from the receipts Amazon reports', async () => {
  await iap.restorePurchases();
  expect(amazon.getPurchaseUpdates).toHaveBeenCalledTimes(1);
});

it('reads the storefront', async () => {
  expect(await iap.getStorefront()).toBe('US');
});

it('answers what Vega OS has no feature for', async () => {
  expect(await iap.verifyAppOwnership()).toEqual({
    status: 'unknown',
    reason: 'unsupported',
    storeId: 'amazon',
  });
  expect(await iap.openRedeemOfferCode()).toBeNull();
  expect(await iap.isExternalPurchaseLinkAvailable()).toBe(false);
  expect(
    await iap.openExternalPurchaseLink({url: 'https://example.com'}),
  ).toEqual({status: 'unavailable', platform: 'android'});
});

it('rejects an operation Vega OS lacks with feature-not-supported', async () => {
  await expect(iap.showInAppMessagesAndroid({})).rejects.toMatchObject({
    code: iap.ErrorCode.FeatureNotSupported,
    message: 'showInAppMessagesAndroid is not supported on Vega OS.',
  });
  await expect(iap.syncIOS()).rejects.toThrow('only available on iOS');
});

it('gives silent listeners for events Vega OS never sends', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  iap.subscriptionBillingIssueListener(jest.fn()).remove();
  iap.userChoiceBillingListenerAndroid(jest.fn()).remove();
  expect(warn).not.toHaveBeenCalled();
  warn.mockRestore();
});
