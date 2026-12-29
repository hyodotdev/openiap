// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('../ExpoIapModule', () => require('../__mocks__/ExpoIapModule'));

/* eslint-disable import/first */
import * as React from 'react';
import {createRoot, type Root} from 'test-renderer';
import {Platform} from 'react-native';
import ExpoIapModule from '../ExpoIapModule';
import * as IAP from '../index';
import type {Purchase, UserChoiceBillingDetails} from '../types';
import {useIAP, type UseIAPOptions} from '../useIAP';
/* eslint-enable import/first */

type Hook = ReturnType<typeof useIAP>;

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT =
  true;

function Harness({
  options,
  onHook,
}: {
  options?: UseIAPOptions;
  onHook?: (hook: Hook) => void;
}) {
  const hook = useIAP(options);
  React.useEffect(() => {
    onHook?.(hook);
  }, [hook, onHook]);
  return null;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const purchase = (overrides: Partial<Purchase> = {}): Purchase =>
  ({
    id: '2000000000000001',
    transactionId: '2000000000000001',
    productId: 'premium_monthly',
    transactionDate: 1720000000000,
    store: 'apple',
    storeId: 'apple',
    quantity: 1,
    purchaseState: 'purchased',
    isAutoRenewing: true,
    platform: 'ios',
    ...overrides,
  } as Purchase);

const roots: Root[] = [];

const mount = async (element: React.ReactElement): Promise<Root> => {
  const root = createRoot();
  roots.push(root);
  await React.act(async () => {
    root.render(element);
    await flush();
  });
  return root;
};

const unmount = async (root: Root): Promise<void> => {
  await React.act(async () => {
    root.unmount();
    await flush();
  });
  roots.splice(roots.indexOf(root), 1);
};

let purchaseHandler: ((purchase: Purchase) => Promise<void>) | undefined;
const purchaseListenerRemovals: jest.Mock[] = [];

describe('useIAP lifecycle', () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    Object.assign(Platform, {OS: 'ios'});
    purchaseHandler = undefined;
    purchaseListenerRemovals.length = 0;
    jest.mocked(ExpoIapModule.initConnection).mockResolvedValue(true);
    jest.mocked(ExpoIapModule.endConnection).mockResolvedValue(true);
    jest.mocked(ExpoIapModule.addListener).mockReturnValue({remove: jest.fn()});
    jest.mocked(ExpoIapModule.getAvailableItems).mockResolvedValue([]);
    jest.mocked(ExpoIapModule.getActiveSubscriptions).mockResolvedValue([]);
    jest.mocked(ExpoIapModule.getPromotedProductIOS).mockResolvedValue(null);
    jest
      .spyOn(IAP, 'purchaseUpdatedListener')
      .mockImplementation((listener) => {
        purchaseHandler = listener as (purchase: Purchase) => Promise<void>;
        const remove = jest.fn();
        purchaseListenerRemovals.push(remove);
        return {remove};
      });
  });

  afterEach(async () => {
    for (const root of [...roots]) {
      await unmount(root);
    }
    jest.restoreAllMocks();
  });

  it('never replaces a product with an older overlapping response', async () => {
    let hook: Hook | undefined;
    await mount(<Harness onHook={(value) => (hook = value)} />);
    const product = (id: string, displayPrice: string) => ({
      id,
      type: 'in-app',
      platform: 'ios',
      displayPrice,
    });
    let resolveOlder: ((value: unknown) => void) | undefined;
    jest
      .mocked(ExpoIapModule.fetchProducts)
      .mockImplementationOnce(
        () => new Promise((resolve) => (resolveOlder = resolve)),
      )
      .mockResolvedValueOnce([product('coins', '$3.00')]);

    await React.act(async () => {
      const older = hook!.fetchProducts({skus: ['coins', 'gems']});
      await hook!.fetchProducts({skus: ['coins']});
      resolveOlder?.([product('coins', '$1.00'), product('gems', '$2.00')]);
      await older;
    });

    expect(
      hook!.products.map(({id, displayPrice}) => [id, displayPrice]),
    ).toEqual([
      ['coins', '$3.00'],
      ['gems', '$2.00'],
    ]);
  });

  it('keeps the shared connection until the last mounted hook unmounts', async () => {
    const first = await mount(<Harness />);
    const second = await mount(<Harness />);

    await unmount(first);
    expect(ExpoIapModule.endConnection).not.toHaveBeenCalled();

    await unmount(second);
    expect(ExpoIapModule.endConnection).toHaveBeenCalledTimes(1);
  });

  it('delivers a purchase before the follow-up refresh settles', async () => {
    jest
      .mocked(ExpoIapModule.fetchProducts)
      .mockResolvedValue([
        {id: 'premium_monthly', platform: 'ios', type: 'subs'},
      ]);
    const onPurchaseSuccess = jest.fn();
    let hook: Hook | undefined;
    await mount(
      <Harness options={{onPurchaseSuccess}} onHook={(h) => (hook = h)} />,
    );
    await React.act(async () => {
      await hook!.fetchProducts({skus: ['premium_monthly'], type: 'subs'});
    });

    let releaseRefresh: (value: unknown[]) => void = () => {};
    jest.mocked(ExpoIapModule.getAvailableItems).mockReturnValue(
      new Promise((resolve) => {
        releaseRefresh = resolve;
      }),
    );

    let delivery: Promise<void> | undefined;
    await React.act(async () => {
      delivery = purchaseHandler!(purchase());
      await flush();
    });
    expect(onPurchaseSuccess).toHaveBeenCalledTimes(1);

    await React.act(async () => {
      releaseRefresh([]);
      await delivery;
    });
    expect(ExpoIapModule.getActiveSubscriptions).toHaveBeenCalled();
  });

  it('refreshes again once an async onPurchaseSuccess is done', async () => {
    let finish: () => void = () => {};
    const onPurchaseSuccess = () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      });
    await mount(<Harness options={{onPurchaseSuccess}} />);
    jest.mocked(ExpoIapModule.getAvailableItems).mockClear();

    let delivery: Promise<void> | undefined;
    await React.act(async () => {
      delivery = purchaseHandler!(purchase());
      await flush();
    });
    expect(ExpoIapModule.getAvailableItems).toHaveBeenCalledTimes(1);

    await React.act(async () => {
      finish();
      await delivery;
    });
    expect(ExpoIapModule.getAvailableItems).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['at once', undefined],
    ['later', flush],
  ])('keeps the lists onPurchaseSuccess read %s', async (_, wait) => {
    let hook: Hook | undefined;
    const coins = purchase({id: 'coins', productId: 'coins'});
    jest
      .mocked(ExpoIapModule.getAvailableItems)
      .mockImplementation(async (_publish: boolean, activeOnly: boolean) =>
        activeOnly ? [] : [coins],
      );
    jest
      .mocked(ExpoIapModule.getActiveSubscriptions)
      .mockImplementation(async (ids: string[] | null) =>
        (ids ?? ['pro', 'other']).map((productId) => ({productId})),
      );
    const onPurchaseSuccess = async () => {
      const both = () =>
        Promise.all([
          hook?.getAvailablePurchases({onlyIncludeActiveItemsIOS: false}),
          hook?.getActiveSubscriptions(['pro']),
        ]);
      await (wait ? wait().then(both) : both());
    };
    await mount(
      <Harness
        onHook={(value) => (hook = value)}
        options={{onPurchaseSuccess}}
      />,
    );
    await React.act(async () => purchaseHandler!(purchase()));

    expect(hook?.availablePurchases.map(({id}) => id)).toEqual(['coins']);
    expect(hook?.activeSubscriptions.map(({productId}) => productId)).toEqual([
      'pro',
    ]);
  });

  it('refreshes only purchases on Onside, which cannot list active subscriptions', async () => {
    Object.assign(ExpoIapModule, {USING_ONSIDE_SDK: true});
    try {
      await mount(<Harness />);
      jest.mocked(ExpoIapModule.getActiveSubscriptions).mockClear();
      jest.mocked(ExpoIapModule.getAvailableItems).mockClear();
      await React.act(async () => {
        await purchaseHandler!(purchase());
      });
      expect(ExpoIapModule.getAvailableItems).toHaveBeenCalledTimes(1);
      expect(ExpoIapModule.getActiveSubscriptions).not.toHaveBeenCalled();
    } finally {
      delete (ExpoIapModule as {USING_ONSIDE_SDK?: boolean}).USING_ONSIDE_SDK;
    }
  });

  it.each([
    [
      'throws',
      () => {
        throw new Error('host callback failed');
      },
    ],
    [
      'rejects',
      async () => {
        throw new Error('host callback failed');
      },
    ],
  ])(
    'contains an onPurchaseSuccess that %s',
    async (_label, onPurchaseSuccess) => {
      await mount(<Harness options={{onPurchaseSuccess}} />);

      await React.act(async () => {
        await expect(purchaseHandler!(purchase())).resolves.toBeUndefined();
        await flush();
      });

      expect(consoleError).toHaveBeenCalledWith(
        '[Expo-IAP]',
        '[useIAP] onPurchaseSuccess failed:',
        expect.objectContaining({message: 'host callback failed'}),
      );
    },
  );

  it.each(['catalog', 'available purchases'])(
    'refreshes independent ownership state when %s fails after purchase delivery',
    async (failedRead) => {
      jest
        .mocked(ExpoIapModule.fetchProducts)
        .mockResolvedValue([
          {id: 'premium_monthly', platform: 'ios', type: 'subs'},
        ]);
      const onPurchaseSuccess = jest.fn();
      let hook: Hook | undefined;
      await mount(
        <Harness options={{onPurchaseSuccess}} onHook={(h) => (hook = h)} />,
      );
      await React.act(async () => {
        await hook!.fetchProducts({skus: ['premium_monthly'], type: 'subs'});
      });
      jest.mocked(ExpoIapModule.getAvailableItems).mockClear();
      jest.mocked(ExpoIapModule.getActiveSubscriptions).mockClear();
      jest
        .mocked(ExpoIapModule.getAvailableItems)
        .mockResolvedValue([purchase()]);
      jest.mocked(ExpoIapModule.getActiveSubscriptions).mockResolvedValue([
        {
          productId: 'premium_monthly',
          isActive: true,
          transactionId: 'active-transaction',
          transactionDate: 1720000000000,
        },
      ]);
      const storeFailure = new Error('Temporary store query failure');
      if (failedRead === 'catalog') {
        jest
          .mocked(ExpoIapModule.fetchProducts)
          .mockRejectedValueOnce(storeFailure);
      } else {
        jest
          .mocked(ExpoIapModule.getAvailableItems)
          .mockRejectedValueOnce(storeFailure);
      }

      await React.act(async () => {
        await purchaseHandler!(purchase());
      });

      expect(onPurchaseSuccess).toHaveBeenCalledTimes(1);
      expect(ExpoIapModule.getAvailableItems).toHaveBeenCalledTimes(1);
      expect(ExpoIapModule.getActiveSubscriptions).toHaveBeenCalledTimes(1);
      expect(hook!.activeSubscriptions).toEqual([
        expect.objectContaining({productId: 'premium_monthly', isActive: true}),
      ]);
      if (failedRead === 'catalog') {
        expect(hook!.availablePurchases).toEqual([purchase()]);
        expect(hook!.subscriptions).toHaveLength(1);
      }
    },
  );

  it('publishes only the latest available-purchases read', async () => {
    let hook: Hook | undefined;
    await mount(
      <Harness
        onHook={(value) => {
          hook = value;
        }}
      />,
    );
    let resolveOlder: (purchases: Purchase[]) => void = () => {};
    jest
      .mocked(ExpoIapModule.getAvailableItems)
      .mockImplementationOnce(
        () =>
          new Promise<Purchase[]>((resolve) => {
            resolveOlder = resolve;
          }),
      )
      .mockResolvedValueOnce([purchase({id: 'newer'})]);

    await React.act(async () => {
      const older = hook!.getAvailablePurchases();
      await hook!.getAvailablePurchases();
      resolveOlder([purchase({id: 'older'})]);
      await older;
    });

    expect(hook!.availablePurchases).toEqual([purchase({id: 'newer'})]);
  });

  it('publishes an older read when the newer one fails', async () => {
    let hook: Hook | undefined;
    await mount(
      <Harness
        options={{onError: () => {}}}
        onHook={(value) => (hook = value)}
      />,
    );
    let resolveOlder: (purchases: Purchase[]) => void = () => {};
    jest
      .mocked(ExpoIapModule.getAvailableItems)
      .mockImplementationOnce(
        () =>
          new Promise<Purchase[]>((resolve) => {
            resolveOlder = resolve;
          }),
      )
      .mockRejectedValueOnce(new Error('store unavailable'));

    await React.act(async () => {
      const older = hook!.getAvailablePurchases();
      await expect(hook!.getAvailablePurchases()).rejects.toThrow(
        'store unavailable',
      );
      resolveOlder([purchase({id: 'owned'})]);
      await older;
    });

    expect(hook!.availablePurchases).toEqual([purchase({id: 'owned'})]);
  });

  it('publishes only the latest active-subscriptions read', async () => {
    let hook: Hook | undefined;
    await mount(<Harness onHook={(value) => (hook = value)} />);
    const active = (productId: string) => ({
      productId,
      isActive: true,
      transactionId: productId,
      transactionDate: 1720000000000,
    });
    let resolveOlder: (
      subscriptions: ReturnType<typeof active>[],
    ) => void = () => {};
    jest
      .mocked(ExpoIapModule.getActiveSubscriptions)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOlder = resolve;
          }),
      )
      .mockResolvedValueOnce([active('premium_yearly')]);

    await React.act(async () => {
      const older = hook!.getActiveSubscriptions();
      await hook!.getActiveSubscriptions();
      resolveOlder([active('premium_monthly')]);
      await older;
    });

    expect(hook!.activeSubscriptions).toEqual([
      expect.objectContaining({productId: 'premium_yearly'}),
    ]);
  });

  it('drops a read that started before a subscription purchase arrived', async () => {
    const catalog = [{id: 'premium_monthly', platform: 'ios', type: 'subs'}];
    jest.mocked(ExpoIapModule.fetchProducts).mockResolvedValue(catalog);
    let hook: Hook | undefined;
    await mount(<Harness onHook={(value) => (hook = value)} />);
    await React.act(async () => {
      await hook!.fetchProducts({skus: ['premium_monthly'], type: 'subs'});
    });

    const active = (productId: string) => ({
      productId,
      isActive: true,
      transactionId: productId,
      transactionDate: 1720000000000,
    });
    let resolveOlder: (purchases: Purchase[]) => void = () => {};
    let resolveOlderActive: (
      subscriptions: ReturnType<typeof active>[],
    ) => void = () => {};
    let resolveCatalog: () => void = () => {};
    jest
      .mocked(ExpoIapModule.getAvailableItems)
      .mockImplementationOnce(
        () =>
          new Promise<Purchase[]>((resolve) => {
            resolveOlder = resolve;
          }),
      )
      .mockResolvedValueOnce([purchase({id: 'after-purchase'})]);
    jest
      .mocked(ExpoIapModule.getActiveSubscriptions)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOlderActive = resolve;
          }),
      )
      .mockResolvedValueOnce([active('premium_yearly')]);
    jest.mocked(ExpoIapModule.fetchProducts).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCatalog = () => resolve(catalog);
        }),
    );

    let older: Promise<void> = Promise.resolve();
    let olderActive: Promise<void> = Promise.resolve();
    let delivery: Promise<void> = Promise.resolve();
    await React.act(async () => {
      older = hook!.getAvailablePurchases();
      olderActive = hook!.getActiveSubscriptions();
      delivery = purchaseHandler!(purchase({id: 'after-purchase'}));
    });
    await React.act(async () => {
      resolveOlder([purchase({id: 'before-purchase'})]);
      resolveOlderActive([active('premium_monthly')]);
      await older;
      await olderActive;
    });
    expect(hook!.availablePurchases).toEqual([]);
    expect(hook!.activeSubscriptions).toEqual([]);

    await React.act(async () => {
      resolveCatalog();
      await delivery;
    });
    expect(hook!.availablePurchases).toEqual([
      purchase({id: 'after-purchase'}),
    ]);
    expect(hook!.activeSubscriptions).toEqual([
      expect.objectContaining({productId: 'premium_yearly'}),
    ]);
  });

  it('replaces a read that started before any purchase arrived', async () => {
    let hook: Hook | undefined;
    await mount(<Harness onHook={(value) => (hook = value)} />);
    let resolveOlder: (purchases: Purchase[]) => void = () => {};
    let resolveOlderActive: (subscriptions: unknown[]) => void = () => {};
    const coins = purchase({id: 'coins', productId: 'coins_100'});
    const premium = {
      productId: 'premium_monthly',
      isActive: true,
      transactionId: 'premium',
      transactionDate: 1720000000000,
    };
    jest
      .mocked(ExpoIapModule.getAvailableItems)
      .mockImplementationOnce(
        () =>
          new Promise<Purchase[]>((resolve) => {
            resolveOlder = resolve;
          }),
      )
      .mockResolvedValueOnce([coins]);
    jest
      .mocked(ExpoIapModule.getActiveSubscriptions)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOlderActive = resolve;
          }),
      )
      .mockResolvedValueOnce([premium]);

    await React.act(async () => {
      const older = hook!.getAvailablePurchases();
      const olderActive = hook!.getActiveSubscriptions();
      await purchaseHandler!(coins);
      resolveOlder([purchase({id: 'before-purchase'})]);
      resolveOlderActive([]);
      await older;
      await olderActive;
    });

    expect(hook!.availablePurchases).toEqual([coins]);
    expect(hook!.activeSubscriptions).toEqual([
      expect.objectContaining({productId: 'premium_monthly'}),
    ]);
  });

  it('publishes a read the purchase callback starts', async () => {
    const catalog = [{id: 'premium_monthly', platform: 'ios', type: 'subs'}];
    jest.mocked(ExpoIapModule.fetchProducts).mockResolvedValue(catalog);
    let hook: Hook | undefined;
    const onPurchaseSuccess = () => {
      void hook!.getAvailablePurchases();
    };
    await mount(
      <Harness
        options={{onPurchaseSuccess, onError: () => {}}}
        onHook={(value) => (hook = value)}
      />,
    );
    await React.act(async () => {
      await hook!.fetchProducts({skus: ['premium_monthly'], type: 'subs'});
    });

    let resolveCatalog: () => void = () => {};
    jest
      .mocked(ExpoIapModule.getAvailableItems)
      .mockResolvedValueOnce([purchase({id: 'from-callback'})])
      .mockRejectedValueOnce(new Error('store unavailable'));
    jest.mocked(ExpoIapModule.fetchProducts).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCatalog = () => resolve(catalog);
        }),
    );

    let delivery: Promise<void> = Promise.resolve();
    await React.act(async () => {
      delivery = purchaseHandler!(purchase({id: 'from-callback'}));
      await flush();
    });
    expect(hook!.availablePurchases).toEqual([purchase({id: 'from-callback'})]);

    await React.act(async () => {
      resolveCatalog();
      await delivery;
    });
    expect(hook!.availablePurchases).toEqual([purchase({id: 'from-callback'})]);
  });

  it.each(['resolves', 'rejects'])(
    'stops an old hook refresh that %s after switching purchase flows',
    async (completion) => {
      const catalog = [{id: 'premium_monthly', platform: 'ios', type: 'subs'}];
      jest.mocked(ExpoIapModule.fetchProducts).mockResolvedValue(catalog);
      const oldPurchase = jest.fn();
      const oldError = jest.fn();
      let oldHook: Hook | undefined;
      let newHook: Hook | undefined;
      const root = await mount(
        <Harness
          key="receipt"
          options={{onPurchaseSuccess: oldPurchase, onError: oldError}}
          onHook={(hook) => (oldHook = hook)}
        />,
      );
      await React.act(async () => {
        await oldHook!.fetchProducts({skus: ['premium_monthly'], type: 'subs'});
      });
      let settleOld: () => void = () => {};
      jest.mocked(ExpoIapModule.fetchProducts).mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            settleOld = () =>
              completion === 'resolves'
                ? resolve(catalog)
                : reject(new Error('Old catalog query ended'));
          }),
      );
      let oldRefresh: Promise<void> | undefined;
      await React.act(async () => {
        oldRefresh = purchaseHandler!(purchase());
        await flush();
      });
      expect(oldPurchase).toHaveBeenCalledTimes(1);
      await React.act(async () => {
        root.render(
          <Harness key="backend" onHook={(hook) => (newHook = hook)} />,
        );
        await flush();
      });
      expect(newHook!.connected).toBe(true);
      jest.mocked(ExpoIapModule.getAvailableItems).mockClear();
      jest.mocked(ExpoIapModule.getActiveSubscriptions).mockClear();

      await React.act(async () => {
        settleOld();
        await oldRefresh;
      });

      expect(oldPurchase).toHaveBeenCalledTimes(1);
      expect(oldError).not.toHaveBeenCalled();
      expect(ExpoIapModule.getAvailableItems).not.toHaveBeenCalled();
      expect(ExpoIapModule.getActiveSubscriptions).not.toHaveBeenCalled();
      await React.act(async () => {
        await newHook!.fetchProducts({skus: ['premium_monthly'], type: 'subs'});
      });
      expect(newHook!.subscriptions).toHaveLength(1);
      expect(newHook!.connected).toBe(true);
    },
  );

  it('delivers every listener event, including a pending purchase that completes', async () => {
    const onPurchaseSuccess = jest.fn();
    await mount(<Harness options={{onPurchaseSuccess}} />);
    const pending = purchase({
      store: 'google',
      storeId: 'play',
      platform: 'android',
      purchaseToken: 'token',
      purchaseState: 'pending',
    });

    await React.act(async () => {
      await purchaseHandler!(pending);
      await purchaseHandler!({...pending, purchaseState: 'purchased'});
    });

    expect(onPurchaseSuccess).toHaveBeenCalledTimes(2);
    expect(onPurchaseSuccess).toHaveBeenLastCalledWith(
      expect.objectContaining({purchaseState: 'purchased'}),
    );
  });

  it('leaves requestPurchase results to the purchase listener', async () => {
    jest.mocked(ExpoIapModule.requestPurchase).mockResolvedValue(purchase());
    const onPurchaseSuccess = jest.fn();
    let hook: Hook | undefined;
    await mount(
      <Harness options={{onPurchaseSuccess}} onHook={(h) => (hook = h)} />,
    );

    await React.act(async () => {
      await hook!.requestPurchase({
        request: {apple: {sku: 'premium_monthly'}},
        type: 'subs',
      });
    });

    expect(onPurchaseSuccess).not.toHaveBeenCalled();
  });

  it('hands onPurchaseError an Error built from the native event', async () => {
    const listeners: Record<string, (payload: unknown) => void> = {};
    jest
      .mocked(ExpoIapModule.addListener)
      .mockImplementation(
        (eventName: string, listener: (payload: unknown) => void) => {
          listeners[eventName] = listener;
          return {remove: jest.fn()};
        },
      );
    const onPurchaseError = jest.fn();
    await mount(<Harness options={{onPurchaseError}} />);

    listeners['purchase-error']?.({
      code: 'item-unavailable',
      message: 'gone',
      productId: 'premium',
    });

    const delivered = onPurchaseError.mock.calls[0][0];
    expect(delivered).toBeInstanceOf(Error);
    expect(delivered.stack).toEqual(expect.any(String));
    expect(delivered).toMatchObject({
      code: 'item-unavailable',
      message: 'gone',
      productId: 'premium',
    });
  });

  it('forwards Android billing events to a callback set after mount', async () => {
    Object.assign(Platform, {OS: 'android'});
    const listeners: Record<string, (payload: unknown) => void> = {};
    jest
      .mocked(ExpoIapModule.addListener)
      .mockImplementation(
        (eventName: string, listener: (payload: unknown) => void) => {
          listeners[eventName] = listener;
          return {remove: jest.fn()};
        },
      );
    const root = await mount(<Harness />);

    const onUserChoiceBillingAndroid = jest.fn();
    await React.act(async () => {
      root.render(<Harness options={{onUserChoiceBillingAndroid}} />);
      await flush();
    });
    const details: UserChoiceBillingDetails = {
      externalTransactionToken: 'token',
      products: ['premium'],
    };
    listeners['user-choice-billing-android']?.(details);

    expect(onUserChoiceBillingAndroid).toHaveBeenCalledWith(details);
  });

  it('restores the purchase listener before requestPurchase after a failed connection', async () => {
    jest
      .mocked(ExpoIapModule.initConnection)
      .mockRejectedValueOnce(new Error('store unavailable'));
    jest.mocked(ExpoIapModule.requestPurchase).mockResolvedValue(purchase());
    const onPurchaseSuccess = jest.fn();
    let hook: Hook | undefined;
    await mount(
      <Harness
        options={{onPurchaseSuccess, onError: jest.fn()}}
        onHook={(h) => (hook = h)}
      />,
    );
    expect(purchaseListenerRemovals[0]).toHaveBeenCalledTimes(1);

    // The app recovers through the module-level API, not the hook's reconnect.
    await IAP.initConnection();
    await React.act(async () => {
      await hook!.requestPurchase({
        request: {apple: {sku: 'premium_monthly'}},
        type: 'subs',
      });
    });
    expect(IAP.purchaseUpdatedListener).toHaveBeenCalledTimes(2);

    await React.act(async () => {
      await purchaseHandler!(purchase());
    });
    expect(onPurchaseSuccess).toHaveBeenCalledTimes(1);
  });

  it('restores the purchase listener on reconnect after a failed connection', async () => {
    jest
      .mocked(ExpoIapModule.initConnection)
      .mockRejectedValueOnce(new Error('store unavailable'));
    const onPurchaseSuccess = jest.fn();
    let hook: Hook | undefined;
    await mount(
      <Harness
        options={{onPurchaseSuccess, onError: jest.fn()}}
        onHook={(h) => (hook = h)}
      />,
    );
    expect(purchaseListenerRemovals[0]).toHaveBeenCalledTimes(1);

    // The listener is back before the store connects, so no early event is lost.
    jest
      .mocked(ExpoIapModule.initConnection)
      .mockImplementationOnce(async () => {
        expect(IAP.purchaseUpdatedListener).toHaveBeenCalledTimes(2);
        return true;
      });
    await React.act(async () => {
      await expect(hook!.reconnect()).resolves.toBe(true);
    });
    expect(IAP.purchaseUpdatedListener).toHaveBeenCalledTimes(2);

    await React.act(async () => {
      await purchaseHandler!(purchase());
    });
    expect(onPurchaseSuccess).toHaveBeenCalledTimes(1);
  });
  it('replaces a product fetched again with its new details', async () => {
    jest
      .mocked(ExpoIapModule.fetchProducts)
      .mockResolvedValueOnce([
        {id: 'premium', platform: 'ios', type: 'in-app', displayPrice: '$1'},
      ])
      .mockResolvedValueOnce([
        {id: 'premium', platform: 'ios', type: 'in-app', displayPrice: '$2'},
      ]);
    let hook: Hook | undefined;
    await mount(<Harness onHook={(value) => (hook = value)} />);

    for (let i = 0; i < 2; i++) {
      await React.act(async () => {
        await hook!.fetchProducts({skus: ['premium'], type: 'in-app'});
      });
    }

    expect(hook!.products).toEqual([
      expect.objectContaining({id: 'premium', displayPrice: '$2'}),
    ]);
  });

  it('stays connected when the store refuses a rebuild mid-purchase', async () => {
    const refusal = Object.assign(new Error('purchase in progress'), {
      code: 'developer-error',
    });
    jest.mocked(ExpoIapModule.initConnection).mockRejectedValueOnce(refusal);
    const onError = jest.fn();
    let hook: Hook | undefined;

    await mount(
      <Harness options={{onError}} onHook={(value) => (hook = value)} />,
    );

    expect(hook!.connected).toBe(true);
    expect(purchaseListenerRemovals[0]).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({code: 'developer-error'}),
    );
  });

  it('reports itself disconnected when a reconnect fails setup', async () => {
    const onError = jest.fn();
    let hook: Hook | undefined;
    await mount(
      <Harness options={{onError}} onHook={(value) => (hook = value)} />,
    );
    expect(hook!.connected).toBe(true);
    jest.mocked(ExpoIapModule.initConnection).mockRejectedValueOnce(
      Object.assign(new Error('Billing unavailable'), {
        code: 'billing-unavailable',
      }),
    );

    await React.act(async () => {
      await expect(hook!.reconnect()).resolves.toBe(false);
    });

    expect(hook!.connected).toBe(false);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({code: 'billing-unavailable'}),
    );
  });

  it('keeps listening when a reconnect outlives a failed first connect', async () => {
    let failFirst: (error: Error) => void = () => {};
    let finishReconnect: (connected: boolean) => void = () => {};
    jest
      .mocked(ExpoIapModule.initConnection)
      .mockImplementationOnce(
        () => new Promise((_, reject) => (failFirst = reject)),
      )
      .mockImplementationOnce(
        () => new Promise((resolve) => (finishReconnect = resolve)),
      );
    const onError = jest.fn();
    const onPurchaseSuccess = jest.fn();
    let hook: Hook | undefined;
    await mount(
      <Harness
        options={{onError, onPurchaseSuccess}}
        onHook={(value) => (hook = value)}
      />,
    );

    let reconnected: Promise<boolean> | undefined;
    await React.act(async () => {
      reconnected = hook!.reconnect();
    });
    // The superseded first connect fails while the reconnect still waits.
    await React.act(async () => {
      failFirst(new Error('store unavailable'));
    });
    expect(purchaseListenerRemovals[0]).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();

    await React.act(async () => {
      finishReconnect(true);
      await expect(reconnected).resolves.toBe(true);
    });

    expect(IAP.purchaseUpdatedListener).toHaveBeenCalledTimes(1);
    expect(hook!.connected).toBe(true);
    await React.act(async () => {
      await purchaseHandler!(purchase());
    });
    expect(onPurchaseSuccess).toHaveBeenCalledTimes(1);
  });

  it('lets the newest of two overlapping reconnects own the state', async () => {
    const onError = jest.fn();
    let hook: Hook | undefined;
    await mount(
      <Harness options={{onError}} onHook={(value) => (hook = value)} />,
    );
    let failFirst: (error: Error) => void = () => {};
    jest
      .mocked(ExpoIapModule.initConnection)
      .mockImplementationOnce(
        () => new Promise((_, reject) => (failFirst = reject)),
      )
      .mockResolvedValueOnce(true);

    let first: Promise<boolean> | undefined;
    await React.act(async () => {
      first = hook!.reconnect();
      await expect(hook!.reconnect()).resolves.toBe(true);
    });
    await React.act(async () => {
      failFirst(new Error('store unavailable'));
      await expect(first).resolves.toBe(false);
    });

    expect(hook!.connected).toBe(true);
    expect(onError).not.toHaveBeenCalled();
    expect(purchaseListenerRemovals[0]).not.toHaveBeenCalled();
  });

  it('applies a newer reconnect that returns false over an older success', async () => {
    let hook: Hook | undefined;
    await mount(
      <Harness
        options={{onError: jest.fn()}}
        onHook={(value) => (hook = value)}
      />,
    );
    let finishFirst: (connected: boolean) => void = () => {};
    jest
      .mocked(ExpoIapModule.initConnection)
      .mockImplementationOnce(
        () => new Promise((resolve) => (finishFirst = resolve)),
      )
      .mockResolvedValueOnce(false);

    let first: Promise<boolean> | undefined;
    await React.act(async () => {
      first = hook!.reconnect();
      await expect(hook!.reconnect()).resolves.toBe(false);
    });
    await React.act(async () => {
      finishFirst(true);
      await expect(first).resolves.toBe(false);
    });

    expect(hook!.connected).toBe(false);
    expect(purchaseListenerRemovals[0]).toHaveBeenCalledTimes(1);
    expect(IAP.purchaseUpdatedListener).toHaveBeenCalledTimes(1);
  });

  it('ignores a reconnect that settles after unmount', async () => {
    let hook: Hook | undefined;
    const root = await mount(<Harness onHook={(value) => (hook = value)} />);
    let finish: (connected: boolean) => void = () => {};
    jest
      .mocked(ExpoIapModule.initConnection)
      .mockImplementationOnce(
        () => new Promise((resolve) => (finish = resolve)),
      );

    let reconnected: Promise<boolean> | undefined;
    await React.act(async () => {
      reconnected = hook!.reconnect();
    });
    await unmount(root);
    const registrations = jest.mocked(IAP.purchaseUpdatedListener).mock.calls
      .length;

    finish(true);
    await expect(reconnected).resolves.toBe(false);
    expect(IAP.purchaseUpdatedListener).toHaveBeenCalledTimes(registrations);
  });

  it('does not connect or register listeners when reconnect runs after unmount', async () => {
    let hook: Hook | undefined;
    const root = await mount(<Harness onHook={(value) => (hook = value)} />);
    await unmount(root);
    const registrations = jest.mocked(IAP.purchaseUpdatedListener).mock.calls
      .length;
    const connects = jest.mocked(ExpoIapModule.initConnection).mock.calls
      .length;

    await expect(hook!.reconnect()).resolves.toBe(false);
    expect(IAP.purchaseUpdatedListener).toHaveBeenCalledTimes(registrations);
    expect(ExpoIapModule.initConnection).toHaveBeenCalledTimes(connects);
  });

  it('keeps the shared connection when a reconnect overlaps the first connect', async () => {
    let finishFirst: (connected: boolean) => void = () => {};
    jest
      .mocked(ExpoIapModule.initConnection)
      .mockImplementationOnce(
        () => new Promise((resolve) => (finishFirst = resolve)),
      );
    let hook: Hook | undefined;
    const root = await mount(<Harness onHook={(value) => (hook = value)} />);

    await React.act(async () => {
      await expect(hook!.reconnect()).resolves.toBe(true);
    });
    await React.act(async () => {
      finishFirst(true);
    });

    expect(hook!.connected).toBe(true);
    expect(ExpoIapModule.endConnection).not.toHaveBeenCalled();
    await unmount(root);
    expect(ExpoIapModule.endConnection).toHaveBeenCalledTimes(1);
  });

  it('drops the listeners it restored when a reconnect returns false', async () => {
    jest
      .mocked(ExpoIapModule.initConnection)
      .mockRejectedValueOnce(new Error('store unavailable'))
      .mockResolvedValueOnce(false);
    let hook: Hook | undefined;
    await mount(
      <Harness
        options={{onError: jest.fn()}}
        onHook={(value) => (hook = value)}
      />,
    );

    await React.act(async () => {
      await expect(hook!.reconnect()).resolves.toBe(false);
    });

    expect(hook!.connected).toBe(false);
    expect(purchaseListenerRemovals[1]).toHaveBeenCalledTimes(1);
  });

  describe('purchaseFlow', () => {
    function fakeFlow() {
      const listeners = new Set<(outcome: unknown) => void>();
      return {
        processPurchase: jest.fn(),
        recoverPurchases: jest.fn(
          async (): Promise<IAP.PurchaseFlowOutcome<Purchase>[]> => [],
        ),
        subscribe: jest.fn((listener: (outcome: unknown) => void) => {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        }),
        dispose: jest.fn(),
        emit: (outcome: unknown) => listeners.forEach((l) => l(outcome)),
        subscribers: () => listeners.size,
      };
    }

    it('reports each outcome, then refreshes ownership', async () => {
      const flow = fakeFlow();
      const onPurchaseFlowOutcome = jest.fn();
      await mount(
        <Harness options={{purchaseFlow: flow, onPurchaseFlowOutcome}} />,
      );
      jest.mocked(ExpoIapModule.getAvailableItems).mockClear();
      jest.mocked(ExpoIapModule.getActiveSubscriptions).mockClear();

      const outcome = {
        purchase: purchase(),
        status: {status: 'entitled', alreadyGranted: false},
      };
      await React.act(async () => {
        flow.emit(outcome);
        await flush();
      });

      expect(onPurchaseFlowOutcome).toHaveBeenCalledWith(outcome);
      expect(ExpoIapModule.getAvailableItems).toHaveBeenCalledTimes(1);
      expect(ExpoIapModule.getActiveSubscriptions).toHaveBeenCalledTimes(1);
    });

    it('leaves the post-purchase refresh to the outcome', async () => {
      await mount(<Harness options={{purchaseFlow: fakeFlow()}} />);
      jest.mocked(ExpoIapModule.getAvailableItems).mockClear();

      await React.act(async () => {
        await purchaseHandler!(purchase());
      });

      expect(ExpoIapModule.getAvailableItems).not.toHaveBeenCalled();
    });

    it('recovers once connected, and again for the next account', async () => {
      const first = fakeFlow();
      const second = fakeFlow();
      const root = await mount(<Harness options={{purchaseFlow: first}} />);
      expect(first.recoverPurchases).toHaveBeenCalledTimes(1);
      expect(first.subscribers()).toBe(1);

      await React.act(async () => {
        root.render(<Harness options={{purchaseFlow: second}} />);
        await flush();
      });

      expect(first.subscribers()).toBe(0);
      expect(second.subscribers()).toBe(1);
      expect(second.recoverPurchases).toHaveBeenCalledTimes(1);
      expect(first.recoverPurchases).toHaveBeenCalledTimes(1);
    });

    it('reports a failed restore and recovery, and a throwing callback', async () => {
      jest.mocked(ExpoIapModule.restorePurchases!).mockResolvedValue(true);
      const flow = fakeFlow();
      flow.recoverPurchases.mockRejectedValue(new Error('store down'));
      const onError = jest.fn();
      const onPurchaseFlowOutcome = jest.fn(() => {
        throw new Error('callback failed');
      });
      let hook: Hook | undefined;
      await mount(
        <Harness
          options={{purchaseFlow: flow, onPurchaseFlowOutcome, onError}}
          onHook={(value) => (hook = value)}
        />,
      );
      expect(onError).toHaveBeenCalledWith(expect.any(Error));

      await React.act(async () => {
        flow.emit({
          purchase: purchase(),
          status: {status: 'entitled', alreadyGranted: false},
        });
        await flush();
      });
      expect(onPurchaseFlowOutcome).toHaveBeenCalled();

      onError.mockClear();
      await React.act(async () => {
        await expect(hook!.restorePurchases()).rejects.toThrow('store down');
      });
      expect(onError).toHaveBeenCalledWith(expect.any(Error));
    });

    it('fails the restore when a confirmation fails', async () => {
      const flow = fakeFlow();
      const failure = new Error('backend down');
      flow.recoverPurchases.mockResolvedValue([
        {
          purchase: purchase(),
          status: {status: 'entitled', alreadyGranted: true},
        },
        {purchase: purchase(), status: {status: 'failed', error: failure}},
      ]);
      const onError = jest.fn();
      let hook: Hook | undefined;
      await mount(
        <Harness
          options={{purchaseFlow: flow, onError}}
          onHook={(value) => (hook = value)}
        />,
      );
      onError.mockClear();
      jest.mocked(ExpoIapModule.getAvailableItems).mockClear();

      await React.act(async () => {
        await expect(hook!.restorePurchases()).rejects.toBe(failure);
      });

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(failure);
      expect(ExpoIapModule.getAvailableItems).not.toHaveBeenCalled();
    });

    it('restores through the flow alone, without the provider restore', async () => {
      jest.mocked(ExpoIapModule.restorePurchases!).mockResolvedValue(true);
      const flow = fakeFlow();
      let hook: Hook | undefined;
      await mount(
        <Harness
          options={{purchaseFlow: flow}}
          onHook={(value) => (hook = value)}
        />,
      );
      jest.mocked(ExpoIapModule.getAvailableItems).mockClear();

      await React.act(async () => {
        await hook!.restorePurchases();
      });

      expect(ExpoIapModule.restorePurchases).not.toHaveBeenCalled();
      expect(flow.recoverPurchases).toHaveBeenLastCalledWith({
        includeFinished: true,
      });
      expect(ExpoIapModule.getAvailableItems).toHaveBeenCalledTimes(1);
    });
  });
});
