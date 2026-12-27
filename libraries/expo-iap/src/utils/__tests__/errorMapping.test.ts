import {
  createPurchaseErrorFromNativeException,
  OPENIAP_ERROR_ENVELOPE_PREFIX,
} from '../nativeError';
import {ErrorCode} from '../../types';

// Expo builds a rejected function's message from the exception's
// debugDescription, which ends with " (at <file>:<line>)" (#463).
const rejectionWithSourceLocation = (envelope: Record<string, unknown>) => ({
  code: envelope.code as string,
  message:
    "FunctionCallException: Calling the 'requestPurchase' function has failed " +
    '(at ExpoModulesCore/AsyncFunctionDefinition.swift:123)\n' +
    '→ Caused by: IapException: ' +
    OPENIAP_ERROR_ENVELOPE_PREFIX +
    JSON.stringify(envelope) +
    ' (at ExpoIap/ExpoIapHelper.swift:21)',
});

const FALLBACK = {
  code: ErrorCode.PurchaseError,
  message: 'Failed to request purchase',
};

describe('createPurchaseErrorFromNativeException', () => {
  it('keeps the native message when Expo appends a source location', () => {
    const error = createPurchaseErrorFromNativeException(
      rejectionWithSourceLocation({
        code: ErrorCode.UserCancelled,
        message: 'User cancelled the purchase flow',
        platform: 'ios',
      }),
      'ios',
      FALLBACK,
    );

    expect(error.code).toBe(ErrorCode.UserCancelled);
    expect(error.message).toBe('User cancelled the purchase flow');
  });

  it('keeps a debugMessage that itself contains braces', () => {
    const error = createPurchaseErrorFromNativeException(
      rejectionWithSourceLocation({
        code: ErrorCode.PurchaseError,
        message: 'Purchase failed',
        debugMessage: 'StoreKit said "declined}"',
        platform: 'ios',
      }),
      'ios',
      FALLBACK,
    );

    expect(error.message).toBe('Purchase failed');
    expect(error.debugMessage).toBe('StoreKit said "declined}"');
  });

  it('never surfaces the raw envelope as message or debugMessage', () => {
    const raw = `${OPENIAP_ERROR_ENVELOPE_PREFIX}{"code":"service-error","message":null}`;
    const error = createPurchaseErrorFromNativeException(
      {code: ErrorCode.ServiceError, message: raw, debugMessage: raw},
      'android',
      {debugMessage: raw},
    );

    expect(error.code).toBe(ErrorCode.ServiceError);
    expect(error.message).toBe('Unknown error occurred');
    expect(error.debugMessage).toBeUndefined();
  });

  it.each([
    ['a closed but invalid object', '{not json} (at A.swift:1)'],
    ['an object that is never closed', '{"code":"x" (at A.swift:1)'],
    ['no object at all', 'not json (at A.swift:1)'],
  ])('falls back on %s', (_label, payload) => {
    const error = createPurchaseErrorFromNativeException(
      {
        code: ErrorCode.PurchaseError,
        message: `${OPENIAP_ERROR_ENVELOPE_PREFIX}${payload}`,
      },
      'ios',
      FALLBACK,
    );

    expect(error.message).toBe('Failed to request purchase');
  });
});
