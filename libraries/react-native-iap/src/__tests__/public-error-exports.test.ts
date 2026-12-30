import * as Iap from '../index';
import * as VegaIap from '../index.kepler';
import {
  getUserFriendlyErrorMessage,
  isRecoverableError,
} from '../utils/errorMapping';

test.each([
  {entry: 'default', api: Iap},
  {entry: 'Vega', api: VegaIap},
])('$entry exports the documented error helpers', ({api}) => {
  expect(Reflect.get(api, 'isRecoverableError')).toBe(isRecoverableError);
  expect(Reflect.get(api, 'getUserFriendlyErrorMessage')).toBe(
    getUserFriendlyErrorMessage,
  );
  expect(Reflect.get(api, 'isUserCancelledError')).toEqual(
    expect.any(Function),
  );
});
