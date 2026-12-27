import {ErrorCode} from '../../types';
import {
  decodeAndroidPurchases,
  decodeApplePurchases,
  decodeAvailablePurchases,
} from '../availablePurchases';

const apple = {
  id: '1',
  transactionId: '1',
  productId: 'premium',
  transactionDate: 1,
  store: 'apple',
  quantity: 1,
  purchaseState: 'purchased',
  isAutoRenewing: false,
};
const google = {...apple, store: 'google', transactionId: undefined};

it('fills storeId from the store', () => {
  expect(decodeApplePurchases([apple])).toEqual([{...apple, storeId: 'apple'}]);
  expect(decodeAndroidPurchases([google])).toEqual([
    {...google, storeId: 'play'},
  ]);
});

it.each([
  ['a value that is not a list', null],
  ['an item that is not a purchase', [null]],
  ['a purchase without a product', [{...apple, productId: ''}]],
  ['an Apple purchase without a transaction', [{...apple, transactionId: ''}]],
  ['ids that are not strings', [{...apple, ids: [1]}]],
  ['a nested field of the wrong shape', [{...apple, renewalInfoIOS: []}]],
  ['a storeId of another store', [{...apple, storeId: 'play'}]],
])('rejects %s', (_label, value) => {
  let failure: unknown;
  try {
    decodeAvailablePurchases(value);
  } catch (error) {
    failure = error;
  }
  expect(failure).toMatchObject({
    code: ErrorCode.BillingResponseJsonParseError,
  });
});

it('rejects a purchase from the other platform’s store', () => {
  expect(() => decodeApplePurchases([google])).toThrow('invalid iOS purchase');
  expect(() => decodeAndroidPurchases([apple])).toThrow('foreign purchase');
});
