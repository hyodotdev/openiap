/* eslint-disable @typescript-eslint/no-require-imports */
// Keep mocks static and simple for readability.
// No dynamic imports; mock before importing the module under test.

import {Platform} from 'react-native';
import {ErrorCode} from '../types';
import type {DiscountOfferInputIOS, Purchase} from '../types';

// Minimal Nitro IAP mock to exercise wrappers
const mockIap: any = {
  // connection
  initConnection: jest.fn(async () => true),
  endConnection: jest.fn(async () => true),

  // products
  fetchProducts: jest.fn(async () => []),

  // purchases
  requestPurchase: jest.fn(async () => undefined),
  getAvailablePurchases: jest.fn(async () => []),
  finishTransaction: jest.fn(async () => true),
  restorePurchases: jest.fn(async () => true),
  hasActiveSubscriptions: jest.fn(async () => false),

  // listeners
  addPurchaseUpdatedListener: jest.fn(),
  removePurchaseUpdatedListener: jest.fn(),
  addPurchaseErrorListener: jest.fn(),
  removePurchaseErrorListener: jest.fn(),
  addPromotedProductListenerIOS: jest.fn(),
  removePromotedProductListenerIOS: jest.fn(),
  addSubscriptionBillingIssueListener: jest.fn(),
  removeSubscriptionBillingIssueListener: jest.fn(),
  addUserChoiceBillingListenerAndroid: jest.fn(),
  removeUserChoiceBillingListenerAndroid: jest.fn(),
  addDeveloperProvidedBillingListenerAndroid: jest.fn(),
  removeDeveloperProvidedBillingListenerAndroid: jest.fn(),

  // iOS-only
  getAppTransactionIOS: jest.fn(async () => null),
  getPromotedProductIOS: jest.fn(async () => null),
  openRedeemOfferCode: jest.fn(async () => null),
  isExternalPurchaseLinkAvailable: jest.fn(async () => true),
  openExternalPurchaseLink: jest.fn(async () => ({
    platform: 'ios',
    status: 'opened',
    reportToken: 'report-token',
  })),
  getAllTransactionsIOS: jest.fn(async () => []),

  // Unified storefront
  getStorefront: jest.fn(async () => 'USA'),

  // purchase verification (unified API)
  verifyPurchase: jest.fn(async () => ({
    isValid: true,
    receiptData: 'mock-receipt',
    jwsRepresentation: 'mock-jws',
    latestTransaction: null,
  })),

  // Billing Programs API (Android 8.2.0+)
  enableBillingProgramAndroid: jest.fn(),
  isBillingProgramAvailableAndroid: jest.fn(async () => ({
    billingProgram: 'external-offer',
    isAvailable: true,
  })),
  getBillingChoiceInfoAndroid: jest.fn(async () => ({
    playBillingChoiceImageUrl: 'https://play.google.com/billing-choice.png',
    playBillingLoyaltyInfo: null,
  })),
  createBillingProgramReportingDetailsAndroid: jest.fn(async () => ({
    billingProgram: 'external-offer',
    externalTransactionToken: 'mock-token-123',
  })),
  showBillingProgramInformationDialogAndroid: jest.fn(async () => ({
    responseCode: 0,
    debugMessage: null,
    subResponseCode: 'no-applicable-sub-response-code',
  })),
  showAlternativeBillingOnlyInformationDialogAndroid: jest.fn(async () => ({
    responseCode: 1,
  })),
  showInAppMessagesAndroid: jest.fn(async () => ({
    responseCode: 'no-action-needed',
    purchaseToken: null,
  })),
  launchExternalLinkAndroid: jest.fn(async () => true),
};

jest.mock('react-native-nitro-modules', () => ({
  NitroModules: {
    createHybridObject: jest.fn(() => mockIap),
  },
}));

// Require after the mocks so init-time mocks apply; require (not a dynamic
// import) also works with jest.resetModules.
let IAP: any = require('../index');

describe('Public API (src/index.ts)', () => {
  let originalError: any;
  let originalWarn: any;

  beforeAll(() => {
    originalError = console.error;
    originalWarn = console.warn;
    console.error = jest.fn();
    console.warn = jest.fn();
  });

  afterAll(() => {
    console.error = originalError;
    console.warn = originalWarn;
  });
  beforeEach(() => {
    jest.clearAllMocks();
    mockIap.restorePurchases = jest.fn(async () => true);
    let purchaseUpdatedToken = 1;
    mockIap.addPurchaseUpdatedListener.mockImplementation(
      () => purchaseUpdatedToken++,
    );
    // Default to iOS in tests; override per-case
    Object.assign(Platform, {OS: 'ios'});
    // Re-require module to ensure fresh state if needed
    jest.resetModules();
    jest.dontMock('react-native');
    jest.dontMock('../vega');
    // Reinstall the NitroModules mock after reset
    jest.doMock('react-native-nitro-modules', () => ({
      NitroModules: {
        createHybridObject: jest.fn(() => mockIap),
      },
    }));
    mockIap.deepLinkToSubscriptionsIOS = undefined;
    mockIap.requestReceiptRefreshIOS = undefined;
    mockIap.getStorefront = jest.fn(async () => 'USA');
    mockIap.addSubscriptionBillingIssueListener.mockReset();
    mockIap.addSubscriptionBillingIssueListener.mockImplementation(
      () => undefined,
    );
    // Ensure getAvailablePurchases always returns an empty array by default
    mockIap.getAvailablePurchases = jest.fn(async () => []);
    IAP = require('../index');
  });

  it('exports the backend purchase flow', () => {
    expect(
      IAP.describePurchaseFlowStatus({
        status: 'entitled',
        alreadyGranted: false,
      }),
    ).toEqual({key: 'access_granted', offerPurchase: false});
    expect(typeof IAP.createPurchaseFlow).toBe('function');
    expect(typeof IAP.toPurchaseConfirmationRequest).toBe('function');
  });

  describe('createPurchaseFlow', () => {
    const nitroPurchase = (productId: string, id = `tx-${productId}`) => ({
      id,
      transactionId: id,
      productId,
      transactionDate: 1,
      store: 'apple',
      storeId: 'apple',
      quantity: 1,
      purchaseState: 'purchased',
      isAutoRenewing: false,
      purchaseToken: `jws-${id}`,
    });
    // Listener deliveries settle without a promise to wait on.
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
    const deliver = (purchase: ReturnType<typeof nitroPurchase>) =>
      mockIap.addPurchaseUpdatedListener.mock.calls[0][0](purchase);

    it('confirms and finishes what the store delivers until disposed', async () => {
      const confirmWithBackend = jest.fn(async () => ({
        status: 'entitled' as const,
        alreadyGranted: false,
      }));
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend,
        isConsumable: () => false,
      });
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );

      deliver(nitroPurchase('premium'));
      await settle();

      expect(confirmWithBackend).toHaveBeenCalledWith(
        expect.objectContaining({productId: 'premium'}),
        {isConsumable: false},
      );
      expect(mockIap.finishTransaction).toHaveBeenCalledTimes(1);
      expect(statuses).toEqual([{status: 'entitled', alreadyGranted: false}]);

      flow.dispose();
      deliver(nitroPurchase('premium', 'tx-2'));
      await settle();
      expect(confirmWithBackend).toHaveBeenCalledTimes(1);
    });

    it('offers buying again only for a purchase the app requested', async () => {
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend: async () => ({status: 'invalid' as const}),
        isConsumable: () => false,
      });
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );

      await IAP.requestPurchase({
        request: {apple: {sku: 'fresh'}},
        type: 'in-app',
      });
      deliver(nitroPurchase('old'));
      // A receipt from before the request is a redelivery, not the purchase.
      deliver(nitroPurchase('fresh', 'tx-earlier'));
      deliver({...nitroPurchase('fresh'), transactionDate: Date.now()});
      await settle();

      expect(statuses).toEqual([
        {status: 'invalid', recovered: true},
        {status: 'invalid', recovered: true},
        {status: 'invalid'},
      ]);
    });

    it('forgets requests when the flow is disposed', async () => {
      const create = () =>
        IAP.createPurchaseFlow({
          confirmWithBackend: async () => ({status: 'invalid' as const}),
          isConsumable: () => false,
        });
      await IAP.requestPurchase({
        request: {apple: {sku: 'fresh'}},
        type: 'in-app',
      });
      create().dispose();
      const flow = create();
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );

      mockIap.addPurchaseUpdatedListener.mock.lastCall[0]({
        ...nitroPurchase('fresh'),
        transactionDate: Date.now(),
      });
      await settle();

      expect(statuses).toEqual([{status: 'invalid', recovered: true}]);
      flow.dispose();
    });

    it('stops listening when the error listener cannot register', async () => {
      const confirmWithBackend = jest.fn(async () => ({
        status: 'invalid' as const,
      }));
      mockIap.addPurchaseErrorListener.mockImplementationOnce(() => {
        throw new Error('native listener unavailable');
      });

      expect(() =>
        IAP.createPurchaseFlow({confirmWithBackend, isConsumable: () => false}),
      ).toThrow('native listener unavailable');
      deliver(nitroPurchase('premium', 'tx-orphan'));
      await settle();

      expect(confirmWithBackend).not.toHaveBeenCalled();
    });

    it("a second dispose leaves the next flow's requests alone", async () => {
      const create = () =>
        IAP.createPurchaseFlow({
          confirmWithBackend: async () => ({status: 'invalid' as const}),
          isConsumable: () => false,
        });
      const first = create();
      first.dispose();
      const flow = create();
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );

      await IAP.requestPurchase({
        request: {apple: {sku: 'fresh'}},
        type: 'in-app',
      });
      first.dispose();
      mockIap.addPurchaseUpdatedListener.mock.lastCall[0]({
        ...nitroPurchase('fresh'),
        transactionDate: Date.now(),
      });
      await settle();

      expect(statuses).toEqual([{status: 'invalid'}]);
      flow.dispose();
    });

    it('forgets requests when a flow with its own listener is disposed', async () => {
      await IAP.requestPurchase({
        request: {apple: {sku: 'fresh'}},
        type: 'in-app',
      });
      IAP.createPurchaseFlow({
        confirmWithBackend: async () => ({status: 'invalid' as const}),
        isConsumable: () => false,
        listenForPurchases: () => ({remove: () => {}}),
      }).dispose();
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend: async () => ({status: 'invalid' as const}),
        isConsumable: () => false,
      });
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );

      mockIap.addPurchaseUpdatedListener.mock.lastCall[0]({
        ...nitroPurchase('fresh'),
        transactionDate: Date.now(),
      });
      await settle();

      expect(statuses).toEqual([{status: 'invalid', recovered: true}]);
      flow.dispose();
    });

    it('keeps the 17.1 manual delivery for a flow given its own store functions', async () => {
      const confirmWithBackend = jest.fn(async () => ({
        status: 'entitled' as const,
        alreadyGranted: false,
      }));
      const listenersBefore =
        mockIap.addPurchaseUpdatedListener.mock.calls.length;
      IAP.createPurchaseFlow({
        confirmWithBackend,
        isConsumable: () => false,
        finishTransaction: jest.fn(async () => {}),
        getAvailablePurchases: jest.fn(async () => []),
        getPendingTransactionsIOS: undefined,
      });

      expect(mockIap.addPurchaseUpdatedListener.mock.calls.length).toBe(
        listenersBefore,
      );
    });

    it('receives iOS replays, which the flow deduplicates itself', () => {
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend: async () => ({status: 'invalid' as const}),
        isConsumable: () => false,
      });

      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledWith(
        expect.any(Function),
        {dedupeTransactionIOS: false},
      );
      flow.dispose();
    });

    it('confirms an App Store purchase on the device', async () => {
      mockIap.getPendingTransactionsIOS = jest.fn(async () => [
        nitroPurchase('premium'),
      ]);
      const grant = jest.fn(async () => {});
      const confirm = IAP.confirmOnDeviceIOS({grant});

      await expect(
        confirm(
          {
            id: 'tx-premium',
            transactionId: 'tx-premium',
            productId: 'premium',
            store: 'apple',
            storeId: 'apple',
            platform: 'ios',
            purchaseState: 'purchased',
            transactionDate: 1,
            quantity: 1,
            isAutoRenewing: false,
          },
          {isConsumable: false},
        ),
      ).resolves.toEqual({status: 'entitled', alreadyGranted: false});
      expect(grant).toHaveBeenCalledTimes(1);
    });

    it('defaults to device confirmation without granting consumables', async () => {
      const purchase: Purchase = {
        id: 'tx-premium',
        transactionId: 'tx-premium',
        productId: 'premium',
        store: 'apple',
        storeId: 'apple',
        purchaseState: 'purchased',
        transactionDate: 1,
        quantity: 1,
        isAutoRenewing: false,
      };
      const pending = jest.fn(async () => [nitroPurchase('premium')]);
      mockIap.getPendingTransactionsIOS = pending;
      const confirm = IAP.confirmOnDeviceIOS();

      await expect(confirm(purchase, {isConsumable: false})).resolves.toEqual({
        status: 'entitled',
        alreadyGranted: false,
      });
      await expect(confirm(purchase, {isConsumable: true})).rejects.toThrow(
        'needs grant',
      );
      expect(pending).toHaveBeenCalledTimes(1);
      expect(mockIap.finishTransaction).not.toHaveBeenCalled();
    });

    it('confirms a finished purchase from the full iOS history', async () => {
      mockIap.getPendingTransactionsIOS = jest.fn(async () => []);
      const history = jest.fn(async () => [nitroPurchase('premium')]);
      mockIap.getAvailablePurchases = history;
      const confirm = IAP.confirmOnDeviceIOS();

      await expect(
        confirm(
          {
            id: 'tx-premium',
            transactionId: 'tx-premium',
            productId: 'premium',
            store: 'apple',
            storeId: 'apple',
            platform: 'ios',
            purchaseState: 'purchased',
            transactionDate: 1,
            quantity: 1,
            isAutoRenewing: false,
          },
          {isConsumable: false},
        ),
      ).resolves.toEqual({status: 'entitled', alreadyGranted: true});
      expect(history).toHaveBeenCalledWith({
        ios: expect.objectContaining({onlyIncludeActiveItemsIOS: false}),
      });
    });

    it('keeps the purchase in flight requested when a double tap is refused', async () => {
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend: async () => ({status: 'invalid' as const}),
        isConsumable: () => false,
      });
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );

      await IAP.requestPurchase({
        request: {apple: {sku: 'fresh'}},
        type: 'in-app',
      });
      // The store reports the refusal on the error listener.
      await IAP.requestPurchase({
        request: {apple: {sku: 'fresh'}},
        type: 'in-app',
      });
      mockIap.addPurchaseErrorListener.mock.calls[0][0]({
        code: 'purchase-in-progress',
        message: 'Another purchase is already in progress',
      });
      // A store that throws instead undoes only its own marks.
      mockIap.requestPurchase.mockRejectedValueOnce(
        new Error('Another purchase is already in progress'),
      );
      await expect(
        IAP.requestPurchase({
          request: {apple: {sku: 'fresh'}},
          type: 'in-app',
        }),
      ).rejects.toBeDefined();
      deliver({...nitroPurchase('fresh'), transactionDate: Date.now()});
      await settle();

      expect(statuses).toEqual([{status: 'invalid'}]);
      flow.dispose();
    });

    it('forgets a request Android refuses, which resolves there', async () => {
      Object.assign(Platform, {OS: 'android'});
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend: async () => ({status: 'invalid' as const}),
        isConsumable: () => false,
      });
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );
      const request = {
        request: {google: {skus: ['fresh']}},
        type: 'in-app',
      } as const;

      await IAP.requestPurchase(request);
      mockIap.requestPurchase.mockRejectedValueOnce(
        Object.assign(new Error('Another purchase is already in progress'), {
          code: 'purchase-in-progress',
        }),
      );
      await expect(IAP.requestPurchase(request)).resolves.toEqual([]);
      deliver({...nitroPurchase('fresh'), transactionDate: Date.now()});
      await settle();
      // Nobody asked for the next delivery: the refused request left no mark.
      deliver({
        ...nitroPurchase('fresh', 'tx-later'),
        transactionDate: Date.now(),
      });
      await settle();

      expect(statuses).toEqual([
        {status: 'invalid'},
        {status: 'invalid', recovered: true},
      ]);
      flow.dispose();
    });

    it('stamps a request with the clock again after the clock moves back', async () => {
      const realNow = Date.now();
      const now = jest.spyOn(Date, 'now').mockReturnValue(realNow + 3_600_000);
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend: async () => ({status: 'invalid' as const}),
        isConsumable: () => false,
      });
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );
      const request = {
        request: {apple: {sku: 'fresh'}},
        type: 'in-app',
      } as const;

      mockIap.requestPurchase.mockRejectedValueOnce(new Error('network'));
      await expect(IAP.requestPurchase(request)).rejects.toBeDefined();
      now.mockReturnValue(realNow);
      await IAP.requestPurchase(request);
      deliver({...nitroPurchase('fresh'), transactionDate: realNow});
      await settle();

      expect(statuses).toEqual([{status: 'invalid'}]);
      now.mockRestore();
      flow.dispose();
    });

    it('keeps a later request marked when an earlier one fails in the same millisecond', async () => {
      const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now());
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend: async () => ({status: 'invalid' as const}),
        isConsumable: () => false,
      });
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );
      let failFirst: (error: Error) => void = () => {};
      mockIap.requestPurchase
        .mockImplementationOnce(
          () =>
            new Promise((_, reject) => {
              failFirst = reject;
            }),
        )
        .mockImplementationOnce(() => new Promise(() => {}));
      const request = {
        request: {apple: {sku: 'fresh'}},
        type: 'in-app',
      } as const;

      const first = IAP.requestPurchase(request);
      void IAP.requestPurchase(request);
      await settle();
      failFirst(new Error('network'));
      await expect(first).rejects.toBeDefined();
      deliver({...nitroPurchase('fresh'), transactionDate: Date.now()});
      await settle();

      expect(statuses).toEqual([{status: 'invalid'}]);
      now.mockRestore();
      flow.dispose();
    });

    it.each([
      ['the earlier', 0],
      ['the later', 1],
    ])(
      'forgets both requests when %s of two overlapping ones fails first',
      async (_, firstToFail) => {
        const flow = IAP.createPurchaseFlow({
          confirmWithBackend: async () => ({status: 'invalid' as const}),
          isConsumable: () => false,
        });
        const statuses: unknown[] = [];
        flow.subscribe((outcome: {status: unknown}) =>
          statuses.push(outcome.status),
        );
        const fail: ((error: Error) => void)[] = [];
        const failable = () =>
          new Promise((_, reject) => {
            fail.push(reject);
          });
        mockIap.requestPurchase
          .mockImplementationOnce(failable)
          .mockImplementationOnce(failable);
        const request = {
          request: {apple: {sku: 'fresh'}},
          type: 'in-app',
        } as const;

        const calls = [
          IAP.requestPurchase(request),
          IAP.requestPurchase(request),
        ];
        await settle();
        for (const index of [firstToFail, 1 - firstToFail]) {
          fail[index]!(new Error('network'));
          await expect(calls[index]).rejects.toBeDefined();
        }
        deliver({...nitroPurchase('fresh'), transactionDate: Date.now()});
        await settle();

        expect(statuses).toEqual([{status: 'invalid', recovered: true}]);
        flow.dispose();
      },
    );

    it('lets each purchase answer only its own request for the same SKU', async () => {
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend: async () => ({status: 'invalid' as const}),
        isConsumable: () => false,
      });
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );
      const request = {
        request: {apple: {sku: 'fresh'}},
        type: 'in-app',
      } as const;

      await IAP.requestPurchase(request);
      await IAP.requestPurchase(request);
      deliver({...nitroPurchase('fresh', 'tx-1'), transactionDate: Date.now()});
      await settle();
      deliver({...nitroPurchase('fresh', 'tx-2'), transactionDate: Date.now()});
      await settle();

      expect(statuses).toEqual([{status: 'invalid'}, {status: 'invalid'}]);
      flow.dispose();
    });

    it('does not let a repeated purchase answer a newer request', async () => {
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend: async () => ({status: 'invalid' as const}),
        isConsumable: () => false,
      });
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );
      const request = {
        request: {apple: {sku: 'fresh'}},
        type: 'in-app',
      } as const;
      const first = {
        ...nitroPurchase('fresh', 'tx-repeated'),
        transactionDate: Date.now(),
      };

      await IAP.requestPurchase(request);
      deliver(first);
      await settle();
      await IAP.requestPurchase(request);
      deliver(first);
      await settle();
      deliver({
        ...nitroPurchase('fresh', 'tx-newer'),
        transactionDate: Date.now(),
      });
      await settle();

      expect(statuses).toEqual([
        {status: 'invalid'},
        {status: 'invalid', recovered: true},
        {status: 'invalid'},
      ]);
      flow.dispose();
    });

    it('forgets a request the store answered with an error', async () => {
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend: async () => ({status: 'invalid' as const}),
        isConsumable: () => false,
      });
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );

      await IAP.requestPurchase({
        request: {apple: {sku: 'fresh'}},
        type: 'in-app',
      });
      mockIap.addPurchaseErrorListener.mock.calls[0][0]({
        code: 'user-cancelled',
        message: 'cancelled',
      });
      deliver({...nitroPurchase('fresh'), transactionDate: Date.now()});
      await settle();

      expect(statuses).toEqual([{status: 'invalid', recovered: true}]);
    });

    it('forgets a request the store answered with an error, whatever listens', async () => {
      const errorListenersBefore =
        mockIap.addPurchaseErrorListener.mock.calls.length;
      let deliverOwn: (purchase: Purchase) => void = () => {};
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend: async () => ({status: 'invalid' as const}),
        isConsumable: () => false,
        listenForPurchases: (onPurchase: (purchase: Purchase) => void) => {
          deliverOwn = onPurchase;
          return {remove: () => {}};
        },
      });
      const statuses: unknown[] = [];
      flow.subscribe((outcome: {status: unknown}) =>
        statuses.push(outcome.status),
      );

      await IAP.requestPurchase({
        request: {apple: {sku: 'fresh'}},
        type: 'in-app',
      });
      mockIap.addPurchaseErrorListener.mock.calls[errorListenersBefore][0]({
        code: 'user-cancelled',
        message: 'cancelled',
      });
      deliverOwn({
        id: 'tx-fresh',
        transactionId: 'tx-fresh',
        productId: 'fresh',
        store: 'apple',
        storeId: 'apple',
        purchaseState: 'purchased',
        transactionDate: Date.now(),
        quantity: 1,
        isAutoRenewing: false,
      });
      await settle();

      expect(statuses).toEqual([{status: 'invalid', recovered: true}]);
      flow.dispose();
    });

    it('restores through the SDK store reads and finishing', async () => {
      mockIap.getPendingTransactionsIOS = jest.fn(async () => []);
      mockIap.getAvailablePurchases = jest.fn(async () => [
        nitroPurchase('premium'),
      ]);
      const confirmWithBackend = jest.fn(async () => ({
        status: 'entitled' as const,
        alreadyGranted: true,
      }));
      const flow = IAP.createPurchaseFlow({
        confirmWithBackend,
        isConsumable: () => false,
      });

      await expect(
        flow.recoverPurchases({includeFinished: true}),
      ).resolves.toHaveLength(1);

      expect(mockIap.getPendingTransactionsIOS).toHaveBeenCalled();
      expect(mockIap.getAvailablePurchases).toHaveBeenCalledWith(
        expect.objectContaining({
          ios: expect.objectContaining({onlyIncludeActiveItemsIOS: false}),
        }),
      );
      expect(mockIap.finishTransaction).toHaveBeenCalledTimes(1);
      flow.dispose();
    });

    it('grants an IAPKit-confirmed consumable before consuming it', async () => {
      const order: string[] = [];
      mockIap.verifyPurchaseWithProvider = jest.fn(async () => ({
        provider: 'iapkit',
        iapkit: {
          store: 'apple',
          storeId: 'apple',
          isValid: true,
          state: 'ready-to-consume',
          productId: 'coins',
        },
      }));
      mockIap.finishTransaction.mockImplementationOnce(async () => {
        order.push('finish');
        return true;
      });
      IAP.createPurchaseFlow({
        confirmWithBackend: IAP.confirmWithIapkit({
          apiKey: 'pk',
          grant: async () => {
            order.push('grant');
          },
        }),
        isConsumable: () => true,
      });

      deliver(nitroPurchase('coins'));
      await settle();

      expect(mockIap.verifyPurchaseWithProvider).toHaveBeenCalledWith({
        provider: 'iapkit',
        iapkit: {apiKey: 'pk', apple: {jws: 'jws-tx-coins'}},
      });
      expect(order).toEqual(['grant', 'finish']);
    });
  });

  describe('platform detection helpers', () => {
    // platform-detection.test.ts covers the rest; it resets modules per case.
    it('isNitroReady returns true when Nitro is initialized', () => {
      expect(IAP.isNitroReady()).toBe(true);
    });

    it('exports platform detection functions', () => {
      expect(typeof IAP.isTVOS).toBe('function');
      expect(typeof IAP.isMacOS).toBe('function');
      expect(typeof IAP.isStandardIOS).toBe('function');
      expect(typeof IAP.isNitroReady).toBe('function');
    });
  });

  describe('listeners', () => {
    it('purchaseUpdatedListener wraps and forwards validated purchases', () => {
      const listener = jest.fn();
      const sub = IAP.purchaseUpdatedListener(listener);
      expect(typeof sub.remove).toBe('function');

      // Emulate native event via singleton handler
      const nitroPurchase = {
        id: 't1',
        transactionId: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };
      // Singleton: only one native handler registered
      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);
      const nativeHandler = mockIap.addPurchaseUpdatedListener.mock.calls[0][0];
      nativeHandler(nitroPurchase);
      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({
          productId: 'p1',
          store: 'apple',
          storeId: 'apple',
        }),
      );

      // remove detaches the JS listener and removes the native token when empty
      sub.remove();
      // Verify listener no longer fires after removal
      listener.mockClear();
      nativeHandler(nitroPurchase);
      expect(listener).not.toHaveBeenCalled();
    });

    it('routes non-deduping purchaseUpdatedListener through opt-in native listener', () => {
      const defaultListener = jest.fn();
      const duplicateListener = jest.fn();
      IAP.purchaseUpdatedListener(defaultListener);
      IAP.purchaseUpdatedListener(duplicateListener, {
        dedupeTransactionIOS: false,
      });

      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(2);
      expect(mockIap.addPurchaseUpdatedListener.mock.calls[1][1]).toEqual({
        dedupeTransactionIOS: false,
      });

      const nitroPurchase = {
        id: 't1',
        transactionId: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };
      mockIap.addPurchaseUpdatedListener.mock.calls[0][0](nitroPurchase);
      expect(defaultListener).toHaveBeenCalledTimes(1);
      expect(duplicateListener).not.toHaveBeenCalled();

      mockIap.addPurchaseUpdatedListener.mock.calls[1][0](nitroPurchase);
      expect(defaultListener).toHaveBeenCalledTimes(1);
      expect(duplicateListener).toHaveBeenCalledTimes(1);
    });

    it('removes iOS purchase updated JS listeners without removing the native listener', () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const sub1 = IAP.purchaseUpdatedListener(listener1);
      const sub2 = IAP.purchaseUpdatedListener(listener2);

      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);
      sub1.remove();
      expect(mockIap.removePurchaseUpdatedListener).not.toHaveBeenCalled();

      sub2.remove();
      sub2.remove();
      expect(mockIap.removePurchaseUpdatedListener).not.toHaveBeenCalled();
    });

    it('removes iOS non-deduping purchase updated JS listener without removing the native listener', () => {
      const defaultSub = IAP.purchaseUpdatedListener(jest.fn());
      const duplicateListener = jest.fn();
      const duplicateSub = IAP.purchaseUpdatedListener(duplicateListener, {
        dedupeTransactionIOS: false,
      });

      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(2);
      const duplicateNativeHandler =
        mockIap.addPurchaseUpdatedListener.mock.calls[1][0];
      const nitroPurchase = {
        id: 't1',
        transactionId: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };

      duplicateNativeHandler(nitroPurchase);
      expect(duplicateListener).toHaveBeenCalledTimes(1);

      duplicateSub.remove();
      expect(mockIap.removePurchaseUpdatedListener).not.toHaveBeenCalled();

      duplicateNativeHandler(nitroPurchase);
      expect(duplicateListener).toHaveBeenCalledTimes(1);

      defaultSub.remove();
      expect(mockIap.removePurchaseUpdatedListener).not.toHaveBeenCalled();
    });

    it('reuses the retained iOS native listener when re-subscribing after full removal', () => {
      const first = jest.fn();
      const sub = IAP.purchaseUpdatedListener(first);
      const nativeHandler = mockIap.addPurchaseUpdatedListener.mock.calls[0][0];
      sub.remove();

      const second = jest.fn();
      IAP.purchaseUpdatedListener(second);
      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);

      nativeHandler({
        id: 't1',
        transactionId: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      });
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
    });

    it('removes the Android native listener by token and re-attaches on next subscribe', () => {
      Object.assign(Platform, {OS: 'android'});
      const sub1 = IAP.purchaseUpdatedListener(jest.fn());
      const sub2 = IAP.purchaseUpdatedListener(jest.fn());

      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);
      sub1.remove();
      expect(mockIap.removePurchaseUpdatedListener).not.toHaveBeenCalled();

      sub2.remove();
      expect(mockIap.removePurchaseUpdatedListener).toHaveBeenCalledTimes(1);
      expect(mockIap.removePurchaseUpdatedListener).toHaveBeenCalledWith(1);

      IAP.purchaseUpdatedListener(jest.fn());
      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(2);
    });

    it('keeps the iOS native purchase error listener attached across removal and re-subscribe', () => {
      const first = jest.fn();
      const sub = IAP.purchaseErrorListener(first);
      expect(mockIap.addPurchaseErrorListener).toHaveBeenCalledTimes(1);
      const nativeHandler = mockIap.addPurchaseErrorListener.mock.calls[0][0];

      sub.remove();
      expect(mockIap.removePurchaseErrorListener).not.toHaveBeenCalled();

      const second = jest.fn();
      IAP.purchaseErrorListener(second);
      expect(mockIap.addPurchaseErrorListener).toHaveBeenCalledTimes(1);

      nativeHandler({code: 'network-error', message: 'offline'});
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
    });

    it('purchaseErrorListener forwards error objects and supports removal', () => {
      const listener = jest.fn();
      const sub = IAP.purchaseErrorListener(listener);
      expect(typeof sub.remove).toBe('function');

      const err = {
        code: 'query-product',
        message: 'oops',
        responseCode: 12,
        debugMessage: 'billing unavailable',
        productId: 'premium_monthly',
        productIds: ['premium_monthly', 'premium_yearly'],
        productType: 'subs',
        isEmptyProductList: false,
        subResponseCodeAndroid: 'user-ineligible',
      };
      expect(mockIap.addPurchaseErrorListener).toHaveBeenCalledTimes(1);
      const nativeHandler = mockIap.addPurchaseErrorListener.mock.calls[0][0];
      nativeHandler(err);
      // A real Error, as reporters such as Sentry expect, with every field kept.
      const delivered = listener.mock.calls[0][0];
      expect(delivered).toBeInstanceOf(Error);
      expect(delivered.stack).toEqual(expect.any(String));
      expect({...delivered}.message).toBe('oops');
      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({
          code: ErrorCode.QueryProduct,
          message: 'oops',
          responseCode: 12,
          debugMessage: 'billing unavailable',
          productId: 'premium_monthly',
          productIds: ['premium_monthly', 'premium_yearly'],
          productType: 'subs',
          isEmptyProductList: false,
          subResponseCodeAndroid: 'user-ineligible',
        }),
      );

      nativeHandler({
        code: 'network-error',
        message: 'offline',
        responseCode: -1,
      });
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({
          code: ErrorCode.NetworkError,
          message: 'offline',
          responseCode: undefined,
        }),
      );

      sub.remove();
      // Verify listener no longer fires after removal
      listener.mockClear();
      nativeHandler(err);
      expect(listener).not.toHaveBeenCalled();
    });

    it('promotedProductListenerIOS warns and no-ops on non‑iOS', () => {
      Object.assign(Platform, {OS: 'android'});
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const sub = IAP.promotedProductListenerIOS(jest.fn());
      expect(typeof sub.remove).toBe('function');
      expect(warn).toHaveBeenCalled();
      warn.mockRestore();
    });

    it('promotedProductListenerIOS on iOS converts and forwards product', () => {
      Object.assign(Platform, {OS: 'ios'});
      const nitroProduct = {
        id: 'sku1',
        title: 'Title',
        description: 'Desc',
        type: 'in-app',
        platform: 'ios',
        isAutoRenewing: true,
        displayPrice: '$1',
        currency: 'USD',
      };
      const listener = jest.fn();
      const sub = IAP.promotedProductListenerIOS(listener);
      expect(mockIap.addPromotedProductListenerIOS).toHaveBeenCalledTimes(1);
      const nativeHandler =
        mockIap.addPromotedProductListenerIOS.mock.calls[0][0];
      nativeHandler(nitroProduct);
      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({id: 'sku1', platform: 'ios'}),
      );
      sub.remove();
      // Verify listener no longer fires after removal
      listener.mockClear();
      nativeHandler(nitroProduct);
      expect(listener).not.toHaveBeenCalled();
    });

    it('promotedProductListenerIOS detaches native with its last listener', () => {
      Object.assign(Platform, {OS: 'ios'});
      const first = IAP.promotedProductListenerIOS(jest.fn());
      const second = IAP.promotedProductListenerIOS(jest.fn());
      expect(mockIap.addPromotedProductListenerIOS).toHaveBeenCalledTimes(1);

      first.remove();
      expect(mockIap.removePromotedProductListenerIOS).not.toHaveBeenCalled();
      second.remove();
      second.remove();
      expect(mockIap.removePromotedProductListenerIOS).toHaveBeenCalledTimes(1);

      IAP.promotedProductListenerIOS(jest.fn());
      expect(mockIap.addPromotedProductListenerIOS).toHaveBeenCalledTimes(2);
    });

    it('purchaseUpdatedListener ignores invalid purchase payload', () => {
      const listener = jest.fn();
      IAP.purchaseUpdatedListener(listener);
      const wrapped = mockIap.addPurchaseUpdatedListener.mock.calls[0][0];
      wrapped({});
      expect(listener).not.toHaveBeenCalled();
    });

    it('purchaseUpdatedListener reports an undecodable store identity instead of throwing', () => {
      const purchaseListener = jest.fn();
      const errorListener = jest.fn();
      IAP.purchaseUpdatedListener(purchaseListener);
      IAP.purchaseErrorListener(errorListener);
      const nativeHandler = mockIap.addPurchaseUpdatedListener.mock.calls[0][0];
      const nitroPurchase = {
        id: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'unknown',
        storeId: '!!!',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };
      expect(() => nativeHandler(nitroPurchase)).not.toThrow();
      expect(purchaseListener).not.toHaveBeenCalled();
      expect(errorListener).toHaveBeenCalledWith(
        expect.objectContaining({
          code: ErrorCode.BillingResponseJsonParseError,
          message: 'Malformed purchase payload received from the native bridge',
          productId: 'p1',
        }),
      );
      const delivered = errorListener.mock.calls[0][0];
      expect(delivered).toBeInstanceOf(Error);
      expect(delivered.stack).toEqual(expect.any(String));
    });

    it('purchaseUpdatedListener reports a missing iOS transactionId instead of throwing', () => {
      const purchaseListener = jest.fn();
      const errorListener = jest.fn();
      IAP.purchaseUpdatedListener(purchaseListener);
      IAP.purchaseErrorListener(errorListener);
      const nativeHandler = mockIap.addPurchaseUpdatedListener.mock.calls[0][0];
      const nitroPurchase = {
        id: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'unknown',
        storeId: 'community.shop',
        platform: 'ios',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };
      expect(() => nativeHandler(nitroPurchase)).not.toThrow();
      expect(purchaseListener).not.toHaveBeenCalled();
      expect(errorListener).toHaveBeenCalledWith(
        expect.objectContaining({
          code: ErrorCode.BillingResponseJsonParseError,
          productId: 'p1',
        }),
      );
    });

    it('multiple purchaseUpdatedListeners all receive events from single native handler', () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const sub1 = IAP.purchaseUpdatedListener(listener1);
      const sub2 = IAP.purchaseUpdatedListener(listener2);

      // Singleton: only one native listener registered
      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);

      const nitroPurchase = {
        id: 't1',
        transactionId: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };
      // Single native handler dispatches to all JS listeners
      const nativeHandler = mockIap.addPurchaseUpdatedListener.mock.calls[0][0];
      nativeHandler(nitroPurchase);

      expect(listener1).toHaveBeenCalledTimes(1);
      expect(listener2).toHaveBeenCalledTimes(1);

      sub1.remove();
      sub2.remove();
    });

    it('removing one purchaseUpdatedListener does not affect others', () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const sub1 = IAP.purchaseUpdatedListener(listener1);
      IAP.purchaseUpdatedListener(listener2);

      // Remove first listener
      sub1.remove();

      const nativeHandler = mockIap.addPurchaseUpdatedListener.mock.calls[0][0];
      const nitroPurchase = {
        id: 't2',
        transactionId: 't2',
        productId: 'p2',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };
      nativeHandler(nitroPurchase);
      // listener2 still receives events, listener1 does not
      expect(listener2).toHaveBeenCalledTimes(1);
      expect(listener1).not.toHaveBeenCalled();
    });

    it('multiple purchaseErrorListeners all receive errors from single native handler', () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const sub1 = IAP.purchaseErrorListener(listener1);
      const sub2 = IAP.purchaseErrorListener(listener2);

      // Singleton: only one native listener registered
      expect(mockIap.addPurchaseErrorListener).toHaveBeenCalledTimes(1);

      const nativeHandler = mockIap.addPurchaseErrorListener.mock.calls[0][0];
      const err = {code: 'user-cancelled', message: 'User cancelled'};
      nativeHandler(err);

      expect(listener1).toHaveBeenCalledTimes(1);
      expect(listener2).toHaveBeenCalledTimes(1);

      sub1.remove();
      sub2.remove();
    });

    it('removing one purchaseErrorListener does not affect others', () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const sub1 = IAP.purchaseErrorListener(listener1);
      IAP.purchaseErrorListener(listener2);

      sub1.remove();

      const nativeHandler = mockIap.addPurchaseErrorListener.mock.calls[0][0];
      nativeHandler({code: 'network-error', message: 'Network error'});
      expect(listener2).toHaveBeenCalledTimes(1);
      expect(listener1).not.toHaveBeenCalled();
    });

    it('detaches the Android native error listener after the last JS listener is removed', () => {
      Object.assign(Platform, {OS: 'android'});
      const sub1 = IAP.purchaseErrorListener(jest.fn());
      const sub2 = IAP.purchaseErrorListener(jest.fn());
      const nativeHandler = mockIap.addPurchaseErrorListener.mock.calls[0][0];

      sub1.remove();
      expect(mockIap.removePurchaseErrorListener).not.toHaveBeenCalled();

      sub2.remove();
      sub2.remove();
      expect(mockIap.removePurchaseErrorListener).toHaveBeenCalledTimes(1);
      expect(mockIap.removePurchaseErrorListener).toHaveBeenCalledWith(
        nativeHandler,
      );

      const sub3 = IAP.purchaseErrorListener(jest.fn());
      expect(mockIap.addPurchaseErrorListener).toHaveBeenCalledTimes(2);
      sub3.remove();
    });
  });

  describe('connection', () => {
    it('initConnection and endConnection delegate to native', async () => {
      await expect(IAP.initConnection()).resolves.toBe(true);
      await expect(IAP.endConnection()).resolves.toBe(true);
      expect(mockIap.initConnection).toHaveBeenCalled();
      expect(mockIap.endConnection).toHaveBeenCalled();
    });

    it('passes developer-rendered Billing Choice config to native', async () => {
      Object.assign(Platform, {OS: 'android'});
      const config = {
        billingChoiceScreenTypeAndroid: 'developer-rendered',
        enableBillingProgramAndroid: 'billing-choice',
      } as const;

      await IAP.initConnection(config);

      expect(mockIap.initConnection).toHaveBeenCalledWith(config);
    });

    it('listeners work after endConnection → initConnection reconnection', async () => {
      // 1. Initial connection + listener
      await IAP.initConnection();
      const listener1 = jest.fn();
      const sub1 = IAP.purchaseUpdatedListener(listener1);

      // Verify singleton native listener is registered
      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);
      const nativeHandler1 =
        mockIap.addPurchaseUpdatedListener.mock.calls[0][0];

      // Simulate a purchase event — listener should fire
      const nitroPurchase = {
        id: 't1',
        transactionId: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };
      nativeHandler1(nitroPurchase);
      expect(listener1).toHaveBeenCalledTimes(1);

      // 2. Disconnect (endConnection resets listener state)
      sub1.remove();
      await IAP.endConnection();

      // 3. Reconnect and register new listener
      jest.clearAllMocks();
      await IAP.initConnection();
      const listener2 = jest.fn();
      const sub2 = IAP.purchaseUpdatedListener(listener2);

      // New singleton native listener should be registered after reset
      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);
      const nativeHandler2 =
        mockIap.addPurchaseUpdatedListener.mock.calls[0][0];

      // Simulate purchase event on new connection — new listener should fire
      nativeHandler2(nitroPurchase);
      expect(listener2).toHaveBeenCalledTimes(1);
      expect(listener2).toHaveBeenCalledWith(
        expect.objectContaining({productId: 'p1'}),
      );

      sub2.remove();
    });

    it('error listeners work after endConnection → initConnection reconnection', async () => {
      await IAP.initConnection();
      const errorListener1 = jest.fn();
      const sub1 = IAP.purchaseErrorListener(errorListener1);
      sub1.remove();
      await IAP.endConnection();

      // Reconnect and register new error listener
      jest.clearAllMocks();
      await IAP.initConnection();
      const errorListener2 = jest.fn();
      const sub2 = IAP.purchaseErrorListener(errorListener2);

      expect(mockIap.addPurchaseErrorListener).toHaveBeenCalledTimes(1);
      const nativeHandler = mockIap.addPurchaseErrorListener.mock.calls[0][0];

      nativeHandler({code: 'user-cancelled', message: 'User cancelled'});
      expect(errorListener2).toHaveBeenCalledTimes(1);
      expect(errorListener2).toHaveBeenCalledWith(
        expect.objectContaining({
          code: ErrorCode.UserCancelled,
          message: 'User cancelled',
        }),
      );

      sub2.remove();
    });

    it('keeps pre-init listeners when ending without a native instance', async () => {
      const createHybridObject = jest
        .fn()
        .mockImplementationOnce(() => {
          throw new Error('Nitro runtime not installed');
        })
        .mockImplementation(() => mockIap);
      jest.resetModules();
      jest.doMock('react-native-nitro-modules', () => ({
        NitroModules: {createHybridObject},
      }));
      const freshIAP = require('../index');
      const earlyListener = jest.fn();

      freshIAP.purchaseUpdatedListener(earlyListener);
      await expect(freshIAP.endConnection()).resolves.toBe(true);
      await freshIAP.initConnection();

      const currentListener = jest.fn();
      freshIAP.purchaseUpdatedListener(currentListener);
      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);
      const nativeHandler =
        mockIap.addPurchaseUpdatedListener.mock.calls.at(-1)[0];
      nativeHandler({
        id: 't1',
        transactionId: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      });

      expect(earlyListener).toHaveBeenCalledTimes(1);
      expect(currentListener).toHaveBeenCalledTimes(1);
    });

    it('delivers once to a handler re-registered on every connection', async () => {
      const handler = jest.fn();
      for (let cycle = 0; cycle < 3; cycle += 1) {
        await IAP.initConnection();
        IAP.purchaseUpdatedListener(handler);
        await IAP.endConnection();
      }
      jest.clearAllMocks();
      await IAP.initConnection();
      IAP.purchaseUpdatedListener(handler);

      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);
      mockIap.addPurchaseUpdatedListener.mock.calls[0][0]({
        id: 't3',
        transactionId: 't3',
        productId: 'p3',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      });
      expect(handler).toHaveBeenCalledTimes(1);
    });

    it('keeps native listener state when native endConnection fails', async () => {
      // Native keeps its listeners when teardown fails; reattaching would deliver twice.
      await IAP.initConnection();
      const listener = jest.fn();
      IAP.purchaseUpdatedListener(listener);
      mockIap.endConnection.mockRejectedValueOnce(
        new Error(
          JSON.stringify({code: 'service-error', message: 'teardown failed'}),
        ),
      );

      await expect(IAP.endConnection()).rejects.toMatchObject({
        code: ErrorCode.ServiceError,
      });
      await IAP.initConnection();

      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);
    });

    it('reattaches registered listeners after endConnection → initConnection', async () => {
      await IAP.initConnection();
      const purchaseListener = jest.fn();
      const errorListener = jest.fn();
      IAP.purchaseUpdatedListener(purchaseListener);
      IAP.purchaseErrorListener(errorListener);

      // An app-level sign-out ends the connection while a screen's hook is mounted.
      await IAP.endConnection();
      jest.clearAllMocks();
      await IAP.initConnection();

      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);
      expect(mockIap.addPurchaseErrorListener).toHaveBeenCalledTimes(1);
      mockIap.addPurchaseUpdatedListener.mock.calls[0][0]({
        id: 't2',
        transactionId: 't2',
        productId: 'p2',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      });
      mockIap.addPurchaseErrorListener.mock.calls[0][0]({
        code: 'user-cancelled',
        message: 'User cancelled',
      });

      expect(purchaseListener).toHaveBeenCalledWith(
        expect.objectContaining({productId: 'p2'}),
      );
      expect(errorListener).toHaveBeenCalledWith(
        expect.objectContaining({code: ErrorCode.UserCancelled}),
      );
    });

    it('attaches a pre-init purchase listener after initConnection', async () => {
      const createHybridObject = jest
        .fn()
        .mockImplementationOnce(() => {
          throw new Error('Nitro runtime not installed');
        })
        .mockImplementation(() => mockIap);
      jest.resetModules();
      jest.doMock('react-native-nitro-modules', () => ({
        NitroModules: {createHybridObject},
      }));
      const freshIAP = require('../index');
      const listener = jest.fn();

      freshIAP.purchaseUpdatedListener(listener);
      expect(mockIap.addPurchaseUpdatedListener).not.toHaveBeenCalled();

      await freshIAP.initConnection();
      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);
      mockIap.addPurchaseUpdatedListener.mock.calls[0][0]({
        id: 't1',
        transactionId: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      });
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('attaches a deferred purchase listener before an on-demand store call', async () => {
      const callOrder: string[] = [];
      const createHybridObject = jest
        .fn()
        .mockImplementationOnce(() => {
          throw new Error('Nitro runtime not installed');
        })
        .mockImplementation(() => mockIap);
      jest.resetModules();
      jest.doMock('react-native-nitro-modules', () => ({
        NitroModules: {createHybridObject},
      }));
      const freshIAP = require('../index');
      const listener = jest.fn();
      mockIap.addPurchaseUpdatedListener.mockImplementationOnce(() => {
        callOrder.push('listener');
        return 1;
      });
      mockIap.requestPurchase.mockImplementationOnce(async () => {
        callOrder.push('purchase');
      });

      freshIAP.purchaseUpdatedListener(listener);
      await freshIAP.requestPurchase({
        request: {apple: {sku: 'p1'}},
        type: 'in-app',
      });

      expect(callOrder).toEqual(['listener', 'purchase']);
      mockIap.addPurchaseUpdatedListener.mock.calls[0][0]({
        id: 't1',
        transactionId: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      });
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('does not attach a deferred listener removed before initConnection', async () => {
      mockIap.addPurchaseUpdatedListener.mockImplementationOnce(() => {
        throw new Error('Nitro runtime not installed');
      });

      const subscription = IAP.purchaseUpdatedListener(jest.fn());
      subscription.remove();
      await IAP.initConnection();

      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);
    });

    it.each([
      {
        name: 'purchase updates',
        platform: 'ios',
        api: 'purchaseUpdatedListener',
        nativeMethod: 'addPurchaseUpdatedListener',
        options: undefined,
      },
      {
        name: 'duplicate purchase updates',
        platform: 'ios',
        api: 'purchaseUpdatedListener',
        nativeMethod: 'addPurchaseUpdatedListener',
        options: {dedupeTransactionIOS: false},
      },
      {
        name: 'purchase errors',
        platform: 'ios',
        api: 'purchaseErrorListener',
        nativeMethod: 'addPurchaseErrorListener',
        options: undefined,
      },
      {
        name: 'promoted products',
        platform: 'ios',
        api: 'promotedProductListenerIOS',
        nativeMethod: 'addPromotedProductListenerIOS',
        options: undefined,
      },
      {
        name: 'user-choice billing',
        platform: 'android',
        api: 'userChoiceBillingListenerAndroid',
        nativeMethod: 'addUserChoiceBillingListenerAndroid',
        options: undefined,
      },
      {
        name: 'developer-provided billing',
        platform: 'android',
        api: 'developerProvidedBillingListenerAndroid',
        nativeMethod: 'addDeveloperProvidedBillingListenerAndroid',
        options: undefined,
      },
      {
        name: 'subscription billing issues',
        platform: 'ios',
        api: 'subscriptionBillingIssueListener',
        nativeMethod: 'addSubscriptionBillingIssueListener',
        options: undefined,
      },
    ])('retries deferred $name after initConnection', async (testCase) => {
      Object.assign(Platform, {OS: testCase.platform});
      mockIap[testCase.nativeMethod] = jest.fn().mockImplementationOnce(() => {
        throw new Error('Nitro runtime not installed');
      });

      IAP[testCase.api](jest.fn(), testCase.options);
      expect(mockIap[testCase.nativeMethod]).toHaveBeenCalledTimes(1);

      await IAP.initConnection();

      expect(mockIap[testCase.nativeMethod]).toHaveBeenCalledTimes(2);
    });
  });

  describe('fetchProducts', () => {
    it('rejects when no SKUs provided', async () => {
      await expect(IAP.fetchProducts({skus: []})).rejects.toThrow(
        /No SKUs provided/,
      );
    });

    it("emits canonical 'in-app' with no compatibility warning", async () => {
      await IAP.fetchProducts({skus: ['coins'], type: 'in-app'});

      expect(mockIap.fetchProducts).toHaveBeenCalledWith(['coins'], 'in-app');
      expect(console.warn).not.toHaveBeenCalled();
    });

    it.each(['inapp', 'in_app', 'one-time'])(
      'rejects removed or unknown product type %s',
      async (type) => {
        await expect(
          IAP.fetchProducts({
            skus: ['coins'],
            type,
          }),
        ).rejects.toThrow(/Unsupported product type/);
        expect(mockIap.fetchProducts).not.toHaveBeenCalled();
      },
    );

    it('validates and maps products for a single type', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.fetchProducts.mockResolvedValueOnce([
        // valid
        {
          id: 'a',
          title: 'A',
          description: 'desc',
          type: 'in-app',
          platform: 'ios',
          isAutoRenewing: true,
          displayPrice: '$1.00',
          currency: 'USD',
        },
        // invalid (missing title)
        {id: 'b', description: 'x', type: 'in-app', platform: 'ios'},
      ]);
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const products = await IAP.fetchProducts({
        skus: ['a', 'b'],
        type: 'in-app',
      });
      expect((products ?? []).map((p: any) => p.id)).toEqual(['a']);
      expect(warn).toHaveBeenCalled();
      warn.mockRestore();
    });

    it('fetches both inapp and subs when type = all', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.fetchProducts.mockResolvedValueOnce([
        {
          id: 'x',
          title: 'X',
          description: 'dx',
          type: 'in-app',
          platform: 'android',
          displayPrice: '$1.00',
          currency: 'USD',
        },
        {
          id: 'y',
          title: 'Y',
          description: 'dy',
          type: 'subs',
          platform: 'android',
          displayPrice: '$2.00',
          currency: 'USD',
          subscriptionOffers: JSON.stringify([
            {
              id: 'base',
              displayPrice: '$2.00',
              price: 2,
              type: 'introductory',
              offerTokenAndroid: 'token',
            },
          ]),
        },
      ]);
      const result = await IAP.fetchProducts({
        skus: ['x', 'y'],
        type: 'all',
      });
      const items = result ?? [];

      // Products should be properly categorized
      expect(items).toHaveLength(2);
      // Check that we have both products
      const productIds = items.map((item: any) => item.id);
      expect(productIds).toContain('x');
      expect(productIds).toContain('y');

      const xProduct = items.find((item: any) => item.id === 'x');
      const yProduct = items.find((item: any) => item.id === 'y');

      // Product x should be an in-app product (no subscription offers)
      expect(xProduct?.type).toBe('in-app');

      // Product y should be a subscription (has subscription offers)
      expect(yProduct?.type).toBe('subs');
      expect(mockIap.fetchProducts).toHaveBeenNthCalledWith(
        1,
        ['x', 'y'],
        'all',
      );
    });
  });

  describe('requestPurchase', () => {
    it('rejects all without dispatching a purchase', async () => {
      Object.assign(Platform, {OS: 'android'});
      await expect(
        IAP.requestPurchase({
          request: {google: {skus: ['p1']}},
          type: 'all',
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.DeveloperError,
        message: expect.stringMatching(/only supported for product queries/),
      });
      expect(mockIap.requestPurchase).not.toHaveBeenCalled();
    });

    it('requires apple.sku on iOS', async () => {
      Object.assign(Platform, {OS: 'ios'});
      await expect(
        IAP.requestPurchase({
          request: {apple: {}},
          type: 'in-app',
        }),
      ).rejects.toThrow(/sku/);
    });

    it('requires google.skus on Android', async () => {
      Object.assign(Platform, {OS: 'android'});
      await expect(
        IAP.requestPurchase({
          request: {google: {}},
          type: 'in-app',
        }),
      ).rejects.toThrow(/skus/);
    });

    it('throws on unsupported platform', async () => {
      Object.assign(Platform, {OS: 'web'});
      await expect(
        IAP.requestPurchase({
          request: {apple: {sku: 'p1'}},
          type: 'in-app',
        }),
      ).rejects.toThrow(/Unsupported platform: web/);
    });

    it('passes unified request to native', async () => {
      Object.assign(Platform, {OS: 'android'});
      await IAP.requestPurchase({
        request: {google: {skus: ['p1']}},
        type: 'in-app',
      });
      expect(mockIap.requestPurchase).toHaveBeenCalledWith(
        expect.objectContaining({
          google: expect.objectContaining({skus: ['p1']}),
        }),
      );
    });

    it('iOS subs does not auto-set andDangerouslyFinishTransactionAutomatically when not provided', async () => {
      Object.assign(Platform, {OS: 'ios'});
      await IAP.requestPurchase({
        request: {apple: {sku: 'sub1'}},
        type: 'subs',
      });
      const passed = mockIap.requestPurchase.mock.calls.pop()?.[0];
      expect(passed.type).toBe('subs');
      expect(
        passed.apple.andDangerouslyFinishTransactionAutomatically,
      ).toBeUndefined();
    });

    it('iOS passes withOffer through to native', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const offer = {
        identifier: 'offer-id',
        keyIdentifier: 'key-id',
        nonce: 'nonce-value',
        signature: 'signature-value',
        timestamp: 1720000000,
      } satisfies DiscountOfferInputIOS;
      await IAP.requestPurchase({
        request: {
          apple: {sku: 'p1', withOffer: offer},
        },
        type: 'in-app',
      });
      const passed = mockIap.requestPurchase.mock.calls.pop()?.[0];
      expect(passed.apple.withOffer).toEqual({
        identifier: 'offer-id',
        keyIdentifier: 'key-id',
        nonce: 'nonce-value',
        signature: 'signature-value',
        timestamp: String(1720000000),
      });
    });

    it('Android subs fills empty subscriptionOffers array when missing', async () => {
      Object.assign(Platform, {OS: 'android'});
      await IAP.requestPurchase({
        request: {google: {skus: ['sub1']}},
        type: 'subs',
      });
      const passed = mockIap.requestPurchase.mock.calls.pop()?.[0];
      expect(passed.google.subscriptionOffers).toEqual([]);
    });

    it('Android subs forwards subscriptionOffers when provided', async () => {
      Object.assign(Platform, {OS: 'android'});
      await IAP.requestPurchase({
        request: {
          google: {
            skus: ['sub1'],
            subscriptionOffers: [
              {sku: 'sub1', offerToken: 'offer-1'},
              {sku: 'sub1', offerToken: 'offer-2'},
            ],
          },
        },
        type: 'subs',
      });
      const [lastCallArgs] = mockIap.requestPurchase.mock.lastCall;
      expect(lastCallArgs.google.subscriptionOffers).toEqual([
        {sku: 'sub1', offerToken: 'offer-1'},
        {sku: 'sub1', offerToken: 'offer-2'},
      ]);
    });

    it.each([
      [[[null]]],
      [[{sku: 'sub1'}]],
      [[{sku: '', offerToken: 'offer-token'}]],
      [[{sku: 'sub1', offerToken: ''}]],
    ])(
      'Android subs rejects malformed explicit offers without dispatching: %j',
      async (subscriptionOffers) => {
        Object.assign(Platform, {OS: 'android'});
        await expect(
          IAP.requestPurchase({
            request: {
              google: {
                skus: ['sub1'],
                subscriptionOffers,
              },
            },
            type: 'subs',
          }),
        ).rejects.toThrow(/Every subscription offer/);
        expect(mockIap.requestPurchase).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['in-app', {skus: ['coins'], subscriptionOffers: []}],
      [
        'in-app',
        {
          skus: ['coins'],
          subscriptionProductReplacementParams: {
            oldProductId: 'old',
            replacementMode: 'without-proration',
          },
        },
      ],
      ['subs', {skus: ['premium'], offerToken: 'one-time-token'}],
    ])(
      'rejects branch-mismatched Android options for %s without dispatching',
      async (type, google) => {
        Object.assign(Platform, {OS: 'android'});
        await expect(
          IAP.requestPurchase({request: {google}, type}),
        ).rejects.toThrow(/must match the selected product type/);
        expect(mockIap.requestPurchase).not.toHaveBeenCalled();
      },
    );

    it('Android subs forwards subscriptionProductReplacementParams when provided', async () => {
      Object.assign(Platform, {OS: 'android'});
      await IAP.requestPurchase({
        request: {
          google: {
            skus: ['new_sub'],
            subscriptionOffers: [{sku: 'new_sub', offerToken: 'offer-token'}],
            subscriptionProductReplacementParams: {
              oldProductId: 'old_sub',
              replacementMode: 'with-time-proration',
            },
          },
        },
        type: 'subs',
      });
      const [lastCallArgs] = mockIap.requestPurchase.mock.lastCall;
      expect(lastCallArgs.google.subscriptionProductReplacementParams).toEqual({
        oldProductId: 'old_sub',
        replacementMode: 'with-time-proration',
      });
    });

    it('Android subs does not include subscriptionProductReplacementParams when not provided', async () => {
      Object.assign(Platform, {OS: 'android'});
      await IAP.requestPurchase({
        request: {
          google: {
            skus: ['sub1'],
            subscriptionOffers: [{sku: 'sub1', offerToken: 'token'}],
          },
        },
        type: 'subs',
      });
      const [lastCallArgs] = mockIap.requestPurchase.mock.lastCall;
      expect(
        lastCallArgs.google.subscriptionProductReplacementParams,
      ).toBeUndefined();
    });

    it('Android forwards minimal in-app Billing Choice options', async () => {
      Object.assign(Platform, {OS: 'android'});
      await IAP.requestPurchase({
        request: {
          google: {
            skus: ['premium'],
            developerBillingOption: {
              billingProgram: 'billing-choice',
            },
          },
        },
        type: 'in-app',
      });

      const [lastCallArgs] = mockIap.requestPurchase.mock.lastCall;
      expect(lastCallArgs.google.developerBillingOption).toEqual({
        billingProgram: 'billing-choice',
      });
    });

    it('Android forwards Billing Choice subscription replacement fields', async () => {
      Object.assign(Platform, {OS: 'android'});
      await IAP.requestPurchase({
        request: {
          google: {
            skus: ['premium_monthly'],
            originalExternalTransactionId: 'original-external-id',
            developerBillingOption: {
              billingProgram: 'billing-choice',
              externalTransactionToken: 'pre-generated-token',
              launchMode: 'caller-will-launch-link',
              linkUri: 'https://example.com/checkout',
            },
          },
        },
        type: 'subs',
      });

      const [lastCallArgs] = mockIap.requestPurchase.mock.lastCall;
      expect(lastCallArgs.google.originalExternalTransactionId).toBe(
        'original-external-id',
      );
      expect(lastCallArgs.google.developerBillingOption).toEqual({
        billingProgram: 'billing-choice',
        externalTransactionToken: 'pre-generated-token',
        launchMode: 'caller-will-launch-link',
        linkUri: 'https://example.com/checkout',
      });
    });

    it('Android subs supports all replacement modes', async () => {
      Object.assign(Platform, {OS: 'android'});
      const replacementModes = [
        'unknown-replacement-mode',
        'with-time-proration',
        'charge-prorated-price',
        'charge-full-price',
        'without-proration',
        'deferred',
        'keep-existing',
      ] as const;

      for (const mode of replacementModes) {
        await IAP.requestPurchase({
          request: {
            google: {
              skus: ['new_sub'],
              subscriptionOffers: [{sku: 'new_sub', offerToken: 'token'}],
              subscriptionProductReplacementParams: {
                oldProductId: 'old_sub',
                replacementMode: mode,
              },
            },
          },
          type: 'subs',
        });
        const [lastCallArgs] = mockIap.requestPurchase.mock.lastCall;
        expect(
          lastCallArgs.google.subscriptionProductReplacementParams
            .replacementMode,
        ).toBe(mode);
      }
    });

    // New tests for google/apple field support
    it('supports apple field (recommended) on iOS', async () => {
      Object.assign(Platform, {OS: 'ios'});
      await IAP.requestPurchase({
        request: {apple: {sku: 'premium_sub'}},
        type: 'in-app',
      });
      const passed = mockIap.requestPurchase.mock.calls.pop()?.[0];
      expect(passed.apple.sku).toBe('premium_sub');
      expect(passed.ios).toBeUndefined();
      expect(console.warn).not.toHaveBeenCalled();
    });

    it('supports google field (recommended) on Android', async () => {
      Object.assign(Platform, {OS: 'android'});
      await IAP.requestPurchase({
        request: {google: {skus: ['premium_sub']}},
        type: 'in-app',
      });
      const passed = mockIap.requestPurchase.mock.calls.pop()?.[0];
      expect(passed.google.skus).toEqual(['premium_sub']);
      expect(passed.android).toBeUndefined();
      expect(console.warn).not.toHaveBeenCalled();
    });

    it('iOS passes advancedCommerceData through to native', async () => {
      Object.assign(Platform, {OS: 'ios'});
      await IAP.requestPurchase({
        request: {
          apple: {
            sku: 'premium_sub',
            advancedCommerceData: 'campaign_summer_2025',
          },
        },
        type: 'in-app',
      });
      const passed = mockIap.requestPurchase.mock.calls.pop()?.[0];
      expect(passed.apple.advancedCommerceData).toBe('campaign_summer_2025');
    });

    it('iOS passes advancedCommerceData with JSON format', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const advancedData = '{"signatureInfo": {"token": "affiliate_123"}}';
      await IAP.requestPurchase({
        request: {
          apple: {
            sku: 'premium_sub',
            advancedCommerceData: advancedData,
          },
        },
        type: 'subs',
      });
      const passed = mockIap.requestPurchase.mock.calls.pop()?.[0];
      expect(passed.apple.advancedCommerceData).toBe(advancedData);
    });

    it('iOS subs forwards advanced subscription offer fields', async () => {
      Object.assign(Platform, {OS: 'ios'});
      await IAP.requestPurchase({
        request: {
          apple: {
            sku: 'premium_sub',
            billingPlanType: 'monthly',
            compactJWS: 'intro-eligibility-jws',
            promotionalOfferJWS: {
              offerId: 'promo-offer',
              jws: 'compact-jws',
            },
            winBackOffer: {
              offerId: 'winback-offer',
            },
          },
        },
        type: 'subs',
      });
      const passed = mockIap.requestPurchase.mock.calls.pop()?.[0];
      expect(passed.apple.billingPlanType).toBe('monthly');
      expect(passed.apple.compactJWS).toBe('intro-eligibility-jws');
      expect(passed.apple.promotionalOfferJWS).toEqual({
        offerId: 'promo-offer',
        jws: 'compact-jws',
      });
      expect(passed.apple.winBackOffer).toEqual({
        offerId: 'winback-offer',
      });
    });
  });

  describe('getAvailablePurchases', () => {
    it('iOS path passes deprecation-compatible flags', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.getAvailablePurchases.mockImplementationOnce(async () => []);
      await IAP.getAvailablePurchases({
        alsoPublishToEventListenerIOS: true,
        onlyIncludeActiveItemsIOS: false,
      });
      expect(mockIap.getAvailablePurchases).toHaveBeenCalledWith(
        expect.objectContaining({
          ios: expect.objectContaining({
            alsoPublishToEventListenerIOS: true,
            onlyIncludeActiveItemsIOS: false,
            alsoPublishToEventListener: true,
            onlyIncludeActiveItems: false,
          }),
        }),
      );
    });

    it('Android reads all ownership through the provider contract once', async () => {
      Object.assign(Platform, {OS: 'android'});
      const nitro = (id: string) => ({
        id: `t-${id}`,
        productId: id,
        transactionDate: Date.now(),
        store: 'google',
        storeId: 'play',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      });
      mockIap.getAvailablePurchases.mockResolvedValueOnce([
        nitro('p1'),
        nitro('s1'),
      ]);
      const res = await IAP.getAvailablePurchases({
        includeSuspendedAndroid: true,
      });
      expect(mockIap.getAvailablePurchases).toHaveBeenCalledTimes(1);
      expect(mockIap.getAvailablePurchases).toHaveBeenCalledWith({
        android: {includeSuspended: true},
      });
      expect(
        res.map((purchase: Purchase) => purchase.productId).sort(),
      ).toEqual(['p1', 's1']);
    });

    it('rejects a mixed valid and malformed native purchase list', async () => {
      Object.assign(Platform, {OS: 'android'});
      const valid = {
        id: 'transaction-valid',
        productId: 'valid',
        transactionDate: Date.now(),
        store: 'google',
        storeId: 'play',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };
      mockIap.getAvailablePurchases.mockResolvedValueOnce([
        valid,
        {id: 'malformed'},
      ]);

      await expect(IAP.getAvailablePurchases()).rejects.toMatchObject({
        code: 'billing-response-json-parse-error',
      });
    });

    it('rejects a non-array native purchase payload', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.getAvailablePurchases.mockResolvedValueOnce(null);

      await expect(IAP.getAvailablePurchases()).rejects.toMatchObject({
        code: 'billing-response-json-parse-error',
      });
    });

    it('preserves an authoritative empty native purchase list', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.getAvailablePurchases.mockResolvedValueOnce([]);

      await expect(IAP.getAvailablePurchases()).resolves.toEqual([]);
    });

    it('rejects a foreign store in an iOS available-purchase list', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.getAvailablePurchases.mockResolvedValueOnce([
        {
          id: 'foreign',
          transactionId: 'foreign',
          productId: 'premium',
          transactionDate: Date.now(),
          store: 'google',
          storeId: 'play',
          quantity: 1,
          purchaseState: 'purchased',
          isAutoRenewing: false,
        },
      ]);

      await expect(IAP.getAvailablePurchases()).rejects.toMatchObject({
        code: 'billing-response-json-parse-error',
      });
    });

    it.each([
      ['ios', 'apple'],
      ['android', 'google'],
      ['android', 'horizon'],
      ['android', 'amazon'],
    ])('rejects contradictory %s %s identity', async (platform, store) => {
      Object.assign(Platform, {OS: platform});
      mockIap.getAvailablePurchases.mockResolvedValue([
        {
          id: 'txn',
          transactionId: 'txn',
          productId: 'sku',
          transactionDate: 1,
          quantity: 1,
          purchaseState: 'purchased',
          isAutoRenewing: false,
          store,
          storeId: 'other',
        },
      ]);
      await expect(IAP.getAvailablePurchases()).rejects.toMatchObject({
        code: 'billing-response-json-parse-error',
      });
    });

    it('preserves community identity in Android ownership reads and restore', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.getAvailablePurchases.mockImplementation(
        async (options: {android?: {type?: string}}) => {
          if (options.android?.type) {
            throw new Error(
              'The provider supports canonical ownership reads only',
            );
          }
          return [
            {
              id: 'community',
              productId: 'premium',
              transactionDate: 1,
              store: 'unknown',
              storeId: 'community_fixture',
              quantity: 1,
              purchaseState: 'purchased',
              isAutoRenewing: false,
            },
          ];
        },
      );
      await expect(IAP.getAvailablePurchases()).resolves.toEqual([
        expect.objectContaining({
          store: 'unknown',
          storeId: 'community_fixture',
        }),
      ]);
      await expect(IAP.restorePurchases()).resolves.toBeUndefined();
    });

    it.each([
      undefined,
      '',
      'play',
      'apple',
      'google',
      'horizon',
      'amazon',
      'auto',
      'none',
      'unknown',
      'bad id',
      'store\n',
    ])('rejects invalid community ownership identity %s', async (storeId) => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.getAvailablePurchases.mockResolvedValue([
        {
          id: 'community',
          productId: 'premium',
          transactionDate: 1,
          store: 'unknown',
          storeId,
          quantity: 1,
          purchaseState: 'purchased',
          isAutoRenewing: false,
        },
      ]);
      await expect(IAP.getAvailablePurchases()).rejects.toMatchObject({
        code: 'billing-response-json-parse-error',
      });
    });

    it('rejects a foreign store in an Android available-purchase list', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.getAvailablePurchases
        .mockResolvedValueOnce([
          {
            id: 'foreign',
            productId: 'premium',
            transactionDate: Date.now(),
            store: 'apple',
            storeId: 'apple',
            quantity: 1,
            purchaseState: 'purchased',
            isAutoRenewing: false,
            transactionId: 'foreign',
          },
        ])
        .mockResolvedValueOnce([]);

      await expect(IAP.getAvailablePurchases()).rejects.toMatchObject({
        code: 'billing-response-json-parse-error',
      });
    });

    it('Vega path queries purchase updates once', async () => {
      jest.resetModules();
      jest.doMock('react-native', () => ({
        Platform: {OS: 'kepler'},
      }));
      jest.doMock('react-native-nitro-modules', () => ({
        NitroModules: {
          createHybridObject: jest.fn(() => mockIap),
        },
      }));
      jest.doMock('../vega', () => ({
        getVegaIapModule: jest.fn(() => mockIap),
        isVegaOS: jest.fn(() => true),
      }));
      IAP = require('../index');

      const nitro = {
        id: 't-vega',
        productId: 'premium_monthly',
        transactionDate: Date.now(),
        store: 'amazon',
        storeId: 'amazon',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: true,
      };
      mockIap.getAvailablePurchases.mockResolvedValueOnce([nitro]);

      const res = await IAP.getAvailablePurchases({
        includeSuspendedAndroid: true,
      });

      expect(mockIap.getAvailablePurchases).toHaveBeenCalledTimes(1);
      expect(mockIap.getAvailablePurchases).toHaveBeenCalledWith({
        android: {includeSuspended: true},
      });
      expect(res).toEqual([
        expect.objectContaining({
          productId: 'premium_monthly',
          store: 'amazon',
          storeId: 'amazon',
        }),
      ]);
    });

    it('throws on unsupported platform', async () => {
      Object.assign(Platform, {OS: 'web'});
      await expect(IAP.getAvailablePurchases()).rejects.toThrow(
        /Unsupported platform: web/,
      );
    });
  });

  describe('finishTransaction', () => {
    it('forwards full community purchase identity to Android completion', async () => {
      Object.assign(Platform, {OS: 'android'});
      const purchase = {
        id: 'opaque-id',
        productId: 'sku',
        store: 'unknown',
        storeId: 'community_fixture',
        purchaseToken: 'opaque-receipt',
      };
      mockIap.finishTransaction.mockResolvedValueOnce(true);
      await IAP.finishTransaction({purchase, isConsumable: true});
      expect(mockIap.finishTransaction).toHaveBeenCalledWith({
        android: {
          purchaseToken: 'opaque-receipt',
          purchaseJson: JSON.stringify(purchase),
          isConsumable: true,
        },
      });
    });
    it('iOS requires purchase.id and returns success state', async () => {
      Object.assign(Platform, {OS: 'ios'});
      await expect(IAP.finishTransaction({purchase: {id: ''}})).rejects.toThrow(
        /required/,
      );

      mockIap.finishTransaction.mockResolvedValueOnce(true);
      await expect(
        IAP.finishTransaction({purchase: {id: 'tid'}}),
      ).resolves.toBeUndefined();
    });

    it('iOS finishes a minimal purchase by transaction lookup only', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.finishTransaction.mockResolvedValueOnce(true);
      await IAP.finishTransaction({purchase: {id: 'tid'}});
      const params = mockIap.finishTransaction.mock.calls[0][0];
      expect(params).toStrictEqual({
        ios: {transactionId: 'tid', isConsumable: undefined},
      });
      expect(params.ios).not.toHaveProperty('purchaseJson');
    });

    it('iOS sends purchaseJson for a purchase carrying an apple identity', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const purchase = {id: 'tid', store: 'apple', storeId: 'apple'};
      mockIap.finishTransaction.mockResolvedValueOnce(true);
      await IAP.finishTransaction({purchase, isConsumable: false});
      expect(mockIap.finishTransaction).toHaveBeenCalledWith({
        ios: {
          transactionId: 'tid',
          purchaseJson: JSON.stringify(purchase),
          isConsumable: false,
        },
      });
    });

    it('iOS sends purchaseJson for a community Apple provider purchase', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const purchase = {
        id: 'opaque-id',
        store: 'unknown',
        storeId: 'community_fixture',
      };
      mockIap.finishTransaction.mockResolvedValueOnce(true);
      await IAP.finishTransaction({purchase});
      expect(mockIap.finishTransaction).toHaveBeenCalledWith({
        ios: {
          transactionId: 'opaque-id',
          purchaseJson: JSON.stringify(purchase),
          isConsumable: undefined,
        },
      });
    });

    it('Android requires token; maps consume flag', async () => {
      Object.assign(Platform, {OS: 'android'});
      await expect(
        IAP.finishTransaction({purchase: {productId: 'p'}}),
      ).rejects.toThrow(/token/i);

      mockIap.finishTransaction.mockResolvedValueOnce({
        responseCode: 0,
        code: '0',
        message: 'ok',
        purchaseToken: 'tok',
      });
      await IAP.finishTransaction({
        purchase: {productId: 'p', purchaseToken: 'tok'},
        isConsumable: true,
      });
      expect(mockIap.finishTransaction).toHaveBeenCalledWith({
        android: {purchaseToken: 'tok', isConsumable: true},
      });
    });

    it('iOS: surfaces finish errors (native already resolves finished transactions)', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.finishTransaction.mockRejectedValueOnce(
        new Error('Transaction not found'),
      );
      await expect(
        IAP.finishTransaction({purchase: {id: 'tid'}}),
      ).rejects.toThrow('Transaction not found');
    });

    it('iOS: preserves community completion errors', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.finishTransaction.mockRejectedValueOnce(
        new Error('Transaction not found'),
      );
      await expect(
        IAP.finishTransaction({
          purchase: {
            id: 'opaque-id',
            store: 'unknown',
            storeId: 'community_fixture',
          },
        }),
      ).rejects.toThrow('Transaction not found');
    });

    it('iOS: propagates native finish failures', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const error = new Error(
        JSON.stringify({
          code: 'service-error',
          message: 'StoreKit network failure',
        }),
      );
      mockIap.finishTransaction.mockRejectedValueOnce(error);

      await expect(
        IAP.finishTransaction({purchase: {id: 'tid'}}),
      ).rejects.toMatchObject({
        code: ErrorCode.ServiceError,
        message: 'StoreKit network failure',
      });
    });

    it('throws on unsupported platform', async () => {
      Object.assign(Platform, {OS: 'web'});
      await expect(
        IAP.finishTransaction({purchase: {id: 'tid'}}),
      ).rejects.toThrow(/Unsupported platform: web/);
    });
  });

  describe('storefront helpers', () => {
    it('getStorefront uses unified native method when available on iOS', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.getStorefront = jest.fn(async () => 'USA');
      await expect(IAP.getStorefront()).resolves.toBe('USA');
      expect(mockIap.getStorefront).toHaveBeenCalledTimes(1);
    });

    it('getStorefront uses unified method on Android', async () => {
      const expected = 'KOR';
      mockIap.getStorefront = jest.fn(async () => expected);
      Object.assign(Platform, {OS: 'android'});
      await expect(IAP.getStorefront()).resolves.toBe(expected);
      expect(mockIap.getStorefront).toHaveBeenCalledTimes(1);
    });

    it.each([null, undefined, '', '   '])(
      'getStorefront rejects an empty native value (%p)',
      async (value) => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.getStorefront = jest.fn(async () => value);

        await expect(IAP.getStorefront()).rejects.toMatchObject({
          code: IAP.ErrorCode.ServiceError,
          message: expect.stringContaining('no country code'),
        });
      },
    );

    it('getStorefront normalizes native exceptions', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.getStorefront = jest.fn(async () => {
        throw new Error('storefront exploded');
      });

      await expect(IAP.getStorefront()).rejects.toMatchObject({
        code: IAP.ErrorCode.Unknown,
        message: expect.stringContaining('storefront exploded'),
      });
    });

    it('getStorefront rejects unsupported platforms', async () => {
      Object.assign(Platform, {OS: 'web'});

      await expect(IAP.getStorefront()).rejects.toMatchObject({
        code: IAP.ErrorCode.FeatureNotSupported,
        message: expect.stringContaining('not supported on web'),
      });
    });
  });

  describe('iOS-only helpers', () => {
    it('getAppTransactionIOS returns value on iOS and throws on Android', async () => {
      Object.assign(Platform, {OS: 'ios'});
      await expect(IAP.getAppTransactionIOS()).resolves.toBeNull();
      Object.assign(Platform, {OS: 'android'});
      await expect(IAP.getAppTransactionIOS()).rejects.toThrow(
        /only available on iOS/,
      );
    });

    it('getAppTransactionIOS accepts JSON and object bridge results', async () => {
      const value = {
        appId: 1,
        appVersion: '1.0.0',
        appVersionId: 2,
        bundleId: 'dev.hyo.app',
        deviceVerification: 'verification',
        deviceVerificationNonce: 'nonce',
        environment: 'Sandbox',
        originalAppVersion: '1.0.0',
        originalPurchaseDate: 3,
        signedDate: 4,
      };

      mockIap.getAppTransactionIOS
        .mockResolvedValueOnce(JSON.stringify(value))
        .mockResolvedValueOnce(value);

      await expect(IAP.getAppTransactionIOS()).resolves.toMatchObject(value);
      await expect(IAP.getAppTransactionIOS()).resolves.toBe(value);
    });

    it('getAppTransactionIOS rejects malformed and native failures', async () => {
      mockIap.getAppTransactionIOS.mockResolvedValueOnce('{');
      await expect(IAP.getAppTransactionIOS()).rejects.toThrow(
        /Unable to parse app transaction payload/,
      );

      const nativeError = new Error(
        JSON.stringify({
          code: 'service-error',
          message: 'App transaction failed',
        }),
      );
      mockIap.getAppTransactionIOS.mockRejectedValueOnce(nativeError);
      await expect(IAP.getAppTransactionIOS()).rejects.toMatchObject({
        code: ErrorCode.ServiceError,
        message: 'App transaction failed',
      });
    });

    it('getPendingTransactionsIOS maps purchases', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const nitro = {
        id: 't1',
        transactionId: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };
      mockIap.getPendingTransactionsIOS = jest.fn(async () => [nitro]);
      const res = await IAP.getPendingTransactionsIOS();
      expect(res[0].id).toBe('t1');
    });

    it('showManageSubscriptionsIOS maps purchases', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const nitro = {
        id: 't2',
        transactionId: 't2',
        productId: 'p2',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
        currentPlanId: 'premium_monthly',
      };
      mockIap.showManageSubscriptionsIOS = jest.fn(async () => [nitro]);
      const res = await IAP.showManageSubscriptionsIOS();
      expect(res[0].productId).toBe('p2');
      expect(res[0].currentPlanId).toBe('premium_monthly');
    });

    it.each([
      ['getPendingTransactionsIOS', 'getPendingTransactionsIOS'],
      ['getAllTransactionsIOS', 'getAllTransactionsIOS'],
      ['showManageSubscriptionsIOS', 'showManageSubscriptionsIOS'],
    ])(
      '%s rejects a mixed non-Apple batch atomically',
      async (apiName, nativeName) => {
        Object.assign(Platform, {OS: 'ios'});
        const valid = {
          id: 'apple-transaction',
          transactionId: 'apple-transaction',
          productId: 'premium',
          transactionDate: Date.now(),
          store: 'apple',
          storeId: 'apple',
          quantity: 1,
          purchaseState: 'purchased',
          isAutoRenewing: false,
        };
        mockIap[nativeName] = jest.fn(async () => [
          valid,
          {...valid, id: 'foreign', store: 'google'},
        ]);

        await expect(IAP[apiName]()).rejects.toMatchObject({
          code: ErrorCode.BillingResponseJsonParseError,
        });
      },
    );

    it('showManageSubscriptionsIOS returns [] on non‑iOS', async () => {
      Object.assign(Platform, {OS: 'android'});
      await expect(IAP.showManageSubscriptionsIOS()).resolves.toEqual([]);
    });

    it('getPromotedProductIOS maps the native product', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const nitroProduct = {
        id: 'sku2',
        title: 'Title2',
        description: 'Desc2',
        type: 'in-app',
        platform: 'ios',
        isAutoRenewing: true,
        displayPrice: '$1',
        currency: 'USD',
      };
      mockIap.getPromotedProductIOS = jest.fn(async () => nitroProduct);
      const promoted = await IAP.getPromotedProductIOS();
      expect(promoted?.id).toBe('sku2');
    });

    it('clearTransactionIOS resolves without throwing', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.clearTransactionIOS = jest.fn(async () => undefined);
      await expect(IAP.clearTransactionIOS()).resolves.toBe(true);
    });

    it('clearTransactionIOS surfaces native failures', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.clearTransactionIOS = jest.fn(async () => {
        throw {code: 'service-error', message: 'Clear failed'};
      });

      await expect(IAP.clearTransactionIOS()).rejects.toMatchObject({
        code: ErrorCode.ServiceError,
        message: 'Clear failed',
      });
    });

    it('beginRefundRequestIOS returns status string', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.beginRefundRequestIOS = jest.fn(async () => 'success');
      await expect(IAP.beginRefundRequestIOS('sku')).resolves.toBe('success');
    });

    it('subscriptionStatusIOS keeps the documented state names', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const states = [
        'subscribed',
        'expired',
        'inBillingRetryPeriod',
        'inGracePeriod',
        'revoked',
        'unknown',
      ];
      mockIap.subscriptionStatusIOS = jest.fn(async () =>
        states.map((state) => ({
          state,
          platform: 'ios',
          renewalInfo: {willAutoRenew: true},
        })),
      );
      const res = await IAP.subscriptionStatusIOS('sku');
      expect(res?.map((status: {state: string}) => status.state)).toEqual(
        states,
      );
    });

    it('currentEntitlementIOS and latestTransactionIOS map purchases', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const nitro = {
        id: 't3',
        transactionId: 't3',
        productId: 'p3',
        transactionDate: Date.now(),
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };
      mockIap.currentEntitlementIOS = jest.fn(async () => nitro);

      mockIap.latestTransactionIOS = jest.fn(async () => nitro);
      const e = await IAP.currentEntitlementIOS('p3');
      const t = await IAP.latestTransactionIOS('p3');
      expect(e?.productId).toBe('p3');
      expect(t?.id).toBe('t3');
    });

    it('isEligibleForIntroOfferIOS returns boolean', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.isEligibleForIntroOfferIOS = jest.fn(async () => true);
      await expect(IAP.isEligibleForIntroOfferIOS('group')).resolves.toBe(true);
    });

    it('canMakePaymentsIOS returns the current native value', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.canMakePaymentsIOS = jest
        .fn()
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);
      await expect(IAP.canMakePaymentsIOS()).resolves.toBe(true);
      await expect(IAP.canMakePaymentsIOS()).resolves.toBe(false);
      expect(mockIap.canMakePaymentsIOS).toHaveBeenCalledTimes(2);
      expect(mockIap.initConnection).not.toHaveBeenCalled();
    });

    it('getReceiptDataIOS returns string', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.getReceiptDataIOS = jest.fn(async () => 'r');
      await expect(IAP.getReceiptDataIOS()).resolves.toBe('r');
    });

    it('requestReceiptRefreshIOS prefers native method when available', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.requestReceiptRefreshIOS = jest.fn(async () => 'refresh');
      await expect(IAP.requestReceiptRefreshIOS()).resolves.toBe('refresh');
      expect(mockIap.requestReceiptRefreshIOS).toHaveBeenCalled();
    });

    it('requestReceiptRefreshIOS falls back to getReceiptDataIOS when missing', async () => {
      Object.assign(Platform, {OS: 'ios'});
      delete mockIap.requestReceiptRefreshIOS;
      mockIap.getReceiptDataIOS = jest.fn(async () => 'fallback-refresh');
      await expect(IAP.requestReceiptRefreshIOS()).resolves.toBe(
        'fallback-refresh',
      );
      expect(mockIap.getReceiptDataIOS).toHaveBeenCalled();
    });

    it('isTransactionVerifiedIOS returns boolean', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.isTransactionVerifiedIOS = jest.fn(async () => true);
      await expect(IAP.isTransactionVerifiedIOS('sku')).resolves.toBe(true);
    });

    it('getTransactionJwsIOS returns string', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.getTransactionJwsIOS = jest.fn(async () => 'jws');
      await expect(IAP.getTransactionJwsIOS('sku')).resolves.toBe('jws');
    });

    it('syncIOS calls native sync', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.syncIOS = jest.fn(async () => true);
      await expect(IAP.syncIOS()).resolves.toBe(true);
    });

    it('syncIOS preserves Nitro user cancellation without error logging', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.syncIOS = jest.fn(async () => {
        throw new Error(
          'Error Domain=com.margelo.nitro.rniap Code=-1 ' +
            '"{\\"message\\":\\"Request Canceled\\",\\"code\\":\\"user-cancelled\\"}" ' +
            'UserInfo={NSLocalizedDescription={\\"message\\":\\"Request Canceled\\",\\"code\\":\\"user-cancelled\\"}}',
        );
      });

      await expect(IAP.syncIOS()).rejects.toMatchObject({
        code: ErrorCode.UserCancelled,
        message: 'Request Canceled',
      });
      expect(console.error).not.toHaveBeenCalled();
    });

    it('restorePurchases calls the native provider first', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.restorePurchases = jest.fn(async () => true);
      await IAP.restorePurchases();
      expect(mockIap.restorePurchases).toHaveBeenCalled();
    });

    it('restorePurchases rejects when native restore returns false', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.restorePurchases = jest.fn(async () => false);

      await expect(IAP.restorePurchases()).rejects.toMatchObject({
        code: ErrorCode.SyncError,
        message: 'Store purchase restore did not complete',
      });
      expect(mockIap.getAvailablePurchases).not.toHaveBeenCalled();
    });
  });

  describe('Android user choice billing listener', () => {
    it('fans out native events, isolates callbacks, and removes listeners', () => {
      Object.assign(Platform, {OS: 'android'});
      const first = IAP.userChoiceBillingListenerAndroid(() => {
        throw new Error('consumer failed');
      });
      const listener = jest.fn();
      const second = IAP.userChoiceBillingListenerAndroid(listener);
      const nativeListener =
        mockIap.addUserChoiceBillingListenerAndroid.mock.calls[0][0];
      const details = {
        products: ['premium'],
        externalTransactionToken: 'opaque',
      };

      nativeListener(details);
      first.remove();
      second.remove();

      expect(listener).toHaveBeenCalledWith(details);
      expect(console.error).toHaveBeenCalled();
      expect(mockIap.addUserChoiceBillingListenerAndroid).toHaveBeenCalledTimes(
        1,
      );
      expect(
        mockIap.removeUserChoiceBillingListenerAndroid,
      ).toHaveBeenCalledTimes(1);
      expect(
        mockIap.removeUserChoiceBillingListenerAndroid,
      ).toHaveBeenCalledWith(nativeListener);
    });

    it('returns an inert subscription outside Android', () => {
      Object.assign(Platform, {OS: 'ios'});
      const subscription = IAP.userChoiceBillingListenerAndroid(jest.fn());
      expect(() => subscription.remove()).not.toThrow();
      expect(
        mockIap.addUserChoiceBillingListenerAndroid,
      ).not.toHaveBeenCalled();
    });

    it('reattaches the listener after Nitro initializes', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.addUserChoiceBillingListenerAndroid.mockImplementationOnce(() => {
        throw new Error('Nitro runtime not installed');
      });

      const listener = jest.fn();
      IAP.userChoiceBillingListenerAndroid(listener);
      expect(console.warn).toHaveBeenCalled();

      await IAP.initConnection();
      expect(mockIap.addUserChoiceBillingListenerAndroid).toHaveBeenCalledTimes(
        2,
      );
      mockIap.addUserChoiceBillingListenerAndroid.mock.calls[1][0]({
        products: ['premium'],
      });
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('surfaces unexpected native listener failures', () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.addUserChoiceBillingListenerAndroid.mockImplementationOnce(() => {
        throw new Error('native listener failed');
      });

      const staleListener = jest.fn();
      expect(() => IAP.userChoiceBillingListenerAndroid(staleListener)).toThrow(
        'native listener failed',
      );

      const currentListener = jest.fn();
      IAP.userChoiceBillingListenerAndroid(currentListener);
      mockIap.addUserChoiceBillingListenerAndroid.mock.calls[1][0]({
        products: ['premium'],
      });
      expect(staleListener).not.toHaveBeenCalled();
      expect(currentListener).toHaveBeenCalledTimes(1);
    });
  });

  describe('Android-only wrappers', () => {
    it('acknowledgePurchaseAndroid calls unified finishTransaction', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.finishTransaction.mockResolvedValueOnce({
        responseCode: 0,
        code: '0',
        message: 'ok',
        purchaseToken: 'tok',
      });
      const res = await IAP.acknowledgePurchaseAndroid('tok');
      expect(res).toBe(true);
      expect(mockIap.finishTransaction).toHaveBeenCalledWith({
        android: {purchaseToken: 'tok', isConsumable: false},
      });
    });

    it('consumePurchaseAndroid calls unified finishTransaction', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.finishTransaction.mockResolvedValueOnce({
        responseCode: 0,
        code: '0',
        message: 'ok',
        purchaseToken: 'tok',
      });
      const res = await IAP.consumePurchaseAndroid('tok');
      expect(res).toBe(true);
      expect(mockIap.finishTransaction).toHaveBeenCalledWith({
        android: {purchaseToken: 'tok', isConsumable: true},
      });
    });
  });

  describe('verifyPurchase', () => {
    it('iOS path maps NitroPurchaseVerificationResultIOS', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.verifyPurchase.mockResolvedValueOnce({
        isValid: true,
        receiptData: 'r',
        jwsRepresentation: 'jws',
        latestTransaction: null,
      });
      const res = await IAP.verifyPurchase({
        apple: {sku: 'sku'},
      });
      expect(res).toEqual(
        expect.objectContaining({
          isValid: true,
          receiptData: 'r',
          jwsRepresentation: 'jws',
        }),
      );
    });

    it('Android path maps NitroPurchaseVerificationResultAndroid', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.verifyPurchase.mockResolvedValueOnce({
        isValid: false,
        autoRenewing: false,
        betaProduct: false,
        cancelDate: null,
        cancelReason: 'none',
        deferredDate: null,
        deferredSku: null,
        freeTrialEndDate: 0,
        gracePeriodEndDate: 0,
        parentProductId: 'parent',
        productId: 'sku',
        productType: 'inapp',
        purchaseDate: 123,
        quantity: 1,
        receiptId: 'rid',
        renewalDate: 0,
        term: 'term',
        termSku: 'termSku',
        testTransaction: false,
      });
      const res = await IAP.verifyPurchase({
        google: {
          sku: 'sku',
          packageName: 'com.app',
          purchaseToken: 'tok',
          accessToken: 'acc',
        },
      });
      expect(res).toEqual(
        expect.objectContaining({
          isValid: false,
          productId: 'sku',
          productType: 'inapp',
        }),
      );
    });

    it('Horizon path forwards options and maps its result variant', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.verifyPurchase.mockResolvedValueOnce({
        isValid: true,
        grantTime: 1744148687,
      });

      const res = await IAP.verifyPurchase({
        horizon: {
          sku: 'premium',
          userId: 'user-1',
          accessToken: 'secret',
        },
      });

      expect(mockIap.verifyPurchase).toHaveBeenCalledWith({
        apple: null,
        google: null,
        horizon: {
          sku: 'premium',
          userId: 'user-1',
          accessToken: 'secret',
        },
      });
      expect(res).toEqual({
        isValid: true,
        grantTime: 1744148687,
      });
    });

    it('uses the normalized Google variant when Horizon options are empty', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.verifyPurchase.mockResolvedValueOnce({
        isValid: false,
        productId: 'sku',
        productType: 'inapp',
      });

      const res = await IAP.verifyPurchase({
        google: {
          sku: 'sku',
          packageName: 'com.app',
          purchaseToken: 'tok',
          accessToken: 'acc',
        },
        horizon: {},
      });

      expect(mockIap.verifyPurchase).toHaveBeenCalledWith({
        apple: null,
        google: {
          sku: 'sku',
          packageName: 'com.app',
          purchaseToken: 'tok',
          accessToken: 'acc',
          isSub: undefined,
        },
        horizon: null,
      });
      expect(res).toEqual(
        expect.objectContaining({
          isValid: false,
          productId: 'sku',
          productType: 'inapp',
        }),
      );
      expect(res).not.toHaveProperty('success');
    });
  });

  describe('Non‑iOS branches', () => {
    it('isEligibleForIntroOfferIOS returns false on non‑iOS', async () => {
      Object.assign(Platform, {OS: 'android'});
      await expect(IAP.isEligibleForIntroOfferIOS('group')).resolves.toBe(
        false,
      );
    });

    it('canMakePaymentsIOS returns false on non‑iOS without a native call', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.canMakePaymentsIOS = jest.fn(async () => true);
      await expect(IAP.canMakePaymentsIOS()).resolves.toBe(false);
      expect(mockIap.canMakePaymentsIOS).not.toHaveBeenCalled();
    });

    it('getReceiptDataIOS throws on non‑iOS', async () => {
      Object.assign(Platform, {OS: 'android'});
      await expect(IAP.getReceiptDataIOS()).rejects.toThrow(
        /only available on iOS/,
      );
    });

    it('isTransactionVerifiedIOS returns false on non‑iOS', async () => {
      Object.assign(Platform, {OS: 'android'});
      await expect(IAP.isTransactionVerifiedIOS('sku')).resolves.toBe(false);
    });

    it('getTransactionJwsIOS returns null on non‑iOS', async () => {
      Object.assign(Platform, {OS: 'android'});
      await expect(IAP.getTransactionJwsIOS('sku')).resolves.toBeNull();
    });

    it('getPendingTransactionsIOS returns [] on non‑iOS', async () => {
      Object.assign(Platform, {OS: 'android'});
      await expect(IAP.getPendingTransactionsIOS()).resolves.toEqual([]);
    });

    it('currentEntitlementIOS returns null on non‑iOS', async () => {
      Object.assign(Platform, {OS: 'android'});
      await expect(IAP.currentEntitlementIOS('sku')).resolves.toBeNull();
    });

    it('latestTransactionIOS returns null on non‑iOS', async () => {
      Object.assign(Platform, {OS: 'android'});
      await expect(IAP.latestTransactionIOS('sku')).resolves.toBeNull();
    });

    it('restorePurchases on Android does not call syncIOS', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.syncIOS = jest.fn(async () => true);
      await expect(IAP.restorePurchases()).resolves.toBeUndefined();
      expect(mockIap.syncIOS).not.toHaveBeenCalled();
    });
  });

  describe('Cross‑platform helpers', () => {
    it('deepLinkToSubscriptions calls Android native deeplink when on Android', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.deepLinkToSubscriptionsAndroid = jest.fn(async () => undefined);
      await expect(
        IAP.deepLinkToSubscriptions({
          skuAndroid: 'sub1',
          packageNameAndroid: 'dev.hyo.martie',
        }),
      ).resolves.toBeUndefined();
      expect(mockIap.deepLinkToSubscriptionsAndroid).toHaveBeenCalledWith({
        skuAndroid: 'sub1',
        packageNameAndroid: 'dev.hyo.martie',
      });
    });

    it.each(['android', 'ios', 'ios-fallback'])(
      'deepLinkToSubscriptions preserves native errors on %s',
      async (path) => {
        Object.assign(Platform, {OS: path === 'android' ? 'android' : 'ios'});
        const nativeError = new Error(
          JSON.stringify({
            code: 'feature-not-supported',
            message: 'Provider has no subscription management UI',
            debugMessage: 'Community provider rejection',
          }),
        );
        const reject = jest.fn().mockRejectedValueOnce(nativeError);
        if (path === 'android') {
          mockIap.deepLinkToSubscriptionsAndroid = reject;
        } else if (path === 'ios') {
          mockIap.deepLinkToSubscriptionsIOS = reject;
        } else {
          delete mockIap.deepLinkToSubscriptionsIOS;
          mockIap.showManageSubscriptionsIOS = reject;
        }
        await expect(IAP.deepLinkToSubscriptions()).rejects.toMatchObject({
          code: 'feature-not-supported',
          message: 'Provider has no subscription management UI',
          debugMessage: 'Community provider rejection',
        });
        expect(reject).toHaveBeenCalledTimes(1);
      },
    );

    it('deepLinkToSubscriptions uses iOS deeplink when available', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.deepLinkToSubscriptionsIOS = jest.fn(async () => true);
      await expect(IAP.deepLinkToSubscriptions()).resolves.toBeUndefined();
      expect(mockIap.deepLinkToSubscriptionsIOS).toHaveBeenCalled();
    });

    it('deepLinkToSubscriptions falls back to manage subscriptions when deeplink missing', async () => {
      Object.assign(Platform, {OS: 'ios'});
      delete mockIap.deepLinkToSubscriptionsIOS;
      mockIap.showManageSubscriptionsIOS = jest.fn(async () => []);
      await expect(IAP.deepLinkToSubscriptions()).resolves.toBeUndefined();
      expect(mockIap.showManageSubscriptionsIOS).toHaveBeenCalled();
    });

    it('deepLinkToSubscriptions surfaces iOS native failures', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.deepLinkToSubscriptionsIOS = jest.fn(async () => {
        throw new Error('scene missing');
      });
      await expect(IAP.deepLinkToSubscriptions()).rejects.toThrow(
        'scene missing',
      );
    });

    it('deepLinkToSubscriptions throws on unsupported platform', async () => {
      Object.assign(Platform, {OS: 'web'});
      await expect(IAP.deepLinkToSubscriptions()).rejects.toThrow(
        'Unsupported platform: web',
      );
    });

    it('openRedeemOfferCode resolves the synchronously reported purchase on iOS', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.openRedeemOfferCode.mockResolvedValueOnce({
        id: 'redeemed-transaction',
        transactionId: 'redeemed-transaction',
        productId: 'premium',
        transactionDate: 1700000000000,
        store: 'apple',
        storeId: 'apple',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: true,
      });
      await expect(IAP.openRedeemOfferCode()).resolves.toMatchObject({
        id: 'redeemed-transaction',
        productId: 'premium',
        store: 'apple',
        storeId: 'apple',
      });
      expect(mockIap.openRedeemOfferCode).toHaveBeenCalledTimes(1);
    });

    it('openRedeemOfferCode rejects malformed native purchase data', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.openRedeemOfferCode.mockResolvedValueOnce({productId: 'premium'});
      await expect(IAP.openRedeemOfferCode()).rejects.toMatchObject({
        message: 'Invalid redeemed purchase returned by native store',
      });
    });

    it('openRedeemOfferCode resolves null when the iOS sheet reports nothing', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.openRedeemOfferCode.mockResolvedValueOnce(null);
      await expect(IAP.openRedeemOfferCode()).resolves.toBeNull();
    });

    it('openRedeemOfferCode launches the Play redeem page and resolves null on Android', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.openRedeemOfferCode.mockResolvedValueOnce(null);
      await expect(IAP.openRedeemOfferCode()).resolves.toBeNull();
      expect(mockIap.openRedeemOfferCode).toHaveBeenCalledTimes(1);
    });

    it('openRedeemOfferCode preserves a community Android receipt', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.openRedeemOfferCode.mockResolvedValueOnce({
        id: 'redeemed-transaction',
        ids: ['premium'],
        productId: 'premium',
        transactionDate: 1700000000000,
        store: 'unknown',
        storeId: 'community_fixture',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
        purchaseToken: 'opaque-community-token',
      });
      await expect(IAP.openRedeemOfferCode()).resolves.toMatchObject({
        id: 'redeemed-transaction',
        productId: 'premium',
        store: 'unknown',
        storeId: 'community_fixture',
        purchaseToken: 'opaque-community-token',
      });
      expect('openRedeemOfferCodeAndroid' in IAP).toBe(false);
      expect('presentCodeRedemptionSheetIOS' in IAP).toBe(false);
    });

    it('openRedeemOfferCode resolves null on Vega without launching anything', async () => {
      jest.resetModules();
      jest.doMock('react-native', () => ({
        Platform: {OS: 'kepler'},
      }));
      jest.doMock('react-native-nitro-modules', () => ({
        NitroModules: {
          createHybridObject: jest.fn(() => mockIap),
        },
      }));
      jest.doMock('../vega', () => ({
        getVegaIapModule: jest.fn(() => mockIap),
        isVegaOS: jest.fn(() => true),
      }));
      IAP = require('../index');

      await expect(IAP.openRedeemOfferCode()).resolves.toBeNull();
      expect(mockIap.openRedeemOfferCode).not.toHaveBeenCalled();
    });

    it('openRedeemOfferCode throws on unsupported platform', async () => {
      Object.assign(Platform, {OS: 'web'});
      await expect(IAP.openRedeemOfferCode()).rejects.toThrow(
        'Unsupported platform: web',
      );
    });

    it('isExternalPurchaseLinkAvailable forwards the native answer on iOS and Android', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.isExternalPurchaseLinkAvailable.mockResolvedValueOnce(true);
      await expect(IAP.isExternalPurchaseLinkAvailable()).resolves.toBe(true);

      Object.assign(Platform, {OS: 'android'});
      mockIap.isExternalPurchaseLinkAvailable.mockResolvedValueOnce(false);
      await expect(IAP.isExternalPurchaseLinkAvailable()).resolves.toBe(false);
      expect(mockIap.isExternalPurchaseLinkAvailable).toHaveBeenCalledTimes(2);
    });

    it('openExternalPurchaseLink passes the request and returns the report token', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const request = {
        url: 'https://example.test/checkout',
        apple: {tokenType: 'link-out' as const},
      };
      mockIap.openExternalPurchaseLink.mockResolvedValueOnce({
        platform: 'ios',
        status: 'opened',
        reportToken: 'apple-token',
      });
      await expect(IAP.openExternalPurchaseLink(request)).resolves.toEqual({
        platform: 'ios',
        status: 'opened',
        reportToken: 'apple-token',
      });
      expect(mockIap.openExternalPurchaseLink).toHaveBeenCalledWith(request);
    });

    it('openExternalPurchaseLink resolves cancelled on Android without throwing', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.openExternalPurchaseLink.mockResolvedValueOnce({
        platform: 'android',
        status: 'cancelled',
      });
      await expect(
        IAP.openExternalPurchaseLink({url: 'https://example.test/checkout'}),
      ).resolves.toEqual({platform: 'android', status: 'cancelled'});
    });

    it('isExternalPurchaseLinkAvailable surfaces native failures as PurchaseError', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.isExternalPurchaseLinkAvailable.mockRejectedValueOnce(
        new Error('storekit down'),
      );
      await expect(IAP.isExternalPurchaseLinkAvailable()).rejects.toMatchObject(
        {
          code: ErrorCode.Unknown,
          message: 'storekit down',
        },
      );
    });

    it('openExternalPurchaseLink surfaces native failures as PurchaseError', async () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.openExternalPurchaseLink.mockRejectedValueOnce(
        new Error('activity gone'),
      );
      await expect(
        IAP.openExternalPurchaseLink({url: 'https://example.test/checkout'}),
      ).rejects.toMatchObject({
        code: ErrorCode.Unknown,
        message: 'activity gone',
      });
    });

    it('external purchase link APIs report unavailable on Vega without calling native', async () => {
      jest.resetModules();
      jest.doMock('react-native', () => ({
        Platform: {OS: 'kepler'},
      }));
      jest.doMock('react-native-nitro-modules', () => ({
        NitroModules: {
          createHybridObject: jest.fn(() => mockIap),
        },
      }));
      jest.doMock('../vega', () => ({
        getVegaIapModule: jest.fn(() => mockIap),
        isVegaOS: jest.fn(() => true),
      }));
      IAP = require('../index');

      await expect(IAP.isExternalPurchaseLinkAvailable()).resolves.toBe(false);
      await expect(
        IAP.openExternalPurchaseLink({url: 'https://example.test/checkout'}),
      ).resolves.toEqual({platform: 'android', status: 'unavailable'});
      expect(mockIap.isExternalPurchaseLinkAvailable).not.toHaveBeenCalled();
      expect(mockIap.openExternalPurchaseLink).not.toHaveBeenCalled();
    });

    it('external purchase link APIs throw on unsupported platform', async () => {
      Object.assign(Platform, {OS: 'web'});
      await expect(IAP.isExternalPurchaseLinkAvailable()).rejects.toThrow(
        'Unsupported platform: web',
      );
      await expect(
        IAP.openExternalPurchaseLink({url: 'https://example.test/checkout'}),
      ).rejects.toThrow('Unsupported platform: web');
    });
  });

  describe('subscription helpers', () => {
    beforeEach(() => {
      jest.clearAllMocks();
      jest.spyOn(console, 'error').mockImplementation(() => {});
      // Mock getActiveSubscriptions for iOS - returns empty array by default
      mockIap.getActiveSubscriptions = jest.fn(async () => []);
      // Ensure getAvailablePurchases returns empty array by default
      mockIap.getAvailablePurchases = jest.fn(async () => []);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    describe('getActiveSubscriptions', () => {
      it('normalizes a not-prepared connection error', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.getActiveSubscriptions.mockRejectedValueOnce(
          new Error(
            JSON.stringify({
              code: 'not-prepared',
              message: 'Billing client not ready',
              platform: 'android',
            }),
          ),
        );

        await expect(IAP.getActiveSubscriptions()).rejects.toMatchObject({
          name: '[react-native-iap]: PurchaseError',
          code: ErrorCode.NotPrepared,
          message: 'Billing client not ready',
        });
      });

      it('iOS: should call native getActiveSubscriptions and map results', async () => {
        Object.assign(Platform, {OS: 'ios'});

        const mockActiveSubscriptions = [
          {
            productId: 'subscription1',
            isActive: true,
            transactionId: 'trans1',
            purchaseToken: 'token1',
            transactionDate: Date.now(),
            expirationDateIOS: Date.now() + 86400000,
            environmentIOS: 'Production',
            renewalInfoIOS: {
              willAutoRenew: true,
              autoRenewPreference: 'subscription1',
              commitmentInfo: {
                commitmentAutoRenewProductId: 'subscription1',
                commitmentAutoRenewStatus: true,
                commitmentRenewalBillingPlanType: 'monthly',
                commitmentRenewalDate: Date.now() + 86400000,
                commitmentRenewalPrice: 9.99,
              },
              pendingUpgradeProductId: 'subscription2',
              expirationReason: null,
              isInBillingRetry: false,
              gracePeriodExpirationDate: null,
              priceIncreaseStatus: null,
              renewalBillingPlanType: 'monthly',
              renewalOfferType: 'promotional',
              renewalOfferId: 'summer-offer',
              jsonRepresentation: '{"source":"storekit"}',
              renewalDate: Date.now() + 86400000,
            },
          },
        ];

        mockIap.getActiveSubscriptions.mockResolvedValueOnce(
          mockActiveSubscriptions,
        );

        const result = await IAP.getActiveSubscriptions();

        expect(mockIap.getActiveSubscriptions).toHaveBeenCalledWith(undefined);
        expect(result).toHaveLength(1);
        expect(result[0]).toEqual(
          expect.objectContaining({
            productId: 'subscription1',
            isActive: true,
            renewalInfoIOS: expect.objectContaining({
              willAutoRenew: true,
              commitmentInfo: expect.objectContaining({
                commitmentAutoRenewProductId: 'subscription1',
              }),
              pendingUpgradeProductId: 'subscription2',
              renewalBillingPlanType: 'monthly',
              renewalOfferType: 'promotional',
              renewalOfferId: 'summer-offer',
              jsonRepresentation: '{"source":"storekit"}',
            }),
          }),
        );
      });

      it('iOS: should pass subscription IDs to native method', async () => {
        Object.assign(Platform, {OS: 'ios'});

        mockIap.getActiveSubscriptions.mockResolvedValueOnce([]);

        await IAP.getActiveSubscriptions(['sub1', 'sub2']);

        expect(mockIap.getActiveSubscriptions).toHaveBeenCalledWith([
          'sub1',
          'sub2',
        ]);
      });

      it('Android: should call native getActiveSubscriptions with Android fields', async () => {
        Object.assign(Platform, {OS: 'android'});

        const mockActiveSubscriptions = [
          {
            productId: 'subscription1',
            isActive: true,
            transactionId: 'trans1',
            purchaseToken: 'token1',
            transactionDate: Date.now(),
            autoRenewingAndroid: true,
            basePlanIdAndroid: 'monthly-base',
            currentPlanId: 'monthly-base',
            purchaseTokenAndroid: 'token1',
          },
        ];

        mockIap.getActiveSubscriptions.mockResolvedValueOnce(
          mockActiveSubscriptions,
        );

        const result = await IAP.getActiveSubscriptions();

        expect(mockIap.getActiveSubscriptions).toHaveBeenCalledWith(undefined);
        expect(result).toHaveLength(1);
        expect(result[0]).toEqual(
          expect.objectContaining({
            productId: 'subscription1',
            isActive: true,
            autoRenewingAndroid: true,
            basePlanIdAndroid: 'monthly-base',
          }),
        );
      });

      it('should pass subscription IDs for filtering', async () => {
        const mockActiveSubscriptions = [
          {
            productId: 'sub1',
            isActive: true,
            transactionId: 'trans1',
            purchaseToken: 'token1',
            transactionDate: Date.now(),
          },
        ];

        mockIap.getActiveSubscriptions.mockResolvedValueOnce(
          mockActiveSubscriptions,
        );

        const result = await IAP.getActiveSubscriptions(['sub1', 'sub2']);

        expect(mockIap.getActiveSubscriptions).toHaveBeenCalledWith([
          'sub1',
          'sub2',
        ]);
        expect(result).toHaveLength(1);
        expect(result[0]?.productId).toBe('sub1');
      });

      it('should return empty array when no subscriptions available', async () => {
        Object.assign(Platform, {OS: 'ios'});
        mockIap.getActiveSubscriptions.mockResolvedValueOnce([]);

        const result = await IAP.getActiveSubscriptions();

        expect(result).toEqual([]);
      });

      it('should handle errors and rethrow them', async () => {
        Object.assign(Platform, {OS: 'ios'});
        const error = new Error('Failed to fetch');
        mockIap.getActiveSubscriptions.mockRejectedValueOnce(error);

        await expect(IAP.getActiveSubscriptions()).rejects.toThrow(
          'Failed to fetch',
        );
      });
    });

    describe('hasActiveSubscriptions', () => {
      it('should return true when there are active subscriptions', async () => {
        Object.assign(Platform, {OS: 'ios'});
        mockIap.hasActiveSubscriptions.mockResolvedValueOnce(true);

        const result = await IAP.hasActiveSubscriptions();

        expect(result).toBe(true);
      });

      it('should return false when there are no active subscriptions', async () => {
        Object.assign(Platform, {OS: 'ios'});
        mockIap.hasActiveSubscriptions.mockResolvedValueOnce(false);

        const result = await IAP.hasActiveSubscriptions();

        expect(result).toBe(false);
      });

      it.each(['ios', 'android'] as const)(
        'should reject when subscription status cannot be determined on %s',
        async (platform) => {
          Object.assign(Platform, {OS: platform});
          const error = new Error('Failed to fetch');
          mockIap.hasActiveSubscriptions.mockRejectedValueOnce(error);

          await expect(IAP.hasActiveSubscriptions()).rejects.toThrow(
            'Failed to fetch',
          );
        },
      );
    });
    it('preserves false provider status for a nonempty inactive list', async () => {
      mockIap.getActiveSubscriptions.mockResolvedValueOnce([
        {productId: 'expired', isActive: false},
      ]);
      mockIap.hasActiveSubscriptions.mockResolvedValueOnce(false);
      expect(await IAP.hasActiveSubscriptions()).toBe(false);
      expect(mockIap.hasActiveSubscriptions).toHaveBeenCalled();
      expect(mockIap.getActiveSubscriptions).not.toHaveBeenCalled();
    });
  });

  it('preserves unsupported native receipt verification across both APIs', async () => {
    Object.assign(Platform, {OS: 'android'});
    const nativeError = new Error(
      JSON.stringify({
        code: 'feature-not-supported',
        message: 'Use the vendor backend',
      }),
    );
    mockIap.verifyPurchase.mockRejectedValueOnce(nativeError);
    await expect(
      IAP.verifyPurchase({
        google: {
          sku: 'sku',
          accessToken: 'fixture',
          packageName: 'test.app',
          purchaseToken: 'opaque',
        },
      }),
    ).rejects.toMatchObject({code: 'feature-not-supported'});
    mockIap.verifyPurchaseWithProvider = jest
      .fn()
      .mockRejectedValueOnce(nativeError);
    await expect(
      IAP.verifyPurchaseWithProvider({provider: 'iapkit'}),
    ).rejects.toMatchObject({code: 'feature-not-supported'});
  });

  describe('verifyPurchaseWithProvider', () => {
    it.each([
      ['google', undefined, 'play'],
      ['apple', undefined, 'apple'],
      ['horizon', undefined, 'horizon'],
      ['amazon', undefined, 'amazon'],
      ['unknown', 'community_store', 'community_store'],
    ])(
      'preserves verification identity for %s',
      async (store, storeId, expected) => {
        mockIap.verifyPurchaseWithProvider.mockResolvedValueOnce({
          provider: 'iapkit',
          iapkit: {isValid: true, state: 'entitled', store, storeId},
        });
        const result = await IAP.verifyPurchaseWithProvider({
          provider: 'iapkit',
        });
        expect(result.iapkit?.storeId).toBe(expected);
      },
    );

    it.each([
      ['unknown', undefined],
      ['unknown', 'unknown'],
      ['google', 'community_store'],
      ['apple', 'play'],
    ])(
      'rejects contradictory verification identity for %s/%s',
      async (store, storeId) => {
        mockIap.verifyPurchaseWithProvider.mockResolvedValueOnce({
          provider: 'iapkit',
          iapkit: {isValid: true, state: 'entitled', store, storeId},
        });
        await expect(
          IAP.verifyPurchaseWithProvider({provider: 'iapkit'}),
        ).rejects.toThrow(/store identity/);
      },
    );

    beforeEach(() => {
      mockIap.verifyPurchaseWithProvider = jest.fn();
    });

    it.each([
      ['stripe', {checkoutSessionId: 'cs_test_1'}],
      ['paddle', {transactionId: 'txn_1'}],
      [
        'microsoft',
        {productId: 'pro', storeProductId: '9NBLGGH4R315', collectionsKey: 'k'},
      ],
    ])(
      'refuses a %s payload instead of dropping it at the bridge',
      async (store, payload) => {
        await expect(
          IAP.verifyPurchaseWithProvider({
            provider: 'iapkit',
            // A valid Apple payload beside it must not be verified alone.
            iapkit: {apple: {jws: 'jws'}, [store]: payload},
          }),
        ).rejects.toMatchObject({code: ErrorCode.FeatureNotSupported});
        expect(mockIap.verifyPurchaseWithProvider).not.toHaveBeenCalled();
      },
    );

    it('should call native verifyPurchaseWithProvider with correct params', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const mockResult = {
        provider: 'iapkit',
        iapkit: {
          clientPayload: {
            format: 'toml',
            body: 'tier = "gold"',
            version: 2,
            updatedAt: 1720000000000,
          },
          isValid: true,
          productId: 'premium.monthly',
          state: 'entitled',
          store: 'apple',
          storeId: 'apple',
        },
      };
      mockIap.verifyPurchaseWithProvider.mockResolvedValueOnce(mockResult);

      const result = await IAP.verifyPurchaseWithProvider({
        provider: 'iapkit',
        iapkit: {
          apiKey: 'test-api-key',
          baseUrl: 'http://127.0.0.1:4174',
          includeClientPayload: true,
          environment: 'sandbox',
          apple: {
            jws: 'test-jws-token',
          },
        },
      });

      expect(mockIap.verifyPurchaseWithProvider).toHaveBeenCalledWith({
        provider: 'iapkit',
        iapkit: {
          apiKey: 'test-api-key',
          baseUrl: 'http://127.0.0.1:4174',
          includeClientPayload: true,
          environment: 'sandbox',
          apple: {
            jws: 'test-jws-token',
          },
        },
      });
      expect(result.provider).toBe('iapkit');
      expect(result.iapkit?.isValid).toBe(true);
      expect(result.iapkit?.productId).toBe('premium.monthly');
      expect(result.iapkit?.clientPayload?.body).toBe('tier = "gold"');
      expect(result.iapkit?.state).toBe('entitled');
      expect(result.iapkit?.store).toBe('apple');
    });

    it('should handle Android verification', async () => {
      Object.assign(Platform, {OS: 'android'});
      const mockResult = {
        provider: 'iapkit',
        iapkit: {
          isValid: true,
          state: 'entitled',
          store: 'google',
          storeId: 'play',
        },
      };
      mockIap.verifyPurchaseWithProvider.mockResolvedValueOnce(mockResult);

      const result = await IAP.verifyPurchaseWithProvider({
        provider: 'iapkit',
        iapkit: {
          apiKey: 'test-api-key',
          google: {
            purchaseToken: 'test-purchase-token',
            packageName: 'com.test.app',
            productId: 'test-product',
          },
        },
      });

      expect(result.iapkit?.store).toBe('google');
    });

    it('should pass Amazon IAPKit payloads through on Android', async () => {
      Object.assign(Platform, {OS: 'android'});
      const mockResult = {
        provider: 'iapkit',
        iapkit: {
          environment: 'Sandbox',
          isValid: true,
          state: 'ready-to-consume',
          store: 'amazon',
          storeId: 'amazon',
        },
      };
      mockIap.verifyPurchaseWithProvider.mockResolvedValueOnce(mockResult);

      const result = await IAP.verifyPurchaseWithProvider({
        provider: 'iapkit',
        iapkit: {
          apiKey: 'test-api-key',
          amazon: {
            expectedProductId: 'amazon.premium.monthly',
            userId: 'amazon-user',
            receiptId: 'amazon-receipt',
            sandbox: true,
          },
        },
      });

      expect(mockIap.verifyPurchaseWithProvider).toHaveBeenCalledWith({
        provider: 'iapkit',
        iapkit: {
          apiKey: 'test-api-key',
          amazon: {
            expectedProductId: 'amazon.premium.monthly',
            userId: 'amazon-user',
            receiptId: 'amazon-receipt',
            sandbox: true,
          },
        },
      });
      expect(result.iapkit?.environment).toBe('Sandbox');
      expect(result.iapkit?.store).toBe('amazon');
    });

    it('should throw error when provider is not iapkit', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const mockResult = {
        provider: 'none',
        iapkit: null,
      };
      mockIap.verifyPurchaseWithProvider.mockResolvedValueOnce(mockResult);

      await expect(
        IAP.verifyPurchaseWithProvider({
          provider: 'iapkit',
          iapkit: {
            apiKey: 'test-api-key',
            apple: {jws: 'test-jws'},
          },
        }),
      ).rejects.toThrow(/Unsupported provider/);
    });

    it('should handle verification failure states', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const mockResult = {
        provider: 'iapkit',
        iapkit: {
          isValid: false,
          state: 'expired',
          store: 'apple',
          storeId: 'apple',
        },
      };
      mockIap.verifyPurchaseWithProvider.mockResolvedValueOnce(mockResult);

      const result = await IAP.verifyPurchaseWithProvider({
        provider: 'iapkit',
        iapkit: {
          apiKey: 'test-api-key',
          apple: {jws: 'test-jws'},
        },
      });

      expect(result.iapkit?.isValid).toBe(false);
      expect(result.iapkit?.state).toBe('expired');
    });

    it('should handle native errors', async () => {
      Object.assign(Platform, {OS: 'ios'});
      mockIap.verifyPurchaseWithProvider.mockRejectedValueOnce(
        new Error('Network error'),
      );

      await expect(
        IAP.verifyPurchaseWithProvider({
          provider: 'iapkit',
          iapkit: {
            apiKey: 'test-api-key',
            apple: {jws: 'test-jws'},
          },
        }),
      ).rejects.toThrow();
    });

    it('should handle null iapkit param', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const mockResult = {
        provider: 'iapkit',
        iapkit: null,
      };
      mockIap.verifyPurchaseWithProvider.mockResolvedValueOnce(mockResult);

      await IAP.verifyPurchaseWithProvider({
        provider: 'iapkit',
      });

      expect(mockIap.verifyPurchaseWithProvider).toHaveBeenCalledWith({
        provider: 'iapkit',
        iapkit: null,
      });
    });

    it('should handle various IAPKit purchase states', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const states = [
        'entitled',
        'pending-acknowledgment',
        'pending',
        'canceled',
        'expired',
        'ready-to-consume',
        'consumed',
        'unknown',
        'inauthentic',
      ];

      for (const state of states) {
        const mockResult = {
          provider: 'iapkit',
          iapkit: {isValid: state !== 'inauthentic', state, store: 'apple'},
        };
        mockIap.verifyPurchaseWithProvider.mockResolvedValueOnce(mockResult);

        const result = await IAP.verifyPurchaseWithProvider({
          provider: 'iapkit',
          iapkit: {
            apiKey: 'key',
            apple: {jws: 'jws'},
          },
        });

        expect(result.iapkit?.state).toBe(state);
      }
    });

    it('should handle inauthentic verification response', async () => {
      Object.assign(Platform, {OS: 'ios'});
      const mockResult = {
        provider: 'iapkit',
        iapkit: {isValid: false, state: 'inauthentic', store: 'apple'},
      };
      mockIap.verifyPurchaseWithProvider.mockResolvedValueOnce(mockResult);

      const result = await IAP.verifyPurchaseWithProvider({
        provider: 'iapkit',
        iapkit: {
          apiKey: 'key',
          apple: {jws: 'invalid-jws'},
        },
      });

      expect(result.iapkit?.isValid).toBe(false);
      expect(result.iapkit?.state).toBe('inauthentic');
    });

    it('should handle ready-to-consume state for consumables', async () => {
      Object.assign(Platform, {OS: 'android'});
      const mockResult = {
        provider: 'iapkit',
        iapkit: {isValid: true, state: 'ready-to-consume', store: 'google'},
      };
      mockIap.verifyPurchaseWithProvider.mockResolvedValueOnce(mockResult);

      const result = await IAP.verifyPurchaseWithProvider({
        provider: 'iapkit',
        iapkit: {
          apiKey: 'key',
          google: {
            purchaseToken: 'token',
            packageName: 'com.app',
            productId: 'consumable',
          },
        },
      });

      expect(result.iapkit?.state).toBe('ready-to-consume');
    });

    it('should handle pending-acknowledgment state for subscriptions', async () => {
      Object.assign(Platform, {OS: 'android'});
      const mockResult = {
        provider: 'iapkit',
        iapkit: {
          isValid: true,
          state: 'pending-acknowledgment',
          store: 'google',
          storeId: 'play',
        },
      };
      mockIap.verifyPurchaseWithProvider.mockResolvedValueOnce(mockResult);

      const result = await IAP.verifyPurchaseWithProvider({
        provider: 'iapkit',
        iapkit: {
          apiKey: 'key',
          google: {
            purchaseToken: 'token',
            packageName: 'com.app',
            productId: 'subscription',
          },
        },
      });

      expect(result.iapkit?.state).toBe('pending-acknowledgment');
    });
  });

  describe('developerProvidedBillingListenerAndroid (External Payments 8.3.0+)', () => {
    it('should warn and no-op on non-Android', () => {
      Object.assign(Platform, {OS: 'ios'});
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const sub = IAP.developerProvidedBillingListenerAndroid(jest.fn());
      expect(typeof sub.remove).toBe('function');
      expect(warn).toHaveBeenCalledWith(
        '[RN-IAP]',
        'developerProvidedBillingListenerAndroid: This listener is only available on Android',
      );
      warn.mockRestore();
    });

    it('should attach listener and forward details on Android', () => {
      Object.assign(Platform, {OS: 'android'});
      mockIap.addDeveloperProvidedBillingListenerAndroid = jest.fn();
      mockIap.removeDeveloperProvidedBillingListenerAndroid = jest.fn();

      const listener = jest.fn();
      const sub = IAP.developerProvidedBillingListenerAndroid(listener);

      expect(
        mockIap.addDeveloperProvidedBillingListenerAndroid,
      ).toHaveBeenCalled();

      // Simulate native event
      const details = {
        externalTransactionToken: 'external-token-123',
      };
      const wrapped =
        mockIap.addDeveloperProvidedBillingListenerAndroid.mock.calls[0][0];
      wrapped(details);

      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({
          externalTransactionToken: 'external-token-123',
        }),
      );

      sub.remove();
      // Singleton pattern: native remove is not called, JS listener is removed from Set
      listener.mockClear();
      wrapped(details);
      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('Billing Programs API (Android 8.2.0+)', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    describe('enableBillingProgramAndroid', () => {
      it('should call native method on Android', () => {
        Object.assign(Platform, {OS: 'android'});
        IAP.enableBillingProgramAndroid('external-offer');
        expect(mockIap.enableBillingProgramAndroid).toHaveBeenCalledWith(
          'external-offer',
        );
      });

      it('should support external-payments program (8.3.0+)', () => {
        Object.assign(Platform, {OS: 'android'});
        IAP.enableBillingProgramAndroid('external-payments');
        expect(mockIap.enableBillingProgramAndroid).toHaveBeenCalledWith(
          'external-payments',
        );
      });

      it('should support billing-choice program (9.1.0+)', () => {
        Object.assign(Platform, {OS: 'android'});
        IAP.enableBillingProgramAndroid('billing-choice');
        expect(mockIap.enableBillingProgramAndroid).toHaveBeenCalledWith(
          'billing-choice',
        );
      });

      it('should warn and return early on non-Android', () => {
        Object.assign(Platform, {OS: 'ios'});
        IAP.enableBillingProgramAndroid('external-offer');
        expect(mockIap.enableBillingProgramAndroid).not.toHaveBeenCalled();
        expect(console.warn).toHaveBeenCalledWith(
          '[RN-IAP]',
          'enableBillingProgramAndroid is only supported on Android',
        );
      });

      it('should handle errors gracefully', () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.enableBillingProgramAndroid.mockImplementationOnce(() => {
          throw new Error('Native error');
        });
        // Should not throw, just log error
        expect(() =>
          IAP.enableBillingProgramAndroid('external-offer'),
        ).not.toThrow();
        expect(console.error).toHaveBeenCalled();
      });

      it('should support external-content-link program', () => {
        Object.assign(Platform, {OS: 'android'});
        IAP.enableBillingProgramAndroid('external-content-link');
        expect(mockIap.enableBillingProgramAndroid).toHaveBeenCalledWith(
          'external-content-link',
        );
      });
    });

    describe('isBillingProgramAvailableAndroid', () => {
      it('should return availability result on Android', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.isBillingProgramAvailableAndroid.mockResolvedValueOnce({
          billingProgram: 'external-offer',
          isAvailable: true,
        });

        const result =
          await IAP.isBillingProgramAvailableAndroid('external-offer');

        expect(mockIap.isBillingProgramAvailableAndroid).toHaveBeenCalledWith(
          'external-offer',
        );
        expect(result.billingProgram).toBe('external-offer');
        expect(result.isAvailable).toBe(true);
      });

      it('should return false when program not available', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.isBillingProgramAvailableAndroid.mockResolvedValueOnce({
          billingProgram: 'external-offer',
          isAvailable: false,
        });

        const result =
          await IAP.isBillingProgramAvailableAndroid('external-offer');

        expect(result.isAvailable).toBe(false);
      });

      it('should throw on non-Android', async () => {
        Object.assign(Platform, {OS: 'ios'});
        await expect(
          IAP.isBillingProgramAvailableAndroid('external-offer'),
        ).rejects.toThrow('Billing Programs API is only supported on Android');
      });

      it('should handle native errors', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.isBillingProgramAvailableAndroid.mockRejectedValueOnce(
          new Error('Service unavailable'),
        );

        await expect(
          IAP.isBillingProgramAvailableAndroid('external-offer'),
        ).rejects.toThrow('Service unavailable');
      });

      it('should support external-content-link program', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.isBillingProgramAvailableAndroid.mockResolvedValueOnce({
          billingProgram: 'external-content-link',
          isAvailable: true,
        });

        const result = await IAP.isBillingProgramAvailableAndroid(
          'external-content-link',
        );

        expect(result.billingProgram).toBe('external-content-link');
      });
    });

    describe('getBillingChoiceInfoAndroid', () => {
      it('should request Billing Choice info with defaults on Android', async () => {
        Object.assign(Platform, {OS: 'android'});
        const result = await IAP.getBillingChoiceInfoAndroid({});

        expect(mockIap.getBillingChoiceInfoAndroid).toHaveBeenCalledWith({
          billingProgram: 'billing-choice',
          playBillingChoiceImageLayout: 'rectangular-four-by-one',
          userLocale: null,
        });
        expect(result.playBillingChoiceImageUrl).toBe(
          'https://play.google.com/billing-choice.png',
        );
      });

      it('should request Billing Choice info with defaults when params are omitted', async () => {
        Object.assign(Platform, {OS: 'android'});
        const result = await IAP.getBillingChoiceInfoAndroid();

        expect(mockIap.getBillingChoiceInfoAndroid).toHaveBeenCalledWith({
          billingProgram: 'billing-choice',
          playBillingChoiceImageLayout: 'rectangular-four-by-one',
          userLocale: null,
        });
        expect(result.playBillingChoiceImageUrl).toBe(
          'https://play.google.com/billing-choice.png',
        );
      });

      it('should throw on non-Android', async () => {
        Object.assign(Platform, {OS: 'ios'});
        await expect(IAP.getBillingChoiceInfoAndroid({})).rejects.toThrow(
          'Billing Choice API is only supported on Android',
        );
      });
    });

    describe('createBillingProgramReportingDetailsAndroid', () => {
      it('should return reporting details with token on Android', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.createBillingProgramReportingDetailsAndroid.mockResolvedValueOnce(
          {
            billingProgram: 'external-offer',
            externalTransactionToken: 'token-abc-123',
          },
        );

        const result =
          await IAP.createBillingProgramReportingDetailsAndroid(
            'external-offer',
          );

        expect(
          mockIap.createBillingProgramReportingDetailsAndroid,
        ).toHaveBeenCalledWith('external-offer', null);
        expect(result.billingProgram).toBe('external-offer');
        expect(result.externalTransactionToken).toBe('token-abc-123');
      });

      it('should throw on non-Android', async () => {
        Object.assign(Platform, {OS: 'ios'});
        await expect(
          IAP.createBillingProgramReportingDetailsAndroid('external-offer'),
        ).rejects.toThrow('Billing Programs API is only supported on Android');
        expect(
          mockIap.createBillingProgramReportingDetailsAndroid,
        ).not.toHaveBeenCalled();
      });

      it('should handle native errors', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.createBillingProgramReportingDetailsAndroid.mockRejectedValueOnce(
          new Error('Token creation failed'),
        );

        await expect(
          IAP.createBillingProgramReportingDetailsAndroid('external-offer'),
        ).rejects.toThrow('Token creation failed');
      });

      it('should support external-content-link program', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.createBillingProgramReportingDetailsAndroid.mockResolvedValueOnce(
          {
            billingProgram: 'external-content-link',
            externalTransactionToken: 'content-token-456',
          },
        );

        const result = await IAP.createBillingProgramReportingDetailsAndroid(
          'external-content-link',
        );

        expect(result.billingProgram).toBe('external-content-link');
        expect(result.externalTransactionToken).toBe('content-token-456');
      });

      it('should pass developerBillingType for Billing Choice reporting details', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.createBillingProgramReportingDetailsAndroid.mockResolvedValueOnce(
          {
            billingProgram: 'billing-choice',
            externalTransactionToken: 'choice-token-789',
          },
        );

        const result = await IAP.createBillingProgramReportingDetailsAndroid(
          'billing-choice',
          'external-link',
        );

        expect(
          mockIap.createBillingProgramReportingDetailsAndroid,
        ).toHaveBeenCalledWith('billing-choice', 'external-link');
        expect(result.billingProgram).toBe('billing-choice');
      });
    });

    it('forwards the Alternative Billing Only notice with no reporting token', async () => {
      Object.assign(Platform, {OS: 'android'});
      await expect(
        IAP.showAlternativeBillingOnlyInformationDialogAndroid(),
      ).resolves.toEqual({
        responseCode: 1,
      });
      expect(
        mockIap.showAlternativeBillingOnlyInformationDialogAndroid,
      ).toHaveBeenCalledWith();
      expect(
        mockIap.showBillingProgramInformationDialogAndroid,
      ).not.toHaveBeenCalled();
    });

    it('rejects the Alternative Billing Only notice on non-Android', async () => {
      Object.assign(Platform, {OS: 'ios'});
      await expect(
        IAP.showAlternativeBillingOnlyInformationDialogAndroid(),
      ).rejects.toThrow(
        'Alternative Billing Only is only supported on Android',
      );
      expect(
        mockIap.showAlternativeBillingOnlyInformationDialogAndroid,
      ).not.toHaveBeenCalled();
    });

    describe('showBillingProgramInformationDialogAndroid', () => {
      it('should show Billing Choice information dialog with default program', async () => {
        Object.assign(Platform, {OS: 'android'});
        const result = await IAP.showBillingProgramInformationDialogAndroid({
          externalTransactionToken: 'choice-token-123',
        });

        expect(
          mockIap.showBillingProgramInformationDialogAndroid,
        ).toHaveBeenCalledWith({
          billingProgram: 'billing-choice',
          externalTransactionToken: 'choice-token-123',
        });
        expect(result.responseCode).toBe(0);
        expect(result.subResponseCode).toBe('no-applicable-sub-response-code');
      });

      it('should throw on non-Android', async () => {
        Object.assign(Platform, {OS: 'ios'});
        await expect(
          IAP.showBillingProgramInformationDialogAndroid({
            externalTransactionToken: 'choice-token-123',
          }),
        ).rejects.toThrow('Billing Choice API is only supported on Android');
        expect(
          mockIap.showBillingProgramInformationDialogAndroid,
        ).not.toHaveBeenCalled();
      });
    });

    describe('showInAppMessagesAndroid', () => {
      it('should delegate to native in-app messages method', async () => {
        Object.assign(Platform, {OS: 'android'});
        const result = await IAP.showInAppMessagesAndroid({
          categories: ['transactional'],
        });

        expect(mockIap.showInAppMessagesAndroid).toHaveBeenCalledWith({
          categories: ['transactional'],
        });
        expect(result.responseCode).toBe('no-action-needed');
      });

      it('should throw on non-Android', async () => {
        Object.assign(Platform, {OS: 'ios'});
        await expect(
          IAP.showInAppMessagesAndroid({categories: ['transactional']}),
        ).rejects.toThrow('In-app messages are only supported on Android');
        expect(mockIap.showInAppMessagesAndroid).not.toHaveBeenCalled();
      });
    });

    describe('launchExternalLinkAndroid', () => {
      const defaultParams = {
        billingProgram: 'external-offer' as const,
        launchMode: 'launch-in-external-browser-or-app' as const,
        linkType: 'link-to-digital-content-offer' as const,
        linkUri: 'https://example.com/purchase',
      };

      it('should return true when user accepts on Android', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.launchExternalLinkAndroid.mockResolvedValueOnce(true);

        const result = await IAP.launchExternalLinkAndroid(defaultParams);

        expect(mockIap.launchExternalLinkAndroid).toHaveBeenCalledWith({
          billingProgram: 'external-offer',
          launchMode: 'launch-in-external-browser-or-app',
          linkType: 'link-to-digital-content-offer',
          linkUri: 'https://example.com/purchase',
        });
        expect(result).toBe(true);
      });

      it('forwards Billing Choice external transaction token', async () => {
        Object.assign(Platform, {OS: 'android'});
        const params = {
          ...defaultParams,
          billingProgram: 'billing-choice' as const,
          externalTransactionToken: 'external-token',
        };

        await IAP.launchExternalLinkAndroid(params);

        expect(mockIap.launchExternalLinkAndroid).toHaveBeenCalledWith(params);
      });

      it('should return false when user declines', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.launchExternalLinkAndroid.mockResolvedValueOnce(false);

        const result = await IAP.launchExternalLinkAndroid(defaultParams);

        expect(result).toBe(false);
      });

      it('should throw on non-Android', async () => {
        Object.assign(Platform, {OS: 'ios'});
        await expect(
          IAP.launchExternalLinkAndroid(defaultParams),
        ).rejects.toThrow('Billing Programs API is only supported on Android');
      });

      it('should handle native errors', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.launchExternalLinkAndroid.mockRejectedValueOnce(
          new Error('Launch failed'),
        );

        await expect(
          IAP.launchExternalLinkAndroid(defaultParams),
        ).rejects.toThrow('Launch failed');
      });

      it('should support external-content-link program', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.launchExternalLinkAndroid.mockResolvedValueOnce(true);

        const params = {
          billingProgram: 'external-content-link' as const,
          launchMode: 'launch-in-external-browser-or-app' as const,
          linkType: 'link-to-app-download' as const,
          linkUri: 'https://example.com/download',
        };

        await IAP.launchExternalLinkAndroid(params);

        expect(mockIap.launchExternalLinkAndroid).toHaveBeenCalledWith(params);
      });

      it('should support caller-will-launch-link mode', async () => {
        Object.assign(Platform, {OS: 'android'});
        mockIap.launchExternalLinkAndroid.mockResolvedValueOnce(true);

        const params = {
          billingProgram: 'external-offer' as const,
          launchMode: 'caller-will-launch-link' as const,
          linkType: 'link-to-digital-content-offer' as const,
          linkUri: 'https://example.com/custom',
        };

        await IAP.launchExternalLinkAndroid(params);

        expect(mockIap.launchExternalLinkAndroid).toHaveBeenCalledWith(params);
      });
    });
  });

  describe('ExternalPurchaseCustomLink APIs (iOS 18.1+)', () => {
    describe('isEligibleForExternalPurchaseCustomLinkIOS', () => {
      it('should return true when eligible on iOS', async () => {
        Object.assign(Platform, {OS: 'ios'});
        mockIap.isEligibleForExternalPurchaseCustomLinkIOS = jest.fn(
          async () => true,
        );

        const result = await IAP.isEligibleForExternalPurchaseCustomLinkIOS();

        expect(result).toBe(true);
        expect(
          mockIap.isEligibleForExternalPurchaseCustomLinkIOS,
        ).toHaveBeenCalled();
      });

      it('should return false when not eligible on iOS', async () => {
        Object.assign(Platform, {OS: 'ios'});
        mockIap.isEligibleForExternalPurchaseCustomLinkIOS = jest.fn(
          async () => false,
        );

        const result = await IAP.isEligibleForExternalPurchaseCustomLinkIOS();

        expect(result).toBe(false);
      });

      it('should return false on non-iOS platforms', async () => {
        Object.assign(Platform, {OS: 'android'});

        const result = await IAP.isEligibleForExternalPurchaseCustomLinkIOS();

        expect(result).toBe(false);
      });

      it('should return false on error', async () => {
        Object.assign(Platform, {OS: 'ios'});
        mockIap.isEligibleForExternalPurchaseCustomLinkIOS = jest.fn(
          async () => {
            throw new Error('Feature not supported');
          },
        );

        const result = await IAP.isEligibleForExternalPurchaseCustomLinkIOS();

        expect(result).toBe(false);
      });
    });

    describe('getExternalPurchaseCustomLinkTokenIOS', () => {
      it.each(['acquisition', 'services', 'in-app', 'link-out'] as const)(
        'should forward the %s token type on iOS',
        async (tokenType) => {
          Object.assign(Platform, {OS: 'ios'});
          const mockResult = {
            token: 'external-purchase-token-123',
            error: null,
          };
          mockIap.getExternalPurchaseCustomLinkTokenIOS = jest.fn(
            async () => mockResult,
          );

          const result =
            await IAP.getExternalPurchaseCustomLinkTokenIOS(tokenType);

          expect(result.token).toBe('external-purchase-token-123');
          expect(result.error).toBeNull();
          expect(
            mockIap.getExternalPurchaseCustomLinkTokenIOS,
          ).toHaveBeenCalledWith(tokenType);
        },
      );

      it('should throw on non-iOS platforms', async () => {
        Object.assign(Platform, {OS: 'android'});

        await expect(
          IAP.getExternalPurchaseCustomLinkTokenIOS('acquisition'),
        ).rejects.toThrow(
          'External purchase custom link is only supported on iOS 18.1+',
        );
      });

      it('should throw native errors', async () => {
        Object.assign(Platform, {OS: 'ios'});
        mockIap.getExternalPurchaseCustomLinkTokenIOS = jest.fn(async () => {
          throw new Error('Token generation failed');
        });

        await expect(
          IAP.getExternalPurchaseCustomLinkTokenIOS('acquisition'),
        ).rejects.toThrow('Token generation failed');
      });
    });

    describe('showExternalPurchaseCustomLinkNoticeIOS', () => {
      it('should return continued=true when user agrees on iOS', async () => {
        Object.assign(Platform, {OS: 'ios'});
        const mockResult = {
          continued: true,
          error: null,
        };
        mockIap.showExternalPurchaseCustomLinkNoticeIOS = jest.fn(
          async () => mockResult,
        );

        const result =
          await IAP.showExternalPurchaseCustomLinkNoticeIOS('browser');

        expect(result.continued).toBe(true);
        expect(result.error).toBeNull();
        expect(
          mockIap.showExternalPurchaseCustomLinkNoticeIOS,
        ).toHaveBeenCalledWith('browser');
      });

      it('should return continued=false when user declines on iOS', async () => {
        Object.assign(Platform, {OS: 'ios'});
        const mockResult = {
          continued: false,
          error: null,
        };
        mockIap.showExternalPurchaseCustomLinkNoticeIOS = jest.fn(
          async () => mockResult,
        );

        const result =
          await IAP.showExternalPurchaseCustomLinkNoticeIOS('browser');

        expect(result.continued).toBe(false);
      });

      it('should throw on non-iOS platforms', async () => {
        Object.assign(Platform, {OS: 'android'});

        await expect(
          IAP.showExternalPurchaseCustomLinkNoticeIOS('browser'),
        ).rejects.toThrow(
          'External purchase custom link is only supported on iOS 18.1+',
        );
      });

      it('should throw native errors', async () => {
        Object.assign(Platform, {OS: 'ios'});
        mockIap.showExternalPurchaseCustomLinkNoticeIOS = jest.fn(async () => {
          throw new Error('Notice display failed');
        });

        await expect(
          IAP.showExternalPurchaseCustomLinkNoticeIOS('browser'),
        ).rejects.toThrow('Notice display failed');
      });

      it('should handle unspecified noticeType gracefully', async () => {
        Object.assign(Platform, {OS: 'ios'});
        const mockResult = {
          continued: true,
          error: null,
        };
        mockIap.showExternalPurchaseCustomLinkNoticeIOS = jest.fn(
          async () => mockResult,
        );

        // 'unspecified' is a valid TypeScript value due to Nitro constraint workaround
        const result =
          await IAP.showExternalPurchaseCustomLinkNoticeIOS('unspecified');

        expect(result.continued).toBe(true);
        expect(
          mockIap.showExternalPurchaseCustomLinkNoticeIOS,
        ).toHaveBeenCalledWith('unspecified');
      });
    });
  });

  describe('subscriptionBillingIssueListener', () => {
    it('attaches native listener and returns removable subscription', () => {
      const handler = jest.fn();
      const sub = IAP.subscriptionBillingIssueListener(handler);

      expect(mockIap.addSubscriptionBillingIssueListener).toHaveBeenCalled();
      expect(typeof sub.remove).toBe('function');
    });

    it('remove() cleans up the JS-side listener', () => {
      const handler = jest.fn();
      const sub = IAP.subscriptionBillingIssueListener(handler);
      sub.remove();

      // Re-registering should still work after removal
      const handler2 = jest.fn();
      const sub2 = IAP.subscriptionBillingIssueListener(handler2);
      expect(sub2).toBeDefined();
    });

    it('reattaches a pre-init listener after initConnection', async () => {
      mockIap.addSubscriptionBillingIssueListener
        .mockImplementationOnce(() => {
          throw new Error('Nitro runtime not installed');
        })
        .mockImplementation(() => undefined);

      const handler = jest.fn();
      const sub = IAP.subscriptionBillingIssueListener(handler);
      expect(mockIap.addSubscriptionBillingIssueListener).toHaveBeenCalledTimes(
        1,
      );

      await IAP.initConnection();

      expect(mockIap.addSubscriptionBillingIssueListener).toHaveBeenCalledTimes(
        2,
      );
      sub.remove();
    });

    it('cleans up JS listener when native attach throws', () => {
      mockIap.addSubscriptionBillingIssueListener.mockImplementation(() => {
        throw new Error('native failure');
      });

      // Force re-require to reset native-attached state
      jest.resetModules();
      jest.doMock('react-native-nitro-modules', () => ({
        NitroModules: {
          createHybridObject: jest.fn(() => mockIap),
        },
      }));
      const freshIAP = require('../index');

      const handler = jest.fn();
      expect(() => freshIAP.subscriptionBillingIssueListener(handler)).toThrow(
        'native failure',
      );
    });

    it('reports an undecodable purchase instead of throwing', () => {
      const billingIssueListener = jest.fn();
      const errorListener = jest.fn();
      IAP.subscriptionBillingIssueListener(billingIssueListener);
      IAP.purchaseErrorListener(errorListener);
      const nativeHandler =
        mockIap.addSubscriptionBillingIssueListener.mock.calls[0][0];
      const nitroPurchase = {
        id: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'unknown',
        storeId: '!!!',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      };
      expect(() => nativeHandler(nitroPurchase)).not.toThrow();
      expect(billingIssueListener).not.toHaveBeenCalled();
      expect(errorListener).toHaveBeenCalledWith(
        expect.objectContaining({
          code: ErrorCode.BillingResponseJsonParseError,
          productId: 'p1',
        }),
      );
    });
  });

  describe('native failure normalization', () => {
    const replacedNativeMethods = new Map<string, unknown>();
    const replaceNativeMethod = (name: string, value: unknown) => {
      if (!replacedNativeMethods.has(name)) {
        replacedNativeMethods.set(name, mockIap[name]);
      }
      mockIap[name] = value;
    };

    afterEach(() => {
      for (const [name, value] of replacedNativeMethods) {
        if (value === undefined) delete mockIap[name];
        else mockIap[name] = value;
      }
      replacedNativeMethods.clear();
    });

    const iosFailureCases: {
      name: string;
      nativeMethod: string;
      invoke: () => Promise<unknown>;
    }[] = [
      {
        name: 'get promoted product',
        nativeMethod: 'getPromotedProductIOS',
        invoke: () => IAP.getPromotedProductIOS(),
      },
      {
        name: 'subscription status',
        nativeMethod: 'subscriptionStatusIOS',
        invoke: () => IAP.subscriptionStatusIOS('premium'),
      },
      {
        name: 'current entitlement',
        nativeMethod: 'currentEntitlementIOS',
        invoke: () => IAP.currentEntitlementIOS('premium'),
      },
      {
        name: 'latest transaction',
        nativeMethod: 'latestTransactionIOS',
        invoke: () => IAP.latestTransactionIOS('premium'),
      },
      {
        name: 'pending transactions',
        nativeMethod: 'getPendingTransactionsIOS',
        invoke: () => IAP.getPendingTransactionsIOS(),
      },
      {
        name: 'all transactions',
        nativeMethod: 'getAllTransactionsIOS',
        invoke: () => IAP.getAllTransactionsIOS(),
      },
      {
        name: 'manage subscriptions',
        nativeMethod: 'showManageSubscriptionsIOS',
        invoke: () => IAP.showManageSubscriptionsIOS(),
      },
      {
        name: 'intro offer eligibility',
        nativeMethod: 'isEligibleForIntroOfferIOS',
        invoke: () => IAP.isEligibleForIntroOfferIOS('group'),
      },
      {
        name: 'can make payments',
        nativeMethod: 'canMakePaymentsIOS',
        invoke: () => IAP.canMakePaymentsIOS(),
      },
      {
        name: 'receipt data',
        nativeMethod: 'getReceiptDataIOS',
        invoke: () => IAP.getReceiptDataIOS(),
      },
      {
        name: 'receipt refresh',
        nativeMethod: 'requestReceiptRefreshIOS',
        invoke: () => IAP.requestReceiptRefreshIOS(),
      },
      {
        name: 'transaction verification',
        nativeMethod: 'isTransactionVerifiedIOS',
        invoke: () => IAP.isTransactionVerifiedIOS('premium'),
      },
      {
        name: 'transaction JWS',
        nativeMethod: 'getTransactionJwsIOS',
        invoke: () => IAP.getTransactionJwsIOS('premium'),
      },
      {
        name: 'StoreKit sync',
        nativeMethod: 'syncIOS',
        invoke: () => IAP.syncIOS(),
      },
      {
        name: 'code redemption sheet',
        nativeMethod: 'openRedeemOfferCode',
        invoke: () => IAP.openRedeemOfferCode(),
      },
      {
        name: 'refund request',
        nativeMethod: 'beginRefundRequestIOS',
        invoke: () => IAP.beginRefundRequestIOS('premium'),
      },
      {
        name: 'iOS subscription deep link',
        nativeMethod: 'deepLinkToSubscriptionsIOS',
        invoke: () => IAP.deepLinkToSubscriptionsIOS(),
      },
    ];

    it.each(iosFailureCases)('normalizes $name failures', async (testCase) => {
      const nativeError = new Error('native failure');
      replaceNativeMethod(
        testCase.nativeMethod,
        jest.fn().mockRejectedValue(nativeError),
      );

      await expect(testCase.invoke()).rejects.toMatchObject({
        message: 'native failure',
      });
    });

    it('normalizes connection lifecycle failures', async () => {
      replaceNativeMethod(
        'initConnection',
        jest.fn().mockRejectedValueOnce(new Error('init failed')),
      );
      await expect(IAP.initConnection()).rejects.toMatchObject({
        message: 'init failed',
      });

      replaceNativeMethod('initConnection', jest.fn().mockResolvedValue(true));
      expect(IAP.isNitroReady()).toBe(true);
      Object.assign(Platform, {OS: 'android'});
      const existingListener = jest.fn();
      IAP.purchaseUpdatedListener(existingListener);
      replaceNativeMethod(
        'endConnection',
        jest.fn().mockRejectedValueOnce(new Error('end failed')),
      );
      await expect(IAP.endConnection()).rejects.toMatchObject({
        message: 'end failed',
      });

      await IAP.initConnection();
      const currentListener = jest.fn();
      IAP.purchaseUpdatedListener(currentListener);
      expect(mockIap.addPurchaseUpdatedListener).toHaveBeenCalledTimes(1);

      const nativeHandler = mockIap.addPurchaseUpdatedListener.mock.calls[0][0];
      nativeHandler({
        id: 't1',
        transactionId: 't1',
        productId: 'p1',
        transactionDate: Date.now(),
        store: 'google',
        storeId: 'play',
        quantity: 1,
        purchaseState: 'purchased',
        isAutoRenewing: false,
      });
      expect(existingListener).toHaveBeenCalledTimes(1);
      expect(currentListener).toHaveBeenCalledTimes(1);
    });

    it.each([
      {
        name: 'Billing Choice info',
        nativeMethod: 'getBillingChoiceInfoAndroid',
        invoke: () => IAP.getBillingChoiceInfoAndroid(),
      },
      {
        name: 'Billing Choice dialog',
        nativeMethod: 'showBillingProgramInformationDialogAndroid',
        invoke: () =>
          IAP.showBillingProgramInformationDialogAndroid({
            externalTransactionToken: 'opaque',
          }),
      },
      {
        name: 'Alternative Billing Only dialog',
        nativeMethod: 'showAlternativeBillingOnlyInformationDialogAndroid',
        invoke: () => IAP.showAlternativeBillingOnlyInformationDialogAndroid(),
      },
      {
        name: 'in-app messages',
        nativeMethod: 'showInAppMessagesAndroid',
        invoke: () => IAP.showInAppMessagesAndroid(),
      },
      {
        name: 'external link',
        nativeMethod: 'launchExternalLinkAndroid',
        invoke: () =>
          IAP.launchExternalLinkAndroid({
            billingProgram: 'external-offer',
            launchMode: 'launch-in-external-browser-or-app',
            linkType: 'link-to-digital-content-offer',
            linkUri: 'https://example.test',
          }),
      },
    ])('surfaces Android $name failures', async (testCase) => {
      Object.assign(Platform, {OS: 'android'});
      const nativeError = new Error('android failure');
      replaceNativeMethod(
        testCase.nativeMethod,
        jest.fn().mockRejectedValue(nativeError),
      );

      await expect(testCase.invoke()).rejects.toMatchObject({
        code: ErrorCode.Unknown,
        message: nativeError.message,
      });
    });

    it.each([
      {
        name: 'external notice sheet',
        nativeMethod: 'presentExternalPurchaseNoticeSheetIOS',
        invoke: () => IAP.presentExternalPurchaseNoticeSheetIOS(),
      },
      {
        name: 'external purchase link',
        nativeMethod: 'presentExternalPurchaseLinkIOS',
        invoke: () =>
          IAP.presentExternalPurchaseLinkIOS('https://example.test/purchase'),
      },
    ])('surfaces iOS $name failures', async (testCase) => {
      const nativeError = new Error('external purchase failure');
      replaceNativeMethod(
        testCase.nativeMethod,
        jest.fn().mockRejectedValue(nativeError),
      );

      await expect(testCase.invoke()).rejects.toMatchObject({
        code: ErrorCode.Unknown,
        message: nativeError.message,
      });
    });
  });

  describe('listener failure isolation', () => {
    const validPurchase = {
      id: 'transaction',
      transactionId: 'transaction',
      productId: 'premium',
      transactionDate: Date.now(),
      store: 'apple',
      storeId: 'apple',
      quantity: 1,
      purchaseState: 'purchased',
      isAutoRenewing: false,
    };

    it('isolates throwing purchase update and error listeners', () => {
      IAP.purchaseUpdatedListener(() => {
        throw new Error('consumer update failed');
      });
      mockIap.addPurchaseUpdatedListener.mock.calls[0][0](validPurchase);

      IAP.purchaseErrorListener(() => {
        throw new Error('consumer error failed');
      });
      mockIap.addPurchaseErrorListener.mock.calls[0][0]({
        code: 'network-error',
        message: 'offline',
      });

      expect(console.error).toHaveBeenCalled();
    });

    it('drops invalid native promoted products and isolates callback errors', () => {
      const listener = jest.fn(() => {
        throw new Error('consumer promoted product failed');
      });
      IAP.promotedProductListenerIOS(listener);
      const nativeHandler =
        mockIap.addPromotedProductListenerIOS.mock.calls[0][0];

      nativeHandler({id: null});
      nativeHandler({
        id: 'premium',
        title: 'Premium',
        description: 'Premium access',
        displayName: 'Premium',
        displayPrice: '$1.00',
        currency: 'USD',
        price: 1,
        platform: 'ios',
        type: 'in-app',
      });

      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('drops malformed billing issue events and isolates callback errors', () => {
      const listener = jest.fn(() => {
        throw new Error('consumer billing issue failed');
      });
      IAP.subscriptionBillingIssueListener(listener);
      const nativeHandler =
        mockIap.addSubscriptionBillingIssueListener.mock.calls[0][0];

      nativeHandler({productId: null});
      nativeHandler(validPurchase);

      expect(listener).toHaveBeenCalledTimes(1);
    });

    it.each([
      {
        name: 'purchase updates',
        platform: 'ios',
        api: 'purchaseUpdatedListener',
        nativeMethod: 'addPurchaseUpdatedListener',
        payload: validPurchase,
      },
      {
        name: 'purchase errors',
        platform: 'ios',
        api: 'purchaseErrorListener',
        nativeMethod: 'addPurchaseErrorListener',
        payload: {code: 'network-error', message: 'offline'},
      },
      {
        name: 'promoted products',
        platform: 'ios',
        api: 'promotedProductListenerIOS',
        nativeMethod: 'addPromotedProductListenerIOS',
        payload: {
          id: 'premium',
          title: 'Premium',
          description: 'Premium access',
          displayName: 'Premium',
          displayPrice: '$1.00',
          currency: 'USD',
          price: 1,
          platform: 'ios',
          type: 'in-app',
        },
      },
      {
        name: 'developer-provided billing',
        platform: 'android',
        api: 'developerProvidedBillingListenerAndroid',
        nativeMethod: 'addDeveloperProvidedBillingListenerAndroid',
        payload: {products: ['premium']},
      },
    ])(
      'rolls back a failed $name registration',
      ({platform, api, nativeMethod, payload}) => {
        Object.assign(Platform, {OS: platform});
        mockIap[nativeMethod].mockImplementationOnce(() => {
          throw new Error('native listener failed');
        });

        const staleListener = jest.fn();
        expect(() => IAP[api](staleListener)).toThrow('native listener failed');

        const currentListener = jest.fn();
        IAP[api](currentListener);
        mockIap[nativeMethod].mock.calls[1][0](payload);

        expect(staleListener).not.toHaveBeenCalled();
        expect(currentListener).toHaveBeenCalledTimes(1);
      },
    );

    it.each([
      {
        api: 'purchaseUpdatedListener',
        nativeMethod: 'addPurchaseUpdatedListener',
      },
      {api: 'purchaseErrorListener', nativeMethod: 'addPurchaseErrorListener'},
      {
        api: 'promotedProductListenerIOS',
        nativeMethod: 'addPromotedProductListenerIOS',
      },
    ])('keeps $api inert while Nitro initializes', ({api, nativeMethod}) => {
      mockIap[nativeMethod] = jest.fn(() => {
        throw new Error('Nitro runtime not installed');
      });

      expect(() => IAP[api](jest.fn())).not.toThrow();
      expect(console.warn).toHaveBeenCalled();
    });
  });

  describe('request payload coverage', () => {
    it('forwards optional Apple purchase fields', async () => {
      await IAP.requestPurchase({
        request: {
          apple: {
            sku: 'premium',
            andDangerouslyFinishTransactionAutomatically: false,
            appAccountToken: '00000000-0000-0000-0000-000000000000',
            quantity: 2,
          },
        },
        type: 'in-app',
      });

      expect(mockIap.requestPurchase).toHaveBeenCalledWith({
        type: 'in-app',
        apple: {
          sku: 'premium',
          andDangerouslyFinishTransactionAutomatically: false,
          appAccountToken: '00000000-0000-0000-0000-000000000000',
          quantity: 2,
        },
      });
    });

    it('forwards optional Android purchase fields', async () => {
      Object.assign(Platform, {OS: 'android'});
      await IAP.requestPurchase({
        request: {
          google: {
            skus: ['coins'],
            obfuscatedAccountId: 'account-alias',
            obfuscatedProfileId: 'profile-alias',
            isOfferPersonalized: false,
            offerToken: 'opaque-offer',
          },
        },
        type: 'in-app',
      });

      expect(mockIap.requestPurchase).toHaveBeenCalledWith({
        type: 'in-app',
        google: {
          skus: ['coins'],
          obfuscatedAccountId: 'account-alias',
          obfuscatedProfileId: 'profile-alias',
          isOfferPersonalized: false,
          offerToken: 'opaque-offer',
        },
      });
    });

    it('rejects a missing request and unsupported product type', async () => {
      await expect(
        IAP.requestPurchase({request: undefined, type: 'in-app'}),
      ).rejects.toThrow(/Missing purchase request configuration/);
      await expect(
        IAP.fetchProducts({skus: ['premium'], type: 'legacy'}),
      ).rejects.toThrow(/Unsupported product type/);
    });
  });
});
