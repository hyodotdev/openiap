// Mock the native module first
jest.mock('../../ExpoIapModule', () => ({
  __esModule: true,
  default: {
    canMakePaymentsIOS: jest.fn(),
    isEligibleForIntroOfferIOS: jest.fn(),
    syncIOS: jest.fn(),
    subscriptionStatusIOS: jest.fn(),
    currentEntitlementIOS: jest.fn(),
    latestTransactionIOS: jest.fn(),
    beginRefundRequestIOS: jest.fn(),
    showManageSubscriptionsIOS: jest.fn(),
    getReceiptDataIOS: jest.fn(),
    getStorefront: jest.fn(),
    requestReceiptRefreshIOS: jest.fn(),
    isTransactionVerifiedIOS: jest.fn(),
    getTransactionJwsIOS: jest.fn(),
    openRedeemOfferCode: jest.fn(async () => null),
    getAppTransactionIOS: jest.fn(),
    getPromotedProductIOS: jest.fn(),
    getPendingTransactionsIOS: jest.fn(),
    getAllTransactionsIOS: jest.fn(),
    clearTransactionIOS: jest.fn(),
    USING_ONSIDE_SDK: false,
    deepLinkToSubscriptionsIOS: jest.fn(),
    canPresentExternalPurchaseNoticeIOS: jest.fn(),
    presentExternalPurchaseNoticeSheetIOS: jest.fn(),
    presentExternalPurchaseLinkIOS: jest.fn(),
    isEligibleForExternalPurchaseCustomLinkIOS: jest.fn(),
    getExternalPurchaseCustomLinkTokenIOS: jest.fn(),
    showExternalPurchaseCustomLinkNoticeIOS: jest.fn(),
  },
}));

jest.mock('expo-onside');

// Mock React Native's Linking module
jest.mock('react-native', () => ({
  Linking: {
    openURL: jest.fn(),
  },
  Platform: {
    OS: 'ios',
    select: jest.fn((spec: {ios?: unknown; default?: unknown}) =>
      spec.ios !== undefined ? spec.ios : spec.default,
    ),
  },
}));

/* eslint-disable import/first */
import ExpoIapModule from '../../ExpoIapModule';
import {Linking, Platform} from 'react-native';
import {ErrorCode} from '../../types';
import {
  canMakePaymentsIOS,
  isEligibleForIntroOfferIOS,
  syncIOS,
  subscriptionStatusIOS,
  currentEntitlementIOS,
  latestTransactionIOS,
  beginRefundRequestIOS,
  showManageSubscriptionsIOS,
  getReceiptDataIOS,
  requestReceiptRefreshIOS,
  isTransactionVerifiedIOS,
  getTransactionJwsIOS,
  getAppTransactionIOS,
  getPromotedProductIOS,
  deepLinkToSubscriptionsIOS,
  isProductIOS,
  getPendingTransactionsIOS,
  getAllTransactionsIOS,
  clearTransactionIOS,
  canPresentExternalPurchaseNoticeIOS,
  presentExternalPurchaseNoticeSheetIOS,
  presentExternalPurchaseLinkIOS,
  isEligibleForExternalPurchaseCustomLinkIOS,
  getExternalPurchaseCustomLinkTokenIOS,
  showExternalPurchaseCustomLinkNoticeIOS,
} from '../ios';
/* eslint-enable import/first */

const validPurchase = (id: string) => ({
  id,
  transactionId: id,
  productId: 'premium',
  transactionDate: 1720000000000,
  store: 'apple',
  storeId: 'apple',
  quantity: 1,
  purchaseState: 'purchased',
  isAutoRenewing: false,
});

describe('iOS Module Functions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('canMakePaymentsIOS', () => {
    it.each([true, false])('returns the native value %s', async (allowed) => {
      (ExpoIapModule.canMakePaymentsIOS as jest.Mock).mockResolvedValue(
        allowed,
      );

      await expect(canMakePaymentsIOS()).resolves.toBe(allowed);
      expect(ExpoIapModule.canMakePaymentsIOS).toHaveBeenCalledTimes(1);
    });

    it('reads the native value again on every call', async () => {
      (ExpoIapModule.canMakePaymentsIOS as jest.Mock)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);

      await expect(canMakePaymentsIOS()).resolves.toBe(true);
      await expect(canMakePaymentsIOS()).resolves.toBe(false);
    });

    it('rejects with the native error instead of resolving false', async () => {
      (ExpoIapModule.canMakePaymentsIOS as jest.Mock).mockRejectedValue({
        code: ErrorCode.ServiceError,
        message: 'StoreKit unavailable',
      });

      await expect(canMakePaymentsIOS()).rejects.toMatchObject({
        code: ErrorCode.ServiceError,
      });
    });

    it('rejects off iOS without calling the native module', async () => {
      Object.assign(Platform, {OS: 'android'});
      try {
        await expect(canMakePaymentsIOS()).rejects.toThrow(
          'canMakePaymentsIOS is only available on iOS',
        );
      } finally {
        Object.assign(Platform, {OS: 'ios'});
      }

      expect(ExpoIapModule.canMakePaymentsIOS).not.toHaveBeenCalled();
    });
  });

  describe('isEligibleForIntroOfferIOS', () => {
    it('should call native module with correct groupId parameter', async () => {
      const mockGroupId = 'com.example.monthly';
      const mockResult = true;

      (ExpoIapModule.isEligibleForIntroOfferIOS as jest.Mock).mockResolvedValue(
        mockResult,
      );

      const result = await isEligibleForIntroOfferIOS(mockGroupId);

      expect(ExpoIapModule.isEligibleForIntroOfferIOS).toHaveBeenCalledWith(
        mockGroupId,
      );
      expect(ExpoIapModule.isEligibleForIntroOfferIOS).toHaveBeenCalledTimes(1);
      expect(result).toBe(mockResult);
    });

    it('should handle different groupId values', async () => {
      const testCases = [
        'premium-group',
        'basic-group',
        'enterprise-group-123',
        'com.example.subscriptions.monthly',
      ];

      for (const groupId of testCases) {
        (
          ExpoIapModule.isEligibleForIntroOfferIOS as jest.Mock
        ).mockResolvedValue(true);

        await isEligibleForIntroOfferIOS(groupId);

        expect(
          ExpoIapModule.isEligibleForIntroOfferIOS,
        ).toHaveBeenLastCalledWith(groupId);
      }
    });

    it('should propagate errors from native module', async () => {
      const mockError = new Error('Native module error');
      (ExpoIapModule.isEligibleForIntroOfferIOS as jest.Mock).mockRejectedValue(
        mockError,
      );

      await expect(isEligibleForIntroOfferIOS('test-group')).rejects.toThrow(
        'Native module error',
      );
    });

    it('should throw when groupId missing', async () => {
      // @ts-expect-error force undefined to exercise runtime guard
      await expect(isEligibleForIntroOfferIOS(undefined)).rejects.toThrow(
        /requires a groupId/,
      );
    });
  });

  describe('syncIOS', () => {
    it('should call native sync function', async () => {
      (ExpoIapModule.syncIOS as jest.Mock).mockResolvedValue(true);

      const result = await syncIOS();

      expect(ExpoIapModule.syncIOS).toHaveBeenCalledTimes(1);
      expect(result).toBe(true);
    });
  });

  describe('subscriptionStatusIOS', () => {
    it('should call native module with SKU parameter', async () => {
      const mockSku = 'com.example.subscription';
      const mockStatus = [
        {
          state: 'subscribed',
          renewalInfo: {
            willAutoRenew: true,
            autoRenewPreference: 'com.example.subscription.premium',
          },
        },
      ];

      (ExpoIapModule.subscriptionStatusIOS as jest.Mock).mockResolvedValue(
        mockStatus,
      );

      const result = await subscriptionStatusIOS(mockSku);
      expect(ExpoIapModule.subscriptionStatusIOS).toHaveBeenCalledWith(mockSku);
      expect(result).toEqual(mockStatus);
    });

    it('should return empty array when native module returns null', async () => {
      const mockSku = 'com.example.subscription';
      (ExpoIapModule.subscriptionStatusIOS as jest.Mock).mockResolvedValue(
        null,
      );

      const result = await subscriptionStatusIOS(mockSku);

      expect(result).toEqual([]);
    });

    it('should throw when SKU missing', async () => {
      // @ts-expect-error runtime guard
      await expect(subscriptionStatusIOS(undefined)).rejects.toThrow(
        /requires a SKU/,
      );
    });
  });

  describe('getAppTransactionIOS', () => {
    it('should return app transaction with Id fields (not ID)', async () => {
      const mockTransaction = {
        appTransactionId: 'test-transaction-123',
        bundleId: 'com.example.app',
        appVersion: '1.0.0',
        originalAppVersion: '1.0.0',
        originalPurchaseDate: Date.now(),
        deviceVerification: 'verification-data',
        deviceVerificationNonce: 'nonce-123',
        environment: 'Production',
        signedDate: Date.now(),
        appId: 123456,
        appVersionId: 789012,
      };

      (ExpoIapModule.getAppTransactionIOS as jest.Mock).mockResolvedValue(
        mockTransaction,
      );

      const result = await getAppTransactionIOS();

      expect(ExpoIapModule.getAppTransactionIOS).toHaveBeenCalledTimes(1);
      expect(result).toEqual(mockTransaction);
      expect(result?.appTransactionId).toBe('test-transaction-123');
      expect(result?.bundleId).toBe('com.example.app');
      expect(result?.appId).toBe(123456);
      expect(result?.appVersionId).toBe(789012);
    });

    it('should handle null response', async () => {
      (ExpoIapModule.getAppTransactionIOS as jest.Mock).mockResolvedValue(null);

      const result = await getAppTransactionIOS();

      expect(result).toBeNull();
    });
  });

  describe('Type Guards', () => {
    describe('isProductIOS', () => {
      it('should correctly identify iOS products', () => {
        const iosProduct = {
          platform: 'ios',
          id: 'com.example.product',
          price: '$9.99',
        };

        const androidProduct = {
          platform: 'android',
          id: 'com.example.product',
          price: '$9.99',
        };

        const invalidProduct = {
          id: 'com.example.product',
          price: '$9.99',
        };

        expect(isProductIOS(iosProduct)).toBe(true);
        expect(isProductIOS(androidProduct)).toBe(false);
        expect(isProductIOS(invalidProduct)).toBe(false);
        expect(isProductIOS(null)).toBe(false);
        expect(isProductIOS(undefined)).toBe(false);
      });
    });
  });

  describe('Deep Link Functions', () => {
    it('opens the native subscription management sheet', async () => {
      (ExpoIapModule.deepLinkToSubscriptionsIOS as jest.Mock).mockResolvedValue(
        true,
      );

      await deepLinkToSubscriptionsIOS();

      expect(ExpoIapModule.deepLinkToSubscriptionsIOS).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalled();
    });

    it('opens the App Store web page through the Onside module', async () => {
      Object.assign(ExpoIapModule, {USING_ONSIDE_SDK: true});
      try {
        await deepLinkToSubscriptionsIOS();
      } finally {
        Object.assign(ExpoIapModule, {USING_ONSIDE_SDK: false});
      }

      expect(ExpoIapModule.deepLinkToSubscriptionsIOS).not.toHaveBeenCalled();
      expect(Linking.openURL).toHaveBeenCalledWith(
        'https://apps.apple.com/account/subscriptions',
      );
    });

    it('rejects on Android instead of opening an Apple URL', async () => {
      Object.assign(Platform, {OS: 'android'});
      try {
        await expect(deepLinkToSubscriptionsIOS()).rejects.toThrow(
          'deepLinkToSubscriptionsIOS is only available on iOS',
        );
      } finally {
        Object.assign(Platform, {OS: 'ios'});
      }

      expect(Linking.openURL).not.toHaveBeenCalled();
      expect(ExpoIapModule.deepLinkToSubscriptionsIOS).not.toHaveBeenCalled();
    });

    it('rethrows a native envelope rejection as a PurchaseError', async () => {
      (ExpoIapModule.deepLinkToSubscriptionsIOS as jest.Mock).mockRejectedValue(
        {
          code: 'not-prepared',
          message:
            'IapException: OPENIAP_ERROR_JSON:{"code":"not-prepared","message":"Billing is not prepared","platform":"ios"} (at ExpoIap/ExpoIapHelper.swift:21)',
        },
      );

      await expect(deepLinkToSubscriptionsIOS()).rejects.toMatchObject({
        name: '[expo-iap]: PurchaseError',
        code: ErrorCode.NotPrepared,
        message: 'Billing is not prepared',
        platform: 'ios',
      });
    });
  });

  describe('Other iOS Functions', () => {
    it('should call currentEntitlementIOS with SKU', async () => {
      const mockSku = 'com.example.entitlement';
      const mockEntitlement = {
        id: 'legacy-id',
        productId: mockSku,
        transactionId: 'txn-1',
      };

      (ExpoIapModule.currentEntitlementIOS as jest.Mock).mockResolvedValue(
        mockEntitlement,
      );

      const result = await currentEntitlementIOS(mockSku);

      expect(ExpoIapModule.currentEntitlementIOS).toHaveBeenCalledWith(mockSku);
      expect(result?.id).toBe('legacy-id');
      expect(result?.transactionId).toBe('txn-1');
    });

    it('currentEntitlementIOS throws when SKU missing', async () => {
      // @ts-expect-error runtime guard
      await expect(currentEntitlementIOS(undefined)).rejects.toThrow(
        /requires a SKU/,
      );
    });

    it('currentEntitlementIOS returns null when native returns null', async () => {
      const mockSku = 'com.example.entitlement';
      (ExpoIapModule.currentEntitlementIOS as jest.Mock).mockResolvedValue(
        null,
      );

      const result = await currentEntitlementIOS(mockSku);

      expect(result).toBeNull();
    });

    it('should call latestTransactionIOS with SKU', async () => {
      const mockSku = 'com.example.product';
      const mockTransaction = {id: mockSku, transactionId: '123'};

      (ExpoIapModule.latestTransactionIOS as jest.Mock).mockResolvedValue(
        mockTransaction,
      );

      const result = await latestTransactionIOS(mockSku);

      expect(ExpoIapModule.latestTransactionIOS).toHaveBeenCalledWith(mockSku);
      expect(result?.id).toBe('com.example.product');
      expect(result?.transactionId).toBe('123');
    });

    it('latestTransactionIOS throws when SKU missing', async () => {
      // @ts-expect-error runtime guard
      await expect(latestTransactionIOS(undefined)).rejects.toThrow(
        /requires a SKU/,
      );
    });

    it('latestTransactionIOS returns null when native module returns undefined', async () => {
      const mockSku = 'com.example.product';

      (ExpoIapModule.latestTransactionIOS as jest.Mock).mockResolvedValue(
        undefined,
      );

      const result = await latestTransactionIOS(mockSku);

      expect(result).toBeNull();
    });

    it('should call beginRefundRequestIOS with SKU', async () => {
      const mockSku = 'com.example.product';
      const mockStatus = 'success';

      (ExpoIapModule.beginRefundRequestIOS as jest.Mock).mockResolvedValue(
        mockStatus,
      );

      const result = await beginRefundRequestIOS(mockSku);

      expect(ExpoIapModule.beginRefundRequestIOS).toHaveBeenCalledWith(mockSku);
      expect(result).toBe(mockStatus);
    });

    it('beginRefundRequestIOS throws when SKU missing', async () => {
      // @ts-expect-error runtime guard
      await expect(beginRefundRequestIOS(undefined)).rejects.toThrow(
        /requires a SKU/,
      );
    });

    it('beginRefundRequestIOS returns null when native module returns undefined', async () => {
      const mockSku = 'com.example.product';
      (ExpoIapModule.beginRefundRequestIOS as jest.Mock).mockResolvedValue(
        undefined,
      );

      const result = await beginRefundRequestIOS(mockSku);

      expect(result).toBeNull();
    });

    it('should call showManageSubscriptionsIOS', async () => {
      const mockPurchases = [validPurchase('txn-77')];
      (ExpoIapModule.showManageSubscriptionsIOS as jest.Mock).mockResolvedValue(
        mockPurchases,
      );

      const result = await showManageSubscriptionsIOS();

      expect(ExpoIapModule.showManageSubscriptionsIOS).toHaveBeenCalledTimes(1);
      expect(Array.isArray(result)).toBe(true);
      expect(result[0]?.id).toBe('txn-77');
      expect(result[0]?.transactionId).toBe('txn-77');
    });

    it('showManageSubscriptionsIOS rejects when native returns null', async () => {
      (ExpoIapModule.showManageSubscriptionsIOS as jest.Mock).mockResolvedValue(
        null,
      );

      await expect(showManageSubscriptionsIOS()).rejects.toMatchObject({
        code: 'billing-response-json-parse-error',
      });
    });

    it('should call getReceiptDataIOS', async () => {
      const mockReceipt = 'base64-receipt-data';

      (ExpoIapModule.getReceiptDataIOS as jest.Mock).mockResolvedValue(
        mockReceipt,
      );

      const result = await getReceiptDataIOS();

      expect(ExpoIapModule.getReceiptDataIOS).toHaveBeenCalledTimes(1);
      expect(result).toBe(mockReceipt);
    });

    it('should call requestReceiptRefreshIOS and return refreshed receipt', async () => {
      const mockReceipt = 'refreshed-base64-receipt-data';

      (ExpoIapModule.requestReceiptRefreshIOS as jest.Mock).mockResolvedValue(
        mockReceipt,
      );

      const result = await requestReceiptRefreshIOS();

      expect(ExpoIapModule.requestReceiptRefreshIOS).toHaveBeenCalledTimes(1);
      expect(result).toBe(mockReceipt);
    });

    it('requestReceiptRefreshIOS should propagate errors', async () => {
      const mockError = new Error('Sync failed');
      (ExpoIapModule.requestReceiptRefreshIOS as jest.Mock).mockRejectedValue(
        mockError,
      );

      await expect(requestReceiptRefreshIOS()).rejects.toThrow('Sync failed');
    });

    it('should call isTransactionVerifiedIOS with SKU', async () => {
      const mockSku = 'com.example.product';

      (ExpoIapModule.isTransactionVerifiedIOS as jest.Mock).mockResolvedValue(
        true,
      );

      const result = await isTransactionVerifiedIOS(mockSku);

      expect(ExpoIapModule.isTransactionVerifiedIOS).toHaveBeenCalledWith(
        mockSku,
      );
      expect(result).toBe(true);
    });

    it('isTransactionVerifiedIOS throws when SKU missing', async () => {
      // @ts-expect-error runtime guard
      await expect(isTransactionVerifiedIOS(undefined)).rejects.toThrow(
        /requires a SKU/,
      );
    });

    it('should call getTransactionJwsIOS with SKU', async () => {
      const mockSku = 'com.example.product';
      const mockJws = 'jws-token-string';

      (ExpoIapModule.getTransactionJwsIOS as jest.Mock).mockResolvedValue(
        mockJws,
      );

      const result = await getTransactionJwsIOS(mockSku);

      expect(ExpoIapModule.getTransactionJwsIOS).toHaveBeenCalledWith(mockSku);
      expect(result).toBe(mockJws);
    });

    it('getTransactionJwsIOS returns empty string when native returns null', async () => {
      (ExpoIapModule.getTransactionJwsIOS as jest.Mock).mockResolvedValue(null);

      const result = await getTransactionJwsIOS('com.example.product');

      expect(result).toBe('');
    });

    it('getTransactionJwsIOS throws when SKU missing', async () => {
      // @ts-expect-error runtime guard
      await expect(getTransactionJwsIOS(undefined)).rejects.toThrow(
        /requires a SKU/,
      );
    });

    it('should call getPromotedProductIOS', async () => {
      const mockProduct = {id: 'promoted-product', price: '$4.99'};

      (ExpoIapModule.getPromotedProductIOS as jest.Mock).mockResolvedValue(
        mockProduct,
      );

      const result = await getPromotedProductIOS();

      expect(ExpoIapModule.getPromotedProductIOS).toHaveBeenCalledTimes(1);
      expect(result).toEqual(mockProduct);
    });

    it('getPromotedProductIOS returns null when native returns null', async () => {
      (ExpoIapModule.getPromotedProductIOS as jest.Mock).mockResolvedValue(
        null,
      );

      const result = await getPromotedProductIOS();

      expect(result).toBeNull();
    });

    it('normalizes pending transactions list', async () => {
      (ExpoIapModule.getPendingTransactionsIOS as jest.Mock).mockResolvedValue([
        validPurchase('txn-pending'),
      ]);

      const result = await getPendingTransactionsIOS();

      expect(ExpoIapModule.getPendingTransactionsIOS).toHaveBeenCalledTimes(1);
      expect(result[0]?.id).toBe('txn-pending');
    });

    it('clears iOS transactions', async () => {
      (ExpoIapModule.clearTransactionIOS as jest.Mock).mockResolvedValue(true);

      const result = await clearTransactionIOS();

      expect(ExpoIapModule.clearTransactionIOS).toHaveBeenCalledTimes(1);
      expect(result).toBe(true);
    });

    it('transaction list APIs reject null and mixed foreign batches', async () => {
      (ExpoIapModule.getPendingTransactionsIOS as jest.Mock).mockResolvedValue(
        null,
      );
      await expect(getPendingTransactionsIOS()).rejects.toMatchObject({
        code: 'billing-response-json-parse-error',
      });

      const valid = validPurchase('valid');
      (ExpoIapModule.getAllTransactionsIOS as jest.Mock).mockResolvedValue([
        valid,
        {...valid, id: 'foreign', store: 'google'},
      ]);
      await expect(getAllTransactionsIOS()).rejects.toMatchObject({
        code: 'billing-response-json-parse-error',
      });
    });

    it('clearTransactionIOS returns false when native resolves undefined', async () => {
      (ExpoIapModule.clearTransactionIOS as jest.Mock).mockResolvedValue(
        undefined,
      );

      const result = await clearTransactionIOS();

      expect(result).toBe(false);
    });
  });

  describe('External Purchase APIs', () => {
    describe('canPresentExternalPurchaseNoticeIOS', () => {
      it('should return true when native module returns true', async () => {
        (
          ExpoIapModule.canPresentExternalPurchaseNoticeIOS as jest.Mock
        ).mockResolvedValue(true);

        const result = await canPresentExternalPurchaseNoticeIOS();

        expect(
          ExpoIapModule.canPresentExternalPurchaseNoticeIOS,
        ).toHaveBeenCalledTimes(1);
        expect(result).toBe(true);
      });

      it('should return false when native module returns false', async () => {
        (
          ExpoIapModule.canPresentExternalPurchaseNoticeIOS as jest.Mock
        ).mockResolvedValue(false);

        const result = await canPresentExternalPurchaseNoticeIOS();

        expect(result).toBe(false);
      });

      it('should return false when native module returns null', async () => {
        (
          ExpoIapModule.canPresentExternalPurchaseNoticeIOS as jest.Mock
        ).mockResolvedValue(null);

        const result = await canPresentExternalPurchaseNoticeIOS();

        expect(result).toBe(false);
      });
    });

    describe('presentExternalPurchaseNoticeSheetIOS', () => {
      it('should return result with continue and token', async () => {
        const mockResult = {
          result: 'continue',
          externalPurchaseToken: 'token-abc-123',
        };
        (
          ExpoIapModule.presentExternalPurchaseNoticeSheetIOS as jest.Mock
        ).mockResolvedValue(mockResult);

        const result = await presentExternalPurchaseNoticeSheetIOS();

        expect(
          ExpoIapModule.presentExternalPurchaseNoticeSheetIOS,
        ).toHaveBeenCalledTimes(1);
        expect(result.result).toBe('continue');
        expect(result.externalPurchaseToken).toBe('token-abc-123');
      });

      it('should return result with dismissed action', async () => {
        const mockResult = {
          result: 'dismissed',
        };
        (
          ExpoIapModule.presentExternalPurchaseNoticeSheetIOS as jest.Mock
        ).mockResolvedValue(mockResult);

        const result = await presentExternalPurchaseNoticeSheetIOS();

        expect(result.result).toBe('dismissed');
        expect(result.externalPurchaseToken).toBeUndefined();
      });

      it('should propagate errors from native module', async () => {
        const mockError = new Error('External purchase notice failed');
        (
          ExpoIapModule.presentExternalPurchaseNoticeSheetIOS as jest.Mock
        ).mockRejectedValue(mockError);

        await expect(presentExternalPurchaseNoticeSheetIOS()).rejects.toThrow(
          'External purchase notice failed',
        );
      });
    });

    describe('presentExternalPurchaseLinkIOS', () => {
      it('should call native module with URL parameter', async () => {
        const mockUrl = 'https://example.com/purchase';
        const mockResult = {success: true};
        (
          ExpoIapModule.presentExternalPurchaseLinkIOS as jest.Mock
        ).mockResolvedValue(mockResult);

        const result = await presentExternalPurchaseLinkIOS(mockUrl);

        expect(
          ExpoIapModule.presentExternalPurchaseLinkIOS,
        ).toHaveBeenCalledWith(mockUrl);
        expect(result.success).toBe(true);
      });

      it('should return error result when link fails', async () => {
        const mockUrl = 'https://example.com/purchase';
        const mockResult = {
          success: false,
          error: 'Network unavailable',
        };
        (
          ExpoIapModule.presentExternalPurchaseLinkIOS as jest.Mock
        ).mockResolvedValue(mockResult);

        const result = await presentExternalPurchaseLinkIOS(mockUrl);

        expect(result.success).toBe(false);
        expect(result.error).toBe('Network unavailable');
      });
    });
  });

  describe('ExternalPurchaseCustomLink APIs (iOS 18.1+)', () => {
    describe('isEligibleForExternalPurchaseCustomLinkIOS', () => {
      it('should return true when eligible', async () => {
        (
          ExpoIapModule.isEligibleForExternalPurchaseCustomLinkIOS as jest.Mock
        ).mockResolvedValue(true);

        const result = await isEligibleForExternalPurchaseCustomLinkIOS();

        expect(
          ExpoIapModule.isEligibleForExternalPurchaseCustomLinkIOS,
        ).toHaveBeenCalledTimes(1);
        expect(result).toBe(true);
      });

      it('should return false when not eligible', async () => {
        (
          ExpoIapModule.isEligibleForExternalPurchaseCustomLinkIOS as jest.Mock
        ).mockResolvedValue(false);

        const result = await isEligibleForExternalPurchaseCustomLinkIOS();

        expect(result).toBe(false);
      });

      it('should return false when native returns null', async () => {
        (
          ExpoIapModule.isEligibleForExternalPurchaseCustomLinkIOS as jest.Mock
        ).mockResolvedValue(null);

        const result = await isEligibleForExternalPurchaseCustomLinkIOS();

        expect(result).toBe(false);
      });

      it('should propagate errors from native module', async () => {
        const mockError = new Error('iOS version not supported');
        (
          ExpoIapModule.isEligibleForExternalPurchaseCustomLinkIOS as jest.Mock
        ).mockRejectedValue(mockError);

        await expect(
          isEligibleForExternalPurchaseCustomLinkIOS(),
        ).rejects.toThrow('iOS version not supported');
      });
    });

    describe('getExternalPurchaseCustomLinkTokenIOS', () => {
      it.each(['acquisition', 'services', 'in-app', 'link-out'] as const)(
        'should call the native module with the %s token type',
        async (tokenType) => {
          const mockResult = {token: 'acquisition-token-xyz'};
          (
            ExpoIapModule.getExternalPurchaseCustomLinkTokenIOS as jest.Mock
          ).mockResolvedValue(mockResult);

          const result = await getExternalPurchaseCustomLinkTokenIOS(tokenType);

          expect(
            ExpoIapModule.getExternalPurchaseCustomLinkTokenIOS,
          ).toHaveBeenCalledWith(tokenType);
          expect(result.token).toBe('acquisition-token-xyz');
        },
      );

      it('should return error when token fetch fails', async () => {
        const mockResult = {
          error: 'App not eligible',
        };
        (
          ExpoIapModule.getExternalPurchaseCustomLinkTokenIOS as jest.Mock
        ).mockResolvedValue(mockResult);

        const result = await getExternalPurchaseCustomLinkTokenIOS(
          'acquisition',
        );

        expect(result.error).toBe('App not eligible');
        expect(result.token).toBeUndefined();
      });

      it('should throw when tokenType missing', async () => {
        await expect(
          // @ts-expect-error runtime guard
          getExternalPurchaseCustomLinkTokenIOS(undefined),
        ).rejects.toThrow(/requires a tokenType/);
      });

      it('should throw when tokenType is empty string', async () => {
        await expect(
          // @ts-expect-error runtime guard
          getExternalPurchaseCustomLinkTokenIOS(''),
        ).rejects.toThrow(/requires a tokenType/);
      });

      it('should propagate errors from native module', async () => {
        const mockError = new Error('Failed to get token');
        (
          ExpoIapModule.getExternalPurchaseCustomLinkTokenIOS as jest.Mock
        ).mockRejectedValue(mockError);

        await expect(
          getExternalPurchaseCustomLinkTokenIOS('acquisition'),
        ).rejects.toThrow('Failed to get token');
      });
    });

    describe('showExternalPurchaseCustomLinkNoticeIOS', () => {
      it('should call native module with browser notice type', async () => {
        const mockResult = {continued: true};
        (
          ExpoIapModule.showExternalPurchaseCustomLinkNoticeIOS as jest.Mock
        ).mockResolvedValue(mockResult);

        const result = await showExternalPurchaseCustomLinkNoticeIOS('browser');

        expect(
          ExpoIapModule.showExternalPurchaseCustomLinkNoticeIOS,
        ).toHaveBeenCalledWith('browser');
        expect(result.continued).toBe(true);
      });

      it('should return continued false when user cancels', async () => {
        const mockResult = {continued: false};
        (
          ExpoIapModule.showExternalPurchaseCustomLinkNoticeIOS as jest.Mock
        ).mockResolvedValue(mockResult);

        const result = await showExternalPurchaseCustomLinkNoticeIOS('browser');

        expect(result.continued).toBe(false);
      });

      it('should return error when notice fails', async () => {
        const mockResult = {
          continued: false,
          error: 'Not eligible',
        };
        (
          ExpoIapModule.showExternalPurchaseCustomLinkNoticeIOS as jest.Mock
        ).mockResolvedValue(mockResult);

        const result = await showExternalPurchaseCustomLinkNoticeIOS('browser');

        expect(result.continued).toBe(false);
        expect(result.error).toBe('Not eligible');
      });

      it('should throw when noticeType missing', async () => {
        await expect(
          // @ts-expect-error runtime guard
          showExternalPurchaseCustomLinkNoticeIOS(undefined),
        ).rejects.toThrow(/requires a noticeType/);
      });

      it('should throw when noticeType is empty string', async () => {
        await expect(
          // @ts-expect-error runtime guard
          showExternalPurchaseCustomLinkNoticeIOS(''),
        ).rejects.toThrow(/requires a noticeType/);
      });

      it('should propagate errors from native module', async () => {
        const mockError = new Error('Notice display failed');
        (
          ExpoIapModule.showExternalPurchaseCustomLinkNoticeIOS as jest.Mock
        ).mockRejectedValue(mockError);

        await expect(
          showExternalPurchaseCustomLinkNoticeIOS('browser'),
        ).rejects.toThrow('Notice display failed');
      });
    });
  });
});
