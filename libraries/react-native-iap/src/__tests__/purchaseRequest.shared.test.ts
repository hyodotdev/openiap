// Synced to the other React Native packages; imports must resolve in each.
import {ErrorCode} from '../types';
import {assertAndroidOptionsMatchType} from '../utils/purchaseRequest';

const mismatch = expect.objectContaining({code: ErrorCode.DeveloperError});

describe('assertAndroidOptionsMatchType', () => {
  it.each([
    'subscriptionOffers',
    'subscriptionProductReplacementParams',
    'purchaseToken',
    'originalExternalTransactionId',
  ])('rejects %s on an in-app request only', (field) => {
    const request = {skus: ['sku'], [field]: 'value'};
    expect(() => assertAndroidOptionsMatchType(request, 'in-app')).toThrow(
      mismatch,
    );
    expect(() => assertAndroidOptionsMatchType(request, 'subs')).not.toThrow();
  });

  it('rejects offerToken on a subscription request only', () => {
    const request = {skus: ['sku'], offerToken: 'offer'};
    expect(() => assertAndroidOptionsMatchType(request, 'subs')).toThrow(
      mismatch,
    );
    expect(() =>
      assertAndroidOptionsMatchType(request, 'in-app'),
    ).not.toThrow();
  });

  it('ignores options set to null or undefined', () => {
    const request = {skus: ['sku'], purchaseToken: null, offerToken: undefined};
    expect(() =>
      assertAndroidOptionsMatchType(request, 'in-app'),
    ).not.toThrow();
    expect(() => assertAndroidOptionsMatchType(request, 'subs')).not.toThrow();
  });
});
