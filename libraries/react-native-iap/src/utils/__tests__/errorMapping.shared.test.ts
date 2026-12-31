import {ErrorCode} from '../../types';
import {
  createPurchaseError,
  createPurchaseErrorFromPlatform,
  DUPLICATE_PURCHASE_CODE,
  ErrorCodeMapping,
  ErrorCodeUtils,
  getUserFriendlyErrorMessage,
  isDuplicatePurchaseError,
  isNetworkError,
  isRecoverableError,
  isUserCancelledError,
  normalizeErrorCodeFromNative,
  purchaseErrorFromEvent,
} from '../errorMapping';
import {PACKAGE_NAME} from '../packageName';

// Mirrored into the other packages with errorMapping.ts by specs/client `bun run sync`.
describe('shared errorMapping', () => {
  it('maps Play response codes on Android only', () => {
    expect(ErrorCodeUtils.fromPlatformCode(1, 'android')).toBe(
      ErrorCode.UserCancelled,
    );
    expect(ErrorCodeUtils.fromPlatformCode(7, 'android')).toBe(
      ErrorCode.AlreadyOwned,
    );
    expect(ErrorCodeUtils.fromPlatformCode(12, 'android')).toBe(
      ErrorCode.NetworkError,
    );
    expect(ErrorCodeUtils.fromPlatformCode(-1, 'android')).toBe(
      ErrorCode.ServiceDisconnected,
    );
    expect(ErrorCodeUtils.fromPlatformCode(1, 'ios')).toBe(ErrorCode.Unknown);
    expect(ErrorCodeUtils.fromPlatformCode(1, 'web')).toBe(ErrorCode.Unknown);
    expect(ErrorCodeUtils.fromPlatformCode(1, 'windows')).toBe(
      ErrorCode.Unknown,
    );
  });

  it.each([
    'user-cancelled',
    'UserCancelled',
    'E_USER_CANCELLED',
    'E_USER_CANCELED',
    'e_user_cancelled',
    'user-canceled',
    'USER_CANCEL',
    'CANCELED',
  ])('treats %s as a user cancellation', (code) => {
    expect(normalizeErrorCodeFromNative(code)).toBe(ErrorCode.UserCancelled);
    expect(ErrorCodeUtils.fromPlatformCode(code, 'ios')).toBe(
      ErrorCode.UserCancelled,
    );
    expect(isUserCancelledError({code})).toBe(true);
  });

  it('maps codes outside ErrorCode to unknown', () => {
    expect(normalizeErrorCodeFromNative('developer-billing-error')).toBe(
      ErrorCode.Unknown,
    );
    expect(normalizeErrorCodeFromNative(undefined)).toBe(ErrorCode.Unknown);
  });

  it('does not retry billing-unavailable or duplicate purchases', () => {
    expect(isRecoverableError({code: ErrorCode.SyncError})).toBe(true);
    expect(isRecoverableError({code: ErrorCode.ConnectionClosed})).toBe(true);
    expect(isRecoverableError({code: ErrorCode.ServiceTimeout})).toBe(true);
    expect(isRecoverableError({code: ErrorCode.BillingUnavailable})).toBe(
      false,
    );
    expect(isRecoverableError({code: ErrorCode.DuplicatePurchase})).toBe(false);
  });

  it('uses one end-user copy for each code', () => {
    expect(getUserFriendlyErrorMessage(ErrorCode.UserCancelled)).toBe(
      'Purchase cancelled',
    );
    expect(getUserFriendlyErrorMessage(ErrorCode.PurchaseInProgress)).toBe(
      'Another purchase is already in progress',
    );
    expect(
      getUserFriendlyErrorMessage(ErrorCode.PurchaseVerificationFinished),
    ).toBe('Purchase verification already finished');
    expect(getUserFriendlyErrorMessage(ErrorCode.IapNotAvailable)).toBe(
      'In-app purchases are not available on this device',
    );
    expect(getUserFriendlyErrorMessage({code: 'not-a-code'})).toBe(
      'An unexpected error occurred',
    );
  });

  it('turns a purchase-error event into an Error that keeps every field', () => {
    const event = {
      code: 'E_QUERY_PRODUCT',
      message: 'query failed',
      responseCode: 7,
      debugMessage: 'billing said no',
      productId: 'sku1',
      productIds: ['sku1', 'sku2'],
      productType: 'subs',
      isEmptyProductList: false,
      subResponseCodeAndroid: null,
    };

    const error = purchaseErrorFromEvent(event);

    expect(error).toBeInstanceOf(Error);
    expect(error.stack).toEqual(expect.any(String));
    expect(error).toMatchObject({...event, code: ErrorCode.QueryProduct});
    // The message survives spreads and JSON, as the plain event's did.
    expect({...error}.message).toBe('query failed');
    expect(JSON.parse(JSON.stringify(error))).toMatchObject({
      code: ErrorCode.QueryProduct,
      message: 'query failed',
    });
  });

  it('gives a purchase-error event without message or code the defaults', () => {
    const error = purchaseErrorFromEvent({message: null});

    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe(ErrorCode.Unknown);
    expect(error.message).toBe('Unknown error occurred');
  });
});

describe('errorMapping', () => {
  describe('createPurchaseError', () => {
    it('should create a PurchaseError with default values', () => {
      const error = createPurchaseError({});

      expect(error.name).toBe(`[${PACKAGE_NAME}]: PurchaseError`);
      expect(error.message).toBe('Unknown error occurred');
      expect(error.code).toBeUndefined();
    });

    it('should create a PurchaseError with provided values', () => {
      const error = createPurchaseError({
        message: 'Test error',
        code: ErrorCode.UserCancelled,
        responseCode: 1,
        debugMessage: 'Debug info',
        productId: 'test.product',
        productIds: ['test.product', 'test.product.yearly'],
        productType: 'subs',
        isEmptyProductList: false,
        subResponseCodeAndroid: 'payment-declined-due-to-insufficient-funds',
        platform: 'android',
      });

      expect(error.message).toBe('Test error');
      expect(error.code).toBe(ErrorCode.UserCancelled);
      expect(error.responseCode).toBe(1);
      expect(error.debugMessage).toBe('Debug info');
      expect(error.productId).toBe('test.product');
      expect(error.productIds).toEqual(['test.product', 'test.product.yearly']);
      expect(error.productType).toBe('subs');
      expect(error.isEmptyProductList).toBe(false);
      expect(error.subResponseCodeAndroid).toBe(
        'payment-declined-due-to-insufficient-funds',
      );
      expect(error.platform).toBe('android');
    });

    it('should convert string error code to ErrorCode enum', () => {
      const error = createPurchaseError({
        code: 'E_USER_CANCELLED',
        platform: 'ios',
      });

      expect(error.code).toBe(ErrorCode.UserCancelled);
    });
  });

  describe('createPurchaseErrorFromPlatform', () => {
    it('should create error from platform data', () => {
      const error = createPurchaseErrorFromPlatform(
        {
          code: 'E_USER_CANCELLED',
          message: 'User cancelled',
          responseCode: 1,
          debugMessage: 'native detail',
          productId: 'test.product',
          productIds: ['test.product'],
          productType: 'in-app',
          isEmptyProductList: false,
          subResponseCodeAndroid: 'no-applicable-sub-response-code',
        },
        'android',
      );

      expect(error.code).toBe(ErrorCode.UserCancelled);
      expect(error.message).toBe('User cancelled');
      expect(error.debugMessage).toBe('native detail');
      expect(error.productId).toBe('test.product');
      expect(error.productIds).toEqual(['test.product']);
      expect(error.productType).toBe('in-app');
      expect(error.isEmptyProductList).toBe(false);
      expect(error.subResponseCodeAndroid).toBe(
        'no-applicable-sub-response-code',
      );
      expect(error.platform).toBe('android');
    });

    it('should use default error code when none provided', () => {
      const error = createPurchaseErrorFromPlatform({}, 'android');

      expect(error.code).toBe(ErrorCode.Unknown);
      expect(error.platform).toBe('android');
    });
  });

  describe('ErrorCodeUtils', () => {
    describe('fromPlatformCode', () => {
      it('should convert E_ prefixed error codes', () => {
        expect(ErrorCodeUtils.fromPlatformCode('E_USER_CANCELLED', 'ios')).toBe(
          ErrorCode.UserCancelled,
        );
        expect(
          ErrorCodeUtils.fromPlatformCode('E_NETWORK_ERROR', 'android'),
        ).toBe(ErrorCode.NetworkError);
      });

      it('should convert kebab-case error codes', () => {
        expect(ErrorCodeUtils.fromPlatformCode('user-cancelled', 'ios')).toBe(
          ErrorCode.UserCancelled,
        );
        expect(
          ErrorCodeUtils.fromPlatformCode('network-error', 'android'),
        ).toBe(ErrorCode.NetworkError);
      });

      it('should return Unknown for unrecognized codes', () => {
        expect(ErrorCodeUtils.fromPlatformCode('UNKNOWN_ERROR', 'ios')).toBe(
          ErrorCode.Unknown,
        );
      });
    });

    describe('toPlatformCode', () => {
      it('should convert ErrorCode to string', () => {
        expect(
          ErrorCodeUtils.toPlatformCode(ErrorCode.UserCancelled, 'ios'),
        ).toBe('user-cancelled');
        expect(
          ErrorCodeUtils.toPlatformCode(ErrorCode.NetworkError, 'android'),
        ).toBe('network-error');
      });
    });

    describe('isValidForPlatform', () => {
      it('should validate error codes for platforms', () => {
        expect(
          ErrorCodeUtils.isValidForPlatform(ErrorCode.UserCancelled, 'ios'),
        ).toBe(true);
        expect(
          ErrorCodeUtils.isValidForPlatform(ErrorCode.UserCancelled, 'android'),
        ).toBe(true);
        expect(
          ErrorCodeUtils.isValidForPlatform(ErrorCode.Unknown, 'ios'),
        ).toBe(true);
      });
    });
  });

  describe('ErrorCodeMapping', () => {
    it('should contain mappings for both platforms', () => {
      expect(ErrorCodeMapping.ios).toBeDefined();
      expect(ErrorCodeMapping.android).toBeDefined();
      expect(ErrorCodeMapping.ios[ErrorCode.UserCancelled]).toBe(
        'user-cancelled',
      );
      expect(ErrorCodeMapping.android[ErrorCode.UserCancelled]).toBe(
        'user-cancelled',
      );
    });
  });

  describe('isUserCancelledError', () => {
    it('should identify user cancelled errors', () => {
      expect(isUserCancelledError({code: ErrorCode.UserCancelled})).toBe(true);
      expect(isUserCancelledError({code: 'user-cancelled'})).toBe(true);
      expect(isUserCancelledError({code: 'E_USER_CANCELLED'})).toBe(true);
      expect(isUserCancelledError({code: ErrorCode.NetworkError})).toBe(false);
      expect(isUserCancelledError('user-cancelled')).toBe(true);
      expect(isUserCancelledError('E_USER_CANCELLED')).toBe(true);
      expect(isUserCancelledError({})).toBe(false);
    });
  });

  describe('isDuplicatePurchaseError', () => {
    it('should identify duplicate purchase errors', () => {
      expect(isDuplicatePurchaseError({code: DUPLICATE_PURCHASE_CODE})).toBe(
        true,
      );
      expect(isDuplicatePurchaseError({code: 'duplicate-purchase'})).toBe(true);
      expect(isDuplicatePurchaseError({code: ErrorCode.UserCancelled})).toBe(
        false,
      );
      expect(isDuplicatePurchaseError({})).toBe(false);
    });
  });

  describe('isNetworkError', () => {
    it('should identify network-related errors', () => {
      expect(isNetworkError({code: ErrorCode.NetworkError})).toBe(true);
      expect(isNetworkError({code: ErrorCode.RemoteError})).toBe(true);
      expect(isNetworkError({code: ErrorCode.ServiceError})).toBe(true);
      expect(isNetworkError({code: ErrorCode.ServiceDisconnected})).toBe(true);
      expect(isNetworkError({code: ErrorCode.BillingUnavailable})).toBe(true);
      expect(isNetworkError({code: ErrorCode.UserCancelled})).toBe(false);
    });
  });

  describe('isRecoverableError', () => {
    it('matches the documented retry and reconnect codes', () => {
      const recoverable = Object.values(ErrorCode).filter((code) =>
        isRecoverableError({code}),
      );
      expect(recoverable.sort()).toEqual(
        [
          ErrorCode.NetworkError,
          ErrorCode.RemoteError,
          ErrorCode.ServiceError,
          ErrorCode.ServiceDisconnected,
          ErrorCode.ServiceTimeout,
          ErrorCode.ConnectionClosed,
          ErrorCode.InitConnection,
          ErrorCode.SyncError,
          ErrorCode.Interrupted,
          ErrorCode.QueryProduct,
        ].sort(),
      );
      // Docs: check billing availability; deduplicate duplicates instead of retrying.
      expect(isRecoverableError({code: ErrorCode.BillingUnavailable})).toBe(
        false,
      );
      expect(isRecoverableError({code: DUPLICATE_PURCHASE_CODE})).toBe(false);
    });
  });

  describe('getUserFriendlyErrorMessage', () => {
    it('should return user-friendly messages for known errors', () => {
      expect(getUserFriendlyErrorMessage({code: ErrorCode.UserCancelled})).toBe(
        'Purchase cancelled',
      );
      expect(getUserFriendlyErrorMessage({code: ErrorCode.NetworkError})).toBe(
        'Network connection error. Please check your internet connection and try again.',
      );
      expect(
        getUserFriendlyErrorMessage({code: ErrorCode.ItemUnavailable}),
      ).toBe('This item is not available for purchase');
      expect(getUserFriendlyErrorMessage({code: ErrorCode.SkuNotFound})).toBe(
        'Requested product could not be found',
      );
      expect(getUserFriendlyErrorMessage({code: DUPLICATE_PURCHASE_CODE})).toBe(
        'This purchase has already been processed. Try restoring purchases.',
      );
    });

    it('should return custom message when provided', () => {
      expect(
        getUserFriendlyErrorMessage({
          code: ErrorCode.Unknown,
          message: 'Custom error',
        }),
      ).toBe('Custom error');
    });

    it('should return default message for unknown errors', () => {
      expect(getUserFriendlyErrorMessage({code: 'unknown-error'})).toBe(
        'An unexpected error occurred',
      );
      expect(getUserFriendlyErrorMessage({})).toBe(
        'An unexpected error occurred',
      );
    });

    it('should handle string error codes', () => {
      expect(getUserFriendlyErrorMessage('user-cancelled')).toBe(
        'Purchase cancelled',
      );
      expect(getUserFriendlyErrorMessage('E_USER_CANCELLED')).toBe(
        'Purchase cancelled',
      );
    });
  });
});
