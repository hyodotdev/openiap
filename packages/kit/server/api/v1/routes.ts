import { withVerificationSource } from "../../../convex/purchases/verificationSource";
import { Hono } from "hono";
import type { Context } from "hono";
import { cors } from "hono/cors";
import { html, raw } from "hono/html";
import { describeRoute, openAPIRouteHandler, resolver } from "hono-openapi";
import * as crypto from "node:crypto";
import * as util from "node:util";

import { api } from "@/convex";

import { verifyPurchaseInputSchema } from "./route-input-schemas";
import { client, handleConvexError } from "../../convex";
import {
  apiErrorResponseSchema,
  FALLBACK_PURCHASE_STATE,
  microsoftServiceTicketsResponseSchema,
  verifyPurchaseSuccessResponseSchema,
} from "./route-response-schemas";
import {
  verificationResult,
  type VerificationReceipt,
} from "./verification-result";
import { verificationJobRoutes } from "./verification-jobs";
import {
  apiKeyMiddleware,
  browserSafeApiKeyMiddleware,
  publishableApiKeyMiddleware,
} from "./middleware";
import { getRequestIp, multiAxisRateLimitMiddleware } from "./rate-limit";
import {
  isStableRejection,
  isStoreOutageError,
  replayGuardMiddleware,
} from "./replay-guard";
import { inFlightLimitMiddleware } from "./in-flight-limit";
import { requestLoggerMiddleware } from "./request-logger";
import { validator } from "./validator";
import { externalCheckoutRoutes } from "./external-checkouts";
import { webhooksRoutes } from "./webhooks";
import { subscriptionsRoutes } from "./subscriptions";
import { offeringsRoutes } from "./offerings";
import { productsRoutes } from "./products";
import { operationsRoutes } from "./operations";

// Context variables the middleware chain sets, typed so handlers need no casts.
type V1AppVariables = {
  // apiKeyMiddleware
  apiKey: string;
  // rate-limit middleware
  apiKeyHash: string;
  // request-logger middleware
  corrId: string;
  // in-flight limit → replay guard
  verifyCapacityRejected?: boolean;
  // verify-purchase handler → request-logger
  verifyOutcome: {
    isValid: boolean;
    state: string;
    stableRejection?: boolean;
  };
  // verify-purchase handler → replay guard
  verifyReceipt?: VerificationReceipt;
  // replay guard → request-logger
  verifyReplayed?: boolean;
};

const app = new Hono<{ Variables: V1AppVariables }>();

const DEV_BASE_URL = "http://localhost:3000";
const PROD_BASE_URL = "https://kit.openiap.dev";

const specUrl =
  process.env.APP_ENV === "development"
    ? `${DEV_BASE_URL}/v1/openapi`
    : `${PROD_BASE_URL}/v1/openapi`;

const REDOC_SCRIPT_URL =
  "https://cdn.redoc.ly/redoc/v3.0.0-rc.0/redoc.standalone.js";
const REDOC_SCRIPT_INTEGRITY =
  "sha384-6A0kxuGK8Gz188H91eR7PQfgL61lrhJnm0Km5agIdh4ww0brukziJnuv/0pgSJFm";

// Redoc reads cookies and web storage, which throw in a sandboxed page.
const REDOC_STORAGE_SHIM = `
Object.defineProperty(document, "cookie", { get: () => "", set() {} });
for (const name of ["localStorage", "sessionStorage"]) {
  const items = new Map();
  Object.defineProperty(window, name, {
    value: {
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => void items.set(key, String(value)),
      removeItem: (key) => void items.delete(key),
      clear: () => items.clear(),
      key: (index) => [...items.keys()][index] ?? null,
      get length() { return items.size; },
    },
  });
}`;

const redocShimHash = crypto
  .createHash("sha256")
  .update(REDOC_STORAGE_SHIM)
  .digest("base64");

// The sandbox keeps the page in an opaque origin that cannot read the
// dashboard's stored sign-in tokens; popups and downloads serve its links.
const REDOC_CONTENT_SECURITY_POLICY = `sandbox allow-scripts allow-popups allow-downloads; script-src 'sha256-${redocShimHash}' ${REDOC_SCRIPT_URL}`;

/**
 * Redoc UI with API documentation.
 */
app.get("", (c) => {
  c.header("Content-Security-Policy", REDOC_CONTENT_SECURITY_POLICY);
  return c.html(html`
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>IAPKit</title>
        <style>
          body {
            margin: 0;
            padding: 0;
          }
        </style>
      </head>
      <body>
        ${raw(`<script>${REDOC_STORAGE_SHIM}</script>`)}
        <redoc spec-url="${specUrl}"></redoc>
        <script
          type="module"
          src="${REDOC_SCRIPT_URL}"
          integrity="${REDOC_SCRIPT_INTEGRITY}"
          crossorigin="anonymous"
        ></script>
      </body>
    </html>
  `);
});

const servers =
  process.env.APP_ENV === "development"
    ? [{ url: `${DEV_BASE_URL}/v1`, description: "Development" }]
    : [{ url: `${PROD_BASE_URL}/v1`, description: "Production" }];

/**
 * Open API specification.
 */
app.get(
  "/openapi",
  // The sandboxed Redoc page fetches this from an opaque origin.
  async (c, next) => {
    c.header("Access-Control-Allow-Origin", "*");
    await next();
  },
  openAPIRouteHandler(app, {
    documentation: {
      info: {
        title: "IAPKit",
        version: "1.0.0",
        description: "API for verifying in-app purchases.",
      },
      servers,
      components: {
        securitySchemes: {
          apiKey: {
            description:
              "API key for authentication. Must be provided in the Authorization header in the format 'Bearer api-key'.",
            type: "http",
            scheme: "bearer",
          },
        },
      },
      security: [{ apiKey: [] }],
    },
  }),
);

// Headers on every /purchase/verify response, declared so the OpenAPI spec
// (Redoc at /v1) shows clients what to build retry logic on.
const commonResponseHeaders = {
  "X-Correlation-Id": {
    description:
      "Unique identifier for this request. Quote in support tickets so we can locate the matching log line.",
    schema: { type: "string" as const, format: "uuid" },
  },
  "X-RateLimit-Limit": {
    description:
      "Maximum number of weighted requests allowed by the currently reported bucket. Successful responses report the API-key bucket; 429 responses report the rejecting key, source-IP, or process bucket.",
    schema: { type: "integer" as const },
  },
  "X-RateLimit-Remaining": {
    description:
      "Requests remaining in the current bucket. Reaches 0 just before a 429 is returned.",
    schema: { type: "integer" as const },
  },
  "X-RateLimit-Scope": {
    description:
      "Present on rate-limited responses. Identifies the rejecting in-memory bucket: `key`, `ip`, or `global` (one Fly process).",
    schema: {
      type: "string" as const,
      enum: ["key", "ip", "global"],
    },
  },
};

const concurrencyResponseHeaders = {
  "X-Concurrency-Limit": {
    description:
      "Maximum concurrent verification handlers for the axis named by `X-Concurrency-Scope`.",
    schema: { type: "integer" as const, minimum: 1 },
  },
  "X-Concurrency-Remaining": {
    description:
      "Verification slots remaining on the reported axis when this request entered the guard.",
    schema: { type: "integer" as const, minimum: 0 },
  },
  "X-Concurrency-Scope": {
    description:
      "Concurrency axis reported by these headers: `key` for one API key, `ip` for one trusted source IP, or `global` for this process.",
    schema: {
      type: "string" as const,
      enum: ["key", "ip", "global"],
    },
  },
};

const verifyPurchaseRouteDescription = describeRoute({
  operationId: "verifyPurchase",
  description:
    "Verify an in-app purchase.\n\n" +
    "Supported request shapes (discriminated on `store`):\n" +
    '  • Apple  — `{ store: "apple",   jws, expectedProductId? }`\n' +
    '  • Google — `{ store: "google",  purchaseToken, expectedProductId? }`\n' +
    '  • Horizon — `{ store: "horizon", userId, sku, sandbox? }` (Meta Quest;' +
    " IAPKit holds the App ID + App Secret and composes" +
    " `OC|APP_ID|APP_SECRET` server-side; `sandbox` is the app's own" +
    " label: true shows the purchase as Sandbox, false clears it)\n" +
    '  • Amazon — `{ store: "amazon", userId, receiptId, sandbox?, expectedProductId? }`' +
    " (Amazon Appstore SDK RVS; IAPKit holds the shared secret; sandbox " +
    "requires an explicit project opt-in)\n" +
    '  • Stripe — `{ store: "stripe", checkoutSessionId, expectedProductId? }`' +
    " (hosted checkout; IAPKit reads the Checkout Session with the" +
    " project's Stripe key)\n" +
    '  • Paddle — `{ store: "paddle", transactionId, expectedProductId? }`' +
    " (hosted checkout; IAPKit reads the transaction with the project's" +
    " Paddle key)\n" +
    '  • Microsoft — `{ store: "microsoft", productId, storeProductId, collectionsKey, purchaseKey? }`' +
    " (Store ID keys the app makes with tickets from" +
    " `POST /v1/microsoft/service-tickets`; a subscription also needs" +
    " `purchaseKey`)\n\n" +
    "`expectedProductId` is optional for Apple / Google / Amazon / Stripe / " +
    "Paddle. When present, " +
    "IAPKit compares it against the product id verified by the upstream " +
    'store and returns `isValid: false`, `state: "INAUTHENTIC"` on ' +
    "mismatch without changing the persisted store verdict; for Stripe and " +
    "Paddle a purchase that names no product is a mismatch too. Microsoft's " +
    "`productId` is checked the same way against the Store's add-on for " +
    "`storeProductId`, except a subscription, which the Store names only by " +
    "its Store ID: that verdict carries no `productId`. Successful " +
    "responses include `productId` when the store " +
    "response exposes one; for Horizon this is the checked `sku`.\n\n" +
    "Set `includeClientPayload: true` on Apple or Google requests to " +
    "attach the matching public product payload when the receipt is valid " +
    "and the product is present in IAPKit's live catalog. The field is " +
    "omitted by default, for invalid receipts, missing/Removed products, Draft " +
    "products on app-facing publishable keys, " +
    "and Horizon or Amazon requests. Client payloads are public app data, " +
    "not secrets or server-authoritative entitlement rules.\n\n" +
    "Set `includeTransactionDetails: true` to add `transactionId`, " +
    "`originalTransactionId`, `expiresAt`, the checkout account id " +
    "(`appAccountToken` on Apple, Stripe, Paddle and Microsoft; " +
    "`obfuscatedAccountId` on Google Play), " +
    "`commerceEnvironment` and " +
    "`correlationId`, to match a verification with commerce events. A rejection " +
    "also carries `finalVerdict`: true when retrying the same evidence " +
    "will not change it. Apple returns " +
    "the transaction ids; Google returns its order id as `transactionId`; " +
    "Stripe, Paddle and Microsoft return the payment (PaymentIntent or " +
    "Checkout Session, Paddle transaction, Store transaction or " +
    "recurrence), so grant once per `transactionId`. A Stripe session id " +
    "or a Store ID key verifies for whoever holds it, so grant only to the " +
    "account `appAccountToken` names. On Paddle the buyer can edit that " +
    "value, so it can only rule a purchase out: grant from your own record " +
    "of which account started the transaction; " +
    "`expiresAt` is set for subscriptions only. Without the flag the body " +
    "is unchanged. Raw JWS, tokens and receipts are never returned.\n\n" +
    "Rate limit: each Fly process enforces bounded, in-memory token buckets " +
    "for API key (600-request burst, 600 req/min sustained), source IP " +
    "(600-request burst, 300 req/min sustained), and the whole process " +
    "(5,000-request burst, 6,000 req/min sustained). Random identifiers " +
    "cannot grow these stores without bound because key/IP entries use " +
    "TTL cleanup and LRU eviction. With multiple machines, these limits " +
    "multiply by machine count; Convex deployment usage limits remain the " +
    "cross-machine cost brake. In addition, per-(API key, payload) " +
    "replay-guard: the same receipt can be submitted at most 30 times " +
    "in a burst and ~1/min sustained — cache the previous result on " +
    "your side. Expensive verification work is also bounded to 8 " +
    "concurrent requests per API key, 16 per source IP, and 32 per " +
    "process by default; " +
    "excess work returns " +
    "HTTP 503 `SERVICE_BUSY` instead of queueing request bodies in memory. " +
    "Exceeding a token or replay limit returns HTTP 429 with a `Retry-After` " +
    "header. Responses that pass bearer-token shape validation (2xx, " +
    "downstream 4xx, 429, 503) carry `X-RateLimit-Limit`, " +
    "`X-RateLimit-Remaining`, and " +
    "`X-Correlation-Id`. 401 / 403 responses from the auth layer run " +
    "before the rate-limit middleware and do not include those " +
    "headers. A 429 also carries `X-RateLimit-Scope` (`key`, `ip`, or " +
    "`global`).\n\n" +
    "Input size caps: request body ≤ 32 KB, `jws` ≤ 16,000 chars, " +
    "`purchaseToken` ≤ 2,000 chars, `expectedProductId` ≤ 256 chars, " +
    "Meta `userId` ≤ 256 chars, `sku` ≤ 256 chars. " +
    "Amazon `userId` ≤ 512 chars and `receiptId` ≤ 4,096 chars. " +
    "Stripe `checkoutSessionId` is `cs_test_` or `cs_live_` plus 10–250 " +
    "letters or digits; Paddle `transactionId` is `txn_` plus 26 lowercase " +
    "letters or digits. Microsoft `productId` ≤ 256 chars, " +
    "`storeProductId` exactly 12 uppercase letters or digits, and " +
    "`collectionsKey` / `purchaseKey` 100–8,000 chars. " +
    "Oversized fields return `400 INVALID_INPUT`; oversized request " +
    "bodies return `413 PAYLOAD_TOO_LARGE`. Neither hits the upstream store.",
  security: [{ apiKey: [] }],
  responses: {
    200: {
      description:
        "Successful verification. A repeat of a receipt rejected in the " +
        "last 5 minutes gets that verdict again without the concurrency " +
        "guard, so it carries no `X-Concurrency-*` headers.",
      headers: {
        ...commonResponseHeaders,
        ...concurrencyResponseHeaders,
      },
      content: {
        "application/json": {
          schema: resolver(verifyPurchaseSuccessResponseSchema),
        },
      },
    },
    400: {
      description:
        "Verification failed — malformed body, unknown store, or input exceeds size cap (`INVALID_INPUT`), or a well-formed API key that fails project lookup (`INVALID_API_KEY`).",
      headers: commonResponseHeaders,
      content: {
        "application/json": {
          schema: resolver(apiErrorResponseSchema),
        },
      },
    },
    413: {
      description:
        "Request body exceeds the 32 KB edge cap (`PAYLOAD_TOO_LARGE`).",
      headers: commonResponseHeaders,
      content: {
        "application/json": {
          schema: resolver(apiErrorResponseSchema),
        },
      },
    },
    401: {
      description: "Missing bearer token",
      content: {
        "application/json": {
          schema: resolver(apiErrorResponseSchema),
        },
      },
    },
    403: {
      description:
        "Malformed bearer token or wrong scheme (format check only), or a secret `openiap-kit_sk_` key on a request with an `Origin` header (`SECRET_KEY_NOT_ALLOWED`): pages verify with a publishable key.",
      content: {
        "application/json": {
          schema: resolver(apiErrorResponseSchema),
        },
      },
    },
    429: {
      description:
        "Request rejected by a rate limit. Three shapes:\n\n" +
        "  • `RATE_LIMITED` — the API-key, source-IP, or whole-process " +
        "bucket is empty. `X-RateLimit-Scope` names the rejecting axis; " +
        "retry after the seconds in `Retry-After`.\n" +
        "  • `DUPLICATE_PAYLOAD` — too many verifications for the exact " +
        "same receipt from this API key (burst 30, sustained ~1/min). " +
        "Cache the previous result on your side or back off per " +
        "`Retry-After`.\n" +
        "  • `REPEATED_FAILURE` — rare: the exact same receipt was just " +
        "rejected and IAPKit kept no verdict to repeat. For 5 minutes " +
        "after a final rejection (`finalVerdict: true`), a repeat of that " +
        "payload gets the same verdict again (200) without asking the " +
        "store. Retry after " +
        "`Retry-After`.\n\n" +
        "Response body: `{ errors: [{ code, message, path? }] }`.",
      headers: {
        ...commonResponseHeaders,
        "Retry-After": {
          description:
            "Seconds to wait before retrying. The exact meaning depends on which guard rejected the request: for `RATE_LIMITED` it is when the key, IP, or process bucket will have a token; for `DUPLICATE_PAYLOAD` it is when the per-(key, payload) bucket refills; for `REPEATED_FAILURE` it is when the 5-minute negative cooldown elapses.",
          schema: { type: "integer" as const, minimum: 1 },
        },
      },
      content: {
        "application/json": {
          schema: resolver(apiErrorResponseSchema),
        },
      },
    },
    503: {
      description:
        "Shared verification capacity is temporarily full (`SERVICE_BUSY`), " +
        "or the store did not answer (its usual store error code, with " +
        "`retryAfterSec`). Retry after the seconds in `Retry-After` with " +
        "jittered backoff. Sustained high-volume applications should " +
        "contact OpenIAP before launch or self-host for dedicated capacity.",
      headers: {
        "X-Correlation-Id": commonResponseHeaders["X-Correlation-Id"],
        "X-RateLimit-Limit": commonResponseHeaders["X-RateLimit-Limit"],
        "X-RateLimit-Remaining": commonResponseHeaders["X-RateLimit-Remaining"],
        ...concurrencyResponseHeaders,
        "Retry-After": {
          description: "Seconds to wait before retrying with jittered backoff.",
          schema: { type: "integer" as const, minimum: 1 },
        },
      },
      content: {
        "application/json": {
          schema: resolver(apiErrorResponseSchema),
        },
      },
    },
    500: {
      description: "Unknown error",
      headers: {
        "X-Correlation-Id": commonResponseHeaders["X-Correlation-Id"],
        "X-RateLimit-Limit": commonResponseHeaders["X-RateLimit-Limit"],
        "X-RateLimit-Remaining": commonResponseHeaders["X-RateLimit-Remaining"],
        ...concurrencyResponseHeaders,
      },
      content: {
        "application/json": {
          schema: resolver(apiErrorResponseSchema),
        },
      },
    },
  },
});

type VerifyPurchaseJson = {
  includeClientPayload?: boolean;
  includeTransactionDetails?: boolean;
} & (
  | { store: "apple"; jws: string; expectedProductId?: string }
  | { store: "google"; purchaseToken: string; expectedProductId?: string }
  | { store: "horizon"; userId: string; sku: string; sandbox?: boolean }
  | {
      store: "amazon";
      userId: string;
      receiptId: string;
      sandbox?: boolean;
      expectedProductId?: string;
    }
  | { store: "stripe"; checkoutSessionId: string; expectedProductId?: string }
  | { store: "paddle"; transactionId: string; expectedProductId?: string }
  | {
      store: "microsoft";
      productId: string;
      storeProductId: string;
      collectionsKey: string;
      purchaseKey?: string | null;
    }
);

// Types `c.req.valid("json")` for this route so the handler needs no cast;
// declaring `in` and `out` keeps validator → handler type-checked.
type VerifyPurchaseInput = {
  in: { json: VerifyPurchaseJson };
  out: { json: VerifyPurchaseJson };
};

type VerifyContext = Context<
  { Variables: V1AppVariables },
  string,
  VerifyPurchaseInput
>;

// Answers with a store's verdict, or with the rejection the replay guard kept.
const sendReceiptResponse = async (
  c: VerifyContext,
  store: VerifyPurchaseJson["store"],
  receipt: VerificationReceipt,
) => {
  const setOutcome = (outcome: V1AppVariables["verifyOutcome"]) => {
    c.set("verifyOutcome", outcome);
  };
  const { stableRejection } = receipt;
  const outcome = {
    isValid: receipt.isValid,
    state: receipt.state,
    ...(stableRejection !== undefined ? { stableRejection } : {}),
  };
  setOutcome(outcome);

  const contract = await verificationResult({
    apiKey: c.var.apiKey,
    store,
    receipt,
    input: c.req.valid("json"),
    correlationId: c.var.corrId,
  });
  if (contract.violations.length > 0) {
    // Field names only — never values.
    console.error(
      "[purchase/verify] RESPONSE_CONTRACT_VIOLATION: store=%s fields=%s",
      store,
      contract.violations.join(","),
    );
  }
  if (!contract.ok) {
    // Reset only the reported verdict. The rejection's stability is resolved
    // first, because `state` is about to be overwritten and the replay guard
    // derives the cooldown from it. Defect-only path: Convex pins isValid.
    setOutcome({
      isValid: false,
      state: FALLBACK_PURCHASE_STATE,
      stableRejection: isStableRejection(
        outcome.state,
        outcome.stableRejection,
      ),
    });
    const errorId = crypto.randomUUID();
    console.error(
      "Unexpected error (%s) when verifying purchase: malformed verdict",
      errorId,
    );
    return c.json(
      {
        errors: [
          {
            code: "UNKNOWN_ERROR",
            message: util.format("Unknown error: %s", errorId),
          },
        ],
      },
      500,
    );
  }

  c.set("verifyReceipt", receipt);
  return c.json(contract.response);
};

const verifyPurchaseHandler = async (c: VerifyContext) => {
  const json = c.req.valid("json");
  const apiKey = c.var.apiKey;
  const requestIp = getRequestIp(c);
  const correlationId = c.var.corrId;

  try {
    switch (json.store) {
      case "apple": {
        const apple = await client.action(
          api.purchases.ios.verifyAppStoreReceiptInternalV1,
          withVerificationSource("apple", {
            apiKey,
            jws: json.jws,
            expectedProductId: json.expectedProductId,
            requestIp,
            correlationId,
          }),
        );

        return await sendReceiptResponse(c, "apple", apple);
      }
      case "google": {
        const google = await client.action(
          api.purchases.android.verifyGooglePlayReceiptInternalV1,
          withVerificationSource("google", {
            apiKey,
            purchaseToken: json.purchaseToken,
            expectedProductId: json.expectedProductId,
            requestIp,
            correlationId,
          }),
        );

        return await sendReceiptResponse(c, "google", google);
      }
      case "horizon": {
        // Horizon has no receipt, so the entitlement is identified by
        // (userId, sku). The action builds the `OC|APP_ID|APP_SECRET` token
        // from stored credentials; the client never sees the secret.
        const horizon = await client.action(
          api.purchases.horizon.verifyMetaHorizonReceiptInternalV1,
          withVerificationSource("horizon", {
            apiKey,
            userId: json.userId,
            sku: json.sku,
            sandbox: json.sandbox,
            requestIp,
            correlationId,
          }),
        );

        return await sendReceiptResponse(c, "horizon", horizon);
      }
      case "amazon": {
        const amazon = await client.action(
          api.purchases.amazon.verifyAmazonReceiptInternalV1,
          withVerificationSource("amazon", {
            apiKey,
            userId: json.userId,
            receiptId: json.receiptId,
            sandbox: json.sandbox,
            expectedProductId: json.expectedProductId,
            requestIp,
            correlationId,
          }),
        );

        return await sendReceiptResponse(c, "amazon", amazon);
      }
      case "stripe": {
        const stripe = await client.action(
          api.purchases.stripe.verifyStripeReceiptInternalV1,
          withVerificationSource("stripe", {
            apiKey,
            checkoutSessionId: json.checkoutSessionId,
            expectedProductId: json.expectedProductId,
            requestIp,
            correlationId,
          }),
        );
        return await sendReceiptResponse(c, "stripe", stripe);
      }
      case "paddle": {
        const paddle = await client.action(
          api.purchases.paddle.verifyPaddleReceiptInternalV1,
          withVerificationSource("paddle", {
            apiKey,
            transactionId: json.transactionId,
            expectedProductId: json.expectedProductId,
            requestIp,
            correlationId,
          }),
        );
        return await sendReceiptResponse(c, "paddle", paddle);
      }
      case "microsoft": {
        const microsoft = await client.action(
          api.purchases.microsoft.verifyMicrosoftReceiptInternalV1,
          withVerificationSource("microsoft", {
            apiKey,
            productId: json.productId,
            storeProductId: json.storeProductId,
            collectionsKey: json.collectionsKey,
            purchaseKey: json.purchaseKey ?? undefined,
            requestIp,
            correlationId,
          }),
        );
        return await sendReceiptResponse(c, "microsoft", microsoft);
      }
    }
  } catch (error) {
    const convexError = handleConvexError(error);

    if (convexError !== null) {
      if (convexError.code === "RATE_LIMITED") {
        c.header("Retry-After", String(convexError.retryAfterSec ?? 1));
        return c.json({ errors: [convexError] }, 429);
      }
      // The store could not answer: no verdict, so not a permanent 400, and
      // the replay guard refunds the attempt as it does for SERVICE_BUSY.
      if (isStoreOutageError(convexError)) {
        c.set("verifyCapacityRejected", true);
        c.header("Retry-After", String(Math.max(1, convexError.retryAfterSec)));
        return c.json({ errors: [convexError] }, 503);
      }
      return c.json({ errors: [convexError] }, 400);
    }

    const errorId = crypto.randomUUID();
    const errorType = error instanceof Error ? error.name : typeof error;
    console.error(
      "Unexpected error (%s) when verifying purchase: %s",
      errorId,
      errorType,
    );

    return c.json(
      {
        errors: [
          {
            code: "UNKNOWN_ERROR",
            message: util.format("Unknown error: %s", errorId),
          },
        ],
      },
      500,
    );
  }
};

const verifyRateLimit = multiAxisRateLimitMiddleware();
const verifyRequestLogger = requestLoggerMiddleware();
const verifyReplayGuard = replayGuardMiddleware({
  replayRejection: (c: VerifyContext, rejection) => {
    c.set("verifyReplayed", true);
    return sendReceiptResponse(c, c.req.valid("json").store, rejection);
  },
});
const verifyInFlightLimit = inFlightLimitMiddleware();

// Order matters:
//   1. apiKeyMiddleware: 401/403 before anything expensive.
//   2. verifyRequestLogger: logs every attempt with a well-formed auth header.
//   3. verifyRateLimit: global, source-IP, and per-key caps; sets `apiKeyHash`.
//   4. validator: 400 on a malformed body, before the guard hashes it.
//   5. verifyReplayGuard: per-(key, payload) cap and a 5-minute cooldown
//      after a store rejection.
//   6. verifyInFlightLimit: caps verification work waiting on Convex or a
//      store; rejects instead of queueing and refunds the replay guard.
//   7. verifyPurchaseHandler: the Convex call. Its per-org monthly counter
//      feeds the usage view and sponsor prompt; it enforces no billing and
//      grants no unlimited throughput. High-volume apps coordinate capacity
//      or self-host.
// One tuple, so `purchase/verify` and its `verify-purchase` alias can't drift.
const verifyMiddleware = [
  apiKeyMiddleware,
  browserSafeApiKeyMiddleware,
  verifyRequestLogger,
  verifyRateLimit,
  validator(verifyPurchaseInputSchema),
  verifyReplayGuard,
  verifyInFlightLimit,
  verifyPurchaseHandler,
] as const;

// Web and WebView apps verify with a publishable key straight from the page; a secret key with an Origin is refused.
const browserCors = cors({
  origin: "*",
  allowMethods: ["POST"],
  allowHeaders: ["Authorization", "Content-Type"],
  exposeHeaders: [
    "Retry-After",
    "X-Correlation-Id",
    "X-RateLimit-Limit",
    "X-RateLimit-Remaining",
    "X-RateLimit-Scope",
    "X-Concurrency-Limit",
    "X-Concurrency-Remaining",
    "X-Concurrency-Scope",
  ],
  maxAge: 600,
});
app.use("/purchase/verify", browserCors);
app.use("/microsoft/service-tickets", browserCors);

app.post(
  "/purchase/verify",
  verifyPurchaseRouteDescription,
  ...verifyMiddleware,
);

app.route("/purchase/verification-jobs", verificationJobRoutes);

// A Windows app makes the Store ID keys a Microsoft Store verification needs
// on the device, with tickets only the publisher's Entra app can mint.
app.post(
  "/microsoft/service-tickets",
  describeRoute({
    operationId: "issueMicrosoftServiceTickets",
    description:
      "Entra ID service tickets for the Microsoft Store. Pass " +
      "`collectionsTicket` to `StoreContext.GetCustomerCollectionsIdAsync` " +
      "and `purchaseTicket` to `GetCustomerPurchaseIdAsync`, then send the " +
      'keys to `/v1/purchase/verify` with `store: "microsoft"`. A ticket ' +
      "only lets the device create keys for this publisher; it reads " +
      "nothing. Tickets last about an hour; never cache them past " +
      "`expiresAt`. Takes the app's publishable `openiap-kit_pk_` key only; " +
      "a secret key is refused. Issuance has its own per-project rate " +
      "bucket, apart from verification. Needs the project's Microsoft Store " +
      "credentials in the deployment.",
    security: [{ apiKey: [] }],
    responses: {
      200: {
        description: "Fresh service tickets.",
        content: {
          "application/json": {
            schema: resolver(microsoftServiceTicketsResponseSchema),
          },
        },
      },
      400: {
        description:
          "Invalid API key, or the project has no Microsoft Store credentials.",
        content: {
          "application/json": { schema: resolver(apiErrorResponseSchema) },
        },
      },
      403: {
        description:
          "Malformed bearer token, or a secret key (`SECRET_KEY_NOT_ALLOWED`).",
        content: {
          "application/json": { schema: resolver(apiErrorResponseSchema) },
        },
      },
      429: {
        description: "Rate limited; retry after `Retry-After`.",
        content: {
          "application/json": { schema: resolver(apiErrorResponseSchema) },
        },
      },
      503: {
        description:
          "Entra ID did not answer, or verification capacity is full; retry after `Retry-After`.",
        content: {
          "application/json": { schema: resolver(apiErrorResponseSchema) },
        },
      },
    },
  }),
  apiKeyMiddleware,
  publishableApiKeyMiddleware,
  verifyRequestLogger,
  verifyRateLimit,
  verifyInFlightLimit,
  async (c) => {
    try {
      const tickets = await client.action(
        api.purchases.microsoft.issueMicrosoftServiceTicketsInternalV1,
        withVerificationSource("microsoft", { apiKey: c.var.apiKey }),
      );
      c.header("Cache-Control", "no-store");
      return c.json(tickets);
    } catch (error) {
      const convexError = handleConvexError(error);
      if (convexError !== null) {
        if (convexError.code === "RATE_LIMITED") {
          c.header("Retry-After", String(convexError.retryAfterSec ?? 1));
          return c.json({ errors: [convexError] }, 429);
        }
        if (isStoreOutageError(convexError)) {
          c.header(
            "Retry-After",
            String(Math.max(1, convexError.retryAfterSec)),
          );
          return c.json({ errors: [convexError] }, 503);
        }
        return c.json({ errors: [convexError] }, 400);
      }
      const errorId = crypto.randomUUID();
      console.error(
        "Unexpected error (%s) when issuing Microsoft Store tickets: %s",
        errorId,
        error instanceof Error ? error.name : typeof error,
      );
      return c.json(
        {
          errors: [
            {
              code: "UNKNOWN_ERROR",
              message: util.format("Unknown error: %s", errorId),
            },
          ],
        },
        500,
      );
    }
  },
);

// Compatibility alias for older clients.
app.post("/verify-purchase", ...verifyMiddleware);

// Lifecycle webhooks (Apple ASN v2, Google RTDN). Apple can't send auth
// headers, so these skip apiKeyMiddleware and the replay guard. The receiver
// checks the path key, applies the public API limiter, and verifies store
// authenticity itself (see webhooks.ts).
app.route("/webhooks", webhooksRoutes);
app.route("/", externalCheckoutRoutes);

// Subscription state, entitlements (what onesub gates features on), dashboard
// metrics, and SDK user binding. `/status/{apiKey}` is onesub's `/status`.
app.route("/subscriptions", subscriptionsRoutes);

// Product catalog: kit's cache shared by the dashboard, MCP server, and SDK
// helpers.
app.route("/products", productsRoutes);
app.route("/offerings", offeringsRoutes);

// Secret-key operations: delivery history and re-send, inbound history, store
// re-sync, and one user's timeline (see operations.ts).
app.route("/", operationsRoutes);

export { app as apiRoutes };
