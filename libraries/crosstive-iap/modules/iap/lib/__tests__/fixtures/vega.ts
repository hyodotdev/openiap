// Stands in for Amazon's Vega OS library; tests set what each call answers.
import type {VegaPurchasingService} from '../../vega-adapter';

const receipt = {
  receiptId: 'receipt-1',
  sku: 'coins_100',
  productType: 1,
  purchaseDate: new Date('2026-05-11T00:00:00.000Z'),
};

const coins = {
  sku: 'coins_100',
  title: '100 Coins',
  description: 'Coin pack',
  productType: 1,
  price: {priceCurrencyCode: 'USD', priceStr: '$0.99', valueInMicros: 990_000},
};

const premium = {
  sku: 'premium_monthly',
  title: 'Premium Monthly',
  description: 'Monthly plan',
  productType: 3,
  subscriptionPeriod: 'P1M',
  price: {
    priceCurrencyCode: 'USD',
    priceStr: '$4.99',
    valueInMicros: 4_990_000,
  },
};

const user = {countryCode: 'US', marketplace: 'US', userId: 'amazon-user'};

// `jest.fn` of the typed service, so a mock takes the service's arguments.
const mocked = (service: VegaPurchasingService) => ({
  getUserData: jest.fn(service.getUserData),
  getProductData: jest.fn(service.getProductData),
  purchase: jest.fn(service.purchase),
  getPurchaseUpdates: jest.fn(service.getPurchaseUpdates),
  notifyFulfillment: jest.fn(service.notifyFulfillment),
});

export const PurchasingService = mocked({
  getUserData: async () => ({responseCode: 1, userData: user}),
  getProductData: async () => ({
    responseCode: 1,
    productData: {coins_100: coins, premium_monthly: premium},
  }),
  purchase: async () => ({responseCode: 0, receipt, userData: user}),
  getPurchaseUpdates: async () => ({
    responseCode: 1,
    receiptList: [receipt],
    userData: user,
  }),
  notifyFulfillment: async () => ({responseCode: 1}),
});
