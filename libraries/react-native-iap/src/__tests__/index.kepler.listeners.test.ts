import * as IAP from '../index.kepler';
import {createVegaIapModule, type VegaPurchasingService} from '../vega-adapter';
import {getVegaIapModule} from '../vega';

jest.mock('../hooks/useIAP', () => ({useIAP: jest.fn()}));
jest.mock('../vega', () => ({getVegaIapModule: jest.fn()}));

describe('Amazon Vega listeners across a reconnect', () => {
  const purchase = jest.fn();

  beforeEach(() => {
    purchase.mockReset();
    purchase.mockImplementation(async ({sku}: {sku: string}) => ({
      responseCode: 0,
      receipt: {receiptId: `receipt-${sku}`, sku, productType: 1},
    }));
    (getVegaIapModule as jest.Mock).mockReturnValue(
      createVegaIapModule({
        purchase,
        getPurchaseUpdates: async () => ({responseCode: 1, receiptList: []}),
      } as unknown as VegaPurchasingService),
    );
  });

  const buy = (sku: string) =>
    IAP.requestPurchase({request: {google: {skus: [sku]}}, type: 'in-app'});

  it('keeps registered listeners, once each', async () => {
    const updated = jest.fn();
    const failed = jest.fn();
    const subscriptions = [
      IAP.purchaseUpdatedListener(updated),
      IAP.purchaseErrorListener(failed),
    ];

    await IAP.endConnection();
    await buy('while-disconnected');
    expect(updated).not.toHaveBeenCalled();

    await IAP.initConnection();
    await IAP.initConnection();
    await buy('coins');
    purchase.mockRejectedValueOnce(new Error('store failed'));
    await expect(buy('coins')).rejects.toThrow('store failed');
    expect(updated).toHaveBeenCalledTimes(1);
    expect(failed).toHaveBeenCalledTimes(1);

    subscriptions.forEach((subscription) => subscription.remove());
    await buy('coins');
    expect(updated).toHaveBeenCalledTimes(1);
  });

  it('removes a listener added while the connection was ending', async () => {
    const updated = jest.fn();
    const ending = IAP.endConnection();
    const subscription = IAP.purchaseUpdatedListener(updated);
    await ending;
    await IAP.initConnection();

    await buy('coins');
    expect(updated).toHaveBeenCalledTimes(1);

    subscription.remove();
    await buy('gems');
    expect(updated).toHaveBeenCalledTimes(1);
  });

  it('stays disconnected when the connection ends while it starts', async () => {
    const updated = jest.fn();
    IAP.purchaseUpdatedListener(updated);

    const starting = IAP.initConnection();
    await IAP.endConnection();
    await starting;
    await buy('coins');
    expect(updated).not.toHaveBeenCalled();

    await IAP.initConnection();
    await buy('gems');
    expect(updated).toHaveBeenCalledTimes(1);
  });

  it('forgets a listener removed while disconnected', async () => {
    const updated = jest.fn();
    const subscription = IAP.purchaseUpdatedListener(updated);

    await IAP.endConnection();
    subscription.remove();
    await IAP.initConnection();
    await buy('coins');

    expect(updated).not.toHaveBeenCalled();
  });
});
