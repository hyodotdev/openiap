import {Platform} from 'react-native';
import * as IAP from '../index';
import {ErrorCode, type Purchase} from '../types';
import {emit, Iap, listenerCount, resetIap} from './fixtures/iap';

const purchase = (productId: string, id = `tx-${productId}`, at = 1) => ({
  id,
  transactionId: id,
  productId,
  transactionDate: at,
  store: 'apple',
  storeId: 'apple',
  platform: 'ios',
  quantity: 1,
  purchaseState: 'purchased',
  isAutoRenewing: false,
  purchaseToken: `jws-${id}`,
});

const request = (sku: string) =>
  IAP.requestPurchase({request: {apple: {sku}}, type: 'in-app'});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const open: {dispose: () => void}[] = [];
const flowOf = (status: IAP.PurchaseConfirmation) => {
  const confirmWithBackend = jest.fn(async () => status);
  const flow = IAP.createPurchaseFlow({
    confirmWithBackend,
    isConsumable: () => false,
  });
  open.push(flow);
  const statuses: unknown[] = [];
  flow.subscribe((outcome) => void statuses.push(outcome.status));
  return {flow, confirmWithBackend, statuses};
};

beforeEach(() => {
  Object.assign(Platform, {OS: 'ios'});
  resetIap();
  Iap.requestPurchase.mockResolvedValue([]);
});

afterEach(() => open.splice(0).forEach((flow) => flow.dispose()));

it('confirms and finishes each delivery until disposed', async () => {
  const entitled = {status: 'entitled', alreadyGranted: false} as const;
  const {flow, confirmWithBackend, statuses} = flowOf(entitled);
  emit('onPurchaseUpdated', purchase('premium'));
  await settle();
  expect(statuses).toEqual([entitled]);
  expect(Iap.finishTransaction).toHaveBeenCalledTimes(1);

  flow.dispose();
  emit('onPurchaseUpdated', purchase('premium', 'tx-2'));
  await settle();
  expect(confirmWithBackend).toHaveBeenCalledTimes(1);
  expect(listenerCount('onPurchaseError')).toBe(0);
});

it('tells the user’s own purchase from one the store redelivers', async () => {
  const {statuses} = flowOf({status: 'invalid'});
  await request('fresh');
  emit('onPurchaseUpdated', purchase('old'));
  emit('onPurchaseUpdated', purchase('fresh', 'tx-earlier'));
  emit('onPurchaseUpdated', purchase('fresh', 'tx-fresh', Date.now()));
  await settle();
  expect(statuses).toEqual([
    {status: 'invalid', recovered: true},
    {status: 'invalid', recovered: true},
    {status: 'invalid'},
  ]);
});

it('answers each of two requests for one product once', async () => {
  const {statuses} = flowOf({status: 'invalid'});
  await request('fresh');
  await request('fresh');
  for (const id of ['tx-1', 'tx-2', 'tx-3']) {
    emit('onPurchaseUpdated', purchase('fresh', id, Date.now()));
  }
  await settle();
  expect(statuses).toEqual([
    {status: 'invalid'},
    {status: 'invalid'},
    {status: 'invalid', recovered: true},
  ]);
});

it('forgets a request that ended, except a refused double tap', async () => {
  const {statuses} = flowOf({status: 'invalid'});
  await request('fresh');
  emit('onPurchaseError', {code: ErrorCode.PurchaseInProgress});
  emit('onPurchaseUpdated', purchase('fresh', 'tx-ended-1', Date.now()));
  await request('fresh');
  emit('onPurchaseError', {code: ErrorCode.UserCancelled});
  emit('onPurchaseUpdated', purchase('fresh', 'tx-ended-2', Date.now()));
  Iap.requestPurchase.mockRejectedValueOnce(new Error('bridge gone'));
  await expect(request('fresh')).rejects.toThrow('bridge gone');
  emit('onPurchaseUpdated', purchase('fresh', 'tx-ended-3', Date.now()));
  await settle();
  expect(statuses).toEqual([
    {status: 'invalid'},
    {status: 'invalid', recovered: true},
    {status: 'invalid', recovered: true},
  ]);
});

it('ends requests with their flow, but not the next flow’s', async () => {
  const first = flowOf({status: 'invalid'}).flow;
  await request('fresh');
  first.dispose();
  const {statuses} = flowOf({status: 'invalid'});
  emit('onPurchaseUpdated', purchase('fresh', 'tx-disposed-1', Date.now()));
  await request('fresh');
  first.dispose();
  emit('onPurchaseUpdated', purchase('fresh', 'tx-disposed-2', Date.now()));
  await settle();
  expect(statuses).toEqual([
    {status: 'invalid', recovered: true},
    {status: 'invalid'},
  ]);
});

it('stops listening when the error listener cannot register', () => {
  Iap.onPurchaseError.mockImplementationOnce(() => {
    throw new Error('listener unavailable');
  });
  expect(() => flowOf({status: 'invalid'})).toThrow('listener unavailable');
  expect(listenerCount('onPurchaseUpdated')).toBe(0);
});

it('leaves delivery to a flow given its own store functions', () => {
  open.push(
    IAP.createPurchaseFlow({
      confirmWithBackend: async () => ({status: 'invalid'}),
      isConsumable: () => false,
      finishTransaction: async () => {},
      getAvailablePurchases: async () => [],
      getPendingTransactionsIOS: undefined,
    }),
  );
  expect(listenerCount('onPurchaseUpdated')).toBe(0);
});

it('confirms on the device, with owned purchases as the history', async () => {
  const grant = jest.fn(async () => {});
  const confirm = IAP.confirmOnDeviceIOS({grant});
  Iap.getPendingTransactionsIOS.mockResolvedValue([purchase('premium')]);
  await expect(
    confirm(purchase('premium') as Purchase, {isConsumable: false}),
  ).resolves.toEqual({status: 'entitled', alreadyGranted: false});
  expect(grant).toHaveBeenCalledTimes(1);

  Iap.getPendingTransactionsIOS.mockResolvedValue([]);
  Iap.getAvailablePurchases.mockResolvedValue([purchase('premium')]);
  await confirm(purchase('premium') as Purchase, {isConsumable: false});
  expect(Iap.getAvailablePurchases).toHaveBeenCalledWith(
    expect.objectContaining({onlyIncludeActiveItemsIOS: false}),
  );
});

it('confirms through IAPKit', async () => {
  Iap.verifyPurchaseWithProvider.mockResolvedValue({
    provider: 'iapkit',
    iapkit: {
      store: 'apple',
      isValid: true,
      state: 'entitled',
      productId: 'premium',
    },
  });
  await expect(
    IAP.confirmWithIapkit({apiKey: 'key'})(purchase('premium') as Purchase, {
      isConsumable: false,
    }),
  ).resolves.toEqual({status: 'entitled', alreadyGranted: false});
  expect(Iap.verifyPurchaseWithProvider).toHaveBeenCalledWith({
    provider: 'iapkit',
    iapkit: {apiKey: 'key', apple: {jws: 'jws-tx-premium'}},
  });
});
