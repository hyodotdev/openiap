/**
 * crosstive-iap's binding into the OpenIAP conformance suite. A deterministic
 * fake native store drives the real wrappers in lib/index.ts, because CI cannot
 * make a real purchase. Behavior ids match
 * packages/conformance/src/spec/behaviors.mjs.
 */
import {Platform} from 'react-native';
import * as IAP from '../index';
import type {Purchase} from '../types';
import behaviorErrors from './fixtures/behavior-errors.json';
import {emit, Iap, IapError, resetIap} from './fixtures/iap';

type FakeRecord = {
  token: string;
  sku: string;
  type: 'in-app' | 'subs';
  state: 'purchased' | 'pending';
};

const CATALOG: Record<string, 'in-app' | 'subs'> = {
  'dev.hyo.martie.premium': 'subs',
  'dev.hyo.martie.pro': 'subs',
  'dev.hyo.martie.10bulbs': 'in-app',
  'dev.hyo.martie.lifetime': 'in-app',
};

// A community provider reports Unknown with its own stable id.
const COMMUNITY_STORE_ID = 'community_fixture';

const owned = new Map<string, FakeRecord>();
const forced = new Map<string, string>();
let sequence = 0;
let verifierAvailable = true;

const toPurchase = ({token, sku, type, state}: FakeRecord) => ({
  id: token,
  productId: sku,
  ids: [sku],
  purchaseToken: token,
  purchaseState: state,
  isAutoRenewing: type === 'subs' && state === 'purchased',
  quantity: 1,
  store: 'google',
  storeId: 'play',
  platform: 'android',
  transactionDate: 1_700_000_000_000,
  transactionId: token,
  currentPlanId: sku,
  packageNameAndroid: 'dev.hyo.martie',
  dataAndroid: '{}',
  isAcknowledgedAndroid: true,
});

const isActive = (record: FakeRecord, ids?: string[] | null): boolean =>
  record.type === 'subs' && (!ids?.length || ids.includes(record.sku));

const installFakeStore = (): void => {
  Iap.fetchProducts.mockImplementation(async (request) => {
    const {skus, type} = request as {skus: string[]; type: string};
    return skus
      .filter((sku) => CATALOG[sku])
      .filter((sku) => type === 'all' || CATALOG[sku] === type)
      .map((sku) => ({
        id: sku,
        title: `Product ${sku}`,
        description: `Description ${sku}`,
        displayName: sku,
        currency: 'USD',
        displayPrice: '$0.99',
        price: 0.99,
        type: CATALOG[sku],
        platform: 'android',
      }));
  });

  Iap.requestPurchase.mockImplementation(async (request) => {
    const {type, requestPurchase, requestSubscription} = request as {
      type: string;
      requestPurchase?: {google: {skus: string[]}};
      requestSubscription?: {google: {skus: string[]}};
    };
    const own = type === 'subs' ? requestSubscription : requestPurchase;
    const [sku] = own?.google.skus ?? [];
    const outcome = forced.get(sku);
    forced.delete(sku);
    const isOwned = [...owned.values()].some(
      (record) => record.sku === sku && record.state === 'purchased',
    );
    if (CATALOG[sku] !== type) {
      throw new IapError({code: 'sku-not-found', message: 'unknown sku'});
    }
    if (isOwned && CATALOG[sku] === 'in-app') {
      throw new IapError({code: 'already-owned', message: 'already owned'});
    }

    const record: FakeRecord = {
      token: `token-${++sequence}`,
      sku,
      type: CATALOG[sku],
      state: outcome === 'pending' ? 'pending' : 'purchased',
    };
    owned.set(record.token, record);
    const purchase =
      outcome === 'community'
        ? {...toPurchase(record), store: 'unknown', storeId: COMMUNITY_STORE_ID}
        : toPurchase(record);
    emit('onPurchaseUpdated', purchase);
    return purchase;
  });

  Iap.getAvailablePurchases.mockImplementation(async () =>
    [...owned.values()].map(toPurchase),
  );
  Iap.consumePurchaseAndroid.mockImplementation(async (token) => {
    owned.delete(token);
  });
  Iap.getActiveSubscriptions.mockImplementation(async (ids) =>
    [...owned.values()]
      .filter((record) => isActive(record, ids))
      .map((record) => ({
        productId: record.sku,
        currentPlanId: record.sku,
        purchaseToken: record.token,
        isActive: record.state === 'purchased',
        transactionDate: 1_700_000_000_000,
        transactionId: record.token,
      })),
  );
  Iap.hasActiveSubscriptions.mockImplementation(async (ids) =>
    [...owned.values()].some(
      (record) => isActive(record, ids) && record.state === 'purchased',
    ),
  );
  Iap.verifyPurchase.mockImplementation(async (options) => {
    if (!verifierAvailable) {
      throw new IapError({
        code: 'service-error',
        message: 'verification backend unreachable',
      });
    }
    const {google} = options as {google: {purchaseToken: string}};
    const record = owned.get(google.purchaseToken);
    return {
      isValid: record?.state === 'purchased',
      productId: record?.sku ?? '',
      store: 'google',
      storeId: 'play',
    };
  });
};

const expectedError = (id: keyof typeof behaviorErrors) =>
  expect.stringMatching(new RegExp(`^(?:${behaviorErrors[id].join('|')})$`));

type TokenizedPurchase = Purchase & {purchaseToken: string};

// The fake store resolves one tokenized purchase per request.
const buy = async (sku: string): Promise<TokenizedPurchase> => {
  const result = await IAP.requestPurchase({
    request: {google: {skus: [sku]}},
    type: CATALOG[sku] === 'subs' ? 'subs' : 'in-app',
  });
  const [purchase] = Array.isArray(result) ? result : [result];
  if (!purchase?.purchaseToken) {
    throw new Error(`Expected one tokenized purchase for ${sku}`);
  }
  return purchase as TokenizedPurchase;
};

const verify = (purchaseToken: string) =>
  IAP.verifyPurchase({
    google: {
      sku: 'dev.hyo.martie.lifetime',
      packageName: 'dev.hyo.martie',
      purchaseToken,
      accessToken: 'test-access-token',
      isSub: false,
    },
  });

describe('conformance: crosstive-iap', () => {
  beforeEach(() => {
    Object.assign(Platform, {OS: 'android'});
    resetIap();
    owned.clear();
    forced.clear();
    sequence = 0;
    verifierAvailable = true;
    installFakeStore();
  });

  // --- products -----------------------------------------------------------

  it('products.fetch-returns-requested-skus', async () => {
    const products = await IAP.fetchProducts({
      skus: ['dev.hyo.martie.10bulbs', 'not-a-real-sku'],
      type: 'in-app',
    });
    expect(products?.map((product) => product.id)).toEqual([
      'dev.hyo.martie.10bulbs',
    ]);
  });

  it('products.fetch-normalizes-required-fields', async () => {
    const products = await IAP.fetchProducts({
      skus: ['dev.hyo.martie.10bulbs'],
      type: 'in-app',
    });
    const product = products?.[0];
    expect(product?.id).toBeTruthy();
    expect(product?.title).toBeTruthy();
    expect(product?.currency).toBeTruthy();
    expect(product?.displayPrice).toBeTruthy();
  });

  it('products.fetch-separates-in-app-and-subscription-types', async () => {
    const subs = await IAP.fetchProducts({
      skus: ['dev.hyo.martie.premium', 'dev.hyo.martie.10bulbs'],
      type: 'subs',
    });
    expect(subs?.map((product) => product.id)).toEqual([
      'dev.hyo.martie.premium',
    ]);
  });

  it('products.fetch-empty-sku-list-is-an-error', async () => {
    await expect(
      IAP.fetchProducts({skus: [], type: 'in-app'}),
    ).rejects.toMatchObject({
      code: expectedError('products.fetch-empty-sku-list-is-an-error'),
    });
  });

  // --- purchases ----------------------------------------------------------

  it('purchases.request-emits-purchase-updated-on-success', async () => {
    const delivered = jest.fn();
    const subscription = IAP.purchaseUpdatedListener(delivered);
    const purchase = await buy('dev.hyo.martie.10bulbs');
    subscription.remove();
    expect(delivered.mock.calls).toEqual([[purchase]]);
    expect(purchase.productId).toBe('dev.hyo.martie.10bulbs');
    expect(purchase.purchaseState).toBe('purchased');
  });

  it('purchases.already-owned-surfaces-already-owned-error', async () => {
    await buy('dev.hyo.martie.lifetime');
    await expect(buy('dev.hyo.martie.lifetime')).rejects.toMatchObject({
      code: expectedError(
        'purchases.already-owned-surfaces-already-owned-error',
      ),
    });
  });

  it('purchases.pending-purchase-is-not-delivered-as-purchased', async () => {
    const delivered = jest.fn();
    const subscription = IAP.purchaseUpdatedListener(delivered);
    forced.set('dev.hyo.martie.10bulbs', 'pending');
    const purchase = await buy('dev.hyo.martie.10bulbs');
    subscription.remove();
    expect(purchase.purchaseState).toBe('pending');
    expect(delivered.mock.calls).toEqual([
      [expect.objectContaining({purchaseState: 'pending'})],
    ]);
  });

  it('purchases.unknown-sku-surfaces-sku-not-found', async () => {
    await expect(buy('not-a-real-sku')).rejects.toMatchObject({
      code: 'sku-not-found',
    });
  });

  // --- restoration --------------------------------------------------------

  it('restoration.available-purchases-returns-owned-items', async () => {
    await buy('dev.hyo.martie.lifetime');
    await buy('dev.hyo.martie.premium');

    const available = await IAP.getAvailablePurchases();
    expect(available.map((item) => item.productId).sort()).toEqual([
      'dev.hyo.martie.lifetime',
      'dev.hyo.martie.premium',
    ]);
  });

  it('restoration.available-purchases-excludes-consumed-items', async () => {
    const purchase = await buy('dev.hyo.martie.10bulbs');
    await IAP.finishTransaction({purchase, isConsumable: true});
    await expect(IAP.getAvailablePurchases()).resolves.toEqual([]);
  });

  it('restoration.available-purchases-is-empty-for-new-user', async () => {
    await expect(IAP.getAvailablePurchases()).resolves.toEqual([]);
  });

  // --- subscriptions ------------------------------------------------------

  it('subscriptions.active-subscription-is-reported-active', async () => {
    await buy('dev.hyo.martie.premium');
    const [subscription] = await IAP.getActiveSubscriptions();
    expect(subscription?.isActive).toBe(true);
  });

  it('subscriptions.groups-keep-independent-identifiers', async () => {
    await buy('dev.hyo.martie.premium');
    await buy('dev.hyo.martie.pro');

    const subscriptions = await IAP.getActiveSubscriptions();
    const byId = (id: string) =>
      subscriptions.find((item) => item.productId === id);
    const premium = byId('dev.hyo.martie.premium');
    const pro = byId('dev.hyo.martie.pro');

    expect(premium?.currentPlanId).toBe('dev.hyo.martie.premium');
    expect(pro?.currentPlanId).toBe('dev.hyo.martie.pro');
    expect(premium?.purchaseToken).not.toBe(pro?.purchaseToken);
  });

  it('subscriptions.has-active-agrees-with-get-active', async () => {
    expect(await IAP.hasActiveSubscriptions()).toBe(false);
    await buy('dev.hyo.martie.premium');
    expect(await IAP.hasActiveSubscriptions()).toBe(true);
  });

  // --- identifiers --------------------------------------------------------

  it('identifiers.purchase-carries-a-concrete-store', async () => {
    const purchase = await buy('dev.hyo.martie.10bulbs');
    expect(purchase.store).toBe('google');
    expect(purchase.storeId).toBe('play');

    forced.set('dev.hyo.martie.lifetime', 'community');
    const community = await buy('dev.hyo.martie.lifetime');
    expect(community.store).toBe('unknown');
    expect(community.storeId).toBe(COMMUNITY_STORE_ID);
  });

  it('identifiers.purchase-token-is-stable-across-reads', async () => {
    const purchase = await buy('dev.hyo.martie.lifetime');
    const first = (await IAP.getAvailablePurchases())[0]?.purchaseToken;
    const second = (await IAP.getAvailablePurchases())[0]?.purchaseToken;

    expect(first).toBe(purchase.purchaseToken);
    expect(second).toBe(purchase.purchaseToken);
  });

  // --- verification -------------------------------------------------------

  it('verification.result-exposes-uniform-validity', async () => {
    const purchase = await buy('dev.hyo.martie.lifetime');
    expect((await verify(purchase.purchaseToken)).isValid).toBe(true);
  });

  it('verification.forged-token-is-invalid', async () => {
    await buy('dev.hyo.martie.lifetime');
    expect((await verify('forged-token-0001')).isValid).toBe(false);
  });

  it('verification.infrastructure-error-is-not-a-verdict', async () => {
    const purchase = await buy('dev.hyo.martie.lifetime');
    verifierAvailable = false;
    await expect(verify(purchase.purchaseToken)).rejects.toMatchObject({
      code: expectedError('verification.infrastructure-error-is-not-a-verdict'),
    });
  });
});
