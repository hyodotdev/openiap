import type { CatalogProduct } from "./model.ts";

/** The framework example apps' products (libraries/expo-iap/example/src/utils/constants.ts), priced in the Stripe sandbox. */
export const SAMPLE_CATALOG: CatalogProduct[] = [
  {
    id: "dev.hyo.martie.10bulbs",
    title: "10 Bulbs",
    description: "A pack of 10 bulbs. Buy it as often as you like.",
    type: "consumable",
    displayPrice: "$0.99",
    currency: "USD",
    priceMinor: 99,
  },
  {
    id: "dev.hyo.martie.30bulbs",
    title: "30 Bulbs",
    description: "A pack of 30 bulbs. Buy it as often as you like.",
    type: "consumable",
    displayPrice: "$2.99",
    currency: "USD",
    priceMinor: 299,
  },
  {
    id: "dev.hyo.martie.certified",
    title: "Certified",
    description: "Unlocks the certified badge for this app account, once.",
    type: "non-consumable",
    displayPrice: "$4.99",
    currency: "USD",
    priceMinor: 499,
  },
  {
    id: "dev.hyo.martie.premium",
    title: "Premium (monthly)",
    description: "Premium features, billed every month.",
    type: "subscription",
    displayPrice: "$4.99",
    currency: "USD",
    priceMinor: 499,
    subscriptionPeriod: "month",
    subscriptionTier: 1,
  },
  {
    id: "dev.hyo.martie.premium_year",
    title: "Premium (yearly)",
    description: "Premium features, billed every year.",
    type: "subscription",
    displayPrice: "$49.99",
    currency: "USD",
    priceMinor: 4999,
    subscriptionPeriod: "year",
    subscriptionTier: 2,
  },
];
