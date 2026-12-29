import * as nativeRestore from '../../utils/restore-purchases';
/* eslint-disable import/first */
import React, {act} from 'react';
import {createRoot, type Root} from 'test-renderer';

const TestRenderer = {
  create(element: React.ReactElement): Root {
    const root = createRoot();
    root.render(element);
    return root;
  },
};

// Minimal Nitro mock used by index/useIAP under the hood
const mockIap: any = {
  initConnection: jest.fn(async () => true),
  endConnection: jest.fn(async () => true),
  fetchProducts: jest.fn(async () => []),
  getAvailablePurchases: jest.fn(async () => []),
  finishTransaction: jest.fn(async () => true),
  addPurchaseUpdatedListener: jest.fn(),
  removePurchaseUpdatedListener: jest.fn(),
  // Keeps the native handler across clearAllMocks; index attaches it once per module.
  addPurchaseErrorListener: jest.fn((handler: unknown) => {
    mockIap.purchaseErrorHandler = handler;
  }),
  removePurchaseErrorListener: jest.fn(),
  addPromotedProductListenerIOS: jest.fn(),
  removePromotedProductListenerIOS: jest.fn(),
  addSubscriptionBillingIssueListener: jest.fn(),
  removeSubscriptionBillingIssueListener: jest.fn(),
  openRedeemOfferCode: jest.fn(async () => null),
};

jest.mock('react-native-nitro-modules', () => ({
  NitroModules: {
    createHybridObject: jest.fn(() => mockIap),
  },
}));

jest.mock('react-native', () => ({
  Platform: {OS: 'ios', select: (obj: any) => obj.ios},
}));

// Mock is handled through spyOn in beforeEach

// Import after mocks
import * as IAP from '../../index';
import {useIAP} from '../../hooks/useIAP';
import {Platform} from 'react-native';
import type {
  ActiveSubscription,
  FetchProductsResult,
  ProductAndroid,
  ProductSubscriptionAndroid,
  Purchase,
  PurchaseError,
} from '../../types';

const inAppProduct = (
  id: string,
  overrides: Partial<ProductAndroid> = {},
): ProductAndroid => ({
  currency: 'USD',
  description: id,
  displayPrice: '$1.00',
  id,
  nameAndroid: id,
  platform: 'android',
  title: id,
  type: 'in-app',
  ...overrides,
});

const subscriptionProduct = (
  id: string,
  overrides: Partial<ProductSubscriptionAndroid> = {},
): ProductSubscriptionAndroid => ({
  currency: 'USD',
  description: id,
  displayPrice: '$1.00',
  id,
  nameAndroid: id,
  platform: 'android',
  subscriptionOffers: [],
  title: id,
  type: 'subs',
  ...overrides,
});

describe('hooks/useIAP (renderer)', () => {
  afterEach(() => {
    jest.clearAllMocks();
    Reflect.deleteProperty(globalThis, 'RN_IAP_DEV_MODE');
  });

  let capturedPurchaseListener: any;
  let mockFetchProducts: jest.SpiedFunction<typeof IAP.fetchProducts>;
  let mockGetAvailablePurchases: jest.SpiedFunction<
    typeof IAP.getAvailablePurchases
  >;
  let mockGetActiveSubscriptions: jest.SpiedFunction<
    typeof IAP.getActiveSubscriptions
  >;
  let mockHasActiveSubscriptions: jest.SpiedFunction<
    typeof IAP.hasActiveSubscriptions
  >;
  let mockRestorePurchases: jest.SpiedFunction<
    typeof nativeRestore.restorePurchasesNative
  >;

  beforeEach(() => {
    capturedPurchaseListener = undefined;
    jest.spyOn(IAP, 'initConnection').mockResolvedValue(true);
    mockGetAvailablePurchases = jest
      .spyOn(IAP, 'getAvailablePurchases')
      .mockResolvedValue([]);
    mockGetActiveSubscriptions = jest
      .spyOn(IAP, 'getActiveSubscriptions')
      .mockResolvedValue([]);
    mockHasActiveSubscriptions = jest
      .spyOn(IAP, 'hasActiveSubscriptions')
      .mockResolvedValue(false);
    jest.spyOn(IAP, 'finishTransaction').mockResolvedValue(undefined);
    mockFetchProducts = jest.spyOn(IAP, 'fetchProducts').mockResolvedValue([]);
    mockRestorePurchases = jest
      .spyOn(nativeRestore, 'restorePurchasesNative')
      .mockResolvedValue(undefined);
    jest.spyOn(IAP, 'purchaseUpdatedListener').mockImplementation((cb: any) => {
      capturedPurchaseListener = cb;
      return {remove: jest.fn()};
    });
    jest.spyOn(IAP, 'purchaseErrorListener').mockImplementation(() => {
      return {remove: jest.fn()};
    });
    // Avoid native iap call in index.promotedProductListenerIOS
    jest
      .spyOn(IAP, 'promotedProductListenerIOS')
      .mockImplementation(() => ({remove: jest.fn()}));
  });

  it('starts only the current initialization in React Strict Mode', async () => {
    const root = createRoot({isStrictMode: true});

    await act(async () => {
      root.render(
        React.createElement(() => {
          useIAP();
          return null;
        }),
      );
      await Promise.resolve();
    });

    expect(IAP.initConnection).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.unmount();
    });
  });

  it('connects on mount and updates state on purchase events', async () => {
    let api: any;
    const onPurchaseSuccess = jest.fn();
    const Harness = () => {
      api = useIAP({onPurchaseSuccess});
      return null;
    };

    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });

    // Allow effects to run and connection to settle
    await act(async () => {});
    expect(api.connected).toBe(true);
    expect(IAP.initConnection).toBeDefined();

    // Simulate a purchase update coming from native
    const purchase = {
      id: 't1',
      productId: 'p1',
      transactionDate: Date.now(),
      platform: 'ios',
      store: 'apple',
      storeId: 'apple',
      quantity: 1,
      purchaseState: 'purchased',
      isAutoRenewing: false,
    };
    act(() => {
      capturedPurchaseListener?.(purchase);
    });
    await act(async () => {});
    expect(onPurchaseSuccess).toHaveBeenCalledWith(purchase);

    // Ensure finishTransaction wrapper works
    await act(async () => {
      await api.finishTransaction({purchase, isConsumable: false});
    });
    expect(IAP.finishTransaction).toBeDefined();
  });

  it('still delivers purchase success when unmounted while refresh is pending', async () => {
    let resolveActiveSubscriptions: (() => void) | undefined;
    mockGetActiveSubscriptions.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveActiveSubscriptions = () => resolve([]);
        }),
    );

    const onPurchaseSuccess = jest.fn();
    const Harness = () => {
      useIAP({onPurchaseSuccess});
      return null;
    };

    let renderer: ReturnType<typeof TestRenderer.create>;
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {});

    const purchase = {
      id: 't1',
      productId: 'p1',
      transactionDate: Date.now(),
      platform: 'ios',
      store: 'apple',
      storeId: 'apple',
      quantity: 1,
      purchaseState: 'purchased',
      isAutoRenewing: false,
    };
    if (!capturedPurchaseListener) {
      throw new Error('purchase listener was not initialized');
    }

    const purchaseUpdate = capturedPurchaseListener(purchase);

    if (!resolveActiveSubscriptions) {
      throw new Error('active subscriptions resolver was not initialized');
    }
    const resolvePendingActiveSubscriptions = resolveActiveSubscriptions;

    expect(onPurchaseSuccess).toHaveBeenCalledTimes(1);
    expect(onPurchaseSuccess).toHaveBeenCalledWith(
      expect.objectContaining({id: 't1', productId: 'p1'}),
    );

    await act(async () => {
      renderer.unmount();
    });

    await act(async () => {
      resolvePendingActiveSubscriptions();
      await purchaseUpdate;
    });

    // The pending state refresh does not redeliver the purchase callback.
    expect(onPurchaseSuccess).toHaveBeenCalledTimes(1);
    expect(onPurchaseSuccess).toHaveBeenCalledWith(
      expect.objectContaining({id: 't1', productId: 'p1'}),
    );
  });

  it('refreshes purchase state when onPurchaseSuccess throws', async () => {
    const callbackError = new Error('host callback failed');
    const onPurchaseSuccess = jest.fn(() => {
      throw callbackError;
    });
    const consoleError = jest.spyOn(console, 'error').mockImplementation();
    const Harness = () => {
      useIAP({onPurchaseSuccess});
      return null;
    };

    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {});
    mockGetActiveSubscriptions.mockClear();
    mockGetAvailablePurchases.mockClear();

    if (!capturedPurchaseListener) {
      throw new Error('purchase listener was not initialized');
    }
    await act(async () => {
      await capturedPurchaseListener({id: 't1', productId: 'p1'});
    });

    expect(onPurchaseSuccess).toHaveBeenCalledTimes(1);
    expect(mockGetActiveSubscriptions).toHaveBeenCalledTimes(1);
    expect(mockGetAvailablePurchases).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith(
      '[RN-IAP]',
      '[useIAP] onPurchaseSuccess failed:',
      callbackError,
    );
    consoleError.mockRestore();
  });

  it('refreshes purchase state when onPurchaseSuccess rejects', async () => {
    const callbackError = new Error('async host callback failed');
    const onPurchaseSuccess = jest.fn(async () => {
      throw callbackError;
    });
    const consoleError = jest.spyOn(console, 'error').mockImplementation();
    const Harness = () => {
      useIAP({onPurchaseSuccess});
      return null;
    };

    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {});
    mockGetActiveSubscriptions.mockClear();
    mockGetAvailablePurchases.mockClear();

    if (!capturedPurchaseListener) {
      throw new Error('purchase listener was not initialized');
    }
    await act(async () => {
      await capturedPurchaseListener({id: 't1', productId: 'p1'});
    });

    expect(onPurchaseSuccess).toHaveBeenCalledTimes(1);
    expect(mockGetActiveSubscriptions).toHaveBeenCalledTimes(2);
    expect(mockGetAvailablePurchases).toHaveBeenCalledTimes(2);
    expect(consoleError).toHaveBeenCalledWith(
      '[RN-IAP]',
      '[useIAP] onPurchaseSuccess failed:',
      callbackError,
    );
    consoleError.mockRestore();
  });

  it.each([
    ['refreshes again once an async onPurchaseSuccess is done', false, 2],
    ['stops refreshing once the hook unmounts', true, 1],
  ])('%s', async (_label, unmounts, refreshes) => {
    let finish: () => void = () => {};
    const onPurchaseSuccess = () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      });
    const Harness = () => {
      useIAP({onPurchaseSuccess});
      return null;
    };
    let renderer: ReturnType<typeof TestRenderer.create> | undefined;
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(Harness));
    });
    mockGetAvailablePurchases.mockClear();

    let delivery: unknown;
    await act(async () => {
      delivery = capturedPurchaseListener?.({id: 't1', productId: 'p1'});
    });
    expect(mockGetAvailablePurchases).toHaveBeenCalledTimes(1);

    if (unmounts) await act(async () => renderer?.unmount());
    await act(async () => {
      finish();
      await delivery;
    });
    expect(mockGetAvailablePurchases).toHaveBeenCalledTimes(refreshes);
  });

  it.each([
    ['at once', undefined],
    ['later', () => new Promise<void>((resolve) => setTimeout(resolve, 0))],
  ])('keeps the lists onPurchaseSuccess read %s', async (_, wait) => {
    let hook: ReturnType<typeof useIAP> | undefined;
    const bought = {transactionDate: 1, transactionId: 't0'};
    mockGetAvailablePurchases.mockImplementation(async (options) =>
      options?.onlyIncludeActiveItemsIOS
        ? []
        : [
            {
              ...bought,
              id: 'coins',
              isAutoRenewing: false,
              platform: 'ios',
              productId: 'coins',
              purchaseState: 'purchased',
              quantity: 1,
              store: 'apple',
              storeId: 'apple',
            },
          ],
    );
    mockGetActiveSubscriptions.mockImplementation(async (ids) =>
      (ids ?? ['pro', 'other']).map((productId) => ({
        ...bought,
        isActive: true,
        productId,
      })),
    );
    const onPurchaseSuccess = async () => {
      const both = () =>
        Promise.all([
          hook?.getAvailablePurchases({onlyIncludeActiveItemsIOS: false}),
          hook?.getActiveSubscriptions(['pro']),
        ]);
      await (wait ? wait().then(both) : both());
    };
    const Harness = () => {
      const value = useIAP({onPurchaseSuccess});
      React.useEffect(() => {
        hook = value;
      });
      return null;
    };
    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {
      await capturedPurchaseListener?.({id: 't1', productId: 'p1'});
    });

    expect(hook?.availablePurchases.map(({id}) => id)).toEqual(['coins']);
    expect(hook?.activeSubscriptions.map(({productId}) => productId)).toEqual([
      'pro',
    ]);
  });

  it('reports a post-purchase refresh failure after delivering success', async () => {
    const refreshError = new Error('refresh failed');
    const onPurchaseSuccess = jest.fn();
    const consoleWarn = jest.spyOn(console, 'warn').mockImplementation();
    const Harness = () => {
      useIAP({onPurchaseSuccess});
      return null;
    };

    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {});
    mockGetActiveSubscriptions.mockClear();
    mockGetAvailablePurchases.mockClear();
    mockGetActiveSubscriptions.mockRejectedValueOnce(refreshError);

    if (!capturedPurchaseListener) {
      throw new Error('purchase listener was not initialized');
    }
    await act(async () => {
      await capturedPurchaseListener({id: 't1', productId: 'p1'});
    });

    expect(onPurchaseSuccess).toHaveBeenCalledTimes(1);
    expect(mockGetActiveSubscriptions).toHaveBeenCalledTimes(1);
    expect(mockGetAvailablePurchases).toHaveBeenCalledTimes(1);
    expect(consoleWarn).toHaveBeenCalledWith(
      '[RN-IAP]',
      '[useIAP] post-purchase refresh failed:',
      refreshError,
    );
    consoleWarn.mockRestore();
  });

  it('requestPurchase calls root API and returns void', async () => {
    const mockRequestPurchase = jest
      .spyOn(IAP, 'requestPurchase')
      .mockResolvedValue(null);

    let api: any;
    const Harness = () => {
      api = useIAP();
      return null;
    };

    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {});

    await act(async () => {
      const result = await api.requestPurchase({sku: 'product1'});
      expect(result).toBeUndefined();
    });

    expect(mockRequestPurchase).toHaveBeenCalledWith({sku: 'product1'});
  });

  it('restores listeners before requestPurchase after a failed connection', async () => {
    jest
      .spyOn(IAP, 'initConnection')
      .mockRejectedValueOnce(new Error('store unavailable'));
    jest.spyOn(IAP, 'requestPurchase').mockResolvedValue(null);
    const onPurchaseSuccess = jest.fn();
    let api: ReturnType<typeof useIAP> | undefined;
    const Harness = () => {
      api = useIAP({onPurchaseSuccess, onError: jest.fn()});
      return null;
    };

    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {});
    expect(IAP.purchaseUpdatedListener).not.toHaveBeenCalled();

    // The app recovers through the module-level API, not the hook's reconnect.
    await act(async () => {
      await api!.requestPurchase({
        request: {apple: {sku: 'premium'}},
        type: 'in-app',
      });
    });
    expect(IAP.purchaseUpdatedListener).toHaveBeenCalledTimes(1);

    await act(async () => {
      await capturedPurchaseListener({id: 't1', productId: 'premium'});
    });
    expect(onPurchaseSuccess).toHaveBeenCalledTimes(1);
  });

  it('exposes openRedeemOfferCode as the root cross-platform API', async () => {
    let api: any;
    const Harness = () => {
      api = useIAP();
      return null;
    };

    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {});

    expect(api.openRedeemOfferCode).toBe(IAP.openRedeemOfferCode);
  });

  it('exposes the external purchase link APIs from the root', async () => {
    let api: any;
    const Harness = () => {
      api = useIAP();
      return null;
    };

    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {});

    expect(api.isExternalPurchaseLinkAvailable).toBe(
      IAP.isExternalPurchaseLinkAvailable,
    );
    expect(api.openExternalPurchaseLink).toBe(IAP.openExternalPurchaseLink);
  });

  it('does not log product offer tokens', async () => {
    Object.assign(globalThis, {RN_IAP_DEV_MODE: true});
    const debug = jest.spyOn(console, 'debug').mockImplementation();
    mockFetchProducts.mockResolvedValueOnce([
      inAppProduct('product1', {
        discountOffers: [
          {
            currency: 'USD',
            displayPrice: '$0.50',
            offerTokenAndroid: 'secret-token',
            price: 0.5,
            type: 'one-time',
          },
        ],
      }),
    ]);

    let api: any;
    const Harness = () => {
      api = useIAP();
      return null;
    };
    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {
      await api.fetchProducts({skus: ['product1']});
    });

    expect(debug).toHaveBeenCalledWith(
      '[RN-IAP Debug]',
      '[useIAP] fetchProducts count:',
      1,
    );
    expect(debug.mock.calls.flat(Infinity).join(' ')).not.toContain(
      'secret-token',
    );
    debug.mockRestore();
  });

  it('refreshes an existing product when it is fetched again', async () => {
    mockFetchProducts
      .mockResolvedValueOnce([
        inAppProduct('product1', {displayPrice: '$1.00'}),
      ])
      .mockResolvedValueOnce([
        inAppProduct('product1', {displayPrice: '$2.00'}),
      ]);

    let api: any;
    const Harness = () => {
      api = useIAP();
      return null;
    };
    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {});
    await act(async () => {
      await api.fetchProducts({skus: ['product1']});
    });
    expect(api.products).toEqual([
      expect.objectContaining({id: 'product1', displayPrice: '$1.00'}),
    ]);

    await act(async () => {
      await api.fetchProducts({skus: ['product1']});
    });
    expect(api.products).toEqual([
      expect.objectContaining({id: 'product1', displayPrice: '$2.00'}),
    ]);
  });

  it('refreshes an existing subscription when it is fetched again', async () => {
    mockFetchProducts
      .mockResolvedValueOnce([
        subscriptionProduct('subscription1', {displayPrice: '$1.00'}),
      ])
      .mockResolvedValueOnce([
        subscriptionProduct('subscription1', {displayPrice: '$2.00'}),
      ]);

    let api: any;
    const Harness = () => {
      api = useIAP();
      return null;
    };
    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });

    await act(async () => {
      await api.fetchProducts({skus: ['subscription1'], type: 'subs'});
      await api.fetchProducts({skus: ['subscription1'], type: 'subs'});
    });

    expect(api.subscriptions).toEqual([
      expect.objectContaining({id: 'subscription1', displayPrice: '$2.00'}),
    ]);
  });

  it('refreshes products and subscriptions fetched together', async () => {
    mockFetchProducts
      .mockResolvedValueOnce([
        inAppProduct('product1', {displayPrice: '$1.00'}),
        subscriptionProduct('subscription1', {displayPrice: '$2.00'}),
      ])
      .mockResolvedValueOnce([
        inAppProduct('product1', {displayPrice: '$3.00'}),
        subscriptionProduct('subscription1', {displayPrice: '$4.00'}),
      ]);

    let api: any;
    const Harness = () => {
      api = useIAP();
      return null;
    };
    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });

    await act(async () => {
      await api.fetchProducts({
        skus: ['product1', 'subscription1'],
        type: 'all',
      });
      await api.fetchProducts({
        skus: ['product1', 'subscription1'],
        type: 'all',
      });
    });

    expect(api.products).toEqual([
      expect.objectContaining({id: 'product1', displayPrice: '$3.00'}),
    ]);
    expect(api.subscriptions).toEqual([
      expect.objectContaining({id: 'subscription1', displayPrice: '$4.00'}),
    ]);
  });

  it('ignores an older all-products response for the same SKUs', async () => {
    let resolveFirst: ((value: FetchProductsResult) => void) | undefined;
    let resolveSecond: ((value: FetchProductsResult) => void) | undefined;
    mockFetchProducts
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          }),
      );

    let api: any;
    const Harness = () => {
      api = useIAP();
      return null;
    };
    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });

    let firstFetch: Promise<void>;
    let secondFetch: Promise<void>;
    act(() => {
      firstFetch = api.fetchProducts({
        skus: ['product1', 'subscription1'],
        type: 'all',
      });
      secondFetch = api.fetchProducts({
        skus: ['product1', 'subscription1'],
        type: 'all',
      });
    });

    await act(async () => {
      resolveSecond?.([
        inAppProduct('product1', {displayPrice: '$3.00'}),
        subscriptionProduct('subscription1', {displayPrice: '$4.00'}),
      ]);
      await secondFetch!;
    });

    await act(async () => {
      resolveFirst?.([
        inAppProduct('product1', {displayPrice: '$1.00'}),
        subscriptionProduct('subscription1', {displayPrice: '$2.00'}),
      ]);
      await firstFetch!;
    });

    expect(api.products).toEqual([
      expect.objectContaining({id: 'product1', displayPrice: '$3.00'}),
    ]);
    expect(api.subscriptions).toEqual([
      expect.objectContaining({id: 'subscription1', displayPrice: '$4.00'}),
    ]);
  });

  it('keeps an older result when the newer overlapping fetch fails or omits it', async () => {
    let resolveFirst: ((value: FetchProductsResult) => void) | undefined;
    mockFetchProducts
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce([inAppProduct('product2')]);

    let api: any;
    const Harness = () => {
      api = useIAP();
      return null;
    };
    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });

    const request = {skus: ['product1', 'product2']};
    await act(async () => {
      const first = api.fetchProducts(request);
      await expect(api.fetchProducts(request)).rejects.toThrow('network');
      await api.fetchProducts(request);
      resolveFirst?.([inAppProduct('product1')]);
      await first;
    });

    expect(api.products.map(({id}: {id: string}) => id).sort()).toEqual([
      'product1',
      'product2',
    ]);
  });

  it('delegates product fetches while the hook is disconnected', async () => {
    jest.spyOn(IAP, 'initConnection').mockResolvedValueOnce(false);
    mockFetchProducts.mockResolvedValueOnce([inAppProduct('product1')]);

    let api: any;
    const Harness = () => {
      api = useIAP();
      return null;
    };
    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {});
    expect(api.connected).toBe(false);

    await act(async () => {
      await api.fetchProducts({skus: ['product1']});
    });

    expect(mockFetchProducts).toHaveBeenCalledWith({
      skus: ['product1'],
      type: 'in-app',
    });
    expect(api.products).toEqual([expect.objectContaining({id: 'product1'})]);
  });

  it('surfaces the native error when fetching while disconnected', async () => {
    const originalPlatform = Platform.OS;
    Object.assign(Platform, {OS: 'android'});
    const notConnected = new Error('Billing client not ready');
    try {
      jest.spyOn(IAP, 'initConnection').mockResolvedValueOnce(false);
      mockFetchProducts.mockRejectedValueOnce(notConnected);

      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };
      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});
      expect(api.connected).toBe(false);

      let thrown: unknown;
      await act(async () => {
        try {
          await api.fetchProducts({skus: ['product1']});
        } catch (error) {
          thrown = error;
        }
      });

      expect(onError).toHaveBeenCalledWith(notConnected);
      expect(thrown).toBe(notConnected);
      expect(api.products).toEqual([]);
    } finally {
      Object.assign(Platform, {OS: originalPlatform});
    }
  });

  describe('onError callback', () => {
    it('calls onError when fetchProducts fails', async () => {
      const fetchError = new Error('Network error fetching products');
      mockFetchProducts.mockRejectedValueOnce(fetchError);

      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      let thrown: unknown;
      await act(async () => {
        try {
          await api.fetchProducts({skus: ['product1']});
        } catch (error) {
          thrown = error;
        }
      });

      expect(onError).toHaveBeenCalledWith(fetchError);
      expect(thrown).toBe(fetchError);
    });

    it('calls onError when getAvailablePurchases fails', async () => {
      const purchaseError = new Error('Failed to get purchases');
      mockGetAvailablePurchases.mockRejectedValueOnce(purchaseError);

      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      let thrown: unknown;
      await act(async () => {
        try {
          await api.getAvailablePurchases();
        } catch (error) {
          thrown = error;
        }
      });

      expect(onError).toHaveBeenCalledWith(purchaseError);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(thrown).toBe(purchaseError);
    });

    it('calls onError when getActiveSubscriptions fails', async () => {
      const subscriptionError = new Error('Failed to get subscriptions');
      mockGetActiveSubscriptions.mockRejectedValueOnce(subscriptionError);

      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      let thrown: unknown;
      await act(async () => {
        try {
          await api.getActiveSubscriptions();
        } catch (error) {
          thrown = error;
        }
      });

      expect(onError).toHaveBeenCalledWith(subscriptionError);
      expect(thrown).toBe(subscriptionError);
    });

    it('calls onError when hasActiveSubscriptions fails', async () => {
      const hasSubsError = new Error('Failed to check subscriptions');
      mockHasActiveSubscriptions.mockRejectedValueOnce(hasSubsError);

      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      let thrown: unknown;
      await act(async () => {
        try {
          await api.hasActiveSubscriptions();
        } catch (error) {
          thrown = error;
        }
      });

      expect(onError).toHaveBeenCalledWith(hasSubsError);
      expect(thrown).toBe(hasSubsError);
    });

    it('calls onError when restorePurchases fails (provider error on iOS)', async () => {
      mockRestorePurchases.mockRejectedValueOnce(
        new Error('Failed to restore'),
      );

      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      let thrown: unknown;
      await act(async () => {
        try {
          await api.restorePurchases();
        } catch (error) {
          thrown = error;
        }
      });

      expect(mockRestorePurchases).toHaveBeenCalled();
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(thrown);
      expect(thrown).toMatchObject({
        code: IAP.ErrorCode.Unknown,
        message: 'Failed to restore',
      });
      expect(mockGetAvailablePurchases).not.toHaveBeenCalled();
    });

    it('keeps the native error code on a cancelled restore', async () => {
      mockRestorePurchases.mockRejectedValueOnce(
        Object.assign(new Error('User cancelled'), {
          code: IAP.ErrorCode.UserCancelled,
        }),
      );

      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      let thrown: unknown;
      await act(async () => {
        try {
          await api.restorePurchases();
        } catch (error) {
          thrown = error;
        }
      });

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(thrown);
      expect(thrown).toMatchObject({code: IAP.ErrorCode.UserCancelled});
      expect(IAP.isUserCancelledError(thrown)).toBe(true);
      expect(mockGetAvailablePurchases).not.toHaveBeenCalled();
    });

    it('rejects when restorePurchases rejects an incomplete provider restore', async () => {
      mockRestorePurchases.mockRejectedValueOnce(
        Object.assign(new Error('Store purchase restore did not complete'), {
          code: IAP.ErrorCode.SyncError,
        }),
      );

      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      let thrown: unknown;
      await act(async () => {
        try {
          await api.restorePurchases();
        } catch (error) {
          thrown = error;
        }
      });

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(thrown);
      expect(thrown).toMatchObject({
        code: IAP.ErrorCode.SyncError,
        message: 'Store purchase restore did not complete',
      });
      expect(mockGetAvailablePurchases).not.toHaveBeenCalled();
    });

    it('calls onError when restorePurchases fails (getAvailablePurchases error)', async () => {
      const purchaseError = new Error('Failed to get purchases after restore');
      mockGetAvailablePurchases.mockRejectedValueOnce(purchaseError);

      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      let thrown: unknown;
      await act(async () => {
        try {
          await api.restorePurchases();
        } catch (error) {
          thrown = error;
        }
      });

      expect(onError).toHaveBeenCalledWith(purchaseError);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(thrown).toBe(purchaseError);
    });

    it('restorePurchases calls the provider then refreshes available purchases on iOS', async () => {
      let api: any;
      const Harness = () => {
        api = useIAP();
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      await act(async () => {
        await api.restorePurchases();
      });

      expect(mockRestorePurchases).toHaveBeenCalled();
      expect(mockGetAvailablePurchases).toHaveBeenCalledTimes(1);
    });

    it('publishes only the latest available-purchases read', async () => {
      let api: any;
      const Harness = () => {
        api = useIAP();
        return null;
      };
      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      const listed = (id: string) => ({id, productId: id}) as Purchase;
      let resolveOlder: (purchases: Purchase[]) => void = () => {};
      mockGetAvailablePurchases
        .mockImplementationOnce(
          () =>
            new Promise<Purchase[]>((resolve) => {
              resolveOlder = resolve;
            }),
        )
        .mockResolvedValueOnce([listed('newer')]);
      await act(async () => {
        const older = api.getAvailablePurchases();
        await api.getAvailablePurchases();
        resolveOlder([listed('older')]);
        await older;
      });

      expect(api.availablePurchases).toEqual([listed('newer')]);
    });

    it('publishes an older read when the newer one fails', async () => {
      let api: any;
      const Harness = () => {
        api = useIAP({onError: () => {}});
        return null;
      };
      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      const owned = {id: 'owned', productId: 'owned'} as Purchase;
      let resolveOlder: (purchases: Purchase[]) => void = () => {};
      mockGetAvailablePurchases
        .mockImplementationOnce(
          () =>
            new Promise<Purchase[]>((resolve) => {
              resolveOlder = resolve;
            }),
        )
        .mockRejectedValueOnce(new Error('store unavailable'));
      await act(async () => {
        const older = api.getAvailablePurchases();
        await expect(api.getAvailablePurchases()).rejects.toThrow(
          'store unavailable',
        );
        resolveOlder([owned]);
        await older;
      });

      expect(api.availablePurchases).toEqual([owned]);
    });

    it('publishes only the latest active-subscriptions read', async () => {
      let api: any;
      const Harness = () => {
        api = useIAP();
        return null;
      };
      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      const active = (productId: string) =>
        ({productId, isActive: true}) as ActiveSubscription;
      let resolveOlder: (
        subscriptions: ActiveSubscription[],
      ) => void = () => {};
      mockGetActiveSubscriptions
        .mockImplementationOnce(
          () =>
            new Promise<ActiveSubscription[]>((resolve) => {
              resolveOlder = resolve;
            }),
        )
        .mockResolvedValueOnce([active('premium_yearly')]);
      await act(async () => {
        const older = api.getActiveSubscriptions();
        await api.getActiveSubscriptions();
        resolveOlder([active('premium_monthly')]);
        await older;
      });

      expect(api.activeSubscriptions).toEqual([active('premium_yearly')]);
    });

    it('drops a read that started before a purchase arrived', async () => {
      let api: any;
      const Harness = () => {
        api = useIAP();
        return null;
      };
      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      const listed = (id: string) => ({id, productId: id}) as Purchase;
      const active = (productId: string) =>
        ({productId, isActive: true}) as ActiveSubscription;
      let resolveOlder: (purchases: Purchase[]) => void = () => {};
      let resolveOlderActive: (
        subscriptions: ActiveSubscription[],
      ) => void = () => {};
      let resolveActive: () => void = () => {};
      mockGetAvailablePurchases
        .mockImplementationOnce(
          () =>
            new Promise<Purchase[]>((resolve) => {
              resolveOlder = resolve;
            }),
        )
        .mockResolvedValueOnce([listed('after-purchase')]);
      mockGetActiveSubscriptions
        .mockImplementationOnce(
          () =>
            new Promise<ActiveSubscription[]>((resolve) => {
              resolveOlderActive = resolve;
            }),
        )
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveActive = () => resolve([active('premium_yearly')]);
            }),
        );

      let older: Promise<void> = Promise.resolve();
      let olderActive: Promise<unknown> = Promise.resolve();
      let delivery: Promise<void> = Promise.resolve();
      await act(async () => {
        older = api.getAvailablePurchases();
        olderActive = api.getActiveSubscriptions();
        delivery = capturedPurchaseListener(listed('after-purchase'));
      });
      await act(async () => {
        resolveOlder([listed('before-purchase')]);
        resolveOlderActive([active('premium_monthly')]);
        await older;
        await olderActive;
      });
      expect(api.availablePurchases).toEqual([]);
      expect(api.activeSubscriptions).toEqual([]);

      await act(async () => {
        resolveActive();
        await delivery;
      });
      expect(api.availablePurchases).toEqual([listed('after-purchase')]);
      expect(api.activeSubscriptions).toEqual([active('premium_yearly')]);
    });

    it('does not call onError when operations succeed', async () => {
      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      await act(async () => {
        await api.fetchProducts({skus: ['product1']});
        await api.getAvailablePurchases();
        await api.getActiveSubscriptions();
        await api.hasActiveSubscriptions();
      });

      expect(onError).not.toHaveBeenCalled();
    });

    it('converts non-Error objects to Error in onError callback', async () => {
      const stringError = 'String error message';
      mockFetchProducts.mockRejectedValueOnce(stringError);

      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      let thrown: unknown;
      await act(async () => {
        try {
          await api.fetchProducts({skus: ['product1']});
        } catch (error) {
          thrown = error;
        }
      });

      expect(onError).toHaveBeenCalledWith(expect.any(Error));
      expect(onError.mock.calls[0][0].message).toBe(stringError);
      expect(thrown).toBe(stringError);
    });

    it('calls onError when initConnection fails', async () => {
      const initError = new Error('Failed to initialize connection');
      jest.spyOn(IAP, 'initConnection').mockRejectedValueOnce(initError);

      const onError = jest.fn();
      const Harness = () => {
        useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });

      // Wait for initConnection to be called and fail
      await act(async () => {});

      expect(onError).toHaveBeenCalledWith(initError);
    });

    it('does not throw unhandled exception when initConnection fails with onError', async () => {
      const initError = new Error('Store unavailable');
      jest.spyOn(IAP, 'initConnection').mockRejectedValueOnce(initError);

      const onError = jest.fn();
      const Harness = () => {
        useIAP({onError});
        return null;
      };

      // This should not throw an unhandled promise rejection
      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });

      await act(async () => {});

      // onError should be called, error should be handled gracefully
      expect(onError).toHaveBeenCalledWith(initError);
    });

    it('handles initConnection failure without onError callback', async () => {
      const initError = new Error('Connection failed');
      const initConnectionSpy = jest
        .spyOn(IAP, 'initConnection')
        .mockRejectedValueOnce(initError);

      // No onError callback - should not throw unhandled exception
      const Harness = () => {
        useIAP();
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });

      await act(async () => {});

      // Test passes if no unhandled exception is thrown
      expect(initConnectionSpy).toHaveBeenCalled();
    });
  });

  describe('purchase error events', () => {
    const captureErrorListener = (): {
      current: ((error: PurchaseError) => void) | undefined;
    } => {
      const holder: {current: ((error: PurchaseError) => void) | undefined} = {
        current: undefined,
      };
      jest
        .spyOn(IAP, 'purchaseErrorListener')
        .mockImplementation((listener) => {
          holder.current = listener;
          return {remove: jest.fn()};
        });
      return holder;
    };

    it('forwards a developer-error event to onPurchaseError', async () => {
      const holder = captureErrorListener();
      const onPurchaseError = jest.fn();
      const Harness = () => {
        useIAP({onPurchaseError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      const developerError = {
        code: IAP.ErrorCode.DeveloperError,
        message:
          'Info.plist dev.hyo.openiap.PROVIDER must name a linked provider.',
      };
      act(() => {
        holder.current?.(developerError);
      });

      expect(onPurchaseError).toHaveBeenCalledWith(developerError);
    });

    it('drops init-connection events while disconnected but keeps developer-error', async () => {
      const holder = captureErrorListener();
      const onPurchaseError = jest.fn();
      let api: any;
      const Harness = () => {
        api = useIAP({onPurchaseError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      jest.spyOn(IAP, 'initConnection').mockResolvedValueOnce(false);
      await act(async () => {
        await api.reconnect();
      });
      expect(api.connected).toBe(false);

      act(() => {
        holder.current?.({
          code: IAP.ErrorCode.InitConnection,
          message: 'Failed to initialize billing connection',
        });
      });
      expect(onPurchaseError).not.toHaveBeenCalled();

      const developerError = {
        code: IAP.ErrorCode.DeveloperError,
        message:
          'Info.plist dev.hyo.openiap.PROVIDER must name a linked provider.',
      };
      act(() => {
        holder.current?.(developerError);
      });
      expect(onPurchaseError).toHaveBeenCalledWith(developerError);
    });

    it('hands onPurchaseError the same Error the native event becomes', async () => {
      // The real listener this time, so the native event goes through index.
      jest.mocked(IAP.purchaseErrorListener).mockRestore();
      const onPurchaseError = jest.fn();
      const Harness = () => {
        useIAP({onPurchaseError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      act(() => {
        mockIap.purchaseErrorHandler({
          code: 'item-unavailable',
          message: 'gone',
          productId: 'premium',
        });
      });

      const delivered = onPurchaseError.mock.calls[0][0];
      expect(delivered).toBeInstanceOf(Error);
      expect(delivered.stack).toEqual(expect.any(String));
      expect(delivered).toMatchObject({
        code: IAP.ErrorCode.ItemUnavailable,
        message: 'gone',
        productId: 'premium',
      });
    });
  });

  describe('reconnect', () => {
    it('reconnects and returns true on success', async () => {
      let api: any;
      const Harness = () => {
        api = useIAP();
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      // Reset mock to track reconnect call
      (IAP.initConnection as jest.Mock).mockClear();
      jest.spyOn(IAP, 'initConnection').mockResolvedValue(true);

      let result: boolean | undefined;
      await act(async () => {
        result = await api.reconnect();
      });

      expect(result).toBe(true);
      expect(api.connected).toBe(true);
    });

    it('returns false and sets connected=false when initConnection returns false', async () => {
      let api: any;
      const Harness = () => {
        api = useIAP();
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      jest.spyOn(IAP, 'initConnection').mockResolvedValueOnce(false);

      let result: boolean | undefined;
      await act(async () => {
        result = await api.reconnect();
      });

      expect(result).toBe(false);
      expect(api.connected).toBe(false);
    });

    it('calls onError and returns false when reconnect fails', async () => {
      const reconnectError = new Error('Reconnect failed');

      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      jest.spyOn(IAP, 'initConnection').mockRejectedValueOnce(reconnectError);

      let result: boolean | undefined;
      await act(async () => {
        result = await api.reconnect();
      });

      expect(result).toBe(false);
      expect(onError).toHaveBeenCalledWith(reconnectError);
    });

    it('does not throw when reconnect fails without onError', async () => {
      let api: any;
      const Harness = () => {
        api = useIAP();
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      jest
        .spyOn(IAP, 'initConnection')
        .mockRejectedValueOnce(new Error('fail'));

      let result: boolean | undefined;
      await act(async () => {
        result = await api.reconnect();
      });

      expect(result).toBe(false);
    });

    it('ignores an older reconnect failure after a newer success', async () => {
      let api: any;
      const onError = jest.fn();
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      let rejectFirst: ((reason: Error) => void) | undefined;
      let resolveSecond: ((value: boolean) => void) | undefined;
      jest
        .spyOn(IAP, 'initConnection')
        .mockImplementationOnce(
          () =>
            new Promise((_, reject) => {
              rejectFirst = reject;
            }),
        )
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveSecond = resolve;
            }),
        );

      let firstReconnect: Promise<boolean>;
      let secondReconnect: Promise<boolean>;
      act(() => {
        firstReconnect = api.reconnect();
        secondReconnect = api.reconnect();
      });

      await act(async () => {
        resolveSecond?.(true);
        await secondReconnect!;
      });
      expect(api.connected).toBe(true);

      await act(async () => {
        rejectFirst?.(new Error('stale reconnect failed'));
        expect(await firstReconnect!).toBe(false);
      });

      expect(api.connected).toBe(true);
      expect(onError).not.toHaveBeenCalled();
    });

    it('ignores an older reconnect success after a newer success', async () => {
      let api: any;
      const Harness = () => {
        api = useIAP();
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      (IAP.purchaseUpdatedListener as jest.Mock).mockClear();
      (IAP.purchaseErrorListener as jest.Mock).mockClear();

      let resolveFirst: ((value: boolean) => void) | undefined;
      let resolveSecond: ((value: boolean) => void) | undefined;
      jest
        .spyOn(IAP, 'initConnection')
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveFirst = resolve;
            }),
        )
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveSecond = resolve;
            }),
        );

      let firstReconnect: Promise<boolean>;
      let secondReconnect: Promise<boolean>;
      act(() => {
        firstReconnect = api.reconnect();
        secondReconnect = api.reconnect();
      });

      await act(async () => {
        resolveSecond?.(true);
        expect(await secondReconnect!).toBe(true);
      });
      expect(api.connected).toBe(true);
      // The mounted hook's listeners stay registered; reconnect adds none.
      expect(IAP.purchaseUpdatedListener).not.toHaveBeenCalled();
      expect(IAP.purchaseErrorListener).not.toHaveBeenCalled();

      await act(async () => {
        resolveFirst?.(true);
        expect(await firstReconnect!).toBe(false);
      });

      expect(api.connected).toBe(true);
      expect(IAP.purchaseUpdatedListener).not.toHaveBeenCalled();
      expect(IAP.purchaseErrorListener).not.toHaveBeenCalled();
    });

    it('keeps purchase listeners across endConnection and reconnect', async () => {
      let api: any;
      const onPurchaseSuccess = jest.fn();
      const Harness = () => {
        api = useIAP({onPurchaseSuccess});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      // purchaseUpdatedListener should have been called during init
      expect(IAP.purchaseUpdatedListener).toHaveBeenCalled();

      await IAP.endConnection();
      (IAP.purchaseUpdatedListener as jest.Mock).mockClear();
      jest.spyOn(IAP, 'initConnection').mockResolvedValueOnce(true);

      await act(async () => {
        await api.reconnect();
      });

      expect(api.connected).toBe(true);
      expect(IAP.purchaseUpdatedListener).not.toHaveBeenCalled();

      const purchase = {
        id: 'after-reconnect',
        productId: 'premium',
        transactionDate: Date.now(),
        platform: 'ios',
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };
      act(() => {
        capturedPurchaseListener?.(purchase);
      });
      await act(async () => {});
      expect(onPurchaseSuccess).toHaveBeenCalledWith(purchase);
    });
  });

  describe('listener registration ordering (issue #166)', () => {
    it('registers purchase listeners after initConnection succeeds', async () => {
      const callOrder: string[] = [];
      jest.spyOn(IAP, 'initConnection').mockImplementation(async () => {
        callOrder.push('initConnection');
        return true;
      });
      jest.spyOn(IAP, 'purchaseUpdatedListener').mockImplementation(() => {
        callOrder.push('purchaseUpdatedListener');
        return {remove: jest.fn()};
      });
      jest.spyOn(IAP, 'purchaseErrorListener').mockImplementation(() => {
        callOrder.push('purchaseErrorListener');
        return {remove: jest.fn()};
      });

      const Harness = () => {
        useIAP();
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      expect(callOrder).toContain('initConnection');
      expect(callOrder.indexOf('purchaseUpdatedListener')).toBeGreaterThan(
        callOrder.indexOf('initConnection'),
      );
      expect(callOrder.indexOf('purchaseErrorListener')).toBeGreaterThan(
        callOrder.indexOf('initConnection'),
      );
    });

    it('waits for Nitro init before attaching listeners', async () => {
      let resolveInit: ((value: boolean) => void) | undefined;
      jest.spyOn(IAP, 'initConnection').mockImplementation(
        () =>
          new Promise<boolean>((resolve) => {
            resolveInit = resolve;
          }),
      );

      let api: any;
      const Harness = () => {
        api = useIAP();
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      // Native queues retain events emitted during init, so JS listeners are
      // attached only after Nitro is ready and then flush the backlog.
      expect(api.connected).toBe(false);
      expect(IAP.purchaseUpdatedListener).not.toHaveBeenCalled();
      expect(IAP.purchaseErrorListener).not.toHaveBeenCalled();

      await act(async () => {
        resolveInit?.(true);
      });
      await act(async () => {});
      expect(api.connected).toBe(true);
      expect(IAP.purchaseUpdatedListener).toHaveBeenCalled();
      expect(IAP.purchaseErrorListener).toHaveBeenCalled();
    });

    it('does not attach listeners when initConnection returns false', async () => {
      const purchaseUpdateRemove = jest.fn();
      const purchaseErrorRemove = jest.fn();
      jest
        .spyOn(IAP, 'purchaseUpdatedListener')
        .mockImplementation(() => ({remove: purchaseUpdateRemove}));
      jest
        .spyOn(IAP, 'purchaseErrorListener')
        .mockImplementation(() => ({remove: purchaseErrorRemove}));
      jest.spyOn(IAP, 'initConnection').mockResolvedValue(false);

      let api: any;
      const Harness = () => {
        api = useIAP();
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      expect(api.connected).toBe(false);
      expect(IAP.purchaseUpdatedListener).not.toHaveBeenCalled();
      expect(purchaseUpdateRemove).not.toHaveBeenCalled();
      expect(purchaseErrorRemove).not.toHaveBeenCalled();
    });

    it('does not attach listeners when initConnection rejects', async () => {
      const purchaseUpdateRemove = jest.fn();
      const purchaseErrorRemove = jest.fn();
      jest
        .spyOn(IAP, 'purchaseUpdatedListener')
        .mockImplementation(() => ({remove: purchaseUpdateRemove}));
      jest
        .spyOn(IAP, 'purchaseErrorListener')
        .mockImplementation(() => ({remove: purchaseErrorRemove}));
      jest
        .spyOn(IAP, 'initConnection')
        .mockRejectedValue(new Error('init failed'));

      const onError = jest.fn();
      let api: any;
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      expect(api.connected).toBe(false);
      expect(IAP.purchaseUpdatedListener).not.toHaveBeenCalled();
      expect(purchaseUpdateRemove).not.toHaveBeenCalled();
      expect(purchaseErrorRemove).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledWith(expect.any(Error));
    });

    it('cleans up a partial listener registration failure', async () => {
      const purchaseUpdateRemove = jest.fn();
      jest
        .spyOn(IAP, 'purchaseUpdatedListener')
        .mockImplementation(() => ({remove: purchaseUpdateRemove}));
      jest.spyOn(IAP, 'purchaseErrorListener').mockImplementation(() => {
        throw new Error('listener attach failed');
      });
      jest.spyOn(IAP, 'initConnection').mockResolvedValue(true);

      const onError = jest.fn();
      let api: any;
      const Harness = () => {
        api = useIAP({onError});
        return null;
      };

      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});

      expect(api.connected).toBe(false);
      expect(purchaseUpdateRemove).toHaveBeenCalled();
      expect(onError).toHaveBeenCalledWith(expect.any(Error));
    });
  });
  it('stays connected when the store refuses a rebuild mid-purchase', async () => {
    const refusal = Object.assign(new Error('purchase in progress'), {
      code: 'developer-error',
    });
    jest.spyOn(IAP, 'initConnection').mockRejectedValue(refusal);
    const onError = jest.fn();
    let api: any;
    const Harness = () => {
      api = useIAP({onError});
      return null;
    };

    await act(async () => {
      TestRenderer.create(React.createElement(Harness));
    });
    await act(async () => {});

    expect(api.connected).toBe(true);
    expect(IAP.purchaseUpdatedListener).toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(refusal);
  });

  describe('purchaseFlow', () => {
    const purchase = {
      id: 't1',
      productId: 'p1',
      transactionDate: 0,
      platform: 'ios',
      store: 'apple',
      storeId: 'apple',
      quantity: 1,
      purchaseState: 'purchased',
      isAutoRenewing: false,
    } as Purchase;

    function fakeFlow() {
      const listeners = new Set<(outcome: any) => void>();
      return {
        processPurchase: jest.fn(),
        recoverPurchases: jest.fn(
          async (): Promise<IAP.PurchaseFlowOutcome<Purchase>[]> => [],
        ),
        subscribe: jest.fn((listener: (outcome: any) => void) => {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        }),
        dispose: jest.fn(),
        emit: (outcome: unknown) => listeners.forEach((l) => l(outcome)),
        subscribers: () => listeners.size,
      };
    }

    it('reports each outcome, then refreshes ownership', async () => {
      const flow = fakeFlow();
      const onPurchaseFlowOutcome = jest.fn();
      const Harness = () => {
        useIAP({purchaseFlow: flow, onPurchaseFlowOutcome});
        return null;
      };
      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});
      mockGetAvailablePurchases.mockClear();
      mockGetActiveSubscriptions.mockClear();

      const outcome = {
        purchase,
        status: {status: 'entitled', alreadyGranted: false},
      };
      await act(async () => {
        flow.emit(outcome);
      });

      expect(onPurchaseFlowOutcome).toHaveBeenCalledWith(outcome);
      expect(mockGetActiveSubscriptions).toHaveBeenCalledTimes(1);
      expect(mockGetAvailablePurchases).toHaveBeenCalledTimes(1);
    });

    it('leaves the post-purchase refresh to the outcome', async () => {
      const flow = fakeFlow();
      const Harness = () => {
        useIAP({purchaseFlow: flow});
        return null;
      };
      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});
      mockGetAvailablePurchases.mockClear();

      await act(async () => {
        await capturedPurchaseListener?.(purchase);
      });

      expect(mockGetAvailablePurchases).not.toHaveBeenCalled();
    });

    it('recovers once connected, and again for the next account', async () => {
      const first = fakeFlow();
      const second = fakeFlow();
      let flow: ReturnType<typeof fakeFlow> = first;
      const Harness = () => {
        useIAP({purchaseFlow: flow});
        return null;
      };
      let root: Root;
      await act(async () => {
        root = TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});
      expect(first.recoverPurchases).toHaveBeenCalledTimes(1);
      expect(first.subscribers()).toBe(1);

      flow = second;
      await act(async () => {
        root.render(React.createElement(Harness));
      });

      expect(first.subscribers()).toBe(0);
      expect(second.subscribers()).toBe(1);
      expect(second.recoverPurchases).toHaveBeenCalledTimes(1);
      expect(first.recoverPurchases).toHaveBeenCalledTimes(1);
    });

    it('reports a failed restore and recovery, and a throwing callback', async () => {
      const flow = fakeFlow();
      flow.recoverPurchases.mockRejectedValue(new Error('store down'));
      const onError = jest.fn();
      const onPurchaseFlowOutcome = jest.fn(() => {
        throw new Error('callback failed');
      });
      let api: any;
      const Harness = () => {
        api = useIAP({purchaseFlow: flow, onPurchaseFlowOutcome, onError});
        return null;
      };
      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});
      expect(onError).toHaveBeenCalledWith(expect.any(Error));
      mockGetAvailablePurchases.mockRejectedValue(new Error('read failed'));

      await act(async () => {
        flow.emit({
          purchase,
          status: {status: 'entitled', alreadyGranted: false},
        });
      });
      expect(onPurchaseFlowOutcome).toHaveBeenCalled();

      onError.mockClear();
      await act(async () => {
        await expect(api.restorePurchases()).rejects.toThrow('store down');
      });
      expect(onError).toHaveBeenCalledWith(expect.any(Error));
    });

    it('fails the restore when a confirmation fails', async () => {
      const flow = fakeFlow();
      const failure = new Error('backend down');
      flow.recoverPurchases.mockResolvedValue([
        {purchase, status: {status: 'entitled', alreadyGranted: true}},
        {purchase, status: {status: 'failed', error: failure}},
      ]);
      const onError = jest.fn();
      let api: any;
      const Harness = () => {
        api = useIAP({purchaseFlow: flow, onError});
        return null;
      };
      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});
      onError.mockClear();
      mockGetAvailablePurchases.mockClear();

      await act(async () => {
        await expect(api.restorePurchases()).rejects.toBe(failure);
      });

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(failure);
      expect(mockGetAvailablePurchases).not.toHaveBeenCalled();
    });

    it('restores through the flow alone, without the provider restore', async () => {
      const flow = fakeFlow();
      let api: any;
      const Harness = () => {
        api = useIAP({purchaseFlow: flow});
        return null;
      };
      await act(async () => {
        TestRenderer.create(React.createElement(Harness));
      });
      await act(async () => {});
      mockGetAvailablePurchases.mockClear();

      await act(async () => {
        await api.restorePurchases();
      });

      expect(mockRestorePurchases).not.toHaveBeenCalled();
      expect(flow.recoverPurchases).toHaveBeenLastCalledWith({
        includeFinished: true,
      });
      expect(mockGetAvailablePurchases).toHaveBeenCalledTimes(1);
    });
  });
});
