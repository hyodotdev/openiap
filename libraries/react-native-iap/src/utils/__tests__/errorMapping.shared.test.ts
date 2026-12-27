import {ErrorCode} from '../../types';
import {
  ErrorCodeUtils,
  getUserFriendlyErrorMessage,
  isRecoverableError,
  isUserCancelledError,
  normalizeErrorCodeFromNative,
  purchaseErrorFromEvent,
} from '../errorMapping';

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
