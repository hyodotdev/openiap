import { describe, expect, it } from "vitest";

import {
  FulfillmentLog,
  STORE_ID,
  appOwnershipOf,
  isLiveLicense,
  licensePurchase,
  productOf,
  productStoreId,
  sessionPurchase,
  shopProduct,
  shopPurchase,
  shopSubscription,
  subscriptionOf,
  unfulfilledPurchase,
  type BridgeLicense,
  type BridgeProduct,
} from "../src/clients/web/store-view.ts";

const addOn = (fields: Partial<BridgeProduct>): BridgeProduct => ({
  id: "dev.hyo.martie.certified",
  storeId: "9TESTADDON01",
  title: "Certified",
  description: "A durable add-on",
  displayPrice: "Free",
  currency: "USD",
  type: "non-consumable",
  subscriptionPeriod: null,
  ...fields,
});

const license = (fields: Partial<BridgeLicense>): BridgeLicense => ({
  productId: "dev.hyo.martie.certified",
  storeId: "9TESTADDON01/0010",
  isActive: true,
  expiresAt: null,
  ...fields,
});

function memoryStorage(): Pick<Storage, "getItem" | "setItem"> {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
  };
}

describe("Microsoft Store values as Client Protocol types", () => {
  it("maps a durable and a consumable add-on to ProductWindows", () => {
    expect(productOf(addOn({}))).toEqual({
      id: "dev.hyo.martie.certified",
      title: "Certified",
      description: "A durable add-on",
      displayName: "Certified",
      displayPrice: "Free",
      currency: "USD",
      platform: "windows",
      type: "in-app",
      storeProductIdWindows: "9TESTADDON01",
      isConsumableWindows: false,
    });
    expect(
      productOf(addOn({ type: "consumable", consumableManagedBy: "store" })),
    ).toMatchObject({
      type: "in-app",
      isConsumableWindows: true,
    });
  });

  it("maps a subscription add-on to ProductSubscriptionWindows with its period", () => {
    const product = productOf(
      addOn({
        type: "subscription",
        subscriptionPeriod: { unit: "month", value: 3 },
      }),
    );
    expect(product).toMatchObject({
      platform: "windows",
      type: "subs",
      subscriptionPeriodWindows: { unit: "month", value: 3 },
    });
    expect(product).not.toHaveProperty("isConsumableWindows");
    expect(shopProduct(product)).toMatchObject({
      type: "subscription",
      subscriptionPeriod: "3 months",
    });
  });

  it("reads a license back as a finished purchase with no transaction id, under the add-on's Store ID without the SKU", () => {
    const product = productOf(addOn({}));
    const purchase = licensePurchase(product, license({}));
    expect(purchase).toEqual({
      id: "9TESTADDON01",
      productId: "dev.hyo.martie.certified",
      transactionId: null,
      transactionDate: 0,
      purchaseToken: null,
      store: "microsoft",
      storeId: "microsoft",
      quantity: 1,
      purchaseState: "purchased",
      isAutoRenewing: false,
      isFinishedWindows: true,
      expirationDateWindows: null,
    });
    expect(shopPurchase(product, purchase)).toMatchObject({
      store: STORE_ID,
      productType: "non-consumable",
      isFinished: true,
    });
  });

  it("leaves a purchase from the Store sheet unfinished, under the id it is given", () => {
    const product = productOf(addOn({ type: "consumable" }));
    const purchase = sessionPurchase(product, "tracking-1", 1_765_000_000_000);
    expect(purchase).toMatchObject({
      id: "tracking-1",
      transactionDate: 1_765_000_000_000,
      isFinishedWindows: false,
      storeId: "microsoft",
      quantity: 1,
    });
    expect(shopPurchase(product, purchase).productType).toBe("consumable");
  });

  it("reads an unfulfilled consumable as an unfinished purchase of its quantity", () => {
    const product = productOf(addOn({ type: "consumable" }));
    const purchase = unfulfilledPurchase(
      product,
      { productId: product.id, storeId: "9TESTADDON01", quantity: 3 },
      "tracking-2",
    );
    expect(shopPurchase(product, purchase)).toMatchObject({
      id: "tracking-2",
      quantity: 3,
      isFinished: false,
      productType: "consumable",
    });
  });

  it("drops a license's SKU suffix the way the crate does", () => {
    expect(productStoreId("9TESTADDON01/0010")).toBe("9TESTADDON01");
    expect(productStoreId(" 9TESTADDON01 ")).toBe("9TESTADDON01");
    expect(productStoreId("9TESTADDON01")).toBe("9TESTADDON01");
  });

  it("counts a license only while it is active and not past its expiry", () => {
    const now = 1_766_000_000_000;
    expect(isLiveLicense(license({}), now)).toBe(true);
    expect(isLiveLicense(license({ expiresAt: now + 1 }), now)).toBe(true);
    expect(isLiveLicense(license({ expiresAt: now - 1 }), now)).toBe(false);
    expect(isLiveLicense(license({ isActive: false }), now)).toBe(false);
  });

  it("carries a subscription license's expiry and plan", () => {
    const subscription = subscriptionOf(
      license({
        productId: "dev.hyo.martie.premium",
        storeId: "9TESTADDON02/0010",
        expiresAt: 1_767_000_000_000,
      }),
    );
    expect(subscription).toEqual({
      productId: "dev.hyo.martie.premium",
      isActive: true,
      currentPlanId: "dev.hyo.martie.premium",
      transactionId: "9TESTADDON02",
      transactionDate: 0,
      expirationDateWindows: 1_767_000_000_000,
    });
    expect(shopSubscription(subscription)).toEqual({
      productId: "dev.hyo.martie.premium",
      active: true,
      expiresAt: 1_767_000_000_000,
      transactionId: "9TESTADDON02",
      environment: "production",
    });
    expect(shopSubscription(subscriptionOf(license({})))).not.toHaveProperty(
      "expiresAt",
    );
  });

  it("reports the app license as an AppOwnershipStatus, a trial as licensed", () => {
    expect(appOwnershipOf("Licensed")).toEqual({
      status: "licensed",
      storeId: "microsoft",
      reason: null,
    });
    expect(appOwnershipOf("Trial")).toMatchObject({
      status: "licensed",
      reason: "trial license",
    });
    expect(appOwnershipOf("Unlicensed").status).toBe("unlicensed");
    expect(appOwnershipOf("Unknown").status).toBe("unknown");
    expect(appOwnershipOf("Something new").status).toBe("unknown");
  });
});

describe("FulfillmentLog", () => {
  const ids = (): (() => string) => {
    let next = 0;
    return () => `id-${++next}`;
  };

  it("reuses one tracking id for every retry until the Store confirms, across restarts", () => {
    const storage = memoryStorage();
    const newId = ids();
    const log = new FulfillmentLog(storage, newId);
    const trackingId = log.forNewPurchase("9STORE");
    log.send("9STORE", trackingId, 5);
    // A restarted app finds the same id for the unfulfilled consumable.
    const restarted = new FulfillmentLog(storage, newId);
    expect(restarted.forUnfulfilled("9STORE")).toBe(trackingId);
    restarted.send("9STORE", trackingId, 5);
    expect(restarted.forUnfulfilled("9STORE")).toBe(trackingId);
    restarted.done("9STORE");
    expect(restarted.forUnfulfilled("9STORE")).toBe("id-2");
  });

  it("gives a new purchase a fresh id once the previous one was sent", () => {
    const log = new FulfillmentLog(memoryStorage(), ids());
    const first = log.forNewPurchase("9STORE");
    expect(log.forNewPurchase("9STORE")).toBe(first);
    log.send("9STORE", first, 1);
    expect(log.forNewPurchase("9STORE")).not.toBe(first);
  });

  it("remembers a sent report and its quantity until the Store confirms", () => {
    const storage = memoryStorage();
    const log = new FulfillmentLog(storage, ids());
    const trackingId = log.forNewPurchase("9STORE");
    expect(log.unanswered("9STORE", trackingId)).toBeNull();
    log.send("9STORE", trackingId, 5);
    expect(log.unanswered("9STORE", trackingId)).toMatchObject({ quantity: 5 });
    expect(log.unanswered("9STORE", "other")).toBeNull();
    log.done("9STORE");
    expect(log.unanswered("9STORE", trackingId)).toBeNull();

    // An earlier build stored no quantity.
    storage.setItem(
      "openiap.storeFulfillment",
      JSON.stringify({ "9STORE": { trackingId: "old", sent: true } }),
    );
    expect(log.forUnfulfilled("9STORE")).toBe("old");
    expect(log.unanswered("9STORE", "old")?.quantity).toBeUndefined();
  });

  it("starts over from a corrupt entry", () => {
    const storage = memoryStorage();
    storage.setItem("openiap.storeFulfillment", "not json");
    expect(new FulfillmentLog(storage, ids()).forUnfulfilled("9STORE")).toBe(
      "id-1",
    );
  });
});
