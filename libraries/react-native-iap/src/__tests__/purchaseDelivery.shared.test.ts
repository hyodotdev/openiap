import {deliverPurchase} from '../utils/purchaseDelivery';
import {ReadOrder} from '../utils/readOrder';

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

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

  it('refreshes again only the lists the app did not read itself', async () => {
    const [owned, active] = [new ReadOrder(), new ReadOrder()];
    const refreshed: (readonly ReadOrder[])[] = [];
    await deliverPurchase({
      deliver: async () => {
        await flush();
        owned.start();
        active.refresh(() => active.start());
      },
      onDeliverFailed: jest.fn(),
      lists: [owned, active],
      refresh: async (lists) => {
        refreshed.push(lists);
      },
    });
    expect(refreshed).toEqual([[owned, active], [active]]);
    expect(refreshed[1]?.[0]).toBe(active);
  });

  it('does not refresh again when the app read every list', async () => {
    const list = new ReadOrder();
    const refresh = jest.fn(async () => {});
    await deliverPurchase({
      deliver: async () => list.start(),
      onDeliverFailed: jest.fn(),
      lists: [list],
      refresh,
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
