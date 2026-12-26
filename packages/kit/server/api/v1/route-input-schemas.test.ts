import { describe, expect, test } from "vitest";
import * as v from "valibot";

import { verifyPurchaseInputSchema } from "./route-input-schemas";

function parse(input: unknown) {
  return v.safeParse(verifyPurchaseInputSchema, input);
}

// Shape-valid fixtures for the tightened schema: Apple JWS must be a
// 3-segment base64url string ≥ 100 chars; Google purchaseToken must be
// a URL-safe blob ≥ 20 chars.
const VALID_APPLE_JWS = `${"a".repeat(40)}.${"b".repeat(40)}.${"c".repeat(40)}`;
const VALID_GOOGLE_TOKEN = "a".repeat(40);
const VALID_AMAZON_USER_ID = "amzn1.account.ABC123";
const VALID_AMAZON_RECEIPT_ID = "amzn1.receipt.ABC123456789=:1";

const VALID_STORE_KEY = `${"a".repeat(40)}.${"b".repeat(80)}.${"c".repeat(40)}`;

describe("verifyPurchaseInputSchema direct stores", () => {
  test.each([
    { store: "stripe", checkoutSessionId: "cs_test_a1B2c3D4e5F6" },
    { store: "stripe", checkoutSessionId: "cs_live_a1B2c3D4e5F6" },
    { store: "paddle", transactionId: `txn_${"a1".repeat(13)}` },
    {
      store: "microsoft",
      productId: "dev.hyo.martie.certified",
      storeProductId: "9TESTFIXTURE",
      collectionsKey: VALID_STORE_KEY,
    },
    {
      store: "microsoft",
      productId: "dev.hyo.martie.premium",
      storeProductId: "9TESTFIXTURE",
      collectionsKey: VALID_STORE_KEY,
      purchaseKey: VALID_STORE_KEY,
    },
  ])("accepts $store evidence", (input) => {
    const result = parse({ ...input, expectedProductId: "premium.monthly" });
    expect(result.success).toBe(true);
  });

  test("reads a null Microsoft purchaseKey as omitted", () => {
    const result = parse({
      store: "microsoft",
      productId: "dev.hyo.martie.certified",
      storeProductId: "9TESTFIXTURE",
      collectionsKey: VALID_STORE_KEY,
      purchaseKey: null,
    });
    expect(result.success).toBe(true);
  });

  test.each([
    { store: "stripe", checkoutSessionId: "pi_test_a1B2c3D4e5F6" },
    { store: "stripe", checkoutSessionId: "cs_test_short" },
    { store: "paddle", transactionId: "txn_short" },
    { store: "paddle", transactionId: `txn_${"A".repeat(26)}` },
    { store: "microsoft", productId: "dev.hyo.martie.certified" },
    {
      store: "microsoft",
      productId: "dev.hyo.martie.certified",
      collectionsKey: VALID_STORE_KEY,
    },
    {
      store: "microsoft",
      productId: "dev.hyo.martie.premium",
      storeProductId: "9TESTFIXTURE",
      purchaseKey: VALID_STORE_KEY,
    },
    {
      store: "microsoft",
      productId: "dev.hyo.martie.certified",
      storeProductId: "9TESTFIXTURE",
      collectionsKey: "not-a-key",
    },
    {
      store: "microsoft",
      productId: "dev.hyo.martie.certified",
      collectionsKey: VALID_STORE_KEY,
      storeProductId: "9nf7",
    },
  ])("rejects malformed $store evidence", (input) => {
    expect(parse(input).success).toBe(false);
  });
});

describe("verifyPurchaseInputSchema", () => {
  test("accepts a well-formed Apple payload", () => {
    const result = parse({
      store: "apple",
      jws: VALID_APPLE_JWS,
      expectedProductId: "premium.monthly",
    });
    expect(result.success).toBe(true);
  });

  test("accepts a well-formed Google payload", () => {
    const result = parse({
      store: "google",
      purchaseToken: VALID_GOOGLE_TOKEN,
      expectedProductId: "premium.monthly",
    });
    expect(result.success).toBe(true);
  });

  test("accepts a boolean client-payload opt-in", () => {
    expect(
      parse({
        store: "google",
        purchaseToken: VALID_GOOGLE_TOKEN,
        includeClientPayload: true,
      }).success,
    ).toBe(true);
    expect(
      parse({
        store: "apple",
        jws: VALID_APPLE_JWS,
        includeClientPayload: false,
      }).success,
    ).toBe(true);
  });

  test("rejects string or numeric client-payload flags", () => {
    for (const includeClientPayload of ["true", 1]) {
      expect(
        parse({
          store: "google",
          purchaseToken: VALID_GOOGLE_TOKEN,
          includeClientPayload,
        }).success,
      ).toBe(false);
    }
  });

  test("rejects an empty Apple jws", () => {
    const result = parse({ store: "apple", jws: "" });
    expect(result.success).toBe(false);
  });

  test("rejects an empty Google purchaseToken", () => {
    const result = parse({ store: "google", purchaseToken: "" });
    expect(result.success).toBe(false);
  });

  test("rejects an Apple jws longer than the 16k ceiling", () => {
    const big = "a".repeat(16_001);
    const result = parse({ store: "apple", jws: big });
    expect(result.success).toBe(false);
  });

  test("rejects a Google purchaseToken longer than the 2k ceiling", () => {
    const big = "a".repeat(2_001);
    const result = parse({ store: "google", purchaseToken: big });
    expect(result.success).toBe(false);
  });

  test("accepts an Apple jws at exactly the 16k ceiling", () => {
    // 5332 + "." + 5333 + "." + 5333 = 16000 chars total, still
    // a valid 3-segment base64url string.
    const atLimit = `${"a".repeat(5_332)}.${"a".repeat(5_333)}.${"a".repeat(5_333)}`;
    expect(atLimit.length).toBe(16_000);
    const result = parse({ store: "apple", jws: atLimit });
    expect(result.success).toBe(true);
  });

  test("accepts a Google purchaseToken at exactly the 2k ceiling", () => {
    const atLimit = "a".repeat(2_000);
    const result = parse({ store: "google", purchaseToken: atLimit });
    expect(result.success).toBe(true);
  });

  test("accepts a well-formed Horizon payload", () => {
    const result = parse({
      store: "horizon",
      userId: "1234567890",
      sku: "coin_pack_100",
    });
    expect(result.success).toBe(true);
  });

  test("accepts an optional Horizon sandbox flag and rejects a non-boolean one", () => {
    const horizon = {
      store: "horizon",
      userId: "1234567890",
      sku: "coin_pack_100",
    };
    for (const sandbox of [true, false]) {
      const result = parse({ ...horizon, sandbox });
      expect(result.success).toBe(true);
      expect(result.output).toEqual({ ...horizon, sandbox });
    }
    expect(parse(horizon).output).toEqual(horizon);
    expect(parse({ ...horizon, sandbox: "true" }).success).toBe(false);
  });

  test("drops a key the schema does not name instead of rejecting the request", () => {
    const horizon = {
      store: "horizon",
      userId: "1234567890",
      sku: "coin_pack_100",
    };
    const result = parse({ ...horizon, addedByANewerSdk: true });
    expect(result.success).toBe(true);
    expect(result.output).toEqual(horizon);
  });

  test("accepts a Horizon subscription-term SKU", () => {
    const result = parse({
      store: "horizon",
      userId: "1234567890",
      sku: "subs-bronze:SUBSCRIPTION__MONTHLY",
    });
    expect(result.success).toBe(true);
  });

  test("accepts a well-formed Amazon payload", () => {
    const result = parse({
      store: "amazon",
      userId: VALID_AMAZON_USER_ID,
      receiptId: VALID_AMAZON_RECEIPT_ID,
      sandbox: true,
      expectedProductId: "amazon.premium.monthly",
    });
    expect(result.success).toBe(true);
  });

  test("rejects a malformed Amazon expectedProductId", () => {
    expect(
      parse({
        store: "amazon",
        userId: VALID_AMAZON_USER_ID,
        receiptId: VALID_AMAZON_RECEIPT_ID,
        expectedProductId: "premium/monthly",
      }).success,
    ).toBe(false);
  });

  test("rejects empty Amazon userId / receiptId", () => {
    expect(
      parse({
        store: "amazon",
        userId: "",
        receiptId: VALID_AMAZON_RECEIPT_ID,
      }).success,
    ).toBe(false);
    expect(
      parse({
        store: "amazon",
        userId: VALID_AMAZON_USER_ID,
        receiptId: "",
      }).success,
    ).toBe(false);
  });

  test("rejects Amazon payloads past their ceilings", () => {
    expect(
      parse({
        store: "amazon",
        userId: "a".repeat(513),
        receiptId: VALID_AMAZON_RECEIPT_ID,
      }).success,
    ).toBe(false);
    expect(
      parse({
        store: "amazon",
        userId: VALID_AMAZON_USER_ID,
        receiptId: "a".repeat(4_097),
      }).success,
    ).toBe(false);
  });

  test("rejects empty Horizon userId / sku", () => {
    expect(
      parse({ store: "horizon", userId: "", sku: "coin_pack_100" }).success,
    ).toBe(false);
    expect(
      parse({ store: "horizon", userId: "1234567890", sku: "" }).success,
    ).toBe(false);
  });

  test("rejects Horizon payloads past the 256-char ceiling", () => {
    expect(
      parse({
        store: "horizon",
        userId: "a".repeat(257),
        sku: "coin_pack_100",
      }).success,
    ).toBe(false);
    expect(
      parse({
        store: "horizon",
        userId: "1234567890",
        sku: "a".repeat(257),
      }).success,
    ).toBe(false);
  });

  // Format-gate tests — these are what keeps garbage traffic from
  // reaching the monthly quota counter and the upstream Apple / Google
  // / Meta APIs. Anything rejected here never costs the org a
  // verification.
  test("rejects an Apple jws that isn't a 3-segment base64url blob", () => {
    // Single segment (no dots).
    expect(parse({ store: "apple", jws: "a".repeat(200) }).success).toBe(false);
    // Two segments.
    expect(
      parse({ store: "apple", jws: `${"a".repeat(100)}.${"b".repeat(100)}` })
        .success,
    ).toBe(false);
    // Segment with a non-base64url char.
    expect(
      parse({
        store: "apple",
        jws: `${"a".repeat(40)}.bb!bb.${"c".repeat(40)}`,
      }).success,
    ).toBe(false);
  });

  test("rejects a sub-threshold-length Apple jws", () => {
    // Three segments but under 100 chars total — guaranteed not a
    // real signed transaction.
    expect(parse({ store: "apple", jws: "a.b.c" }).success).toBe(false);
  });

  test("rejects a Google purchaseToken with invalid characters", () => {
    expect(
      parse({ store: "google", purchaseToken: "a".repeat(25) + " leak" })
        .success,
    ).toBe(false);
    expect(
      parse({ store: "google", purchaseToken: "<script>alert(1)</script>" })
        .success,
    ).toBe(false);
  });

  test("rejects malformed expectedProductId values", () => {
    expect(
      parse({
        store: "google",
        purchaseToken: VALID_GOOGLE_TOKEN,
        expectedProductId: "",
      }).success,
    ).toBe(false);
    expect(
      parse({
        store: "google",
        purchaseToken: VALID_GOOGLE_TOKEN,
        expectedProductId: "bad product",
      }).success,
    ).toBe(false);
    expect(
      parse({
        store: "apple",
        jws: VALID_APPLE_JWS,
        expectedProductId: "p".repeat(257),
      }).success,
    ).toBe(false);
  });

  test("rejects a Horizon userId / sku with invalid characters", () => {
    expect(
      parse({
        store: "horizon",
        userId: "1234 5678",
        sku: "coin_pack_100",
      }).success,
    ).toBe(false);
    expect(
      parse({
        store: "horizon",
        userId: "1234567890",
        sku: "bad sku",
      }).success,
    ).toBe(false);
  });

  test("rejects Amazon userId / receiptId with invalid characters", () => {
    expect(
      parse({
        store: "amazon",
        userId: "bad user",
        receiptId: VALID_AMAZON_RECEIPT_ID,
      }).success,
    ).toBe(false);
    expect(
      parse({
        store: "amazon",
        userId: VALID_AMAZON_USER_ID,
        receiptId: "<script>alert(1)</script>",
      }).success,
    ).toBe(false);
  });
});
