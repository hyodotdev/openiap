import { google, type androidpublisher_v3, type Common } from "googleapis";
import { describe, expect, it, vi } from "vitest";
import {
  isProductNotFoundError,
  mapProductResponseToReceiptData,
  mapGoogleTokenNoLongerValidResponse,
  selectProductLineItem,
  verifyPurchaseWithGooglePlay,
  mapSubscriptionResponseToReceiptData,
  parseTimeToMillis,
  recordGooglePlayVerifiedSubscription,
  shouldPersistFailedGoogleReceipt,
} from "./android";
import { createPlayStoreError } from "./errors";
import { HarmonizedPurchaseState } from "./purchaseState";
import {
  applyExpectedProductId,
  extractOrderIdFromRemoteResponse,
  extractProductIdFromRemoteResponse,
  mapToGooglePlayReceiptResponse,
} from "./shared";

const packageName = "com.example.app";

describe("parseTimeToMillis", () => {
  it("accepts decimal epoch millis and RFC3339 timestamps", () => {
    expect(parseTimeToMillis("1700000000000")).toBe(1_700_000_000_000);
    expect(parseTimeToMillis(" 1700000000000 ")).toBe(1_700_000_000_000);
    expect(parseTimeToMillis("2025-10-13T20:13:42.748Z")).toBe(
      Date.parse("2025-10-13T20:13:42.748Z"),
    );
  });

  it("rejects malformed, numeric-like, and unsafe timestamps", () => {
    expect(parseTimeToMillis(undefined)).toBeUndefined();
    expect(parseTimeToMillis("")).toBeUndefined();
    expect(parseTimeToMillis("0x10")).toBeUndefined();
    expect(parseTimeToMillis("+1000")).toBeUndefined();
    expect(parseTimeToMillis("1e3")).toBeUndefined();
    expect(parseTimeToMillis("123.45")).toBeUndefined();
    expect(
      parseTimeToMillis(String(Number.MAX_SAFE_INTEGER + 1)),
    ).toBeUndefined();
    expect(parseTimeToMillis("not-a-date")).toBeUndefined();
  });
});

describe("revoked Google token response", () => {
  it("marks the ambiguous UNKNOWN state as an explicit stable rejection", () => {
    expect(mapGoogleTokenNoLongerValidResponse()).toEqual({
      isValid: false,
      state: HarmonizedPurchaseState.UNKNOWN,
      stableRejection: true,
    });
  });
});

describe("Google Play v2 mappings", () => {
  it("keeps the account id the app set at checkout, and nothing when it set none", () => {
    const product = (obfuscatedExternalAccountId?: string) =>
      mapProductResponseToReceiptData({
        packageName,
        purchaseToken: "account-product",
        productResponse: {
          purchaseStateContext: { purchaseState: "PURCHASED" },
          productLineItem: [{ productId: "premium" }],
          obfuscatedExternalAccountId,
        },
      }).obfuscatedAccountId;
    expect(product("account-1")).toBe("account-1");
    expect(product(undefined)).toBeUndefined();
    expect(product("")).toBeUndefined();

    const subscription = (obfuscatedExternalAccountId?: string) =>
      mapSubscriptionResponseToReceiptData({
        packageName,
        purchaseToken: "account-subscription",
        subscriptionResponse: {
          subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
          lineItems: [
            { productId: "premium", expiryTime: "2099-01-01T00:00:00Z" },
          ],
          externalAccountIdentifiers:
            obfuscatedExternalAccountId === undefined
              ? undefined
              : { obfuscatedExternalAccountId },
        },
      }).obfuscatedAccountId;
    expect(subscription("account-2")).toBe("account-2");
    expect(subscription(undefined)).toBeUndefined();
  });

  it.each([
    { testPurchase: undefined, environment: "Production" },
    { testPurchase: {}, environment: "Sandbox" },
  ])(
    "derives subscription environment from the verified marker %j",
    ({ testPurchase, environment }) => {
      const receipt = mapSubscriptionResponseToReceiptData({
        packageName,
        purchaseToken: "environment-subscription",
        subscriptionResponse: {
          testPurchase,
          subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
          acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
          lineItems: [
            { productId: "premium", expiryTime: "2099-01-01T00:00:00Z" },
          ],
        },
      });
      expect(mapToGooglePlayReceiptResponse(receipt)).toEqual({
        isValid: true,
        state: HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT,
        productId: "premium",
        environment,
      });
    },
  );

  it.each([
    { testPurchaseContext: undefined, environment: "Production" },
    { testPurchaseContext: {}, environment: "Sandbox" },
    { testPurchaseContext: { fopType: "TEST" }, environment: "Sandbox" },
    {
      testPurchaseContext: { fopType: "FOP_TYPE_UNSPECIFIED" },
      environment: "Sandbox",
    },
  ])(
    "derives product environment from verified context %j",
    ({ testPurchaseContext, environment }) => {
      const receipt = mapProductResponseToReceiptData({
        packageName,
        purchaseToken: "environment-product",
        productResponse: {
          testPurchaseContext,
          purchaseStateContext: { purchaseState: "PENDING" },
          productLineItem: [{ productId: "premium" }],
        },
      });
      expect(mapToGooglePlayReceiptResponse(receipt)).toEqual({
        isValid: false,
        state: HarmonizedPurchaseState.PENDING,
        productId: "premium",
        environment,
      });
    },
  );

  it("maps productsv2.getproductpurchasev2 PURCHASED + acknowledged + not consumed to ENTITLED", () => {
    const fixtures = [
      {
        kind: "androidpublisher#productPurchaseV2",
        purchaseStateContext: {
          purchaseState: "PURCHASED",
        },
        orderId: "GPA.3398-7378-8657-58818",
        regionCode: "US",
        productLineItem: [
          {
            productId: "untold_full",
            productOfferDetails: {
              purchaseOptionId: "legacy-base",
              quantity: 1,
              refundableQuantity: 1,
              consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED",
            },
          },
        ],
        purchaseCompletionTime: "2025-10-13T20:13:42.748Z",
        acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
      },
      {
        kind: "androidpublisher#productPurchaseV2",
        purchaseStateContext: {
          purchaseState: "PURCHASED",
        },
        regionCode: "BR",
        productLineItem: [
          {
            productId: "red_tide_full_premium",
            productOfferDetails: {
              quantity: 1,
              refundableQuantity: 1,
              consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED",
            },
          },
        ],
        purchaseCompletionTime: "2025-09-03T13:15:14.436Z",
        acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
      },
    ];

    fixtures.forEach((productPurchaseV2Response) => {
      const receipt = mapProductResponseToReceiptData({
        packageName,
        purchaseToken: "",
        productResponse: productPurchaseV2Response,
      });

      const response = mapToGooglePlayReceiptResponse(receipt);

      expect(response).toEqual({
        environment: "Production",
        isValid: true,
        state: HarmonizedPurchaseState.ENTITLED,
        productId: productPurchaseV2Response.productLineItem[0].productId,
      });
    });
  });

  it("maps subscriptionsv2.get active + acknowledged to ENTITLED", () => {
    const subscriptionResponse = {
      kind: "androidpublisher#subscriptionPurchaseV2",
      latestOrderId: "GPA.1234-5678-9012-34567",
      startTime: "2025-10-13T20:13:42.748Z",
      regionCode: "US",
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
      lineItems: [
        {
          productId: "untold_premium",
          expiryTime: new Date(Date.now() + 1000 * 60 * 60).toISOString(),
          latestSuccessfulOrderId: "GPA.1234-5678-9012-34567",
          productOfferDetails: {
            basePlanId: "legacy-base",
            offerId: "default",
          },
        },
      ],
    };

    const receipt = mapSubscriptionResponseToReceiptData({
      packageName,
      purchaseToken: "",
      subscriptionResponse,
    });

    const response = mapToGooglePlayReceiptResponse(receipt);

    expect(response).toEqual({
      environment: "Production",
      isValid: true,
      state: HarmonizedPurchaseState.ENTITLED,
      productId: "untold_premium",
    });
  });

  it("selects the longest-dated subscription line item and preserves renewal price", () => {
    const soon = "2026-01-01T00:00:00.000Z";
    const later = "2026-02-01T00:00:00.000Z";
    const subscriptionResponse = {
      kind: "androidpublisher#subscriptionPurchaseV2",
      latestOrderId: "GPA.1234-5678-9012-34567",
      startTime: "2025-10-13T20:13:42.748Z",
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
      lineItems: [
        {
          productId: "premium_monthly",
          expiryTime: soon,
          latestSuccessfulOrderId: "GPA.1111-1111-1111-11111",
          autoRenewingPlan: {
            autoRenewEnabled: true,
            recurringPrice: {
              currencyCode: "USD",
              units: "4",
              nanos: 990_000_000,
            },
          },
        },
        {
          productId: "premium_yearly",
          expiryTime: later,
          latestSuccessfulOrderId: "GPA.2222-2222-2222-22222",
          autoRenewingPlan: {
            autoRenewEnabled: true,
            recurringPrice: {
              currencyCode: "USD",
              units: "49",
              nanos: 990_000_000,
            },
          },
        },
      ],
    };

    const receipt = mapSubscriptionResponseToReceiptData({
      packageName,
      purchaseToken: "sub-token",
      subscriptionResponse,
    });

    expect(receipt.productId).toBe("premium_yearly");
    expect(receipt.orderId).toBe("GPA.2222-2222-2222-22222");
    expect(receipt.expiryTime).toBe(Date.parse(later));
    expect(receipt.renewsAt).toBe(Date.parse(later));
    expect(receipt.willRenew).toBe(true);
    expect(receipt.currency).toBe("USD");
    expect(receipt.priceAmountMicros).toBe(49_990_000);
  });

  it("does not infer renewal when an auto-renewing plan omits its flag", () => {
    const receipt = mapSubscriptionResponseToReceiptData({
      packageName,
      purchaseToken: "sub-token",
      subscriptionResponse: {
        subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
        lineItems: [
          {
            productId: "premium_monthly",
            expiryTime: "2026-02-01T00:00:00.000Z",
            autoRenewingPlan: {},
          },
        ],
      },
    });

    expect(receipt.willRenew).toBe(false);
    expect(receipt.renewsAt).toBeUndefined();
  });

  it("selects the expected subscription before expiry ranking", () => {
    const expectedExpiry = "2099-01-01T00:00:00.000Z";
    const laterOtherExpiry = "2099-02-01T00:00:00.000Z";
    const receipt = mapSubscriptionResponseToReceiptData({
      packageName,
      purchaseToken: "multi-sub-token",
      expectedProductId: "premium_monthly",
      subscriptionResponse: {
        subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
        acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
        lineItems: [
          {
            productId: "premium_monthly",
            expiryTime: expectedExpiry,
            latestSuccessfulOrderId: "GPA.monthly",
          },
          {
            productId: "premium_yearly",
            expiryTime: laterOtherExpiry,
            latestSuccessfulOrderId: "GPA.yearly",
          },
        ],
      },
    });

    expect(receipt.productId).toBe("premium_monthly");
    expect(receipt.orderId).toBe("GPA.monthly");
    expect(receipt.expiryTime).toBe(Date.parse(expectedExpiry));
    expect(mapToGooglePlayReceiptResponse(receipt).isValid).toBe(true);
  });

  it("maps productsv2.get purchased consumable that has been consumed to CONSUMED", () => {
    const productPurchaseV2Response = {
      kind: "androidpublisher#productPurchaseV2",
      purchaseStateContext: {
        purchaseState: "PURCHASED",
      },
      testPurchaseContext: {
        fopType: "TEST",
      },
      orderId: "GPA.3342-0309-2354-68832",
      regionCode: "KR",
      productLineItem: [
        {
          productId: "dev.hyo.martie.10bulbs",
          productOfferDetails: {
            purchaseOptionId: "legacy-base",
            quantity: 1,
            refundableQuantity: 1,
            consumptionState: "CONSUMPTION_STATE_CONSUMED",
          },
        },
      ],
      purchaseCompletionTime: "2025-11-29T20:55:50.841Z",
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
    };

    const receipt = mapProductResponseToReceiptData({
      packageName,
      purchaseToken: "",
      productResponse: productPurchaseV2Response,
    });

    const response = mapToGooglePlayReceiptResponse(receipt);

    expect(response).toEqual({
      environment: "Sandbox",
      isValid: false,
      state: HarmonizedPurchaseState.CONSUMED,
      productId: "dev.hyo.martie.10bulbs",
    });
  });

  it("maps subscriptionsv2.get expired to EXPIRED", () => {
    const subscriptionResponse = {
      kind: "androidpublisher#subscriptionPurchaseV2",
      startTime: "2025-12-06T09:50:22.086Z",
      regionCode: "KR",
      subscriptionState: "SUBSCRIPTION_STATE_EXPIRED",
      latestOrderId: "GPA.3380-7655-9819-83850",
      testPurchase: {},
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
      lineItems: [
        {
          productId: "dev.hyo.martie.premium",
          expiryTime: "2025-12-06T09:55:21.497Z",
          prepaidPlan: {},
          offerDetails: {
            basePlanId: "premium",
          },
          latestSuccessfulOrderId: "GPA.3380-7655-9819-83850",
        },
      ],
    };

    const receipt = mapSubscriptionResponseToReceiptData({
      packageName,
      purchaseToken: "",
      subscriptionResponse,
    });

    const response = mapToGooglePlayReceiptResponse(receipt);

    expect(receipt.willRenew).toBe(false);
    expect(receipt.renewsAt).toBeUndefined();

    expect(response).toEqual({
      environment: "Sandbox",
      isValid: false,
      state: HarmonizedPurchaseState.EXPIRED,
      productId: "dev.hyo.martie.premium",
    });
  });

  it("maps productsv2.get PURCHASED + not acknowledged to PENDING_ACKNOWLEDGMENT", () => {
    const productPurchaseV2Response = {
      kind: "androidpublisher#productPurchaseV2",
      purchaseStateContext: {
        purchaseState: "PURCHASED",
      },
      testPurchaseContext: {
        fopType: "TEST",
      },
      orderId: "GPA.3369-3299-1934-88739",
      regionCode: "KR",
      productLineItem: [
        {
          productId: "dev.hyo.martie.10bulbs",
          productOfferDetails: {
            purchaseOptionId: "legacy-base",
            quantity: 1,
            refundableQuantity: 1,
            consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED",
          },
        },
      ],
      purchaseCompletionTime: "2025-12-07T09:01:52.107Z",
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
    };

    const receipt = mapProductResponseToReceiptData({
      packageName,
      purchaseToken: "",
      productResponse: productPurchaseV2Response,
    });

    const response = mapToGooglePlayReceiptResponse(receipt);

    expect(response).toEqual({
      environment: "Sandbox",
      isValid: true,
      state: HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT,
      productId: "dev.hyo.martie.10bulbs",
    });
  });

  it("maps productsv2.get PENDING to PENDING", () => {
    const productPurchaseV2Response = {
      kind: "androidpublisher#productPurchaseV2",
      purchaseStateContext: { purchaseState: "PENDING" },
      productLineItem: [
        {
          productId: "test.product",
          productOfferDetails: {
            quantity: 1,
            refundableQuantity: 1,
            consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED",
          },
        },
      ],
      purchaseCompletionTime: "2025-10-13T20:13:42.748Z",
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_NOT_ACKNOWLEDGED",
    };

    const receipt = mapProductResponseToReceiptData({
      packageName,
      purchaseToken: "",
      productResponse: productPurchaseV2Response,
    });

    const response = mapToGooglePlayReceiptResponse(receipt);

    expect(response).toEqual({
      environment: "Production",
      isValid: false,
      state: HarmonizedPurchaseState.PENDING,
      productId: "test.product",
    });
  });

  it("maps productsv2.get CANCELLED to CANCELED", () => {
    const productPurchaseV2Response = {
      kind: "androidpublisher#productPurchaseV2",
      purchaseStateContext: {
        purchaseState: "CANCELLED",
      },
      orderId: "GPA.3326-6438-3750-50958",
      regionCode: "BR",
      productLineItem: [
        {
          productId: "untold_full",
          productOfferDetails: {
            purchaseOptionId: "legacy-base",
            quantity: 1,
            refundableQuantity: 0,
            consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED",
          },
        },
      ],
      purchaseCompletionTime: "2025-12-03T02:45:41.508Z",
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
    };

    const receipt = mapProductResponseToReceiptData({
      packageName,
      purchaseToken: "",
      productResponse: productPurchaseV2Response,
    });

    const response = mapToGooglePlayReceiptResponse(receipt);

    expect(response).toEqual({
      environment: "Production",
      isValid: false,
      state: HarmonizedPurchaseState.CANCELED,
      productId: "untold_full",
    });
  });

  it("maps productsv2.get unrecognized states to UNKNOWN", () => {
    const productPurchaseV2Response = {
      kind: "androidpublisher#productPurchaseV2",
      purchaseStateContext: { purchaseState: "SOMETHING_UNRECOGNIZED" },
      productLineItem: [
        {
          productId: "test.product",
          productOfferDetails: {
            quantity: 1,
            refundableQuantity: 1,
            consumptionState: "CONSUMPTION_STATE_UNSPECIFIED",
          },
        },
      ],
      purchaseCompletionTime: "2025-10-13T20:13:42.748Z",
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_UNSPECIFIED",
    };

    const receipt = mapProductResponseToReceiptData({
      packageName,
      purchaseToken: "",
      productResponse: productPurchaseV2Response,
    });

    const response = mapToGooglePlayReceiptResponse(receipt);

    expect(response).toEqual({
      environment: "Production",
      isValid: false,
      state: HarmonizedPurchaseState.UNKNOWN,
      productId: "test.product",
    });
  });
});

describe("recordGooglePlayVerifiedSubscription", () => {
  function makeRunMutationRecorder() {
    const runMutation = vi.fn();
    const calls = (): Record<string, unknown>[] =>
      runMutation.mock.calls.map((call) => call[1] as Record<string, unknown>);
    return { ctx: { runMutation }, calls };
  }

  it("uses the store-verified state for canonical subscription persistence", async () => {
    const { ctx, calls } = makeRunMutationRecorder();

    await recordGooglePlayVerifiedSubscription(ctx, {
      projectId: "projects_1" as never,
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      readAt: 1_700_000_000_500,
      receiptData: {
        transactionId: "GPA.1234-5678-9012-34567",
        packageName,
        productId: "premium_monthly",
        purchaseToken: "sub-token",
        purchaseDate: 1_700_000_000_000,
        quantity: 1,
        type: "Subscription",
        subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
        expiryTime: 1_769_904_000_000,
        renewsAt: 1_769_904_000_000,
        willRenew: true,
        currency: "USD",
        priceAmountMicros: 9_990_000,
      },
    });

    expect(calls()).toHaveLength(1);
    expect(calls()[0]).toMatchObject({
      projectId: "projects_1",
      platform: "Android",
      purchaseToken: "sub-token",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      expiresAt: 1_769_904_000_000,
      renewsAt: 1_769_904_000_000,
      willRenew: true,
      currency: "USD",
      priceAmountMicros: 9_990_000,
      // Play reports current state, so the read time dates the evidence.
      evidenceAt: 1_700_000_000_500,
    });
  });

  it("passes prepaid renewal semantics into canonical verification", async () => {
    const { ctx, calls } = makeRunMutationRecorder();

    await recordGooglePlayVerifiedSubscription(ctx, {
      projectId: "projects_1" as never,
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      readAt: 1_700_000_000_500,
      receiptData: {
        transactionId: "GPA.prepaid",
        packageName,
        productId: "prepaid_monthly",
        purchaseToken: "prepaid-token",
        purchaseDate: 1_700_000_000_000,
        quantity: 1,
        type: "Subscription",
        subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
        expiryTime: 1_769_904_000_000,
        willRenew: false,
      },
    });

    expect(calls()).toEqual([
      expect.objectContaining({
        purchaseToken: "prepaid-token",
        willRenew: false,
        renewsAt: undefined,
      }),
    ]);
  });

  it("persists pending-acknowledgment subscriptions as bindable rows", async () => {
    const { ctx, calls } = makeRunMutationRecorder();

    await recordGooglePlayVerifiedSubscription(ctx, {
      projectId: "projects_1" as never,
      purchaseState: HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT,
      readAt: 1_700_000_000_500,
      receiptData: {
        transactionId: "GPA.1234-5678-9012-34567",
        packageName,
        productId: "premium_monthly",
        purchaseToken: "pending-sub-token",
        purchaseDate: 1_700_000_000_000,
        quantity: 1,
        type: "Subscription",
        subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
        acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
        expiryTime: 1_769_904_000_000,
        renewsAt: 1_769_904_000_000,
        currency: "USD",
        priceAmountMicros: 9_990_000,
      },
    });

    expect(calls()).toHaveLength(1);
    expect(calls()[0]).toMatchObject({
      projectId: "projects_1",
      platform: "Android",
      purchaseToken: "pending-sub-token",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT,
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      expiresAt: 1_769_904_000_000,
      renewsAt: 1_769_904_000_000,
      currency: "USD",
      priceAmountMicros: 9_990_000,
    });
  });

  it("skips one-time product receipts", async () => {
    const { ctx, calls } = makeRunMutationRecorder();

    await recordGooglePlayVerifiedSubscription(ctx, {
      projectId: "projects_1" as never,
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      readAt: 1_700_000_000_500,
      receiptData: {
        transactionId: "GPA.1234-5678-9012-34567",
        packageName,
        productId: "coins_pack",
        purchaseToken: "product-token",
        purchaseDate: 1_700_000_000_000,
        quantity: 1,
        type: "InApp",
      },
    });

    expect(calls()).toHaveLength(0);
  });
});

describe("shouldPersistFailedGoogleReceipt", () => {
  it("records only Google's definite not-found verdict", () => {
    expect(
      shouldPersistFailedGoogleReceipt(createPlayStoreError({ code: 404 })),
    ).toBe(true);
  });

  it.each([
    Object.assign(new Error("Backend Error"), { code: 503 }),
    Object.assign(new Error("Quota exceeded"), { code: 429 }),
    Object.assign(new Error("socket hang up"), { code: "ECONNRESET" }),
  ])("keeps the last confirmed row through an outage: %s", (upstream) => {
    expect(
      shouldPersistFailedGoogleReceipt(createPlayStoreError(upstream)),
    ).toBe(false);
  });
});

describe("isProductNotFoundError", () => {
  it("treats a 404 error code as product-not-found", () => {
    const error = Object.assign(new Error("Not Found"), { code: 404 });
    expect(isProductNotFoundError(error)).toBe(true);
  });

  it("treats a 404 code on a plain object as product-not-found", () => {
    expect(isProductNotFoundError({ code: 404 })).toBe(true);
  });

  it("detects Google's 'The purchase was not found.' message", () => {
    const error = new Error("The purchase was not found.");
    expect(isProductNotFoundError(error)).toBe(true);
  });

  it("matches case-insensitively on 'not found' in the message", () => {
    const error = new Error("Purchase Not Found for given token");
    expect(isProductNotFoundError(error)).toBe(true);
  });

  it("rejects auth failures so we don't retry as a subscription", () => {
    const error = Object.assign(new Error("invalid_grant"), { code: 401 });
    expect(isProductNotFoundError(error)).toBe(false);
  });

  it("rejects permission failures", () => {
    const error = Object.assign(new Error("insufficient permissions"), {
      code: 403,
    });
    expect(isProductNotFoundError(error)).toBe(false);
  });

  it("rejects network / generic errors", () => {
    const error = new Error("ECONNRESET");
    expect(isProductNotFoundError(error)).toBe(false);
  });

  it("is safe on null / undefined", () => {
    expect(isProductNotFoundError(null)).toBe(false);
    expect(isProductNotFoundError(undefined)).toBe(false);
  });
});

// #289: with several line items, `expectedProductId` must pick the item, not
// whichever Google listed first.
describe("selectProductLineItem", () => {
  const bulbs = { productId: "dev.hyo.martie.10bulbs" };
  const premium = { productId: "dev.hyo.martie.premium" };

  it("prefers the line item the caller expects", () => {
    expect(
      selectProductLineItem([bulbs, premium], "dev.hyo.martie.premium"),
    ).toBe(premium);
  });

  it("falls back to the first item when the expectation doesn't match", () => {
    expect(
      selectProductLineItem([bulbs, premium], "dev.hyo.martie.absent"),
    ).toBe(bulbs);
  });

  it("keeps the historical first-item behaviour when nothing is expected", () => {
    expect(selectProductLineItem([bulbs, premium])).toBe(bulbs);
  });

  it("is safe on empty and missing line items", () => {
    expect(selectProductLineItem([])).toBeUndefined();
    expect(selectProductLineItem(undefined)).toBeUndefined();
    expect(selectProductLineItem(null)).toBeUndefined();
  });

  it("resolves a multi-item token to the expected product end to end", () => {
    const receipt = mapProductResponseToReceiptData({
      packageName,
      purchaseToken: "token-multi",
      productResponse: {
        purchaseStateContext: { purchaseState: "PURCHASED" },
        acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
        productLineItem: [
          {
            productId: "dev.hyo.martie.10bulbs",
            productOfferDetails: {
              quantity: 1,
              consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED",
            },
          },
          {
            productId: "dev.hyo.martie.premium",
            productOfferDetails: {
              quantity: 3,
              consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED",
            },
          },
        ],
      },
      expectedProductId: "dev.hyo.martie.premium",
    });

    expect(receipt.productId).toBe("dev.hyo.martie.premium");
    expect(receipt.quantity).toBe(3);
    // Taking the first line item would fail the expectedProductId check here.
    expect(mapToGooglePlayReceiptResponse(receipt).isValid).toBe(true);
  });
});

// #289: a seconds-old token can 404 in both APIs, and retryOnTransient does not
// retry a 4xx; the unacknowledged purchase is then voided at ~301s.
describe("verifyPurchaseWithGooglePlay fresh-token retry", () => {
  function stubPublisher(responder: (attempt: number) => unknown) {
    let calls = 0;
    const androidpublisher = google.androidpublisher({
      version: "v3",
      // gaxios would retry a thrown adapter error as a network failure and hide
      // kit's own retry depth; real 404s are HTTP responses it does not retry.
      retryConfig: { retry: 0, noResponseRetries: 0 },
      adapter: async <T>(
        request: Common.gaxios.GaxiosOptionsPrepared,
      ): Promise<Common.GaxiosResponse<T>> => {
        calls += 1;
        const data = responder(calls);
        if (data === undefined) {
          throw Object.assign(new Error("not found"), { code: 404 });
        }
        return Object.assign(new Response(null, { status: 200 }), {
          config: request,
          data: data as T,
        });
      },
    });
    return { androidpublisher, callCount: () => calls };
  }

  const freshPurchase = {
    purchaseStateContext: { purchaseState: "PURCHASED" },
    acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
    productLineItem: [
      {
        productId: "dev.hyo.martie.10bulbs",
        productOfferDetails: {
          quantity: 1,
          consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED",
        },
      },
    ],
  };

  it("recovers a token that has not propagated yet", async () => {
    // Attempts 1-2 are the product+subscription pair for a token Google
    // doesn't know about yet; the product lookup then succeeds.
    const { androidpublisher, callCount } = stubPublisher((attempt) =>
      attempt <= 2 ? undefined : freshPurchase,
    );

    const result = await verifyPurchaseWithGooglePlay(androidpublisher, {
      packageName,
      purchaseToken: "fresh-token",
      expectedProductId: undefined,
    });

    expect(result.receiptData.productId).toBe("dev.hyo.martie.10bulbs");
    expect(mapToGooglePlayReceiptResponse(result.receiptData).isValid).toBe(
      true,
    );
    expect(callCount()).toBe(3);
  });

  it("gives up quickly on a token that genuinely does not exist", async () => {
    // Every attempt 404s. The retry must stay shallow: each attempt
    // costs TWO Play calls, so a bogus-token probe would otherwise
    // multiply upstream cost and hold a request open.
    const { androidpublisher, callCount } = stubPublisher(() => undefined);

    await expect(
      verifyPurchaseWithGooglePlay(androidpublisher, {
        packageName,
        purchaseToken: "bogus-token",
        expectedProductId: undefined,
      }),
    ).rejects.toThrow();
    // 3 attempts x (product + subscription). Each extra attempt would
    // double the upstream cost of a token that will never resolve.
    expect(callCount()).toBe(6);
  });

  it("fails fast on a permission error instead of retrying it", async () => {
    // Only "Google does not know this token" retries; a revoked service account
    // or a package mismatch never starts working.
    const { androidpublisher, callCount } = stubPublisher(() => {
      throw Object.assign(new Error("The caller does not have permission"), {
        code: 403,
      });
    });

    await expect(
      verifyPurchaseWithGooglePlay(androidpublisher, {
        packageName,
        purchaseToken: "any-token",
        expectedProductId: undefined,
      }),
    ).rejects.toThrow(/permission/i);
    // One product call. Not even the subscription fallback: a 403 is not
    // "this token isn't a product", it's "this credential can't ask".
    expect(callCount()).toBe(1);
  });
});

// The multi-item fix has two independent wires: the action must pass
// `expectedProductId` down to the lookup, and the lookup must pass it
// into the mapper. Either can be cut without a unit test on
// `selectProductLineItem` noticing.
describe("expectedProductId hand-off", () => {
  const multiItem = {
    purchaseStateContext: { purchaseState: "PURCHASED" },
    acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
    productLineItem: [
      {
        productId: "dev.hyo.martie.10bulbs",
        productOfferDetails: {
          quantity: 1,
          consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED",
        },
      },
      {
        productId: "dev.hyo.martie.premium",
        productOfferDetails: {
          quantity: 2,
          consumptionState: "CONSUMPTION_STATE_YET_TO_BE_CONSUMED",
        },
      },
    ],
  };

  function stub(responder: () => unknown) {
    return google.androidpublisher({
      version: "v3",
      retryConfig: { retry: 0, noResponseRetries: 0 },
      adapter: async <T>(
        request: Common.gaxios.GaxiosOptionsPrepared,
      ): Promise<Common.GaxiosResponse<T>> =>
        Object.assign(new Response(null, { status: 200 }), {
          config: request,
          data: responder() as T,
        }),
    });
  }

  it("resolves the expected item through verifyPurchaseWithGooglePlay", async () => {
    const result = await verifyPurchaseWithGooglePlay(
      stub(() => multiItem),
      {
        packageName,
        purchaseToken: "multi",
        expectedProductId: "dev.hyo.martie.premium",
      },
    );

    // Severing the hand-off resolves to the first item instead, which
    // then fails applyExpectedProductId and reports INAUTHENTIC.
    expect(result.receiptData.productId).toBe("dev.hyo.martie.premium");
    expect(result.receiptData.quantity).toBe(2);
  });

  it("keeps first-item behaviour when nothing is expected", async () => {
    const result = await verifyPurchaseWithGooglePlay(
      stub(() => multiItem),
      { packageName, purchaseToken: "multi", expectedProductId: undefined },
    );

    expect(result.receiptData.productId).toBe("dev.hyo.martie.10bulbs");
  });

  it.each(["scheduled plan last", "scheduled plan first"])(
    "does not verify a plan a deferred change only scheduled (%s)",
    (order) => {
      const lineItems = [
        {
          productId: "basic",
          expiryTime: "2099-01-01T00:00:00Z",
          latestSuccessfulOrderId: "GPA.basic",
          deferredItemReplacement: { productId: "premium" },
        },
        { productId: "premium" },
      ];
      if (order === "scheduled plan first") lineItems.reverse();
      const verify = (expectedProductId: string) => {
        const receipt = mapSubscriptionResponseToReceiptData({
          packageName,
          purchaseToken: "deferred",
          expectedProductId,
          subscriptionResponse: {
            subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
            acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
            lineItems,
          },
        });
        expect(receipt).toMatchObject({
          productId: "basic",
          orderId: "GPA.basic",
          expiryTime: Date.parse("2099-01-01T00:00:00Z"),
        });
        return applyExpectedProductId(
          mapToGooglePlayReceiptResponse(receipt),
          expectedProductId,
        );
      };

      expect(verify("premium")).toMatchObject({
        isValid: false,
        state: HarmonizedPurchaseState.INAUTHENTIC,
        productId: "basic",
      });
      expect(verify("basic")).toMatchObject({
        isValid: true,
        state: HarmonizedPurchaseState.ENTITLED,
        productId: "basic",
      });

      // The stored purchase reads its product and order from the raw response.
      const stored = JSON.stringify({ lineItems });
      expect(
        extractProductIdFromRemoteResponse("google", stored, "premium"),
      ).toBe("basic");
      expect(
        extractOrderIdFromRemoteResponse("google", stored, "premium"),
      ).toBe("GPA.basic");
    },
  );

  // A re-sync asks for the product it stored, which a deferred change may
  // have replaced since.
  it("reads the plan that replaced a stored one as the current plan", () => {
    const receipt = mapSubscriptionResponseToReceiptData({
      packageName,
      purchaseToken: "renewed",
      expectedProductId: "basic",
      subscriptionResponse: {
        subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
        acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
        lineItems: [
          { productId: "basic", expiryTime: "2020-01-01T00:00:00Z" },
          {
            productId: "premium",
            expiryTime: "2099-01-01T00:00:00Z",
            itemReplacement: {
              productId: "basic",
              replacementMode: "DEFERRED",
            },
          } as androidpublisher_v3.Schema$SubscriptionPurchaseLineItem,
        ],
      },
    });
    expect(mapToGooglePlayReceiptResponse(receipt)).toMatchObject({
      isValid: true,
      state: HarmonizedPurchaseState.ENTITLED,
      productId: "premium",
    });
  });

  it("forwards the expected product to a multi-item subscription", async () => {
    let calls = 0;
    const publisher = google.androidpublisher({
      version: "v3",
      retryConfig: { retry: 0, noResponseRetries: 0 },
      adapter: async <T>(
        request: Common.gaxios.GaxiosOptionsPrepared,
      ): Promise<Common.gaxios.GaxiosResponse<T>> => {
        calls += 1;
        if (calls === 1) {
          throw Object.assign(new Error("not found"), { code: 404 });
        }
        return Object.assign(new Response(null, { status: 200 }), {
          config: request,
          data: {
            subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
            acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
            lineItems: [
              {
                productId: "premium_monthly",
                expiryTime: "2099-01-01T00:00:00.000Z",
              },
              {
                productId: "premium_yearly",
                expiryTime: "2099-02-01T00:00:00.000Z",
              },
            ],
          } as T,
        });
      },
    });

    const result = await verifyPurchaseWithGooglePlay(publisher, {
      packageName,
      purchaseToken: "multi-sub",
      expectedProductId: "premium_monthly",
    });

    expect(result.receiptData.productId).toBe("premium_monthly");
    expect(calls).toBe(2);
  });
});
