import {Platform} from 'react-native';
import * as IAP from '../index';
import type {Purchase} from '../types';
import {emit, Iap, listenerCount, resetIap} from './fixtures/iap';

const setPlatform = (os: string): void =>
  void Object.assign(Platform, {OS: os});

const listen = (
  options?: Parameters<typeof IAP.purchaseUpdatedListener>[1],
) => {
  const ids: string[] = [];
  const subscription = IAP.purchaseUpdatedListener(
    ({id}: Purchase) => ids.push(id),
    options,
  );
  return {ids, subscription};
};

beforeEach(async () => {
  setPlatform('ios');
  resetIap();
  // A closed connection forgets the transactions of the test before.
  Iap.endConnection.mockResolvedValue(true);
  await IAP.endConnection();
});

describe('purchaseUpdatedListener', () => {
  it('hides StoreKit replays, also from a listener added later', () => {
    const first = listen();
    emit('onPurchaseUpdated', {id: '1'});
    emit('onPurchaseUpdated', {id: '1'});
    const second = listen();
    emit('onPurchaseUpdated', {id: '1'});
    emit('onPurchaseUpdated', {id: '2'});

    expect(first.ids).toEqual(['1', '2']);
    expect(second.ids).toEqual(['2']);
  });

  it('sends replays to a listener that asked for them', () => {
    const {ids} = listen({dedupeTransactionIOS: false});
    emit('onPurchaseUpdated', {id: '1'});
    emit('onPurchaseUpdated', {id: '1'});
    expect(ids).toEqual(['1', '1']);
  });

  it('reports a transaction again after the connection closed', async () => {
    const {ids} = listen();
    emit('onPurchaseUpdated', {id: '1'});
    Iap.endConnection.mockResolvedValueOnce(false);
    await IAP.endConnection();
    emit('onPurchaseUpdated', {id: '1'});
    await IAP.endConnection();
    emit('onPurchaseUpdated', {id: '1'});
    expect(ids).toEqual(['1', '1']);
  });

  it('remembers only the newest transactions', () => {
    const {ids} = listen();
    for (let id = 0; id <= 512; id += 1) {
      emit('onPurchaseUpdated', {id: String(id)});
    }
    emit('onPurchaseUpdated', {id: '512'});
    emit('onPurchaseUpdated', {id: '0'});
    expect(ids).toHaveLength(514);
  });

  it('sends every Android update, such as a pending purchase completing', () => {
    setPlatform('android');
    const {ids} = listen();
    emit('onPurchaseUpdated', {id: '1'});
    emit('onPurchaseUpdated', {id: '1'});
    expect(ids).toEqual(['1', '1']);
  });

  it('stops after remove', () => {
    const {ids, subscription} = listen();
    subscription.remove();
    emit('onPurchaseUpdated', {id: '1'});
    expect(ids).toEqual([]);
    expect(listenerCount('onPurchaseUpdated')).toBe(0);
  });
});

it('hands purchaseErrorListener an Error built from the event', () => {
  const listener = jest.fn();
  IAP.purchaseErrorListener(listener);
  emit('onPurchaseError', {
    code: 'user-cancelled',
    message: 'cancelled',
    productId: 'premium',
  });
  const [error] = listener.mock.calls[0];
  expect(error).toBeInstanceOf(Error);
  expect(error).toMatchObject({code: 'user-cancelled', productId: 'premium'});
});

it('warns once and stays silent on the other platform', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  IAP.userChoiceBillingListenerAndroid(jest.fn()).remove();
  expect(warn).toHaveBeenCalledWith(
    '[crosstive-iap] userChoiceBillingListenerAndroid is only available on Android',
  );
  setPlatform('android');
  IAP.promotedProductListenerIOS(jest.fn()).remove();
  expect(warn).toHaveBeenCalledTimes(2);
  expect(listenerCount('onPromotedProductIOS')).toBe(0);
  warn.mockRestore();
});

it.each([
  ['onSubscriptionBillingIssue', 'subscriptionBillingIssueListener', 'ios'],
  ['onPromotedProductIOS', 'promotedProductListenerIOS', 'ios'],
  ['onUserChoiceBillingAndroid', 'userChoiceBillingListenerAndroid', 'android'],
  [
    'onDeveloperProvidedBillingAndroid',
    'developerProvidedBillingListenerAndroid',
    'android',
  ],
] as const)('forwards %s to %s', (event, name, platform) => {
  setPlatform(platform);
  const listener = jest.fn();
  IAP[name](listener);
  emit(event, {id: 'x'});
  expect(listener).toHaveBeenCalledWith({id: 'x'});
});
