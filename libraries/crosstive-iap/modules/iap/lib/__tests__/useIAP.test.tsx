import type {Json} from 'crosstive';
import * as React from 'react';
import {Platform} from 'react-native';
import {createRoot, type Root} from 'test-renderer';
import * as IAP from '../index';
import type {Purchase} from '../types';
import {useIAP, type UseIAP, type UseIAPOptions} from '../useIAP';
import {emit, Iap, IapError, listenerCount, resetIap} from './fixtures/iap';

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT =
  true;

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const purchase = (id: string, productId = 'premium') =>
  ({
    id,
    transactionId: id,
    productId,
    transactionDate: 1_700_000_000_000,
    store: 'apple',
    storeId: 'apple',
    platform: 'ios',
    quantity: 1,
    purchaseState: 'purchased',
    isAutoRenewing: true,
  }) as const;

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return {promise, resolve, reject};
};

const storeError = (code: string) => new IapError({code, message: code});

const roots = new Set<Root>();

const act = (run: () => unknown): Promise<void> =>
  React.act(async () => {
    await run();
    await flush();
  });

/** Mounts the hook; `hook()` is its newest value. */
const mount = async (options?: UseIAPOptions, strict = false) => {
  let current: UseIAP | undefined;
  function Harness({value}: {value?: UseIAPOptions}) {
    const hook = useIAP(value);
    React.useEffect(() => {
      current = hook;
    });
    return null;
  }
  const render = (value?: UseIAPOptions) => {
    const harness = <Harness value={value} />;
    return strict ? <React.StrictMode>{harness}</React.StrictMode> : harness;
  };
  const root = createRoot();
  roots.add(root);
  await act(() => root.render(render(options)));
  return {
    hook: () => current as UseIAP,
    update: (value: UseIAPOptions) => act(() => root.render(render(value))),
    unmount: async () => {
      roots.delete(root);
      await act(() => root.unmount());
    },
  };
};

let consoleError: jest.SpyInstance;
let consoleWarn: jest.SpyInstance;

beforeEach(() => {
  Object.assign(Platform, {OS: 'ios'});
  resetIap();
  Iap.initConnection.mockResolvedValue(true);
  Iap.endConnection.mockResolvedValue(true);
  Iap.getAvailablePurchases.mockResolvedValue([]);
  Iap.getActiveSubscriptions.mockResolvedValue([]);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(async () => {
  for (const root of roots) await act(() => root.unmount());
  roots.clear();
  await IAP.endConnection();
  consoleError.mockRestore();
  consoleWarn.mockRestore();
});

describe('connection', () => {
  it('connects with the billing program and disconnects on unmount', async () => {
    const {hook, unmount} = await mount({
      enableBillingProgramAndroid: 'billing-choice',
      billingChoiceScreenTypeAndroid: 'developer-rendered',
    });
    expect(hook().connected).toBe(true);
    expect(Iap.initConnection.mock.calls).toEqual([
      [
        {
          enableBillingProgramAndroid: 'billing-choice',
          billingChoiceScreenTypeAndroid: 'developer-rendered',
        },
      ],
    ]);

    await unmount();
    expect(Iap.endConnection).toHaveBeenCalledTimes(1);
    expect(listenerCount('onPurchaseUpdated')).toBe(0);
    expect(listenerCount('onPurchaseError')).toBe(0);
  });

  it('connects once in Strict Mode', async () => {
    const {hook} = await mount(undefined, true);
    expect(hook().connected).toBe(true);
    expect(Iap.initConnection).toHaveBeenCalledTimes(1);
    expect(listenerCount('onPurchaseUpdated')).toBe(1);
  });

  it('stays open until the last hook unmounts', async () => {
    const first = await mount();
    const second = await mount();
    await first.unmount();
    expect(Iap.endConnection).not.toHaveBeenCalled();
    await second.unmount();
    expect(Iap.endConnection).toHaveBeenCalledTimes(1);
  });

  it('listens before it connects', async () => {
    Iap.initConnection.mockImplementation(async () => {
      emit('onPurchaseUpdated', purchase('early'));
      return true;
    });
    const onPurchaseSuccess = jest.fn();
    await mount({onPurchaseSuccess});
    expect(onPurchaseSuccess).toHaveBeenCalledTimes(1);
  });

  it('reports a failed connection once and recovers on reconnect', async () => {
    Iap.initConnection.mockRejectedValueOnce(storeError('init-connection'));
    const onError = jest.fn();
    const onPurchaseError = jest.fn();
    const {hook} = await mount({onError, onPurchaseError});
    await act(() =>
      emit('onPurchaseError', {code: 'init-connection', message: 'failed'}),
    );
    expect(hook().connected).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onPurchaseError).not.toHaveBeenCalled();
    expect(listenerCount('onPurchaseUpdated')).toBe(0);
    expect(listenerCount('onPurchaseError')).toBe(1);

    await act(async () => expect(await hook().reconnect()).toBe(true));
    expect(hook().connected).toBe(true);
    expect(listenerCount('onPurchaseUpdated')).toBe(1);
    expect(listenerCount('onPurchaseError')).toBe(1);
  });

  it('listens again before a purchase after a failed connection', async () => {
    Iap.initConnection.mockResolvedValue(false);
    const {hook} = await mount();
    expect(listenerCount('onPurchaseUpdated')).toBe(0);
    await act(() =>
      hook().requestPurchase({
        request: {apple: {sku: 'premium'}},
        type: 'in-app',
      }),
    );
    expect(listenerCount('onPurchaseUpdated')).toBe(1);
  });

  it('stays connected when the store refuses a rebuild mid-purchase', async () => {
    const onError = jest.fn();
    const {hook} = await mount({onError});
    Iap.initConnection.mockRejectedValueOnce(storeError('developer-error'));
    await act(async () => expect(await hook().reconnect()).toBe(false));
    expect(hook().connected).toBe(true);
    expect(listenerCount('onPurchaseUpdated')).toBe(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('lets the newest of two overlapping attempts decide', async () => {
    const {hook} = await mount();
    const older = deferred<boolean>();
    Iap.initConnection
      .mockReturnValueOnce(older.promise)
      .mockResolvedValueOnce(false);
    await act(async () => {
      const first = hook().reconnect();
      await hook().reconnect();
      older.resolve(true);
      expect(await first).toBe(false);
    });
    expect(hook().connected).toBe(false);
  });

  it('keeps a newer connection when an older attempt fails', async () => {
    const onError = jest.fn();
    const {hook} = await mount({onError});
    const older = deferred<boolean>();
    Iap.initConnection
      .mockReturnValueOnce(older.promise)
      .mockResolvedValueOnce(true);
    await act(async () => {
      const first = hook().reconnect();
      await hook().reconnect();
      older.reject(storeError('init-connection'));
      expect(await first).toBe(false);
    });
    expect(hook().connected).toBe(true);
    expect(listenerCount('onPurchaseUpdated')).toBe(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('ignores work that outlives the component', async () => {
    const pending = deferred<boolean>();
    Iap.initConnection.mockReturnValueOnce(pending.promise);
    const {hook, unmount} = await mount();
    const {reconnect} = hook();
    await unmount();
    await act(() => pending.resolve(true));
    expect(await reconnect()).toBe(false);
    expect(Iap.initConnection).toHaveBeenCalledTimes(1);
    expect(listenerCount('onPurchaseUpdated')).toBe(0);
  });
});

describe('store reads', () => {
  const product = (id: string, displayPrice: string, type = 'in-app') => ({
    id,
    type,
    platform: 'ios',
    displayPrice,
  });

  it('never replaces a product with an older response', async () => {
    const {hook} = await mount();
    const older = deferred<Json>();
    Iap.fetchProducts
      .mockReturnValueOnce(older.promise)
      .mockResolvedValueOnce([product('coins', '$3')]);
    await act(async () => {
      const first = hook().fetchProducts({skus: ['coins', 'gems']});
      await hook().fetchProducts({skus: ['coins']});
      older.resolve([product('coins', '$1'), product('gems', '$2')]);
      await first;
    });
    expect(
      hook().products.map(({id, displayPrice}) => [id, displayPrice]),
    ).toEqual([
      ['coins', '$3'],
      ['gems', '$2'],
    ]);
  });

  it('splits subscriptions from products', async () => {
    const {hook} = await mount();
    Iap.fetchProducts.mockResolvedValue([
      product('coins', '$1'),
      product('premium', '$2', 'subs'),
    ]);
    await act(() =>
      hook().fetchProducts({skus: ['coins', 'premium'], type: 'all'}),
    );
    expect(hook().products.map(({id}) => id)).toEqual(['coins']);
    expect(hook().subscriptions.map(({id}) => id)).toEqual(['premium']);
  });

  it('publishes the newest read, or an older one when that fails', async () => {
    const {hook} = await mount();
    const older = deferred<Json>();
    Iap.getAvailablePurchases
      .mockReturnValueOnce(older.promise)
      .mockResolvedValueOnce([purchase('new')]);
    await act(async () => {
      const first = hook().getAvailablePurchases();
      await hook().getAvailablePurchases();
      older.resolve([purchase('old')]);
      await first;
    });
    expect(hook().availablePurchases.map(({id}) => id)).toEqual(['new']);

    const second = deferred<Json>();
    Iap.getAvailablePurchases
      .mockReturnValueOnce(second.promise)
      .mockRejectedValueOnce(storeError('service-error'));
    await act(async () => {
      const slow = hook().getAvailablePurchases();
      await expect(hook().getAvailablePurchases()).rejects.toThrow();
      second.resolve([purchase('slow')]);
      await slow;
    });
    expect(hook().availablePurchases.map(({id}) => id)).toEqual(['slow']);
  });

  it('returns active subscriptions and keeps them as state', async () => {
    const {hook} = await mount();
    const active = [{productId: 'premium', isActive: true}];
    Iap.getActiveSubscriptions.mockResolvedValue(active);
    await act(async () =>
      expect(await hook().getActiveSubscriptions()).toEqual(active),
    );
    expect(hook().activeSubscriptions).toEqual(active);
  });

  it.each([
    [
      'fetchProducts',
      (hook: UseIAP) => hook.fetchProducts({skus: ['premium']}),
    ],
    ['getAvailablePurchases', (hook: UseIAP) => hook.getAvailablePurchases()],
    ['getActiveSubscriptions', (hook: UseIAP) => hook.getActiveSubscriptions()],
    ['hasActiveSubscriptions', (hook: UseIAP) => hook.hasActiveSubscriptions()],
    ['restorePurchases', (hook: UseIAP) => hook.restorePurchases()],
  ] as const)('reports and rejects a failed %s', async (name, run) => {
    const onError = jest.fn();
    const {hook} = await mount({onError});
    Iap[name].mockRejectedValueOnce(storeError('network-error'));
    await act(() =>
      expect(run(hook())).rejects.toMatchObject({code: 'network-error'}),
    );
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('restores, then reads purchases with the caller’s options', async () => {
    const {hook} = await mount();
    Iap.getAvailablePurchases.mockResolvedValue([purchase('1')]);
    await act(() =>
      hook().restorePurchases({onlyIncludeActiveItemsIOS: false}),
    );
    expect(Iap.restorePurchases).toHaveBeenCalledTimes(1);
    expect(Iap.getAvailablePurchases).toHaveBeenLastCalledWith(
      expect.objectContaining({onlyIncludeActiveItemsIOS: false}),
    );
    expect(hook().availablePurchases).toHaveLength(1);
  });
});

describe('purchases', () => {
  it('tells the app first, then refreshes ownership', async () => {
    const order: string[] = [];
    Iap.getAvailablePurchases.mockImplementation(async () => {
      order.push('refresh');
      return [];
    });
    const {hook} = await mount({
      onPurchaseSuccess: () => order.push('callback'),
    });
    Iap.fetchProducts.mockResolvedValue([
      {id: 'premium', type: 'subs', platform: 'ios'},
    ]);
    await act(() => hook().fetchProducts({skus: ['premium'], type: 'subs'}));
    await act(() => emit('onPurchaseUpdated', purchase('1')));

    expect(order).toEqual(['callback', 'refresh']);
    expect(Iap.getActiveSubscriptions).toHaveBeenCalledTimes(1);
    // A loaded subscription's offers can change with the purchase.
    expect(Iap.fetchProducts).toHaveBeenCalledTimes(2);
  });

  it('refreshes again once an async onPurchaseSuccess is done', async () => {
    const work = deferred<void>();
    await mount({onPurchaseSuccess: () => work.promise});
    await act(() => emit('onPurchaseUpdated', purchase('1')));
    expect(Iap.getAvailablePurchases).toHaveBeenCalledTimes(1);

    await act(async () => work.resolve());
    expect(Iap.getAvailablePurchases).toHaveBeenCalledTimes(2);
  });

  it('keeps the lists onPurchaseSuccess read with its own options', async () => {
    const work = deferred<void>();
    const {hook} = await mount({
      onPurchaseSuccess: async () => {
        await work.promise;
        await hook().getAvailablePurchases({onlyIncludeActiveItemsIOS: false});
        await hook().getActiveSubscriptions(['pro']);
      },
    });
    await act(() => emit('onPurchaseUpdated', purchase('1')));
    Iap.getAvailablePurchases.mockResolvedValueOnce([purchase('coins')]);
    Iap.getActiveSubscriptions.mockResolvedValueOnce([{productId: 'pro'}]);
    await act(async () => work.resolve());

    expect(hook().availablePurchases.map(({id}) => id)).toEqual(['coins']);
    expect(hook().activeSubscriptions.map(({productId}) => productId)).toEqual([
      'pro',
    ]);
  });

  it('leaves the lists onPurchaseSuccess reads at once alone', async () => {
    const {hook} = await mount({
      onPurchaseSuccess: () => {
        void hook().getAvailablePurchases({onlyIncludeActiveItemsIOS: false});
        void hook().getActiveSubscriptions(['pro']);
      },
    });
    Iap.getAvailablePurchases.mockResolvedValueOnce([purchase('coins')]);
    Iap.getActiveSubscriptions.mockResolvedValueOnce([{productId: 'pro'}]);
    await act(() => emit('onPurchaseUpdated', purchase('1')));

    expect(hook().availablePurchases.map(({id}) => id)).toEqual(['coins']);
    expect(hook().activeSubscriptions.map(({productId}) => productId)).toEqual([
      'pro',
    ]);
  });

  it('stops refreshing when it unmounts during onPurchaseSuccess', async () => {
    const work = deferred<void>();
    const other = await mount();
    const {unmount} = await mount({onPurchaseSuccess: () => work.promise});
    await act(() => emit('onPurchaseUpdated', purchase('1')));
    Iap.getAvailablePurchases.mockClear();

    await unmount();
    await act(async () => work.resolve());
    expect(Iap.getAvailablePurchases).not.toHaveBeenCalled();
    expect(other.hook().connected).toBe(true);
  });

  it('drops a read that started before the purchase', async () => {
    const {hook} = await mount();
    const stale = deferred<Json>();
    Iap.getAvailablePurchases
      .mockReturnValueOnce(stale.promise)
      .mockRejectedValueOnce(storeError('service-error'));
    await act(async () => {
      const read = hook().getAvailablePurchases();
      emit('onPurchaseUpdated', purchase('1'));
      stale.resolve([purchase('stale')]);
      await read;
    });
    expect(hook().availablePurchases).toEqual([]);
    expect(consoleWarn).toHaveBeenCalledWith(
      '[crosstive-iap] Failed to refresh after a purchase:',
      expect.anything(),
    );
  });

  it.each([
    [
      'throws',
      () => {
        throw new Error('app');
      },
      1,
    ],
    ['rejects', () => Promise.reject(new Error('app')), 2],
  ])(
    'logs a callback that %s and still refreshes',
    async (_name, callback, refreshes) => {
      await mount({onPurchaseSuccess: callback});
      await act(() => emit('onPurchaseUpdated', purchase('1')));
      expect(consoleError).toHaveBeenCalledWith(
        '[crosstive-iap] onPurchaseSuccess failed:',
        expect.any(Error),
      );
      expect(Iap.getAvailablePurchases).toHaveBeenCalledTimes(refreshes);
    },
  );

  it('calls the callback of the newest render', async () => {
    const older = jest.fn();
    const newer = jest.fn();
    const {update} = await mount({onPurchaseSuccess: older});
    await update({onPurchaseSuccess: newer});
    await act(() => emit('onPurchaseUpdated', purchase('1')));
    expect(older).not.toHaveBeenCalled();
    expect(newer).toHaveBeenCalledTimes(1);
  });

  it('warns only about errors the user cannot act on', async () => {
    const onPurchaseError = jest.fn();
    await mount({onPurchaseError});
    const send = (code: string) =>
      act(() => emit('onPurchaseError', {code, message: code}));
    await send('user-cancelled');
    await send('already-owned');
    await send('service-timeout');
    expect(consoleWarn).not.toHaveBeenCalled();
    await send('developer-error');
    expect(consoleWarn).toHaveBeenCalledTimes(1);
    expect(onPurchaseError).toHaveBeenCalledTimes(4);
  });

  it('forwards the events of each platform', async () => {
    const onPromotedProductIOS = jest.fn();
    const onSubscriptionBillingIssue = jest.fn();
    const ios = await mount({onPromotedProductIOS, onSubscriptionBillingIssue});
    await act(() => {
      emit('onPromotedProductIOS', {id: 'promo'});
      emit('onSubscriptionBillingIssue', purchase('1'));
    });
    expect(onPromotedProductIOS).toHaveBeenCalledWith({id: 'promo'});
    expect(ios.hook().promotedProductIOS).toEqual({id: 'promo'});
    expect(onSubscriptionBillingIssue).toHaveBeenCalledTimes(1);
    await ios.unmount();

    Object.assign(Platform, {OS: 'android'});
    const onUserChoiceBillingAndroid = jest.fn();
    const onDeveloperProvidedBillingAndroid = jest.fn();
    await mount({
      onUserChoiceBillingAndroid,
      onDeveloperProvidedBillingAndroid,
    });
    await act(() => {
      emit('onUserChoiceBillingAndroid', {products: []});
      emit('onDeveloperProvidedBillingAndroid', {
        externalTransactionToken: 't',
      });
    });
    expect(onUserChoiceBillingAndroid).toHaveBeenCalledTimes(1);
    expect(onDeveloperProvidedBillingAndroid).toHaveBeenCalledTimes(1);
  });
});

describe('purchaseFlow', () => {
  const fakeFlow = () => {
    const listeners = new Set<(outcome: never) => void>();
    return {
      processPurchase: jest.fn(),
      recoverPurchases: jest.fn(
        async (): Promise<IAP.PurchaseFlowOutcome<Purchase>[]> => [],
      ),
      subscribe: jest.fn((listener: (outcome: never) => void) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      }),
      dispose: jest.fn(),
      emit: (outcome: unknown) =>
        listeners.forEach((listener) => listener(outcome as never)),
      subscribers: () => listeners.size,
    };
  };
  const entitled = {
    purchase: purchase('1'),
    status: {status: 'entitled', alreadyGranted: false},
  };

  it('refreshes after the outcome, not after the purchase event', async () => {
    const purchaseFlow = fakeFlow();
    const onPurchaseFlowOutcome = jest.fn();
    await mount({purchaseFlow, onPurchaseFlowOutcome});
    await act(() => emit('onPurchaseUpdated', purchase('1')));
    expect(Iap.getAvailablePurchases).not.toHaveBeenCalled();
    await act(() => purchaseFlow.emit(entitled));
    expect(onPurchaseFlowOutcome).toHaveBeenCalledWith(entitled);
    expect(Iap.getAvailablePurchases).toHaveBeenCalledTimes(1);
  });

  it('recovers once connected, and again for the next account', async () => {
    const first = fakeFlow();
    const second = fakeFlow();
    const {update} = await mount({purchaseFlow: first});
    await update({purchaseFlow: second});
    expect(first.recoverPurchases).toHaveBeenCalledTimes(1);
    expect(second.recoverPurchases).toHaveBeenCalledTimes(1);
    expect([first.subscribers(), second.subscribers()]).toEqual([0, 1]);
  });

  it('restores through the flow alone', async () => {
    const purchaseFlow = fakeFlow();
    const {hook} = await mount({purchaseFlow});
    await act(() => hook().restorePurchases());
    expect(purchaseFlow.recoverPurchases).toHaveBeenLastCalledWith({
      includeFinished: true,
    });
    expect(Iap.restorePurchases).not.toHaveBeenCalled();
    expect(Iap.getAvailablePurchases).toHaveBeenCalledTimes(1);
  });

  it('reports failed recovery and restore, and a throwing callback', async () => {
    const purchaseFlow = fakeFlow();
    purchaseFlow.recoverPurchases.mockRejectedValueOnce(new Error('offline'));
    const onError = jest.fn();
    const {hook} = await mount({
      purchaseFlow,
      onError,
      onPurchaseFlowOutcome: () => {
        throw new Error('app');
      },
    });
    expect(onError).toHaveBeenCalledTimes(1);

    const failure = new Error('backend down');
    purchaseFlow.recoverPurchases.mockResolvedValueOnce([
      entitled as IAP.PurchaseFlowOutcome<Purchase>,
      {purchase: purchase('2'), status: {status: 'failed', error: failure}},
    ]);
    await act(() => expect(hook().restorePurchases()).rejects.toBe(failure));
    expect(onError).toHaveBeenLastCalledWith(failure);

    await act(() => purchaseFlow.emit(entitled));
    expect(consoleError).toHaveBeenCalledWith(
      '[crosstive-iap] onPurchaseFlowOutcome failed:',
      expect.any(Error),
    );
  });
});
