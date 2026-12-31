import { describe, expect, it, vi } from "vitest";
import {
  AppStoreProductType,
  narrowAppleEnvironment,
  AppStoreTransactionReason,
  applyExpectedProductId,
  mapAppStorePurchaseState,
  mapGooglePlayPurchaseState,
  mapToGooglePlayReceiptResponse,
  mapToPurchaseType,
  currentGoogleProductId,
  selectGoogleSubscriptionLineItem,
  PurchaseType,
  isValidState,
} from "./shared";
import { HarmonizedPurchaseState } from "./purchaseState";

describe("mapGooglePlayPurchaseState", () => {
  it("treats acknowledged in-app purchases as entitled when not marked consumable", () => {
    const state = mapGooglePlayPurchaseState({
      type: "InApp",
      purchaseState: "PURCHASED",
      acknowledgementState: "ACKNOWLEDGED",
      consumptionState: "NOT_CONSUMED",
    });

    expect(state).toBe(HarmonizedPurchaseState.ENTITLED);
  });

  it("returns pending acknowledgment when an in-app purchase lacks acknowledgment", () => {
    const state = mapGooglePlayPurchaseState({
      type: "InApp",
      purchaseState: "PURCHASED",
      acknowledgementState: "NOT_ACKNOWLEDGED",
      consumptionState: "NOT_CONSUMED",
    });

    expect(state).toBe(HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT);
  });

  it("maps unconsumed catalog-known consumables to ready-to-consume", () => {
    const state = mapGooglePlayPurchaseState(
      {
        type: "InApp",
        purchaseState: "PURCHASED",
        acknowledgementState: "NOT_ACKNOWLEDGED",
        consumptionState: "NOT_CONSUMED",
      },
      "Consumable",
    );

    expect(state).toBe(HarmonizedPurchaseState.READY_TO_CONSUME);
  });

  it("maps acknowledged-but-unconsumed catalog-known consumables to ready-to-consume", () => {
    const state = mapGooglePlayPurchaseState(
      {
        type: "InApp",
        purchaseState: "PURCHASED",
        acknowledgementState: "ACKNOWLEDGED",
        consumptionState: "NOT_CONSUMED",
      },
      "Consumable",
    );

    expect(state).toBe(HarmonizedPurchaseState.READY_TO_CONSUME);
  });

  it("still reports consumed for catalog-known consumables Google marks consumed", () => {
    const state = mapGooglePlayPurchaseState(
      {
        type: "InApp",
        purchaseState: "PURCHASED",
        acknowledgementState: "ACKNOWLEDGED",
        consumptionState: "CONSUMED",
      },
      "Consumable",
    );

    expect(state).toBe(HarmonizedPurchaseState.CONSUMED);
  });

  it("keeps pending acknowledgment for catalog-known non-consumables", () => {
    const state = mapGooglePlayPurchaseState(
      {
        type: "InApp",
        purchaseState: "PURCHASED",
        acknowledgementState: "NOT_ACKNOWLEDGED",
        consumptionState: "NOT_CONSUMED",
      },
      "NonConsumable",
    );

    expect(state).toBe(HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT);
  });

  it("keeps pending acknowledgment when the product is not in the catalog", () => {
    const state = mapGooglePlayPurchaseState(
      {
        type: "InApp",
        purchaseState: "PURCHASED",
        acknowledgementState: "NOT_ACKNOWLEDGED",
        consumptionState: "NOT_CONSUMED",
      },
      null,
    );

    expect(state).toBe(HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT);
  });

  it("ignores the catalog type for subscription receipts", () => {
    const state = mapGooglePlayPurchaseState(
      {
        type: "Subscription",
        subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
        acknowledgementState: "ACKNOWLEDGED",
        expiryTime: Date.now() + 1000,
      },
      "Consumable",
    );

    expect(state).toBe(HarmonizedPurchaseState.ENTITLED);
  });

  it("marks subscriptions as expired when past expiry date", () => {
    const state = mapGooglePlayPurchaseState({
      type: "Subscription",
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      acknowledgementState: "ACKNOWLEDGED",
      expiryTime: Date.now() - 1000,
    });

    expect(state).toBe(HarmonizedPurchaseState.EXPIRED);
  });

  it.each([
    "SUBSCRIPTION_STATE_ACTIVE",
    "SUBSCRIPTION_STATE_CANCELED",
    "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
  ])("never entitles a %s subscription without an expiry", (state) => {
    for (const acknowledgementState of ["ACKNOWLEDGED", "PENDING"]) {
      expect(
        mapGooglePlayPurchaseState({
          type: "Subscription",
          subscriptionState: state,
          acknowledgementState,
        }),
      ).toBe(HarmonizedPurchaseState.UNKNOWN);
    }
  });

  it("keeps canceled-but-not-expired subscriptions entitled", () => {
    const state = mapGooglePlayPurchaseState({
      type: "Subscription",
      subscriptionState: "SUBSCRIPTION_STATE_CANCELED",
      acknowledgementState: "ACKNOWLEDGED",
      expiryTime: Date.now() + 1000,
    });

    expect(state).toBe(HarmonizedPurchaseState.ENTITLED);
  });

  it.each([
    undefined,
    "SUBSCRIPTION_STATE_UNSPECIFIED",
    "SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED",
    "SUBSCRIPTION_STATE_FUTURE",
  ])("does not entitle an acknowledged subscription in state %s", (state) => {
    expect(
      mapGooglePlayPurchaseState({
        type: "Subscription",
        subscriptionState: state,
        acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
        expiryTime: Date.now() + 60_000,
      }),
    ).toBe(HarmonizedPurchaseState.UNKNOWN);
  });

  it("marks in-app purchases as consumed when Google Play reports it", () => {
    const state = mapGooglePlayPurchaseState({
      type: "InApp",
      purchaseState: "PURCHASED",
      acknowledgementState: "ACKNOWLEDGED",
      consumptionState: "CONSUMED",
    });

    expect(state).toBe(HarmonizedPurchaseState.CONSUMED);
  });

  it("treats productPurchaseV2 yet-to-be-consumed purchases as entitled", () => {
    const state = mapGooglePlayPurchaseState({
      type: "InApp",
      purchaseState: "PURCHASED",
      acknowledgementState: "ACKNOWLEDGED",
      consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED",
    });

    expect(state).toBe(HarmonizedPurchaseState.ENTITLED);
  });

  it("marks productPurchaseV2 consumptions as consumed", () => {
    const state = mapGooglePlayPurchaseState({
      type: "InApp",
      purchaseState: "PURCHASED",
      acknowledgementState: "ACKNOWLEDGED",
      consumptionState: "CONSUMPTION_STATE_CONSUMED",
    });

    expect(state).toBe(HarmonizedPurchaseState.CONSUMED);
  });

  it("treats Google Play CANCELLED spelling as canceled state", () => {
    const state = mapGooglePlayPurchaseState({
      type: "InApp",
      purchaseState: "CANCELLED",
      acknowledgementState: "NOT_ACKNOWLEDGED",
    });

    expect(state).toBe(HarmonizedPurchaseState.CANCELED);
  });
});

describe("mapToGooglePlayReceiptResponse", () => {
  const subscription = (subscriptionState: string) => ({
    transactionId: "token",
    packageName: "dev.example",
    productId: "monthly",
    purchaseToken: "token",
    purchaseDate: 1,
    quantity: 1,
    type: "Subscription" as const,
    subscriptionState,
    acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
    // Play keeps the lapsed period's end while it holds the subscription.
    expiryTime: Date.now() - 60_000,
  });

  it("keeps a subscription Play can revive retryable after its expiry", () => {
    for (const state of [
      "SUBSCRIPTION_STATE_ON_HOLD",
      "SUBSCRIPTION_STATE_PAUSED",
      "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
      "SUBSCRIPTION_STATE_ACTIVE",
      "SUBSCRIPTION_STATE_PENDING",
    ]) {
      expect(
        mapToGooglePlayReceiptResponse(subscription(state)),
        state,
      ).toMatchObject({
        isValid: false,
        state: HarmonizedPurchaseState.EXPIRED,
        stableRejection: false,
      });
    }
  });

  it("leaves a lapsed subscription settled, and a product mismatch always", () => {
    for (const state of [
      "SUBSCRIPTION_STATE_EXPIRED",
      "SUBSCRIPTION_STATE_CANCELED",
    ]) {
      expect(
        mapToGooglePlayReceiptResponse(subscription(state)),
      ).not.toHaveProperty("stableRejection");
    }
    const onHold = mapToGooglePlayReceiptResponse(
      subscription("SUBSCRIPTION_STATE_ON_HOLD"),
    );
    expect(applyExpectedProductId(onHold, "yearly")).toEqual({
      isValid: false,
      state: HarmonizedPurchaseState.INAUTHENTIC,
      productId: "monthly",
    });
  });
});

describe("currentGoogleProductId", () => {
  const past = "2020-01-01T00:00:00Z";
  const future = "2099-01-01T00:00:00Z";
  const basic = { productId: "basic", expiryTime: past };
  const addon = { productId: "addon", expiryTime: future };
  const premium = {
    productId: "premium",
    expiryTime: future,
    itemReplacement: { productId: "basic", replacementMode: "DEFERRED" },
  };

  it("follows an ended plan to the one plan that replaced it", () => {
    expect(currentGoogleProductId([basic, addon, premium], "basic")).toBe(
      "premium",
    );
  });

  it.each([
    ["the plan is still running", [{ ...basic, expiryTime: future }, premium]],
    ["the plan is not listed", [premium]],
    ["only an unrelated add-on is active", [basic, addon]],
    [
      "the replacement has ended too",
      [basic, { ...premium, expiryTime: past }],
    ],
    ["it has not started", [basic, { ...premium, expiryTime: undefined }]],
    ["two plans name it", [basic, premium, { ...premium, productId: "pro" }]],
  ])("keeps the stored product when %s", (_name, lineItems) => {
    expect(currentGoogleProductId(lineItems, "basic")).toBe("basic");
  });
});

describe("selectGoogleSubscriptionLineItem", () => {
  const basic = { productId: "basic", expiryTime: "2099-01-01T00:00:00Z" };
  const addon = { productId: "addon", expiryTime: "2099-02-01T00:00:00Z" };
  // What Play returns for the new plan until a deferred change starts.
  const scheduled = { productId: "premium" };

  it("picks the expected plan, else the one that ends last", () => {
    expect(selectGoogleSubscriptionLineItem([basic, addon], "basic")).toBe(
      basic,
    );
    expect(selectGoogleSubscriptionLineItem([basic, addon])).toBe(addon);
    expect(selectGoogleSubscriptionLineItem([basic, addon], "other")).toBe(
      addon,
    );
  });

  it.each([[[basic, scheduled]], [[scheduled, basic]]])(
    "keeps the current plan while a deferred change is scheduled",
    (lineItems) => {
      for (const expected of ["premium", "basic", undefined]) {
        expect(selectGoogleSubscriptionLineItem(lineItems, expected)).toBe(
          basic,
        );
      }
    },
  );

  it("reads a stored response the same way at any time", () => {
    const ended = { productId: "basic", expiryTime: "2020-01-01T00:00:00Z" };
    const premium = {
      productId: "premium",
      expiryTime: "2099-01-01T00:00:00Z",
      itemReplacement: { productId: "basic", replacementMode: "DEFERRED" },
    };
    const read = () =>
      selectGoogleSubscriptionLineItem([ended, premium], "basic");
    vi.useFakeTimers();
    try {
      for (const at of ["2000-01-01", "2098-01-01", "2100-01-01"]) {
        vi.setSystemTime(new Date(at));
        expect(read()).toBe(ended);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back to the lines it has when none carries a usable expiry", () => {
    const first = { productId: "first", expiryTime: "invalid" };
    expect(selectGoogleSubscriptionLineItem([first, scheduled])).toBe(first);
    expect(
      selectGoogleSubscriptionLineItem([first, scheduled], "premium"),
    ).toBe(scheduled);
    expect(selectGoogleSubscriptionLineItem([])).toBeUndefined();
  });
});

describe("mapToPurchaseType", () => {
  it("infers consumable type from consumable states", () => {
    expect(
      mapToPurchaseType("InApp", HarmonizedPurchaseState.READY_TO_CONSUME),
    ).toBe(PurchaseType.CONSUMABLE);
  });

  it("defaults Google Play in-app products to non-consumable without hints", () => {
    expect(mapToPurchaseType("InApp", HarmonizedPurchaseState.ENTITLED)).toBe(
      PurchaseType.NON_CONSUMABLE,
    );
  });

  it("maps subscriptions to subscription purchase type", () => {
    expect(
      mapToPurchaseType("Subscription", HarmonizedPurchaseState.ENTITLED),
    ).toBe(PurchaseType.SUB);
  });
});

describe("mapAppStorePurchaseState", () => {
  it("returns expired when the purchase is past its expiration date", () => {
    const now = Date.now();
    const state = mapAppStorePurchaseState(
      undefined,
      now - 2000,
      undefined,
      undefined,
    );

    expect(state).toBe(HarmonizedPurchaseState.EXPIRED);
  });

  // Golden table: a mapping change ships to published apps without an SDK
  // release, so it must show up here as an explicit diff.
  const APP_STORE_GOLDEN: Array<{
    label: string;
    reason?: string;
    expiresDate?: number;
    type?: AppStoreProductType;
    revocationDate?: number;
    expected: HarmonizedPurchaseState;
  }> = [
    {
      label: "revoked transaction outranks everything else",
      reason: AppStoreTransactionReason.PURCHASE,
      revocationDate: 1_700_000_000_000,
      type: AppStoreProductType.NON_CONSUMABLE,
      expected: HarmonizedPurchaseState.CANCELED,
    },
    {
      label: "lapsed subscription",
      reason: AppStoreTransactionReason.RENEWAL,
      expiresDate: 1_700_000_000_000,
      type: AppStoreProductType.AUTO_RENEWABLE_SUBSCRIPTION,
      expected: HarmonizedPurchaseState.EXPIRED,
    },
    {
      label: "first purchase of a consumable",
      reason: AppStoreTransactionReason.PURCHASE,
      type: AppStoreProductType.CONSUMABLE,
      expected: HarmonizedPurchaseState.READY_TO_CONSUME,
    },
    {
      label: "first purchase of a non-consumable",
      reason: AppStoreTransactionReason.PURCHASE,
      type: AppStoreProductType.NON_CONSUMABLE,
      expected: HarmonizedPurchaseState.ENTITLED,
    },
    {
      label: "subscription renewal",
      reason: AppStoreTransactionReason.RENEWAL,
      type: AppStoreProductType.AUTO_RENEWABLE_SUBSCRIPTION,
      expected: HarmonizedPurchaseState.ENTITLED,
    },
    {
      label: "renewal of a consumable is still a renewal",
      reason: AppStoreTransactionReason.RENEWAL,
      type: AppStoreProductType.CONSUMABLE,
      expected: HarmonizedPurchaseState.ENTITLED,
    },
    {
      label: "consumable without a transaction reason",
      type: AppStoreProductType.CONSUMABLE,
      expected: HarmonizedPurchaseState.READY_TO_CONSUME,
    },
    {
      label: "non-renewing subscription without a transaction reason",
      type: AppStoreProductType.NON_RENEWING_SUBSCRIPTION,
      expected: HarmonizedPurchaseState.ENTITLED,
    },
    {
      label: "unexpired transaction with nothing else known",
      expiresDate: Date.now() + 86_400_000,
      expected: HarmonizedPurchaseState.ENTITLED,
    },
    {
      label: "unrecognized transaction reason fails closed",
      reason: "SOME_NEW_REASON",
      type: AppStoreProductType.NON_CONSUMABLE,
      expected: HarmonizedPurchaseState.UNKNOWN,
    },
    {
      label: "lowercase purchase reason fails closed",
      reason: "purchase",
      type: AppStoreProductType.NON_CONSUMABLE,
      expected: HarmonizedPurchaseState.UNKNOWN,
    },
    {
      label: "empty reason behaves as absent",
      reason: "",
      type: AppStoreProductType.CONSUMABLE,
      expected: HarmonizedPurchaseState.READY_TO_CONSUME,
    },
    {
      label: "whitespace-only reason behaves as absent",
      reason: "   ",
      type: AppStoreProductType.CONSUMABLE,
      expected: HarmonizedPurchaseState.READY_TO_CONSUME,
    },
    {
      label: "revocation outranks an unrecognized reason",
      reason: "SOME_NEW_REASON",
      revocationDate: 1_700_000_000_000,
      type: AppStoreProductType.NON_CONSUMABLE,
      expected: HarmonizedPurchaseState.CANCELED,
    },
    {
      label: "expiry outranks an unrecognized reason",
      reason: "SOME_NEW_REASON",
      expiresDate: 1_700_000_000_000,
      type: AppStoreProductType.AUTO_RENEWABLE_SUBSCRIPTION,
      expected: HarmonizedPurchaseState.EXPIRED,
    },
  ];

  it.each(APP_STORE_GOLDEN)("maps $label", (row) => {
    expect(
      mapAppStorePurchaseState(
        row.reason,
        row.expiresDate,
        row.type,
        row.revocationDate,
      ),
    ).toBe(row.expected);
  });

  it("logs the unrecognized reason value for production observability", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      mapAppStorePurchaseState(
        "SOME_NEW_REASON",
        undefined,
        AppStoreProductType.NON_CONSUMABLE,
        undefined,
      );
      expect(warn).toHaveBeenCalledWith(
        "[app-store] unrecognized transactionReason",
        { transactionReason: "SOME_NEW_REASON" },
      );
    } finally {
      warn.mockRestore();
    }
  });
});

describe("narrowAppleEnvironment", () => {
  it("keeps Production and narrows every non-production value to Sandbox", () => {
    expect(narrowAppleEnvironment("Production")).toBe("Production");
    // Apple's Environment enum also defines Xcode and LocalTesting; a receipt
    // row stores the pair, so neither may be reported as a real purchase.
    for (const value of [
      "Sandbox",
      "Xcode",
      "LocalTesting",
      "",
      undefined,
      null,
    ]) {
      expect(narrowAppleEnvironment(value)).toBe("Sandbox");
    }
  });
});

describe("isValidState", () => {
  it("returns true for ENTITLED state", () => {
    expect(isValidState(HarmonizedPurchaseState.ENTITLED)).toBe(true);
  });

  it("returns true for PENDING_ACKNOWLEDGMENT state", () => {
    expect(isValidState(HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT)).toBe(
      true,
    );
  });

  it("returns true for READY_TO_CONSUME state", () => {
    expect(isValidState(HarmonizedPurchaseState.READY_TO_CONSUME)).toBe(true);
  });

  it("returns false for PENDING state", () => {
    expect(isValidState(HarmonizedPurchaseState.PENDING)).toBe(false);
  });

  it("returns false for CANCELED state", () => {
    expect(isValidState(HarmonizedPurchaseState.CANCELED)).toBe(false);
  });

  it("returns false for EXPIRED state", () => {
    expect(isValidState(HarmonizedPurchaseState.EXPIRED)).toBe(false);
  });

  it("returns false for CONSUMED state", () => {
    expect(isValidState(HarmonizedPurchaseState.CONSUMED)).toBe(false);
  });

  it("returns false for UNKNOWN state", () => {
    expect(isValidState(HarmonizedPurchaseState.UNKNOWN)).toBe(false);
  });

  it("returns false for INAUTHENTIC state", () => {
    expect(isValidState(HarmonizedPurchaseState.INAUTHENTIC)).toBe(false);
  });

  // `isValid` gates entitlement in every SDK, and kit ships without an SDK
  // release. Keyed by the full enum so TypeScript rejects a new state until
  // someone classifies it, in either direction, and order does not matter.
  const ENTITLEMENT_GOLDEN: Record<HarmonizedPurchaseState, boolean> = {
    [HarmonizedPurchaseState.ENTITLED]: true,
    [HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT]: true,
    [HarmonizedPurchaseState.READY_TO_CONSUME]: true,
    [HarmonizedPurchaseState.PENDING]: false,
    [HarmonizedPurchaseState.CANCELED]: false,
    [HarmonizedPurchaseState.EXPIRED]: false,
    [HarmonizedPurchaseState.CONSUMED]: false,
    [HarmonizedPurchaseState.UNKNOWN]: false,
    [HarmonizedPurchaseState.INAUTHENTIC]: false,
  };

  it("classifies every declared state exactly as pinned", () => {
    const actual = Object.fromEntries(
      Object.values(HarmonizedPurchaseState).map((state) => [
        state,
        isValidState(state),
      ]),
    );

    expect(actual).toEqual(ENTITLEMENT_GOLDEN);
  });
});
