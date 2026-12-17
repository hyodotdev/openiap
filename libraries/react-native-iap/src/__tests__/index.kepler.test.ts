import * as IAP from '../index.kepler';
import {ErrorCode} from '../types';
import type {PurchaseAndroid, RequestPurchaseProps} from '../types';
import {getVegaIapModule} from '../vega';

jest.mock('../hooks/useIAP', () => ({useIAP: jest.fn()}));
jest.mock('../vega', () => ({
  getVegaIapModule: jest.fn(),
}));

describe('Amazon Vega public API', () => {
  const fetchProductsNative = jest.fn().mockResolvedValue([]);
  const requestPurchaseNative = jest.fn().mockResolvedValue([]);
  const getAvailablePurchasesNative = jest.fn().mockResolvedValue([]);
  const vegaModule = {
    initConnection: jest.fn().mockResolvedValue(true),
    endConnection: jest.fn().mockResolvedValue(true),
    fetchProducts: fetchProductsNative,
    requestPurchase: requestPurchaseNative,
    getAvailablePurchases: getAvailablePurchasesNative,
    finishTransaction: jest.fn().mockResolvedValue(undefined),
    restorePurchases: jest.fn().mockResolvedValue(undefined),
    getActiveSubscriptions: jest.fn().mockResolvedValue([]),
    hasActiveSubscriptions: jest.fn().mockResolvedValue(false),
    addPurchaseUpdatedListener: jest.fn().mockReturnValue(7),
    removePurchaseUpdatedListener: jest.fn(),
    addPurchaseErrorListener: jest.fn(),
    removePurchaseErrorListener: jest.fn(),
    getStorefront: jest.fn().mockResolvedValue('US'),
    verifyPurchaseWithProvider: jest.fn().mockResolvedValue({ok: true}),
    verifyAppOwnership: jest.fn().mockResolvedValue(
      JSON.stringify({
        status: 'unknown',
        reason: 'unsupported',
        storeId: 'amazon',
      }),
    ),
    acknowledgePurchaseAndroid: jest.fn().mockResolvedValue(true),
    consumePurchaseAndroid: jest.fn().mockResolvedValue(true),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (getVegaIapModule as jest.Mock).mockReturnValue(vegaModule);
  });

  it('tells a requested Amazon purchase from a redelivery', async () => {
    const statuses: unknown[] = [];
    const flow = IAP.createPurchaseFlow({
      confirmWithBackend: async () => ({status: 'invalid'}),
      isConsumable: () => true,
    });
    flow.subscribe((outcome) => statuses.push(outcome.status));
    const deliver = vegaModule.addPurchaseUpdatedListener.mock.calls[0][0];
    const purchase = (productId: string) => ({
      id: `receipt-${productId}`,
      productId,
      transactionDate: 1720000000000,
      purchaseToken: `receipt-${productId}`,
      platform: 'android',
      store: 'amazon',
      storeId: 'amazon',
      quantity: 1,
      purchaseState: 'purchased',
      isAutoRenewing: false,
    });

    await IAP.requestPurchase({
      request: {google: {skus: ['fresh']}},
      type: 'in-app',
    });
    deliver(purchase('old'));
    deliver({...purchase('fresh'), transactionDate: Date.now()});
    await new Promise((resolve) => setTimeout(resolve, 0));

    // Amazon keeps a rejected purchase unfinished; only the request offers a rebuy.
    expect(statuses).toEqual([
      {status: 'invalid', recovered: true},
      {status: 'invalid'},
    ]);
    expect(vegaModule.finishTransaction).not.toHaveBeenCalled();
    flow.dispose();
    expect(vegaModule.removePurchaseUpdatedListener).toHaveBeenCalledWith(7);
  });

  it('restores and confirms with IAPKit through the Vega store', async () => {
    getAvailablePurchasesNative.mockResolvedValueOnce([
      {
        id: 'receipt-premium',
        productId: 'premium',
        transactionDate: 1720000000000,
        purchaseToken: 'receipt-premium',
        platform: 'android',
        store: 'amazon',
        storeId: 'amazon',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      },
    ]);
    vegaModule.verifyPurchaseWithProvider.mockResolvedValueOnce({
      provider: 'iapkit',
      iapkit: {
        store: 'amazon',
        storeId: 'amazon',
        environment: 'Production',
        isValid: true,
        state: 'entitled',
        productId: 'premium',
      },
    });
    const flow = IAP.createPurchaseFlow({
      confirmWithBackend: IAP.confirmWithIapkit({apiKey: 'pk'}),
      isConsumable: () => false,
    });

    const outcomes = await flow.recoverPurchases();

    expect(outcomes.map(({status}) => status)).toEqual([
      {status: 'entitled', alreadyGranted: false},
    ]);
    expect(vegaModule.finishTransaction).toHaveBeenCalledTimes(1);
    flow.dispose();
  });

  it('resolves null from the unified openRedeemOfferCode API', async () => {
    await expect(IAP.openRedeemOfferCode()).resolves.toBeNull();
  });

  it('reports external purchase links as unavailable', async () => {
    await expect(IAP.isExternalPurchaseLinkAvailable()).resolves.toBe(false);
    await expect(
      IAP.openExternalPurchaseLink({url: 'https://example.test/checkout'}),
    ).resolves.toEqual({platform: 'android', status: 'unavailable'});
  });

  it('exposes inconclusive app ownership through the Vega entry', async () => {
    await expect(IAP.verifyAppOwnership()).resolves.toEqual({
      status: 'unknown',
      reason: 'unsupported',
      storeId: 'amazon',
    });
    expect(vegaModule.verifyAppOwnership).toHaveBeenCalledWith('{}');
  });

  it("uses the canonical 'in-app' product type", async () => {
    await IAP.fetchProducts({skus: ['coins'], type: 'in-app'});

    expect(fetchProductsNative).toHaveBeenCalledWith(['coins'], 'in-app');
  });

  it('rejects removed product type aliases', async () => {
    await expect(
      // @ts-expect-error 'inapp' is a removed alias the runtime must reject.
      IAP.fetchProducts({skus: ['coins'], type: 'inapp'}),
    ).rejects.toThrow(/Unsupported product type/);
    expect(fetchProductsNative).not.toHaveBeenCalled();
  });

  it('forwards the canonical google purchase request', async () => {
    const request: RequestPurchaseProps = {
      request: {google: {skus: ['coins']}},
      type: 'in-app',
    };

    await IAP.requestPurchase(request);

    expect(requestPurchaseNative).toHaveBeenLastCalledWith({
      type: 'in-app',
      google: {skus: ['coins']},
    });
  });

  it('rejects all without dispatching a purchase', async () => {
    await expect(
      IAP.requestPurchase({
        request: {google: {skus: ['coins']}},
        // @ts-expect-error 'all' is query-only; the runtime must reject it for purchases.
        type: 'all',
      }),
    ).rejects.toMatchObject({
      code: ErrorCode.DeveloperError,
      message: expect.stringMatching(/only supported for product queries/),
    });
    expect(requestPurchaseNative).not.toHaveBeenCalled();
  });

  it('rejects a malformed purchase result instead of returning partial success', async () => {
    requestPurchaseNative.mockResolvedValueOnce([
      {
        id: 'valid',
        productId: 'coins',
        transactionDate: Date.now(),
        store: 'amazon',
        storeId: 'amazon',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      },
      {id: 'malformed'},
    ]);
    const request: RequestPurchaseProps = {
      request: {google: {skus: ['coins']}},
      type: 'in-app',
    };

    await expect(IAP.requestPurchase(request)).rejects.toMatchObject({
      code: 'billing-response-json-parse-error',
    });
  });

  it('rejects a mixed malformed available-purchase list', async () => {
    getAvailablePurchasesNative.mockResolvedValueOnce([
      {
        id: 'valid',
        productId: 'premium',
        transactionDate: Date.now(),
        store: 'amazon',
        storeId: 'amazon',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      },
      {id: 'malformed'},
    ]);

    await expect(IAP.getAvailablePurchases()).rejects.toMatchObject({
      code: 'billing-response-json-parse-error',
    });
  });

  it('rejects an Apple purchase returned by the Vega bridge', async () => {
    getAvailablePurchasesNative.mockResolvedValueOnce([
      {
        id: 'foreign',
        transactionId: 'foreign',
        productId: 'premium',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      },
    ]);

    await expect(IAP.getAvailablePurchases()).rejects.toMatchObject({
      code: 'billing-response-json-parse-error',
    });
  });

  it('reports Vega capabilities and rejects a missing native module', async () => {
    expect(IAP.isNitroReady()).toBe(false);
    expect(IAP.isTVOS()).toBe(false);
    expect(IAP.isMacOS()).toBe(false);
    expect(IAP.isStandardIOS()).toBe(false);

    (getVegaIapModule as jest.Mock).mockReturnValueOnce(undefined);
    await expect(IAP.initConnection()).rejects.toThrow(
      /Amazon Vega IAP module is unavailable/,
    );
  });

  it('forwards connection, subscription, storefront, and provider APIs', async () => {
    await expect(IAP.initConnection()).resolves.toBe(true);
    await expect(IAP.endConnection()).resolves.toBe(true);
    await expect(IAP.getActiveSubscriptions()).resolves.toEqual([]);
    await expect(IAP.hasActiveSubscriptions(['premium'])).resolves.toBe(false);
    await expect(IAP.getStorefront()).resolves.toBe('US');
    await expect(
      IAP.verifyPurchaseWithProvider({
        provider: 'iapkit',
        iapkit: {
          apiKey: 'public-test-key',
          amazon: {receiptId: 'redacted', sandbox: true},
        },
      }),
    ).resolves.toEqual({ok: true});

    expect(vegaModule.initConnection).toHaveBeenCalledWith(null);
    expect(vegaModule.getActiveSubscriptions).toHaveBeenCalledWith(undefined);
    expect(vegaModule.hasActiveSubscriptions).toHaveBeenCalledWith(['premium']);
  });

  it('normalizes product queries and maps subscriptions', async () => {
    fetchProductsNative.mockResolvedValueOnce([
      {
        id: 'premium',
        title: 'Premium',
        description: 'Premium plan',
        type: 'subs',
        displayPrice: '$4.99',
        price: 4.99,
        currency: 'USD',
        platform: 'android',
        subscriptionOfferDetailsAndroid: [],
      },
      {title: 'invalid'},
    ]);

    await expect(
      IAP.fetchProducts({skus: ['premium'], type: 'subs'}),
    ).resolves.toHaveLength(1);
    await IAP.fetchProducts({skus: ['premium'], type: 'all'});
    await IAP.fetchProducts({skus: ['premium']});

    expect(fetchProductsNative.mock.calls.map((call) => call[1])).toEqual([
      'subs',
      'all',
      'in-app',
    ]);
  });

  it('validates purchase and finish requests', async () => {
    await expect(
      IAP.requestPurchase({request: {google: {skus: []}}, type: 'in-app'}),
    ).rejects.toThrow(/must be a non-empty array/);

    requestPurchaseNative.mockResolvedValueOnce(null);
    await expect(
      IAP.requestPurchase({
        request: {google: {skus: ['coins']}},
        type: 'in-app',
      }),
    ).resolves.toBeNull();

    const purchase: PurchaseAndroid = {
      id: 'purchase',
      isAutoRenewing: false,
      productId: 'coins',
      purchaseState: 'purchased',
      quantity: 1,
      store: 'amazon',
      storeId: 'amazon',
      transactionDate: 0,
    };
    await expect(IAP.finishTransaction({purchase})).rejects.toThrow(
      /purchaseToken required/,
    );
    await IAP.finishTransaction({
      purchase: {...purchase, purchaseToken: 'receipt'},
      isConsumable: true,
    });
    expect(vegaModule.finishTransaction).toHaveBeenCalledWith({
      android: {purchaseToken: 'receipt', isConsumable: true},
    });
  });

  it('forwards restore and Android completion helpers', async () => {
    await IAP.restorePurchases();
    await expect(IAP.acknowledgePurchaseAndroid('receipt')).resolves.toBe(true);
    await expect(IAP.consumePurchaseAndroid('receipt')).resolves.toBe(true);

    expect(vegaModule.restorePurchases).toHaveBeenCalledTimes(1);
    expect(vegaModule.acknowledgePurchaseAndroid).toHaveBeenCalledWith(
      'receipt',
    );
    expect(vegaModule.consumePurchaseAndroid).toHaveBeenCalledWith('receipt');
  });

  it('adapts purchase listeners and removes native subscriptions', () => {
    const purchaseListener = jest.fn();
    const subscription = IAP.purchaseUpdatedListener(purchaseListener);
    const nativeListener =
      vegaModule.addPurchaseUpdatedListener.mock.calls[0][0];

    nativeListener({
      id: 'purchase',
      productId: 'coins',
      transactionDate: Date.now(),
      store: 'amazon',
      storeId: 'amazon',
      quantity: 1,
      purchaseState: 'purchased',
      isAutoRenewing: false,
      purchaseToken: 'receipt',
    });
    nativeListener({id: 'invalid'});
    subscription.remove();

    expect(purchaseListener).toHaveBeenCalledTimes(1);
    expect(vegaModule.removePurchaseUpdatedListener).toHaveBeenCalledWith(7);
  });

  it('normalizes purchase errors and removes the same callback', () => {
    const listener = jest.fn();
    const subscription = IAP.purchaseErrorListener(listener);
    const nativeListener = vegaModule.addPurchaseErrorListener.mock.calls[0][0];

    nativeListener({});
    nativeListener({
      code: 'item-unavailable',
      message: 'gone',
      productId: 'premium',
      debugMessage: 'not in catalog',
    });
    subscription.remove();

    const [[fallback], [full]] = listener.mock.calls;
    expect(fallback).toBeInstanceOf(Error);
    expect(fallback.stack).toEqual(expect.any(String));
    expect(fallback).toMatchObject({
      code: 'service-error',
      message: 'Amazon Vega purchase failed',
    });
    expect(full).toBeInstanceOf(Error);
    expect(full).toMatchObject({
      code: 'item-unavailable',
      message: 'gone',
      productId: 'premium',
      debugMessage: 'not in catalog',
    });
    expect(vegaModule.removePurchaseErrorListener).toHaveBeenCalledWith(
      nativeListener,
    );
  });

  it('returns documented iOS fallbacks and rejects unsupported APIs', async () => {
    await expect(IAP.getAppTransactionIOS()).resolves.toBeNull();
    await expect(IAP.getPromotedProductIOS()).resolves.toBeNull();
    await expect(IAP.showManageSubscriptionsIOS()).resolves.toEqual([]);
    await expect(IAP.openRedeemOfferCode()).resolves.toBeNull();

    for (const call of [
      () => IAP.verifyPurchase({}),
      () => IAP.syncIOS(),
      () => IAP.presentExternalPurchaseLinkIOS('https://example.com'),
      () => IAP.deepLinkToSubscriptions({}),
      () => IAP.isBillingProgramAvailableAndroid('external-offer'),
      () => IAP.getBillingChoiceInfoAndroid({}),
      () =>
        IAP.launchExternalLinkAndroid({
          billingProgram: 'external-offer',
          launchMode: 'launch-in-external-browser-or-app',
          linkType: 'link-to-digital-content-offer',
          linkUri: 'https://example.com',
        }),
      () =>
        IAP.createBillingProgramReportingDetailsAndroid({
          program: 'external-offer',
        }),
      () =>
        IAP.showBillingProgramInformationDialogAndroid({
          externalTransactionToken: 'token',
        }),
      () => IAP.showAlternativeBillingOnlyInformationDialogAndroid(),
      () => IAP.showInAppMessagesAndroid({}),
    ]) {
      await expect(call()).rejects.toThrow(/not supported on Amazon Vega/);
    }

    IAP.promotedProductListenerIOS().remove();
    IAP.userChoiceBillingListenerAndroid().remove();
    IAP.developerProvidedBillingListenerAndroid().remove();
    IAP.subscriptionBillingIssueListener().remove();
  });
});
