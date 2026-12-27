import {deliverPurchase} from '../utils/purchaseDelivery';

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
});
