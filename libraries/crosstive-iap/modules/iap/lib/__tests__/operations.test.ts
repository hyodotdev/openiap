import {Platform} from 'react-native';
import * as IAP from '../index';
import {ErrorCode, type Purchase} from '../types';
import {Iap, IapError, resetIap} from './fixtures/iap';

const applePurchase = {
  id: '1',
  transactionId: '1',
  productId: 'premium',
  transactionDate: 1_700_000_000_000,
  store: 'apple',
  storeId: 'apple',
  platform: 'ios',
  quantity: 1,
  purchaseState: 'purchased',
  isAutoRenewing: false,
} as const;
const googlePurchase = {
  ...applePurchase,
  store: 'google',
  storeId: 'play',
  platform: 'android',
  purchaseToken: 'token',
} as const;

const setPlatform = (os: string): void =>
  void Object.assign(Platform, {OS: os});

beforeEach(() => {
  setPlatform('ios');
  resetIap();
});

describe('store errors', () => {
  it('rejects with the code and fields the store reported', async () => {
    Iap.requestPurchase.mockRejectedValue(
      new IapError({
        code: 'user-cancelled',
        message: 'cancelled',
        productId: 'reported',
        debugMessage: null,
      }),
    );
    const failure = await IAP.requestPurchase({
      request: {apple: {sku: 'premium'}},
      type: 'in-app',
    }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect(failure).toMatchObject({
      code: ErrorCode.UserCancelled,
      message: 'cancelled',
      platform: 'ios',
      productId: 'reported',
      productType: 'in-app',
    });
  });

  it('leaves an error that is not from the store alone', async () => {
    const failure = new Error('bridge gone');
    Iap.getStorefront.mockRejectedValue(failure);
    await expect(IAP.getStorefront()).rejects.toBe(failure);
  });

  it('names the platform an operation needs', async () => {
    await expect(IAP.consumePurchaseAndroid('token')).rejects.toThrow(
      'consumePurchaseAndroid is only available on Android',
    );
    setPlatform('android');
    await expect(IAP.syncIOS()).rejects.toThrow(
      'syncIOS is only available on iOS',
    );
    setPlatform('web');
    await expect(IAP.initConnection()).rejects.toThrow('Unsupported platform');
    await expect(IAP.getStorefront()).rejects.toMatchObject({
      code: ErrorCode.FeatureNotSupported,
    });
    await expect(IAP.verifyAppOwnership()).resolves.toMatchObject({
      status: 'unknown',
      reason: 'unsupported',
    });
  });
});

describe('products', () => {
  it('keeps this platform’s requested products', async () => {
    Iap.fetchProducts.mockResolvedValue([
      {id: 'premium', platform: 'ios'},
      {id: 'premium', platform: 'android'},
      {id: 'other', platform: 'ios'},
    ]);
    await expect(IAP.fetchProducts({skus: ['premium']})).resolves.toEqual([
      {id: 'premium', platform: 'ios'},
    ]);
    expect(Iap.fetchProducts).toHaveBeenCalledWith({
      skus: ['premium'],
      type: 'in-app',
    });
  });

  it('rejects a blank storefront', async () => {
    Iap.getStorefront.mockResolvedValue(' ');
    await expect(IAP.getStorefront()).rejects.toMatchObject({
      code: ErrorCode.ServiceError,
    });
  });
});

describe('requestPurchase', () => {
  const both = {apple: {sku: 'premium'}, google: {skus: ['premium']}};

  it('sends one platform’s request under the field for its type', async () => {
    await expect(
      IAP.requestPurchase({request: both, type: 'in-app'}),
    ).resolves.toBeNull();
    await expect(
      IAP.requestPurchase({request: both, type: 'subs'}),
    ).resolves.toEqual([]);
    setPlatform('android');
    await IAP.requestPurchase({request: both, type: 'subs'});

    expect(Iap.requestPurchase.mock.calls).toEqual([
      [{type: 'in-app', requestPurchase: {apple: both.apple}}],
      [{type: 'subs', requestSubscription: {apple: both.apple}}],
      [{type: 'subs', requestSubscription: {google: both.google}}],
    ]);
  });

  it.each(['"coins"', '[""]', '[1]'])(
    'rejects %s as the SKUs of a JavaScript caller',
    async (skus) => {
      setPlatform('android');
      const request = JSON.parse(`{"google": {"skus": ${skus}}}`);
      await expect(
        IAP.requestPurchase({request, type: 'in-app'}),
      ).rejects.toMatchObject({code: ErrorCode.EmptySkuList});
    },
  );

  it('rejects a request without a SKU for this platform', async () => {
    await expect(
      IAP.requestPurchase({request: {google: both.google}, type: 'in-app'}),
    ).rejects.toMatchObject({code: ErrorCode.EmptySkuList});
    setPlatform('android');
    await expect(
      IAP.requestPurchase({request: {apple: both.apple}, type: 'in-app'}),
    ).rejects.toMatchObject({code: ErrorCode.EmptySkuList});
    expect(Iap.requestPurchase).not.toHaveBeenCalled();
  });

  it('rejects subscription options on an in-app request', async () => {
    setPlatform('android');
    await expect(
      IAP.requestPurchase({
        // @ts-expect-error JavaScript callers can pass a subscription option here
        request: {google: {skus: ['premium'], purchaseToken: 'old'}},
        type: 'in-app',
      }),
    ).rejects.toMatchObject({code: ErrorCode.DeveloperError});
    await expect(
      // @ts-expect-error only fetchProducts takes 'all'
      IAP.requestPurchase({request: both, type: 'all'}),
    ).rejects.toMatchObject({code: ErrorCode.DeveloperError});
  });
});

describe('purchases', () => {
  it('asks for active items by default', async () => {
    Iap.getAvailablePurchases.mockResolvedValue([applePurchase]);
    await expect(IAP.getAvailablePurchases()).resolves.toHaveLength(1);
    expect(Iap.getAvailablePurchases).toHaveBeenCalledWith({
      alsoPublishToEventListenerIOS: false,
      onlyIncludeActiveItemsIOS: true,
      includeSuspendedAndroid: false,
    });
  });

  it('rejects a malformed list instead of dropping items', async () => {
    Iap.getAvailablePurchases.mockResolvedValue([applePurchase, {}]);
    await expect(IAP.getAvailablePurchases()).rejects.toMatchObject({
      code: ErrorCode.BillingResponseJsonParseError,
    });
  });

  it('fails a restore that cannot be read back', async () => {
    Iap.getAvailablePurchases.mockRejectedValue(
      new IapError({code: 'service-error', message: 'down'}),
    );
    await expect(IAP.restorePurchases()).rejects.toMatchObject({
      code: ErrorCode.ServiceError,
    });
    expect(Iap.restorePurchases).toHaveBeenCalledTimes(1);
  });
});

describe('finishTransaction', () => {
  it('sends iOS the purchase', async () => {
    await IAP.finishTransaction({purchase: applePurchase});
    expect(Iap.finishTransaction).toHaveBeenCalledWith(applePurchase, false);
  });

  it('acknowledges or consumes by token on Android', async () => {
    setPlatform('android');
    await IAP.finishTransaction({purchase: googlePurchase});
    await IAP.finishTransaction({purchase: googlePurchase, isConsumable: true});
    expect(Iap.acknowledgePurchaseAndroid.mock.calls).toEqual([['token']]);
    expect(Iap.consumePurchaseAndroid.mock.calls).toEqual([['token']]);
    expect(Iap.finishTransaction).not.toHaveBeenCalled();
  });

  it('sends a community store’s purchase whole', async () => {
    setPlatform('android');
    const purchase = {...googlePurchase, store: 'unknown'} as Purchase;
    await IAP.finishTransaction({purchase, isConsumable: true});
    expect(Iap.finishTransaction).toHaveBeenCalledWith(purchase, true);
  });

  it('rejects an Android purchase without a token', async () => {
    setPlatform('android');
    const purchase = {...googlePurchase, purchaseToken: null} as Purchase;
    await expect(IAP.finishTransaction({purchase})).rejects.toMatchObject({
      code: ErrorCode.DeveloperError,
    });
  });
});

describe('verifyPurchaseWithProvider', () => {
  it.each([
    ['stripe', {checkoutSessionId: 'cs_test_1'}],
    ['paddle', {transactionId: 'txn_1'}],
    [
      'microsoft',
      {productId: 'pro', storeProductId: '9NBLGGH4R315', collectionsKey: 'k'},
    ],
  ])('refuses a %s payload before any native call', async (store, payload) => {
    await expect(
      IAP.verifyPurchaseWithProvider({
        provider: 'iapkit',
        iapkit: {apiKey: 'key', apple: {jws: 'jws'}, [store]: payload},
      }),
    ).rejects.toMatchObject({code: ErrorCode.FeatureNotSupported});
    expect(Iap.verifyPurchaseWithProvider).not.toHaveBeenCalled();
  });

  it('fills storeId and leaves out empty optional fields', async () => {
    Iap.verifyPurchaseWithProvider.mockResolvedValue({
      provider: 'iapkit',
      iapkit: {
        isValid: true,
        state: 'entitled',
        store: 'google',
        clientPayload: null,
        productId: null,
      },
    });
    const {iapkit} = await IAP.verifyPurchaseWithProvider({
      provider: 'iapkit',
    });
    expect(iapkit).toEqual({
      isValid: true,
      state: 'entitled',
      store: 'google',
      storeId: 'play',
    });
  });
});

describe('platform operations', () => {
  it('requires the argument each iOS operation needs', async () => {
    await expect(IAP.currentEntitlementIOS('')).rejects.toThrow(
      'currentEntitlementIOS requires a SKU',
    );
    await expect(IAP.presentExternalPurchaseLinkIOS('')).rejects.toThrow(
      'presentExternalPurchaseLinkIOS requires a URL',
    );
    expect(Iap.currentEntitlementIOS).not.toHaveBeenCalled();
  });

  const link = {url: 'https://example.com'};

  it.each<[keyof typeof Iap, () => Promise<unknown>, unknown[], unknown]>([
    ['syncIOS', () => IAP.syncIOS(), [], true],
    ['canMakePaymentsIOS', () => IAP.canMakePaymentsIOS(), [], true],
    ['clearTransactionIOS', () => IAP.clearTransactionIOS(), [], true],
    ['getPromotedProductIOS', () => IAP.getPromotedProductIOS(), [], {id: 'a'}],
    [
      'currentEntitlementIOS',
      () => IAP.currentEntitlementIOS('premium'),
      ['premium'],
      applePurchase,
    ],
    [
      'latestTransactionIOS',
      () => IAP.latestTransactionIOS('premium'),
      ['premium'],
      applePurchase,
    ],
    [
      'subscriptionStatusIOS',
      () => IAP.subscriptionStatusIOS('premium'),
      ['premium'],
      [{state: 'subscribed'}],
    ],
    [
      'isEligibleForIntroOfferIOS',
      () => IAP.isEligibleForIntroOfferIOS('group'),
      ['group'],
      true,
    ],
    [
      'isTransactionVerifiedIOS',
      () => IAP.isTransactionVerifiedIOS('premium'),
      ['premium'],
      true,
    ],
    [
      'getTransactionJwsIOS',
      () => IAP.getTransactionJwsIOS('premium'),
      ['premium'],
      null,
    ],
    ['getReceiptDataIOS', () => IAP.getReceiptDataIOS(), [], 'receipt'],
    ['getAppTransactionIOS', () => IAP.getAppTransactionIOS(), [], null],
    [
      'deepLinkToSubscriptions',
      () => IAP.deepLinkToSubscriptionsIOS(),
      [{}],
      null,
    ],
    [
      'beginRefundRequestIOS',
      () => IAP.beginRefundRequestIOS('premium'),
      ['premium'],
      'success',
    ],
    [
      'canPresentExternalPurchaseNoticeIOS',
      () => IAP.canPresentExternalPurchaseNoticeIOS(),
      [],
      false,
    ],
    [
      'presentExternalPurchaseNoticeSheetIOS',
      () => IAP.presentExternalPurchaseNoticeSheetIOS(),
      [],
      {result: 'continue'},
    ],
    [
      'presentExternalPurchaseLinkIOS',
      () => IAP.presentExternalPurchaseLinkIOS(link.url),
      [link.url],
      {success: true},
    ],
    [
      'isEligibleForExternalPurchaseCustomLinkIOS',
      () => IAP.isEligibleForExternalPurchaseCustomLinkIOS(),
      [],
      true,
    ],
    [
      'getExternalPurchaseCustomLinkTokenIOS',
      () => IAP.getExternalPurchaseCustomLinkTokenIOS('acquisition'),
      ['acquisition'],
      {token: 't'},
    ],
    [
      'showExternalPurchaseCustomLinkNoticeIOS',
      () => IAP.showExternalPurchaseCustomLinkNoticeIOS('browser'),
      ['browser'],
      {continued: true},
    ],
    ['openRedeemOfferCode', () => IAP.openRedeemOfferCode(), [], null],
    [
      'isExternalPurchaseLinkAvailable',
      () => IAP.isExternalPurchaseLinkAvailable(),
      [],
      true,
    ],
    [
      'openExternalPurchaseLink',
      () => IAP.openExternalPurchaseLink(link),
      [link],
      {opened: true},
    ],
    [
      'verifyPurchase',
      () => IAP.verifyPurchase({apple: {sku: 'premium'}}),
      [{apple: {sku: 'premium'}}],
      {isValid: true},
    ],
    ['verifyAppOwnership', () => IAP.verifyAppOwnership(), [{}], {status: 'a'}],
  ])('%s passes its arguments and result through on iOS', async (...row) => {
    const [member, call, sent, result] = row;
    (Iap[member] as jest.Mock).mockResolvedValue(result);
    await expect(call()).resolves.toEqual(result);
    expect(Iap[member]).toHaveBeenCalledWith(...sent);
  });

  it('syncs with the App Store before it reads a refreshed receipt', async () => {
    const calls: string[] = [];
    Iap.syncIOS.mockImplementation(async () => {
      calls.push('sync');
      return true;
    });
    Iap.getReceiptDataIOS.mockImplementation(async () => {
      calls.push('receipt');
      return 'receipt';
    });
    await expect(IAP.requestReceiptRefreshIOS()).resolves.toBe('receipt');
    expect(calls).toEqual(['sync', 'receipt']);

    Iap.getReceiptDataIOS.mockResolvedValue(null);
    await expect(IAP.requestReceiptRefreshIOS()).resolves.toBe('');
  });

  it.each([
    ['getPendingTransactionsIOS', () => IAP.getPendingTransactionsIOS()],
    ['getAllTransactionsIOS', () => IAP.getAllTransactionsIOS()],
    ['showManageSubscriptionsIOS', () => IAP.showManageSubscriptionsIOS()],
  ] as const)('%s rejects another store’s purchase', async (member, call) => {
    Iap[member].mockResolvedValue([applePurchase]);
    await expect(call()).resolves.toEqual([applePurchase]);
    Iap[member].mockResolvedValue([googlePurchase]);
    await expect(call()).rejects.toMatchObject({
      code: ErrorCode.BillingResponseJsonParseError,
    });
  });

  it.each<[keyof typeof Iap, () => Promise<unknown>, unknown[], unknown]>([
    [
      'isBillingProgramAvailableAndroid',
      () => IAP.isBillingProgramAvailableAndroid('external-offer'),
      ['external-offer'],
      {isAvailable: true},
    ],
    [
      'createBillingProgramReportingDetailsAndroid',
      () =>
        IAP.createBillingProgramReportingDetailsAndroid({
          program: 'external-offer',
        }),
      ['external-offer', undefined],
      {externalTransactionToken: 't'},
    ],
    [
      'createBillingProgramReportingDetailsAndroid',
      () =>
        IAP.createBillingProgramReportingDetailsAndroid(
          'billing-choice',
          'external-link',
        ),
      ['billing-choice', 'external-link'],
      {externalTransactionToken: 't'},
    ],
    [
      'launchExternalLinkAndroid',
      () =>
        IAP.launchExternalLinkAndroid({
          billingProgram: 'external-offer',
          launchMode: 'launch-in-external-browser-or-app',
          linkType: 'link-to-digital-content-offer',
          linkUri: link.url,
        }),
      [expect.objectContaining({linkUri: link.url})],
      true,
    ],
    [
      'showAlternativeBillingOnlyInformationDialogAndroid',
      () => IAP.showAlternativeBillingOnlyInformationDialogAndroid(),
      [],
      {responseCode: 0},
    ],
    [
      'showInAppMessagesAndroid',
      () => IAP.showInAppMessagesAndroid(),
      [null],
      {responseCode: 'no-action-needed'},
    ],
    [
      'deepLinkToSubscriptions',
      () => IAP.deepLinkToSubscriptionsAndroid({skuAndroid: 'premium'}),
      [{skuAndroid: 'premium'}],
      null,
    ],
    [
      'deepLinkToSubscriptions',
      () => IAP.deepLinkToSubscriptionsAndroid(),
      [{}],
      null,
    ],
    [
      'deepLinkToSubscriptions',
      () =>
        IAP.deepLinkToSubscriptions({
          skuAndroid: 'premium',
          packageNameAndroid: 'dev.app',
        }),
      [{skuAndroid: 'premium', packageNameAndroid: 'dev.app'}],
      null,
    ],
  ])(
    '%s passes its arguments and result through on Android',
    async (...row) => {
      setPlatform('android');
      const [member, call, sent, result] = row;
      (Iap[member] as jest.Mock).mockResolvedValue(result);
      await expect(call()).resolves.toEqual(result);
      expect(Iap[member]).toHaveBeenCalledWith(...sent);
    },
  );

  it('consumes by token and fills the billing program on Android', async () => {
    setPlatform('android');
    await expect(IAP.consumePurchaseAndroid('token')).resolves.toBe(true);
    expect(Iap.consumePurchaseAndroid).toHaveBeenCalledWith('token');
    await IAP.showBillingProgramInformationDialogAndroid({
      externalTransactionToken: 't',
    });
    expect(Iap.showBillingProgramInformationDialogAndroid).toHaveBeenCalledWith(
      {
        billingProgram: 'billing-choice',
        externalTransactionToken: 't',
      },
    );
  });

  it('tells each platform’s products apart', () => {
    expect(IAP.isProductIOS({platform: 'ios'})).toBe(true);
    expect(IAP.isProductIOS({platform: 'android'})).toBe(false);
    expect(IAP.isProductAndroid({platform: 'android'})).toBe(true);
    expect(IAP.isProductAndroid(null)).toBe(false);
  });

  it('fills Billing Choice defaults on Android', async () => {
    setPlatform('android');
    await IAP.getBillingChoiceInfoAndroid({});
    expect(Iap.getBillingChoiceInfoAndroid).toHaveBeenCalledWith({
      billingProgram: 'billing-choice',
      playBillingChoiceImageLayout: 'rectangular-four-by-one',
      userLocale: null,
    });
    await expect(IAP.acknowledgePurchaseAndroid('token')).resolves.toBe(true);
  });
});
