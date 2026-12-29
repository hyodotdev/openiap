import {deliverPurchase} from '../utils/purchaseDelivery';
import {ReadOrder} from '../utils/readOrder';

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const read = (list: ReadOrder) =>
  list.read(
    async () => undefined,
    () => {},
  );

const failedRead = (list: ReadOrder) =>
  list
    .read(
      () => Promise.reject(new Error('store')),
      () => {},
    )
    .catch(() => {});

describe('deliverPurchase', () => {
  const setup = (deliver: () => unknown) => {
    const order: string[] = [];
    const onDeliverFailed = jest.fn();
    const done = deliverPurchase({
      deliver: () => {
        order.push('deliver');
        return deliver();
      },
      onDeliverFailed,
      lists: [new ReadOrder()],
      refresh: async () => {
        order.push('refresh');
      },
    });
    return {done, onDeliverFailed, order};
  };

  it('tells the app first, then refreshes once', async () => {
    const {done, order} = setup(() => undefined);
    await done;
    expect(order).toEqual(['deliver', 'refresh']);
  });

  it('refreshes again only after an async callback settles', async () => {
    let finish: () => void = () => {};
    const {done, order} = setup(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    await flush();
    expect(order).toEqual(['deliver', 'refresh']);

    finish();
    await done;
    expect(order).toEqual(['deliver', 'refresh', 'refresh']);
  });

  it('reports a callback that throws and still refreshes', async () => {
    const error = new Error('app');
    const {done, onDeliverFailed, order} = setup(() => {
      throw error;
    });
    await done;
    expect(onDeliverFailed).toHaveBeenCalledWith(error);
    expect(order).toEqual(['deliver', 'refresh']);
  });

  it('reports a callback that rejects and still refreshes', async () => {
    const error = new Error('app');
    const {done, onDeliverFailed, order} = setup(() => Promise.reject(error));
    await done;
    expect(onDeliverFailed).toHaveBeenCalledTimes(1);
    expect(onDeliverFailed).toHaveBeenCalledWith(error);
    expect(order).toEqual(['deliver', 'refresh', 'refresh']);
  });

  /** Refreshes two lists as the hooks do; `reads` names what each pass read. */
  const setupLists = async (
    deliver: (owned: ReadOrder, active: ReadOrder) => unknown,
    whileLoading: (list: string, active: ReadOrder) => void = () => {},
  ) => {
    const [owned, active] = [new ReadOrder(), new ReadOrder()];
    const passes: string[][] = [];
    await deliverPurchase({
      deliver: () => deliver(owned, active),
      onDeliverFailed: jest.fn(),
      lists: [owned, active],
      refresh: async (isUnread) => {
        const pass: string[] = [];
        passes.push(pass);
        for (const [name, list] of Object.entries({owned, active})) {
          if (isUnread && !isUnread(list)) continue;
          pass.push(name);
          void list.refresh(() => read(list));
          whileLoading(name, active);
          await flush();
        }
      },
    });
    return passes;
  };

  it('leaves a list the app reads at once out of the second refresh', async () => {
    expect(
      await setupLists(async (owned) => {
        await read(owned);
      }),
    ).toEqual([['owned', 'active'], ['active']]);
  });

  it('leaves a list the app reads later out of the second refresh', async () => {
    expect(
      await setupLists(async (owned) => {
        await flush();
        await flush();
        await flush();
        await read(owned);
      }),
    ).toEqual([['owned', 'active'], ['active']]);
  });

  it('leaves out a list the app reads while an earlier one loads', async () => {
    expect(
      await setupLists(
        async () => undefined,
        (name, active) => {
          if (name === 'owned') void read(active);
        },
      ),
    ).toEqual([['owned', 'active'], ['owned']]);
  });

  it('does not refresh again when the app read every list', async () => {
    expect(
      await setupLists(async (owned, active) => {
        await Promise.all([read(owned), read(active)]);
      }),
    ).toEqual([['owned', 'active']]);
  });

  it('refreshes a list whose read by the app failed', async () => {
    expect(
      await setupLists(async (owned, active) => {
        await Promise.all([failedRead(owned), read(active)]);
      }),
    ).toEqual([['owned', 'active'], ['owned']]);
  });

  it('keeps a list the app read before another read failed', async () => {
    expect(
      await setupLists(async (owned, active) => {
        await Promise.all([read(owned), failedRead(owned), read(active)]);
      }),
    ).toEqual([['owned', 'active']]);
  });

  it('ignores a read from before the purchase that fails later', async () => {
    const list = new ReadOrder();
    let fail: (error: Error) => void = () => {};
    const early = list.read(
      () => new Promise<void>((_, reject) => (fail = reject)),
      () => {},
    );
    list.invalidate();
    await read(list);
    fail(new Error('store'));
    await expect(early).rejects.toThrow('store');
    expect(list.isReadByApp).toBe(true);
  });
});
