import { expect, it } from "vitest";

import { SAMPLE_CATALOG } from "../src/server/catalog.ts";
import type { PurchaseRecord } from "../src/server/ledger.ts";
import { toCheckoutProduct, toPurchase } from "../src/server/wire.ts";

const record: PurchaseRecord = {
  id: "attempt-1",
  accountId: "account-a",
  productId: "dev.hyo.martie.certified",
  productType: "non-consumable",
  store: "stripe",
  transactionDate: 1,
  isFinished: false,
  isAutoRenewing: false,
};

it.each([
  ["stripe", "stripe"],
  ["paddle", "paddle"],
  ["stub", "unknown"],
])("a %s purchase carries the %s store", (storeId, store) => {
  expect(toPurchase({ ...record, store: storeId })).toMatchObject({
    store,
    storeId,
  });
});

it("names each union member's generated type in __typename, as the Kotlin, Swift, and C# decoders read it", () => {
  expect(toPurchase(record).__typename).toBe("PurchaseWeb");
  expect(
    Object.fromEntries(
      SAMPLE_CATALOG.map((product) => [
        product.id,
        toCheckoutProduct(product).__typename,
      ]),
    ),
  ).toEqual({
    "dev.hyo.martie.10bulbs": "ProductWeb",
    "dev.hyo.martie.30bulbs": "ProductWeb",
    "dev.hyo.martie.certified": "ProductWeb",
    "dev.hyo.martie.premium": "ProductSubscriptionWeb",
    "dev.hyo.martie.premium_year": "ProductSubscriptionWeb",
  });
});

it("names a subscription purchase's plan, as its ActiveSubscription does", () => {
  const subscription = toPurchase({
    ...record,
    productId: "dev.hyo.martie.premium",
    productType: "subscription",
    isAutoRenewing: true,
  });
  expect(subscription.currentPlanId).toBe("dev.hyo.martie.premium");
  expect(toPurchase(record)).not.toHaveProperty("currentPlanId");
});

it("carries the checkout reference as the purchase token", () => {
  expect(toPurchase(record, "cs_test_1").purchaseToken).toBe("cs_test_1");
  expect(toPurchase(record)).not.toHaveProperty("purchaseToken");
});

it.each([
  ["HUF", 249_000, 2490],
  ["USD", 499, 4.99],
  ["JPY", 500, 500],
  ["kwd", 1500, 1.5],
])("prices %s in its ISO 4217 minor unit", (currency, priceMinor, price) => {
  const product = { ...SAMPLE_CATALOG[0], currency, priceMinor };
  expect(toCheckoutProduct(product).price).toBe(price);
});
