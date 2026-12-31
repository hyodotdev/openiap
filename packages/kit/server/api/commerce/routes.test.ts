// Edge behavior the conformance vectors do not pin: Convex error mapping,
// oversized bodies, GraphQL bounds, introspection agreement, and the
// evidence-normalization paths of bindPurchase.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { ReceiptVerificationError } from "../../../convex/purchases/errors";
import { buildSchema, getIntrospectionQuery, printSchema } from "graphql";
import operationsSdl from "@hyodotdev/openiap-commerce-protocol/generated/bindings/operations-sdl.json";

const mocks = vi.hoisted(() => ({
  action: vi.fn(),
  mutation: vi.fn(),
  query: vi.fn(),
  handleConvexError: vi.fn(),
}));

vi.mock("@/convex", () => ({
  api: {
    purchases: {
      action: {
        readBoundPurchaseEntitlements: "readBoundPurchaseEntitlements",
      },
      mutation: {
        bindVerifiedPurchaseAsServer: "bindVerifiedPurchaseAsServer",
      },
      ios: { verifyAppStoreReceiptInternalV1: "verifyApple" },
      android: { verifyGooglePlayReceiptInternalV1: "verifyGoogle" },
      horizon: { verifyMetaHorizonReceiptInternalV1: "verifyHorizon" },
      amazon: { verifyAmazonReceiptInternalV1: "verifyAmazon" },
      stripe: { verifyStripeReceiptInternalV1: "verifyStripe" },
      paddle: { verifyPaddleReceiptInternalV1: "verifyPaddle" },
      microsoft: { verifyMicrosoftReceiptInternalV1: "verifyMicrosoft" },
    },
    subscriptions: {
      query: {
        subscriptionStatusV2: "subscriptionStatusV2",
        entitlementsV2: "entitlementsV2",
        assertServerAccess: "assertServerAccess",
      },
      mutation: {
        bindUserAsServer: "bindUserAsServer",
        requestUserErasure: "requestUserErasure",
      },
    },
  },
}));

vi.mock("../../convex", () => ({
  client: {
    action: mocks.action,
    mutation: mocks.mutation,
    query: mocks.query,
  },
  handleConvexError: mocks.handleConvexError,
}));

const { commerceRoutes } = await import("./routes");
const { hashApiKey } = await import("../v1/rate-limit");
const { replayGuardMiddleware } = await import("../v1/replay-guard");
const { commerceGraphqlSchema } = await import("./graphql");

const SERVER_KEY = "openiap-kit_sk_unit";
const CLIENT_KEY = "openiap-kit_pk_unit";
const GOOGLE_TOKEN = "unit-google-purchase-token-0000000001";

function buildApp(): Hono {
  const app = new Hono();
  app.route("/commerce/v1", commerceRoutes);
  return app;
}

function post(
  app: Hono,
  path: string,
  body: unknown,
  key: string | null = SERVER_KEY,
) {
  return app.request(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

describe("commerce REST adapter", () => {
  beforeEach(() => {
    mocks.action.mockReset();
    mocks.mutation.mockReset();
    mocks.query.mockReset();
    mocks.handleConvexError.mockReset();
    mocks.handleConvexError.mockReturnValue(null);
  });

  it("maps a Convex INVALID_API_KEY onto UNAUTHORIZED with status 401", async () => {
    mocks.query.mockRejectedValue(new Error("boom"));
    mocks.handleConvexError.mockReturnValue({
      code: "INVALID_API_KEY",
      message: "API key is invalid or inactive",
    });
    const response = await buildApp().request(
      "/commerce/v1/subscriptions/status?userId=user-1",
      { headers: { Authorization: `Bearer ${SERVER_KEY}` } },
    );
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHORIZED");
  });

  it("maps a Convex INSUFFICIENT_SCOPE onto FORBIDDEN with status 403", async () => {
    mocks.query.mockRejectedValue(new Error("boom"));
    mocks.handleConvexError.mockReturnValue({
      code: "INSUFFICIENT_SCOPE",
      message: "This operation requires a secret admin key",
    });
    const response = await buildApp().request(
      "/commerce/v1/entitlements?userId=user-1",
      { headers: { Authorization: `Bearer openiap-kit_legacy` } },
    );
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
  });

  it("evaluates subscription expiry after store ownership refreshes", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(1_000);
    try {
      const subscription = {
        productId: "apple-premium",
        platform: "IOS",
        state: "Active",
        expiresAt: 2_000,
        startedAt: 0,
        updatedAt: 0,
      };
      mocks.action.mockImplementation(async () => {
        clock.mockReturnValue(3_000);
        return { productIds: ["amazon-premium"] };
      });
      mocks.query.mockImplementation(async (name, args) => {
        if (name !== "entitlementsV2") return { ok: true };
        const active = subscription.expiresAt > args.now;
        return {
          userId: args.userId,
          productIds: active ? [subscription.productId] : [],
          subscriptions: active ? [subscription] : [],
        };
      });
      const response = await buildApp().request(
        "/commerce/v1/entitlements?userId=user-1",
        { headers: { Authorization: `Bearer ${SERVER_KEY}` } },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        userId: "user-1",
        productIds: ["amazon-premium"],
        subscriptions: [],
      });
    } finally {
      clock.mockRestore();
    }
  });

  it("observes subscription erasure completed during a store refresh", async () => {
    let erased = false;
    mocks.action.mockImplementation(async () => {
      erased = true;
      return { productIds: [] };
    });
    mocks.query.mockImplementation(async (name, args) => {
      if (name !== "entitlementsV2") return { ok: true };
      return {
        userId: args.userId,
        productIds: erased ? [] : ["apple-premium"],
        subscriptions: [],
      };
    });
    const response = await buildApp().request(
      "/commerce/v1/entitlements?userId=user-1",
      { headers: { Authorization: `Bearer ${SERVER_KEY}` } },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      userId: "user-1",
      productIds: [],
      subscriptions: [],
    });
  });

  it("reports VERIFICATION_FAILED as 502 when the store verdict is unreachable", async () => {
    mocks.action.mockRejectedValue(new Error("upstream down"));
    const response = await post(
      buildApp(),
      "/commerce/v1/purchases/verify",
      { store: "google", google: { purchaseToken: GOOGLE_TOKEN } },
      CLIENT_KEY,
    );
    expect(response.status).toBe(502);
    const body = await response.json();
    expect(body.error.code).toBe("VERIFICATION_FAILED");
    expect(body.error.message).not.toContain("upstream");
  });

  it("preserves the Convex admission retry hint", async () => {
    mocks.action.mockRejectedValue(new Error("limited"));
    mocks.handleConvexError.mockReturnValue({
      code: "RATE_LIMITED",
      message: "Too many verification requests",
      retryAfterSec: 2,
    });

    const response = await post(
      buildApp(),
      "/commerce/v1/purchases/verify",
      { store: "google", google: { purchaseToken: GOOGLE_TOKEN } },
      CLIENT_KEY,
    );

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("2");
    expect((await response.json()).error.code).toBe("RATE_LIMITED");
  });

  it.each([
    "PLAY_STORE_VERIFICATION_ERROR",
    "META_HORIZON_VERIFICATION_ERROR",
    "AMAZON_RECEIPT_VERIFICATION_ERROR",
    "APP_STORE_TRANSACTION_VERIFICATION_FAILED",
  ])(
    "maps the structured store error %s to VERIFICATION_FAILED 502",
    async (code) => {
      mocks.action.mockRejectedValue(new Error("convex error"));
      mocks.handleConvexError.mockReturnValue({
        code,
        message: `store said no for token ghi789 at /verify/${code}`,
      });
      const response = await post(
        buildApp(),
        "/commerce/v1/purchases/verify",
        { store: "google", google: { purchaseToken: GOOGLE_TOKEN } },
        CLIENT_KEY,
      );
      expect(response.status).toBe(502);
      expect((await response.json()).error.code).toBe("VERIFICATION_FAILED");
    },
  );

  it("logs no raw provider detail — only codes and error class", async () => {
    const logged: string[] = [];
    const spy = vi
      .spyOn(console, "error")
      .mockImplementation((...args: unknown[]) => {
        logged.push(args.map(String).join(" "));
      });
    try {
      mocks.query.mockRejectedValue(
        new Error(
          "ConvexError at /srv/convex/subscriptions/query.ts:512 token=ghi789",
        ),
      );
      mocks.handleConvexError.mockReturnValue({
        code: "INTERNAL_ERROR",
        message:
          "row subscriptions:abc for userId=alice token=ghi789 upstream=https://buy.itunes.apple.com failed",
      });
      const response = await buildApp().request(
        "/commerce/v1/subscriptions/status?userId=user-1",
        { headers: { Authorization: `Bearer ${SERVER_KEY}` } },
      );
      expect(response.status).toBe(500);
      const combined = logged.join("\n");
      for (const secret of [
        "ghi789",
        "subscriptions:abc",
        "userId=alice",
        "buy.itunes.apple.com",
        "query.ts:512",
      ]) {
        expect(combined).not.toContain(secret);
      }
    } finally {
      spy.mockRestore();
    }
  });

  it("rejects an oversized body before any Convex call", async () => {
    const response = await post(buildApp(), "/commerce/v1/purchases/verify", {
      store: "google",
      google: { purchaseToken: "x".repeat(40_000) },
    });
    expect(response.status).toBe(400);
    expect(mocks.action).not.toHaveBeenCalled();
  });

  it("binds an Apple purchase by the transaction id inside the JWS", async () => {
    mocks.mutation.mockResolvedValue({ ok: true, bound: true });
    const payload = Buffer.from(
      JSON.stringify({ originalTransactionId: "2000000123456789" }),
    ).toString("base64url");
    const jws = `eyJhbGciOiJFUzI1NiJ9.${payload}.c2lnbmF0dXJl`;
    const response = await post(buildApp(), "/commerce/v1/purchases/bind", {
      userId: "user-1",
      store: "apple",
      apple: { jws },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ bound: true });
    expect(mocks.mutation).toHaveBeenCalledWith("bindUserAsServer", {
      apiKey: SERVER_KEY,
      purchaseToken: "2000000123456789",
      userId: "user-1",
    });
  });

  it("rejects an Apple JWS that carries no transaction identity", async () => {
    const payload = Buffer.from(JSON.stringify({ nothing: true })).toString(
      "base64url",
    );
    const response = await post(buildApp(), "/commerce/v1/purchases/bind", {
      userId: "user-1",
      store: "apple",
      apple: { jws: `eyJhbGciOiJFUzI1NiJ9.${payload}.c2ln` },
    });
    expect(response.status).toBe(400);
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("binds Horizon using the verified store user and SKU identity", async () => {
    mocks.mutation.mockResolvedValue({ bound: true });
    const response = await post(buildApp(), "/commerce/v1/purchases/bind", {
      userId: "user-1",
      store: "horizon",
      horizon: { userId: "1234567890", sku: "premium" },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ bound: true });
    expect(mocks.mutation).toHaveBeenCalledWith(
      "bindVerifiedPurchaseAsServer",
      {
        apiKey: SERVER_KEY,
        userId: "user-1",
        store: "horizon",
        remoteId: "1234567890:premium",
      },
    );
  });

  it("binds Amazon using the store user, receipt id and environment", async () => {
    mocks.mutation.mockResolvedValue({ bound: true });
    const response = await post(buildApp(), "/commerce/v1/purchases/bind", {
      userId: "user-1",
      store: "amazon",
      amazon: { userId: "amzn1.account.X", receiptId: "rcpt/1", sandbox: true },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ bound: true });
    expect(mocks.mutation).toHaveBeenCalledWith(
      "bindVerifiedPurchaseAsServer",
      {
        apiKey: SERVER_KEY,
        userId: "user-1",
        store: "amazon",
        remoteId: "sandbox:amzn1.account.X:rcpt%2F1",
      },
    );
  });

  const CHECKOUT = "cs_test_unitcheckout0001";
  const TRANSACTION = "txn_unitpaddle0000000000000001";
  const STORE_KEY = `${"a".repeat(60)}.${"b".repeat(60)}.${"c".repeat(20)}`;
  const MICROSOFT = {
    productId: "pro",
    storeProductId: "9UNITSTORE01",
    collectionsKey: STORE_KEY,
  };

  it.each([
    ["stripe", { checkoutSessionId: CHECKOUT }, CHECKOUT],
    ["paddle", { transactionId: TRANSACTION }, TRANSACTION],
  ])("binds %s by its checkout id", async (store, evidence, remoteId) => {
    mocks.mutation.mockResolvedValue({ bound: true });
    const response = await post(buildApp(), "/commerce/v1/purchases/bind", {
      userId: "user-1",
      store,
      [store]: evidence,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ bound: true });
    expect(mocks.mutation).toHaveBeenCalledWith(
      "bindVerifiedPurchaseAsServer",
      { apiKey: SERVER_KEY, userId: "user-1", store, remoteId },
    );
  });

  it("answers UNSUPPORTED_STORE for a Microsoft Store binding", async () => {
    const response = await post(buildApp(), "/commerce/v1/purchases/bind", {
      userId: "user-1",
      store: "microsoft",
      microsoft: MICROSOFT,
    });
    expect((await response.json()).error.code).toBe("UNSUPPORTED_STORE");
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it.each([
    ["stripe", { checkoutSessionId: CHECKOUT }, "verifyStripe"],
    ["paddle", { transactionId: TRANSACTION }, "verifyPaddle"],
    ["microsoft", { ...MICROSOFT, purchaseKey: STORE_KEY }, "verifyMicrosoft"],
  ])(
    "verifies %s evidence with its own action",
    async (store, evidence, action) => {
      mocks.action.mockResolvedValue({
        isValid: true,
        state: "ENTITLED",
        productId: "pro",
        environment: "Sandbox",
        transactionDetails: { transactionId: "private" },
      });
      const response = await post(
        buildApp(),
        "/commerce/v1/purchases/verify",
        { store, [store]: evidence },
        CLIENT_KEY,
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        store,
        isValid: true,
        state: "ENTITLED",
        productId: "pro",
        environment: "sandbox",
      });
      expect(mocks.action).toHaveBeenCalledWith(
        action,
        expect.objectContaining({ apiKey: CLIENT_KEY, ...evidence }),
      );
    },
  );

  it.each([
    ["stripe", { checkoutSessionId: ".." }],
    ["stripe", { checkoutSessionId: "pi_123" }],
    ["paddle", { transactionId: "../customers" }],
    ["microsoft", { ...MICROSOFT, storeProductId: "short" }],
    ["microsoft", { ...MICROSOFT, collectionsKey: "not-a-key" }],
  ])("refuses malformed %s evidence before the store", async (store, bad) => {
    const response = await post(
      buildApp(),
      "/commerce/v1/purchases/verify",
      { store, [store]: bad },
      CLIENT_KEY,
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("INVALID_REQUEST");
    expect(mocks.action).not.toHaveBeenCalled();
  });

  it.each([
    ["STRIPE_PURCHASE_NOT_FOUND", "stripe", { checkoutSessionId: CHECKOUT }],
    ["PADDLE_PURCHASE_NOT_FOUND", "paddle", { transactionId: TRANSACTION }],
    ["MICROSOFT_STORE_PURCHASE_NOT_FOUND", "microsoft", MICROSOFT],
  ])("reports %s as a rejection, not a failure", async (code, store, input) => {
    mocks.action.mockRejectedValue(new Error("convex error"));
    mocks.handleConvexError.mockReturnValue({ code, message: "none" });
    const response = await post(
      buildApp(),
      "/commerce/v1/purchases/verify",
      { store, [store]: input },
      CLIENT_KEY,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      store,
      isValid: false,
      state: "INAUTHENTIC",
    });
  });

  it.each([
    ["STRIPE_NOT_CONFIGURED", "stripe", { checkoutSessionId: CHECKOUT }],
    ["MICROSOFT_STORE_KEY_REJECTED", "microsoft", MICROSOFT],
  ])("reports %s as a failure, not a rejection", async (code, store, input) => {
    mocks.action.mockRejectedValue(new Error("convex error"));
    mocks.handleConvexError.mockReturnValue({ code, message: "detail" });
    const response = await post(
      buildApp(),
      "/commerce/v1/purchases/verify",
      { store, [store]: input },
      CLIENT_KEY,
    );
    expect(response.status).toBe(502);
    expect((await response.json()).error.code).toBe("VERIFICATION_FAILED");
  });

  it.each([
    ["META_HORIZON_VERIFICATION_ERROR", "VERIFICATION_FAILED", 502],
    ["AMAZON_RECEIPT_VERIFICATION_ERROR", "VERIFICATION_FAILED", 502],
    ["INTERNAL_ERROR", "INTERNAL_ERROR", 500],
    ["INSUFFICIENT_SCOPE", "FORBIDDEN", 403],
  ])(
    "answers a %s fault in the store recheck as %s (SPEC.md 4.3)",
    async (convexCode, protocolCode, status) => {
      mocks.action.mockRejectedValue(new Error("upstream down"));
      mocks.handleConvexError.mockReturnValue({
        code: convexCode,
        message: "store detail for token ghi789",
      });
      const response = await buildApp().request(
        "/commerce/v1/entitlements?userId=user-1",
        { headers: { Authorization: `Bearer ${SERVER_KEY}` } },
      );
      expect(response.status).toBe(status);
      const body = await response.json();
      expect(body.error.code).toBe(protocolCode);
      expect(body.error.message).not.toContain("ghi789");
    },
  );

  it("answers an unclassified store recheck fault as VERIFICATION_FAILED", async () => {
    mocks.action.mockRejectedValue(new Error("upstream down"));
    mocks.handleConvexError.mockReturnValue(null);
    const response = await buildApp().request(
      "/commerce/v1/entitlements?userId=user-1",
      { headers: { Authorization: `Bearer ${SERVER_KEY}` } },
    );
    expect(response.status).toBe(502);
    const body = await response.json();
    expect(body.error.code).toBe("VERIFICATION_FAILED");
    expect(body.error.message).not.toContain("upstream");
  });

  it("authenticates before revealing a non-binding store verdict", async () => {
    // The unknown key clears the edge (it is not a publishable prefix) but fails
    // the authoritative check. It must get UNAUTHORIZED, not `bound: false`.
    mocks.query.mockRejectedValue(new Error("boom"));
    mocks.handleConvexError.mockReturnValue({
      code: "INVALID_API_KEY",
      message: "API key is invalid or inactive",
    });
    const response = await post(
      buildApp(),
      "/commerce/v1/purchases/bind",
      {
        userId: "user-1",
        store: "horizon",
        horizon: { userId: "1", sku: "x" },
      },
      "openiap-kit_sk_unknown",
    );
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHORIZED");
    // Auth ran first, and no binding happened for an unauthenticated caller.
    expect(mocks.query).toHaveBeenCalledWith("assertServerAccess", {
      apiKey: "openiap-kit_sk_unknown",
    });
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("authenticates before evidence parsing: an unknown key with malformed evidence gets 401, not INVALID_REQUEST", async () => {
    mocks.query.mockRejectedValue(new Error("boom"));
    mocks.handleConvexError.mockReturnValue({
      code: "INVALID_API_KEY",
      message: "API key is invalid or inactive",
    });
    const response = await post(
      buildApp(),
      "/commerce/v1/purchases/bind",
      { userId: "user-1", store: "apple", apple: { jws: "not-a-valid-jws" } },
      "openiap-kit_sk_unknown",
    );
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHORIZED");
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("maps an under-scoped key on bind to FORBIDDEN before store validation", async () => {
    mocks.query.mockRejectedValue(new Error("boom"));
    mocks.handleConvexError.mockReturnValue({
      code: "INSUFFICIENT_SCOPE",
      message: "This operation requires a secret admin key",
    });
    const response = await post(
      buildApp(),
      "/commerce/v1/purchases/bind",
      {
        userId: "user-1",
        store: "horizon",
        horizon: { userId: "1", sku: "x" },
      },
      "openiap-kit_legacy",
    );
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("authenticates a server read before input schema validation (REST)", async () => {
    // SPEC.md 5: the transport must not answer INVALID_REQUEST about a
    // privileged read's input to a caller whose credential is unknown.
    mocks.query.mockRejectedValue(new Error("boom"));
    mocks.handleConvexError.mockReturnValue({
      code: "INVALID_API_KEY",
      message: "API key is invalid or inactive",
    });
    const overlong = "x".repeat(600);
    const response = await buildApp().request(
      `/commerce/v1/subscriptions/status?userId=${overlong}`,
      { headers: { Authorization: "Bearer openiap-kit_sk_unknown" } },
    );
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHORIZED");
    // Exactly the authoritative gate ran — the read itself was never consulted.
    expect(mocks.query).toHaveBeenCalledTimes(1);
    expect(mocks.query).toHaveBeenCalledWith("assertServerAccess", {
      apiKey: "openiap-kit_sk_unknown",
    });
  });

  it("authenticates a server read before body parsing: unparseable bind body gets 401", async () => {
    mocks.query.mockRejectedValue(new Error("boom"));
    mocks.handleConvexError.mockReturnValue({
      code: "INVALID_API_KEY",
      message: "API key is invalid or inactive",
    });
    const response = await buildApp().request("/commerce/v1/purchases/bind", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer openiap-kit_sk_unknown",
      },
      body: "this is not json",
    });
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHORIZED");
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("never echoes submitted store evidence in GraphQL request errors", async () => {
    // graphql-js coercion messages embed the submitted variable value — an
    // unknown member on VerifyPurchaseInput would echo the whole JWS back to
    // an unauthenticated caller. SPEC.md 8: no evidence in messages, ever.
    const jws = "eyJhbGciOiJFUzI1NiJ9.SECRET_EVIDENCE_PAYLOAD.c2ln";
    const response = await post(
      buildApp(),
      "/commerce/v1/graphql",
      {
        query:
          "mutation VerifyPurchase($input: VerifyPurchaseInput!) { verifyPurchase(input: $input) { isValid } }",
        operationName: "VerifyPurchase",
        variables: { input: { store: "apple", apple: { jws }, junk: 1 } },
      },
      null,
    );
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain("SECRET_EVIDENCE_PAYLOAD");
    expect(text).not.toContain(jws);
    const body = JSON.parse(text);
    expect(body.errors[0].extensions.code).toBe("INVALID_REQUEST");
  });

  it("never echoes evidence pasted as a document literal (validation path)", async () => {
    const response = await post(
      buildApp(),
      "/commerce/v1/graphql",
      {
        query:
          'mutation { verifyPurchase(input: {store: "amazon", amazon: {receiptId: "r", userId: "u", sandbox: "LITERAL_EVIDENCE.SIG"}}) { isValid } }',
      },
      null,
    );
    const text = await response.text();
    expect(text).not.toContain("LITERAL_EVIDENCE");
    expect(JSON.parse(text).errors[0].extensions.code).toBe("INVALID_REQUEST");
  });

  it("authorizes before variable coercion: structurally invalid server input gets 401, not a field-by-field verdict", async () => {
    // graphql-js coercion runs before any resolver, so the pre-execute auth in
    // executeCommerceGraphql is what keeps SPEC.md 5 ordering on GraphQL. An
    // uncredentialed caller probing which members EntitlementsInput requires
    // must learn nothing.
    const response = await post(
      buildApp(),
      "/commerce/v1/graphql",
      {
        query:
          "query Entitlements($input: EntitlementsInput!) { entitlements(input: $input) { userId } }",
        operationName: "Entitlements",
        variables: { input: {} },
      },
      null,
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.errors[0].extensions.code).toBe("UNAUTHORIZED");
    expect(body.errors[0].message).not.toContain("userId");
  });

  it("authorizes before variable coercion with an unknown server key too", async () => {
    mocks.query.mockRejectedValue(new Error("boom"));
    mocks.handleConvexError.mockReturnValue({
      code: "INVALID_API_KEY",
      message: "API key is invalid or inactive",
    });
    const response = await post(
      buildApp(),
      "/commerce/v1/graphql",
      {
        query:
          "query Entitlements($input: EntitlementsInput!) { entitlements(input: $input) { userId } }",
        operationName: "Entitlements",
        variables: { input: {} },
      },
      "openiap-kit_sk_unknown",
    );
    const body = await response.json();
    expect(body.errors[0].extensions.code).toBe("UNAUTHORIZED");
    expect(mocks.query).toHaveBeenCalledWith("assertServerAccess", {
      apiKey: "openiap-kit_sk_unknown",
    });
  });

  it("authenticates a server read before input schema validation (GraphQL)", async () => {
    mocks.query.mockRejectedValue(new Error("boom"));
    mocks.handleConvexError.mockReturnValue({
      code: "INVALID_API_KEY",
      message: "API key is invalid or inactive",
    });
    const response = await post(
      buildApp(),
      "/commerce/v1/graphql",
      {
        query:
          "query SubscriptionStatus($input: SubscriptionStatusInput!) { subscriptionStatus(input: $input) { active } }",
        operationName: "SubscriptionStatus",
        variables: { input: { userId: "x".repeat(600) } },
      },
      "openiap-kit_sk_unknown",
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.errors[0].extensions.code).toBe("UNAUTHORIZED");
    expect(mocks.query).toHaveBeenCalledTimes(1);
    expect(mocks.query).toHaveBeenCalledWith("assertServerAccess", {
      apiKey: "openiap-kit_sk_unknown",
    });
  });

  it("answers unknown commerce paths with a protocol 404", async () => {
    const response = await buildApp().request("/commerce/v1/does-not-exist");
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("NOT_FOUND");
  });
});

describe("commerce GraphQL adapter", () => {
  beforeEach(() => {
    mocks.action.mockReset();
    mocks.mutation.mockReset();
    mocks.query.mockReset();
    mocks.handleConvexError.mockReset();
    mocks.handleConvexError.mockReturnValue(null);
  });

  it("serves the generated projection", () => {
    // operations-sdl.json.sdl is pinned byte-identical to operations.graphql
    // (the normative projection per SPEC.md 7) in the spec package's
    // operations.test.mjs, so building the served schema from it is equivalent
    // to building it from the .graphql file.
    expect(printSchema(commerceGraphqlSchema)).toBe(
      printSchema(buildSchema(operationsSdl.sdl)),
    );
    expect(commerceGraphqlSchema.getSubscriptionType()).toBeUndefined();
  });

  it("answers the standard introspection query through the real endpoint", async () => {
    // Exercise the HTTP path (bounds + validate + execute), not graphqlSync —
    // the bounds check must let a single-root-field introspection through.
    const response = await post(buildApp(), "/commerce/v1/graphql", {
      query: getIntrospectionQuery(),
      operationName: "IntrospectionQuery",
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.errors).toBeUndefined();
    expect(body.data.__schema).toBeTruthy();
  });

  it("blocks alias amplification hidden in an inline fragment", async () => {
    const response = await post(buildApp(), "/commerce/v1/graphql", {
      query:
        "query Amplify { ... on Query { a: providerCapabilities { commerceProtocolVersion } b: providerCapabilities { commerceProtocolVersion } c: providerCapabilities { commerceProtocolVersion } } }",
      operationName: "Amplify",
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data).toBeUndefined();
    expect(body.errors[0].extensions.code).toBe("INVALID_REQUEST");
    expect(body.errors[0].message).toContain("one operation field");
  });

  it("blocks alias amplification hidden in a named fragment spread", async () => {
    const response = await post(buildApp(), "/commerce/v1/graphql", {
      query:
        "query Amplify { ...F } fragment F on Query { a: providerCapabilities { commerceProtocolVersion } b: providerCapabilities { commerceProtocolVersion } }",
      operationName: "Amplify",
    });
    const body = await response.json();
    expect(body.data).toBeUndefined();
    expect(body.errors[0].extensions.code).toBe("INVALID_REQUEST");
  });

  it.each([
    ["direct", "{ __schema { types { a: description } } }"],
    ["__type", '{ __type(name: "Query") { a: description } }'],
    [
      "inline fragment",
      "{ __schema { types { ... on __Type { a: description } } } }",
    ],
    [
      "named fragment",
      "{ __schema { types { ...F } } } fragment F on __Type { a: description }",
    ],
  ])("refuses introspection aliases (%s)", async (_name, query) => {
    const response = await post(buildApp(), "/commerce/v1/graphql", { query });
    const body = await response.json();
    expect(body.data).toBeUndefined();
    expect(body.errors[0].message).toContain("does not accept aliases");
  });

  it("still accepts an alias on an operation's own fields", async () => {
    const response = await post(buildApp(), "/commerce/v1/graphql", {
      query:
        "{ caps: providerCapabilities { version: commerceProtocolVersion } }",
    });
    const body = await response.json();
    expect(body.errors).toBeUndefined();
    expect(body.data.caps.version).toEqual(expect.any(String));
  });

  it.each([
    [
      "an unused fragment",
      `{ __typename } fragment F on __Type { ${"name ".repeat(1_000)} }`,
    ],
    [
      "repeated fields with arguments",
      `{ __schema { types { ${"fields(includeDeprecated: true) { name } ".repeat(200)} } } }`,
    ],
  ])(
    "refuses an oversized document (%s) before validation",
    async (_name, query) => {
      const response = await post(buildApp(), "/commerce/v1/graphql", {
        query,
      });
      const body = await response.json();
      expect(body.data).toBeUndefined();
      expect(body.errors[0]).toEqual({
        message: "The GraphQL document does not parse",
        extensions: { code: "INVALID_REQUEST" },
      });
    },
  );

  it("rejects a request with more than one operation", async () => {
    const response = await post(buildApp(), "/commerce/v1/graphql", {
      query:
        "query A { providerCapabilities { commerceProtocolVersion } } query B { providerCapabilities { commerceProtocolVersion } }",
      operationName: "A",
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.errors[0].extensions.code).toBe("INVALID_REQUEST");
  });

  it("rejects a subscription operation at the door", async () => {
    const response = await post(buildApp(), "/commerce/v1/graphql", {
      query: "subscription { anything }",
    });
    const body = await response.json();
    expect(body.errors[0].extensions.code).toBe("INVALID_REQUEST");
    expect(body.errors[0].message).toContain("no subscriptions");
  });

  it("returns a fixed safe message, never the raw provider detail (GraphQL)", async () => {
    mocks.query.mockRejectedValue(
      new Error("ConvexHttpClient exploded at /very/private/path.ts"),
    );
    // A Convex error whose message carries diagnostic detail.
    mocks.handleConvexError.mockReturnValue({
      code: "INVALID_INPUT",
      message:
        "row subscriptions:abc123 for project proj_secret failed at :512",
    });
    const response = await post(buildApp(), "/commerce/v1/graphql", {
      query:
        "query SubscriptionStatus($input: SubscriptionStatusInput!) { subscriptionStatus(input: $input) { active } }",
      operationName: "SubscriptionStatus",
      variables: { input: { userId: "user-1" } },
    });
    const body = await response.json();
    expect(body.errors[0].extensions.code).toBe("INVALID_REQUEST");
    expect(body.errors[0].message).toBe("The request is invalid");
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("subscriptions:abc123");
    expect(serialized).not.toContain("proj_secret");
    expect(serialized).not.toContain("private/path");
  });

  it("refuses a verification credential on a server operation", async () => {
    const response = await post(
      buildApp(),
      "/commerce/v1/graphql",
      {
        query:
          "mutation EraseUser($input: EraseUserInput!) { eraseUser(input: $input) { accepted } }",
        operationName: "EraseUser",
        variables: { input: { userId: "user-1" } },
      },
      CLIENT_KEY,
    );
    const body = await response.json();
    expect(body.errors[0].extensions.code).toBe("FORBIDDEN");
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  // The two bindings must return the same protocol code for the same input
  // (SPEC.md 8). GraphQL scalar coercion does not check the generated schema's
  // patterns and bounds, so the binding runs the same Ajv validation REST does.
  it("rejects a value-space violation with INVALID_REQUEST, matching REST", async () => {
    const badStore = {
      query:
        "mutation VerifyPurchase($input: VerifyPurchaseInput!) { verifyPurchase(input: $input) { isValid } }",
      operationName: "VerifyPurchase",
      variables: { input: { store: "APPLE", apple: { jws: "x".repeat(200) } } },
    };
    const gql = await post(
      buildApp(),
      "/commerce/v1/graphql",
      badStore,
      CLIENT_KEY,
    );
    const gqlBody = await gql.json();
    expect(gqlBody.errors[0].extensions.code).toBe("INVALID_REQUEST");

    const rest = await post(
      buildApp(),
      "/commerce/v1/purchases/verify",
      { store: "APPLE", apple: { jws: "x".repeat(200) } },
      CLIENT_KEY,
    );
    expect(rest.status).toBe(400);
    expect((await rest.json()).error.code).toBe("INVALID_REQUEST");
    expect(mocks.action).not.toHaveBeenCalled();
  });

  it("rejects an empty JWS with INVALID_REQUEST rather than forwarding it", async () => {
    const response = await post(
      buildApp(),
      "/commerce/v1/graphql",
      {
        query:
          "mutation VerifyPurchase($input: VerifyPurchaseInput!) { verifyPurchase(input: $input) { isValid } }",
        operationName: "VerifyPurchase",
        variables: { input: { store: "apple", apple: { jws: "" } } },
      },
      CLIENT_KEY,
    );
    expect((await response.json()).errors[0].extensions.code).toBe(
      "INVALID_REQUEST",
    );
    expect(mocks.action).not.toHaveBeenCalled();
  });

  it("caps a single request to one root field, blocking alias amplification", async () => {
    const aliases = Array.from(
      { length: 5 },
      (_unused, index) =>
        `a${index}: entitlements(input: {userId: "user-1"}) { userId }`,
    ).join(" ");
    const response = await post(buildApp(), "/commerce/v1/graphql", {
      query: `query Amplify { ${aliases} }`,
      operationName: "Amplify",
    });
    const body = await response.json();
    expect(body.errors[0].extensions.code).toBe("INVALID_REQUEST");
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("answers every GraphQL failure with HTTP 200 (single status policy)", async () => {
    // SPEC.md 7: the GraphQL binding's operation and request-level failures are
    // HTTP 200 with the code in extensions — an oversized body included, so the
    // endpoint never splits its own status contract (429 vs 200).
    const oversized = await post(buildApp(), "/commerce/v1/graphql", {
      query: `query { providerCapabilities { commerceProtocolVersion } } # ${"x".repeat(40_000)}`,
    });
    expect(oversized.status).toBe(200);
    const body = await oversized.json();
    expect(body.errors[0].extensions.code).toBe("INVALID_REQUEST");
  });

  it("rejects an exponential fragment DAG in bounded time (no CPU blowup)", async () => {
    // f0 spreads f1 twice, f1 spreads f2 twice … — naive full expansion is
    // 2^N. A ~1.3 KB request must be rejected in milliseconds, not seconds.
    const depth = 24;
    let query =
      "query Dos { providerCapabilities { commerceProtocolVersion ...f0 } }\n";
    for (let i = 0; i < depth; i += 1) {
      const next =
        i + 1 < depth ? `...f${i + 1} ...f${i + 1}` : "commerceProtocolVersion";
      query += `fragment f${i} on ProviderCapabilities { ${next} }\n`;
    }
    const start = performance.now();
    const response = await post(buildApp(), "/commerce/v1/graphql", {
      query,
      operationName: "Dos",
    });
    const elapsedMs = performance.now() - start;
    const body = await response.json();
    expect(body.data).toBeUndefined();
    expect(body.errors[0].extensions.code).toBe("INVALID_REQUEST");
    expect(elapsedMs).toBeLessThan(250);
    expect(mocks.query).not.toHaveBeenCalled();
  });
});

// The verify admission (replay burst + in-flight cap + stable-failure cooldown)
// must apply on BOTH bindings, since verifyPurchase reaches the same
// store-hitting Convex actions as /v1. These use the process-global replay
// store, so each test uses a distinct payload to stay isolated.
describe("commerce verify admission on both bindings", () => {
  let tokenSeq = 0;
  const uniqueToken = () =>
    `admission-google-token-${(tokenSeq += 1)}-${"z".repeat(30)}`;

  beforeEach(() => {
    mocks.action.mockReset();
    mocks.mutation.mockReset();
    mocks.query.mockReset();
    mocks.handleConvexError.mockReset();
    mocks.handleConvexError.mockReturnValue(null);
    mocks.action.mockResolvedValue({
      isValid: true,
      state: "ENTITLED",
      productId: "premium.monthly",
      environment: "Production",
    });
  });

  const restVerify = (app: Hono, token: string) =>
    post(
      app,
      "/commerce/v1/purchases/verify",
      { store: "google", google: { purchaseToken: token } },
      CLIENT_KEY,
    );
  const gqlVerify = (app: Hono, token: string) =>
    post(
      app,
      "/commerce/v1/graphql",
      {
        query:
          "mutation VerifyPurchase($input: VerifyPurchaseInput!) { verifyPurchase(input: $input) { isValid } }",
        operationName: "VerifyPurchase",
        variables: {
          input: { store: "google", google: { purchaseToken: token } },
        },
      },
      CLIENT_KEY,
    );

  it("keeps source-cutover failures as errors and refunds replay on both bindings", async () => {
    vi.stubEnv("IAPKIT_VERIFICATION_SOURCE_SECRET", undefined);
    mocks.handleConvexError.mockImplementation((error: unknown) =>
      error instanceof ReceiptVerificationError
        ? {
            code: error.errorCode,
            message: error.errorMessage,
            retryAfterSec: error.retryAfterSec,
          }
        : null,
    );
    const app = buildApp();
    const token = uniqueToken();
    for (let attempt = 0; attempt < 32; attempt++) {
      const rest = await restVerify(app, token);
      expect(rest.status).toBe(502);
      expect(rest.headers.get("retry-after")).toBeNull();
      expect((await rest.json()).error.code).toBe("VERIFICATION_FAILED");
      const gql = await gqlVerify(app, token);
      expect(gql.status).toBe(200);
      expect((await gql.json()).errors[0].extensions.code).toBe(
        "VERIFICATION_FAILED",
      );
    }
    expect(mocks.action).not.toHaveBeenCalled();
    vi.stubEnv("IAPKIT_VERIFICATION_SOURCE_SECRET", "f".repeat(64));
    expect((await restVerify(app, token)).status).toBe(200);
    expect((await (await gqlVerify(app, token)).json()).errors).toBeUndefined();
    expect(mocks.action).toHaveBeenCalledTimes(2);
  });

  it("applies the per-payload replay burst cap to the GraphQL binding", async () => {
    const app = buildApp();
    const token = uniqueToken();
    // Replay guard capacity is 30 per (key, payload). Attempt 31 must be denied.
    let lastBody: { errors?: Array<{ extensions: { code: string } }> } = {};
    for (let attempt = 0; attempt < 31; attempt += 1) {
      lastBody = await (await gqlVerify(app, token)).json();
    }
    expect(lastBody.errors?.[0].extensions.code).toBe("RATE_LIMITED");
  });

  it("shares one replay bucket across REST and GraphQL for the same receipt", async () => {
    const app = buildApp();
    const token = uniqueToken();
    // Spend 30 tokens over REST, then the first GraphQL attempt is denied —
    // proving both bindings key the same bucket.
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const res = await restVerify(app, token);
      expect(res.status).toBe(200);
    }
    const gql = await (await gqlVerify(app, token)).json();
    expect(gql.errors?.[0].extensions.code).toBe("RATE_LIMITED");
  });

  it("keeps a Microsoft product mismatch from blocking the right product", async () => {
    const app = buildApp();
    const collectionsKey = `${"a".repeat(60)}.${"b".repeat(60)}.mismatch`;
    const verify = (productId: string) =>
      post(
        app,
        "/commerce/v1/purchases/verify",
        {
          store: "microsoft",
          microsoft: {
            productId,
            storeProductId: "9UNITSTORE02",
            collectionsKey,
          },
        },
        CLIENT_KEY,
      );
    mocks.action.mockResolvedValue({
      isValid: false,
      state: "INAUTHENTIC",
      productId: "premium",
    });
    expect((await verify("basic")).status).toBe(200);
    expect((await verify("basic")).status).toBe(429);
    mocks.action.mockResolvedValue({
      isValid: true,
      state: "ENTITLED",
      productId: "premium",
    });
    const right = await verify("premium");
    expect(right.status).toBe(200);
    expect((await right.json()).isValid).toBe(true);
  });

  it("arms the stable-failure cooldown on both bindings", async () => {
    const app = buildApp();
    const token = uniqueToken();
    // A store verdict that is a stable rejection (INAUTHENTIC) must arm the
    // negative cooldown so the next same-payload verify is short-circuited —
    // this was never recorded on the commerce surface before.
    mocks.action.mockResolvedValue({
      isValid: false,
      state: "INAUTHENTIC",
      stableRejection: true,
    });
    const first = await restVerify(app, token);
    expect(first.status).toBe(200);
    expect((await first.json()).isValid).toBe(false);

    // The next attempt for the same payload — on the OTHER binding — is denied
    // by the cooldown before reaching the store again, carrying the retry hint
    // in the GraphQL error extensions (SPEC.md 7: operation failure is 200).
    mocks.action.mockClear();
    const secondResponse = await gqlVerify(app, token);
    expect(secondResponse.status).toBe(200);
    const second = await secondResponse.json();
    expect(second.errors?.[0].extensions.code).toBe("RATE_LIMITED");
    expect(second.errors?.[0].extensions.retryAfterSec).toBeGreaterThan(0);
    expect(mocks.action).not.toHaveBeenCalled();
  });

  it("returns the retry hint as a REST Retry-After header on cooldown", async () => {
    const app = buildApp();
    const token = uniqueToken();
    mocks.action.mockResolvedValue({
      isValid: false,
      state: "INAUTHENTIC",
      stableRejection: true,
    });
    await restVerify(app, token);
    mocks.action.mockClear();
    const second = await restVerify(app, token);
    expect(second.status).toBe(429);
    expect(Number(second.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await second.json()).error.code).toBe("RATE_LIMITED");
    expect(mocks.action).not.toHaveBeenCalled();
  });

  it("never arms the cooldown for a valid verdict, even in a stable-looking state", async () => {
    const app = buildApp();
    const token = uniqueToken();
    // isValid: true must never arm the cooldown, regardless of the state token.
    mocks.action.mockResolvedValue({
      isValid: true,
      state: "EXPIRED",
      stableRejection: true,
    });
    const first = await restVerify(app, token);
    expect((await first.json()).isValid).toBe(true);
    mocks.action.mockClear();
    mocks.action.mockResolvedValue({ isValid: true, state: "EXPIRED" });
    const second = await restVerify(app, token);
    expect(second.status).toBe(200); // not RATE_LIMITED
    expect(mocks.action).toHaveBeenCalled();
  });

  it("does not cool down Horizon, whose ownership can flip immediately", async () => {
    const app = buildApp();
    const userId = `hz-${(tokenSeq += 1)}`;
    const horizonVerify = () =>
      post(
        app,
        "/commerce/v1/purchases/verify",
        { store: "horizon", horizon: { userId, sku: "premium.addon" } },
        CLIENT_KEY,
      );
    // A stable INAUTHENTIC on Horizon must stay retryable.
    mocks.action.mockResolvedValue({
      isValid: false,
      state: "INAUTHENTIC",
      stableRejection: true,
    });
    await horizonVerify();
    mocks.action.mockClear();
    mocks.action.mockResolvedValue({ isValid: true, state: "ENTITLED" });
    const second = await horizonVerify();
    expect(second.status).toBe(200);
    expect((await second.json()).isValid).toBe(true);
    expect(mocks.action).toHaveBeenCalled();
  });

  it("keys the Amazon replay bucket on sandbox so a sandbox failure spares production", async () => {
    const app = buildApp();
    const userId = `az-${(tokenSeq += 1)}`;
    const receiptId = `receipt-${(tokenSeq += 1)}-${"9".repeat(10)}`;
    const amazonVerify = (sandbox: boolean) =>
      post(
        app,
        "/commerce/v1/purchases/verify",
        { store: "amazon", amazon: { userId, receiptId, sandbox } },
        CLIENT_KEY,
      );
    // A stable failure in sandbox arms its own bucket…
    mocks.action.mockResolvedValue({
      isValid: false,
      state: "INAUTHENTIC",
      stableRejection: true,
    });
    await amazonVerify(true);
    // …and must NOT block the production request for the same receipt id.
    mocks.action.mockClear();
    mocks.action.mockResolvedValue({ isValid: true, state: "ENTITLED" });
    const prod = await amazonVerify(false);
    expect(prod.status).toBe(200);
    expect((await prod.json()).isValid).toBe(true);
    expect(mocks.action).toHaveBeenCalled();
  });

  // The same receipt through the /v1 replay guard, which shares the bucket.
  const v1ReplayStatus = async (token: string) => {
    const v1 = new Hono<{ Variables: { apiKeyHash: string } }>();
    v1.use("*", async (c, next) => {
      c.set("apiKeyHash", hashApiKey(CLIENT_KEY));
      await next();
    });
    v1.post(
      "/verify",
      replayGuardMiddleware({
        getPayload: () => ({ store: "google", purchaseToken: token }),
      }),
      (c) => c.json({ isValid: true }, 200),
    );
    return (await v1.request("/verify", { method: "POST" })).status;
  };

  it("does not charge store outages, so the payload still verifies on /v1 afterwards", async () => {
    const app = buildApp();
    const token = uniqueToken();
    mocks.action.mockRejectedValue(new Error("store down"));
    mocks.handleConvexError.mockReturnValue({
      code: "PLAY_STORE_VERIFICATION_FAILED",
      message: "Google Play did not respond",
      retryAfterSec: 5,
    });
    // Exactly the 30-token budget: charged attempts would leave /v1 nothing.
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const response = await restVerify(app, token);
      expect(response.status).toBe(502);
      expect((await response.json()).error.code).toBe("VERIFICATION_FAILED");
      // The protocol defines Retry-After for RATE_LIMITED only.
      expect(response.headers.get("Retry-After")).toBeNull();
    }
    expect(await v1ReplayStatus(token)).toBe(200);
  });

  it("still charges failures that are not outages, on both surfaces", async () => {
    const app = buildApp();
    const token = uniqueToken();
    mocks.action.mockRejectedValue(new Error("misconfigured"));
    mocks.handleConvexError.mockReturnValue({
      code: "PROJECT_ANDROID_PACKAGE_NAME_NOT_CONFIGURED",
      message: "Android package name is not configured",
    });
    for (let attempt = 0; attempt < 30; attempt += 1)
      expect((await restVerify(app, token)).status).not.toBe(429);
    const denied = await restVerify(app, token);
    expect(denied.status).toBe(429);
    expect((await denied.json()).error.code).toBe("RATE_LIMITED");
    // /v1 sees the same spent bucket.
    expect(await v1ReplayStatus(token)).toBe(429);
  });

  it("charges a store-side RATE_LIMITED, so the payload bucket still runs out", async () => {
    const app = buildApp();
    const token = uniqueToken();
    mocks.action.mockRejectedValue(new Error("limited"));
    // RATE_LIMITED also carries retryAfterSec, but it is a verdict, not an outage.
    mocks.handleConvexError.mockReturnValue({
      code: "RATE_LIMITED",
      message: "Too many verifications",
      retryAfterSec: 1,
    });
    for (let attempt = 0; attempt < 30; attempt += 1)
      expect((await restVerify(app, token)).status).toBe(429);
    expect(mocks.action).toHaveBeenCalledTimes(30);

    // The payload bucket denies the next attempt before it reaches the store.
    expect((await restVerify(app, token)).status).toBe(429);
    expect(mocks.action).toHaveBeenCalledTimes(30);
  });
});

describe("commerce entitlement rechecks", () => {
  beforeEach(() => {
    mocks.action.mockReset();
    mocks.mutation.mockReset();
    mocks.query.mockReset();
    mocks.handleConvexError.mockReset();
    mocks.handleConvexError.mockReturnValue(null);
  });

  it("reports an exhausted recheck budget as 429 with the retry hint", async () => {
    mocks.action.mockRejectedValue(new Error("limited"));
    mocks.handleConvexError.mockReturnValue({
      code: "RATE_LIMITED",
      message: "Too many entitlement rechecks",
      retryAfterSec: 4,
    });
    const response = await buildApp().request(
      "/commerce/v1/entitlements?userId=user-1",
      { headers: { Authorization: `Bearer ${SERVER_KEY}` } },
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("4");
    expect((await response.json()).error.code).toBe("RATE_LIMITED");
  });
});

// Synthetic service credential for this isolated verification transport fixture.
beforeEach(() =>
  vi.stubEnv("IAPKIT_VERIFICATION_SOURCE_SECRET", "f".repeat(64)),
);
afterEach(() => vi.unstubAllEnvs());
