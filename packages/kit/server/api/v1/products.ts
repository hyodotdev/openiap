import { redactApiKeysInPath } from "./request-logger";
import { apiKeyPreview } from "../../../convex/apiKeys/helpers";
import { MAX_CLIENT_PAYLOAD_NOTE_LENGTH } from "../../../convex/products/clientPayloads";
import {
  buildPublicClientPayloadResponse,
  clientPayloadEtagScope,
  clientPayloadKnownVersion,
  PUBLIC_CLIENT_PAYLOAD_CACHE_HEADERS,
} from "../../../convex/products/clientPayloadHttp";

import { Hono, type Context, type Next } from "hono";
import type { FunctionArgs } from "convex/server";
import { ConvexError } from "convex/values";

import { api } from "@/convex";
import { client, handleConvexError } from "../../convex";
import {
  apiKeyMiddleware,
  apiKeyValidationError,
  isPublishableApiKey,
  isSecretApiKey,
  secretAdminApiKeyMiddleware,
} from "./middleware";
import {
  isContentLengthOverLimit,
  JsonBodyTooLargeError,
  readJsonBodyWithLimit,
} from "./request-body";
import { multiAxisRateLimitMiddleware, type Bucket } from "./rate-limit";

// Catalog read/write surface mirroring onesub's @onesub/providers
// admin path. Store sync is queued through background jobs so the
// dashboard, MCP server, and API clients do not hold browser/mobile
// HTTP connections open while App Store Connect or Play Console work runs.
// Canonical administrative routes use a Bearer secret; key-in-path routes
// remain as compatibility aliases for existing clients.

const products = new Hono<{
  Variables: { apiKey: string; apiKeyHash?: string };
}>();
const MAX_PRODUCT_ID_LENGTH = 256;
const MAX_SYNC_JOB_ID_LENGTH = 256;
const MAX_PRODUCT_BODY_BYTES = 64 * 1024;
// A sync scope can name every product a 2,000-row project holds.
const MAX_SYNC_BODY_BYTES = 1024 * 1024;
const MAX_CATALOG_BODY_BYTES = 512 * 1024;
// Matches MAX_CATALOG_PAGE_SIZE in convex/products/catalog.ts.
const MAX_CATALOG_PAGE_SIZE = 500;
// Convex validates the shape; this only names it for the call.
type CatalogProducts = FunctionArgs<
  typeof api.products.mutation.applyCatalog
>["products"];
// A decoded 16 KiB text payload can expand beyond 64 KiB when JSON escaping
// control characters. Keep the envelope bounded while allowing every payload
// accepted by Convex to traverse the REST route.
const MAX_CLIENT_PAYLOAD_BODY_BYTES = 128 * 1024;
const DEFAULT_CLIENT_PAYLOAD_PAGE_SIZE = 25;
const MAX_CLIENT_PAYLOAD_PAGE_SIZE = 50;
const MAX_CLIENT_PAYLOAD_CURSOR_LENGTH = 4096;
const publicApiRateLimit = multiAxisRateLimitMiddleware();
const payloadCatalogRateLimit = multiAxisRateLimitMiddleware({
  key: {
    capacity: 2_500,
    refillPerSecond: 25,
    maxStoreSize: 10_000,
    store: new Map<string, Bucket>(),
    cost: payloadCatalogRequestCost,
  },
  ip: {
    capacity: 1_000,
    refillPerSecond: 10,
    maxStoreSize: 10_000,
    store: new Map<string, Bucket>(),
    cost: payloadCatalogRequestCost,
  },
  global: {
    capacity: 10_000,
    refillPerSecond: 100,
    maxStoreSize: 1,
    store: new Map<string, Bucket>(),
    cost: payloadCatalogRequestCost,
  },
});

type ProductPlatform = "IOS" | "Android";
type ProductType = "Subscription" | "NonConsumable" | "Consumable";
type ProductState = "Draft" | "Ready" | "Active" | "Removed";
type ClientPayloadFormat = "toml" | "json" | "text";
type BillingPeriod = "P1W" | "P1M" | "P2M" | "P3M" | "P6M" | "P1Y";
type SyncDirection = "pull" | "push" | "both" | "purge-local";
const PRODUCT_PLATFORMS = new Set<string>(["IOS", "Android"]);
const PRODUCT_TYPES = new Set<string>([
  "Subscription",
  "NonConsumable",
  "Consumable",
]);
const PRODUCT_STATES = new Set<string>(["Draft", "Ready", "Active", "Removed"]);
const CLIENT_PAYLOAD_FORMATS = new Set<string>(["toml", "json", "text"]);
const BILLING_PERIODS = new Set<string>([
  "P1W",
  "P1M",
  "P2M",
  "P3M",
  "P6M",
  "P1Y",
]);
const SYNC_DIRECTIONS = new Set<string>([
  "pull",
  "push",
  "both",
  "purge-local",
]);

async function handleListProducts(c: Context, apiKey: string) {
  // Catalog pages can include project-scoped payload bodies and have no
  // aggregate ETag. Keep them out of shared/browser caches; known products
  // should use the conditional direct endpoint instead.
  c.header("Cache-Control", "private, no-store");
  c.header("Vary", "Authorization");
  const platformParam = c.req.query("platform");
  const includeClientPayloadParam = c.req.query("includeClientPayload");
  const limitParam = c.req.query("limit");
  const cursor = c.req.query("cursor");
  const includeClientPayload = parseOptionalBoolean(includeClientPayloadParam);
  if (includeClientPayload === null) {
    return invalidInput(c, "includeClientPayload must be true|false");
  }
  let platform: ProductPlatform | undefined;
  if (platformParam !== undefined) {
    if (!isProductPlatform(platformParam)) {
      return invalidInput(c, "platform must be IOS|Android");
    }
    platform = platformParam;
  }
  if (includeClientPayload === true && !platform) {
    return invalidInput(
      c,
      "platform is required when includeClientPayload=true",
    );
  }
  const limit = parseClientPayloadPageLimit(limitParam);
  if (limit === null) {
    return invalidInput(
      c,
      `limit must be an integer between 1 and ${MAX_CLIENT_PAYLOAD_PAGE_SIZE}`,
    );
  }
  if (
    cursor !== undefined &&
    (!cursor.trim() || cursor.length > MAX_CLIENT_PAYLOAD_CURSOR_LENGTH)
  ) {
    return invalidInput(
      c,
      `cursor must be a non-empty string of at most ${MAX_CLIENT_PAYLOAD_CURSOR_LENGTH} characters`,
    );
  }
  try {
    if (includeClientPayload === true) {
      const page = await client.query(
        api.products.query.listProductsWithClientPayloads,
        {
          apiKey,
          platform: platform!,
          limit,
          ...(cursor !== undefined ? { cursor } : {}),
        },
      );
      return c.json(page);
    }
    const page = await client.query(api.products.query.listProductsPage, {
      apiKey,
      platform,
      limit,
      ...(cursor !== undefined ? { cursor } : {}),
    });
    return c.json(page);
  } catch (error) {
    if (cursor !== undefined && isInvalidPaginationCursor(error)) {
      return c.json(
        {
          errors: [
            {
              code: "INVALID_CURSOR",
              message:
                "cursor is no longer valid; restart from the first page without cursor",
            },
          ],
        },
        400,
      );
    }
    return productRouteError(
      c,
      error,
      "PRODUCT_LIST_FAILED",
      "Product list failed",
    );
  }
}

// Catalog files for MCP and API clients, registered before `/:apiKey`.
// Applying saves to IAPKit only; POST /v1/products/sync/{platform} pushes.
products.get(
  "/catalog",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  async (c) => {
    c.header("Cache-Control", "private, no-store");
    // `limit` or `cursor` returns one page, which MCP clients need: the
    // whole catalog can pass their 1 MiB response cap.
    const limitParam = c.req.query("limit");
    const cursor = c.req.query("cursor");
    const limit =
      limitParam === undefined ? undefined : parseCatalogPageLimit(limitParam);
    if (limit === null)
      return invalidInput(
        c,
        `limit must be an integer between 1 and ${MAX_CATALOG_PAGE_SIZE}`,
      );
    if (cursor !== undefined && (!cursor.trim() || cursor.length > 256))
      return invalidInput(
        c,
        "cursor must be the nextCursor of an earlier page",
      );
    try {
      return c.json(
        await client.query(api.products.query.getCatalog, {
          apiKey: c.var.apiKey,
          ...(limit !== undefined ? { limit } : {}),
          ...(cursor !== undefined ? { cursor } : {}),
        }),
      );
    } catch (error) {
      return productRouteError(
        c,
        error,
        "PRODUCT_CATALOG_FAILED",
        "Product catalog read failed",
      );
    }
  },
);

products.post(
  "/catalog",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  async (c) => {
    let body: unknown;
    try {
      body = await readJsonBodyWithLimit(
        c.req.raw,
        MAX_CATALOG_BODY_BYTES,
        "Catalog is larger than 512 KiB. Apply it in parts: products left out of a request are kept, never removed.",
      );
    } catch (error) {
      if (error instanceof JsonBodyTooLargeError) return payloadTooLarge(c);
      return invalidInput(c, "Body is not JSON");
    }
    if (!isJsonObject(body) || !Array.isArray(body.products))
      return invalidInput(c, "products must be an array");
    const dryRun = body.dryRun === undefined ? true : body.dryRun;
    if (typeof dryRun !== "boolean")
      return invalidInput(c, "dryRun must be true|false");
    try {
      return c.json(
        await client.mutation(api.products.mutation.applyCatalog, {
          apiKey: c.var.apiKey,
          products: body.products as CatalogProducts,
          dryRun,
        }),
      );
    } catch (error) {
      const path = argumentValidationPath(error);
      if (path !== null)
        return invalidInput(c, `Catalog field ${path} has an invalid value`);
      return productRouteError(
        c,
        error,
        "PRODUCT_CATALOG_FAILED",
        "Product catalog apply failed",
      );
    }
  },
);

products.get(
  "/",
  apiKeyMiddleware,
  publicApiRateLimit,
  payloadCatalogRateLimit,
  (c) => handleListProducts(c, c.var.apiKey),
);
products.get("/:apiKey", pathApiKeyGuard, payloadCatalogRateLimit, (c) =>
  handleListProducts(c, guardedPathApiKey(c)),
);

async function handleUpsertProduct(c: Context, apiKey: string) {
  let body: unknown;
  try {
    body = await readProductJsonBody(c.req.raw);
  } catch (error) {
    if (error instanceof JsonBodyTooLargeError) {
      return payloadTooLarge(c);
    }
    return c.json(
      { errors: [{ code: "INVALID_INPUT", message: "Body is not JSON" }] },
      400,
    );
  }
  if (!isJsonObject(body)) {
    return invalidInput(c, "productId, platform, type, title are required");
  }
  const payload = body as {
    productId?: string;
    platform?: "IOS" | "Android";
    type?: ProductType;
    title?: string;
    description?: string;
    priceAmountMicros?: number;
    currency?: string;
    billingPeriod?: BillingPeriod;
    subscriptionGroupName?: string;
    reviewNote?: string;
    state?: ProductState;
    localizations?: Array<{
      locale?: unknown;
      title?: unknown;
      description?: unknown;
    }>;
    regions?: unknown;
  };
  if (
    !isNonBlankString(payload.productId) ||
    !payload.platform ||
    !payload.type ||
    payload.title == null
  ) {
    return invalidInput(c, "productId, platform, type, title are required");
  }
  if (!isValidProductIdLength(payload.productId)) {
    return invalidInput(c, "productId must be ≤ 256 chars");
  }
  if (!isProductPlatform(payload.platform)) {
    return invalidInput(c, "platform must be IOS|Android");
  }
  if (!isProductType(payload.type)) {
    return invalidInput(
      c,
      "type must be Subscription|NonConsumable|Consumable",
    );
  }
  if (typeof payload.title !== "string") {
    return invalidInput(c, "title must be a string");
  }
  // Shape-check only; the Convex mutation owns locale-format, length,
  // and duplicate validation so the dashboard, REST, and MCP callers
  // all get identical rules from one place.
  if (payload.localizations !== undefined) {
    if (
      !Array.isArray(payload.localizations) ||
      payload.localizations.some(
        (entry) =>
          !isJsonObject(entry) ||
          typeof entry.locale !== "string" ||
          typeof entry.title !== "string" ||
          (entry.description !== undefined &&
            typeof entry.description !== "string"),
      )
    ) {
      return invalidInput(
        c,
        "localizations must be an array of { locale, title, description? } strings",
      );
    }
  }
  if (payload.regions !== undefined) {
    if (
      payload.regions !== "all" &&
      (!Array.isArray(payload.regions) ||
        payload.regions.some((code) => typeof code !== "string"))
    ) {
      return invalidInput(
        c,
        'regions must be "all" or an array of two-letter region codes',
      );
    }
  }
  if (!payload.title.trim()) {
    return invalidInput(c, "productId, platform, type, title are required");
  }
  if (
    !areOptionalStrings(
      payload.description,
      payload.currency,
      payload.subscriptionGroupName,
      payload.reviewNote,
    )
  ) {
    return invalidInput(
      c,
      "description, currency, subscriptionGroupName, reviewNote must be strings",
    );
  }
  if (
    payload.billingPeriod !== undefined &&
    !isBillingPeriod(payload.billingPeriod)
  ) {
    return invalidInput(c, "billingPeriod is invalid");
  }
  if (
    payload.priceAmountMicros !== undefined &&
    !isValidPriceAmountMicros(payload.priceAmountMicros)
  ) {
    return invalidInput(
      c,
      "priceAmountMicros must be a non-negative safe integer",
    );
  }
  if (payload.state !== undefined && !isProductState(payload.state)) {
    return invalidInput(c, "state must be Draft|Ready|Active|Removed");
  }
  if (
    payload.platform === "IOS" &&
    payload.type === "Subscription" &&
    !payload.subscriptionGroupName?.trim()
  ) {
    return invalidInput(
      c,
      "subscriptionGroupName is required for iOS Subscription products",
    );
  }
  try {
    const result = await client.mutation(api.products.mutation.upsertProduct, {
      apiKey,
      productId: payload.productId,
      platform: payload.platform,
      type: payload.type,
      title: payload.title,
      description: payload.description,
      localizations: payload.localizations as
        | Array<{ locale: string; title: string; description?: string }>
        | undefined,
      regions: payload.regions as "all" | string[] | undefined,
      priceAmountMicros: payload.priceAmountMicros,
      currency: payload.currency,
      billingPeriod: payload.billingPeriod,
      subscriptionGroupName: payload.subscriptionGroupName,
      reviewNote: payload.reviewNote,
      state: payload.state,
    });
    return c.json(result);
  } catch (error) {
    return productRouteError(
      c,
      error,
      "PRODUCT_UPSERT_FAILED",
      "Product upsert failed",
    );
  }
}

products.post(
  "/",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  (c) => handleUpsertProduct(c, c.var.apiKey),
);

// State-only update for the existing row. MCP `manage_product` uses
// this so it doesn't have to re-supply `type` / `title` (and thus
// can't accidentally clobber them, which the prior `upsertProduct`
// reuse pattern silently did).
async function handleSetProductState(c: Context, apiKey: string) {
  let body: unknown;
  try {
    body = await readProductJsonBody(c.req.raw);
  } catch (error) {
    if (error instanceof JsonBodyTooLargeError) {
      return payloadTooLarge(c);
    }
    return c.json(
      { errors: [{ code: "INVALID_INPUT", message: "Body is not JSON" }] },
      400,
    );
  }
  if (!isJsonObject(body)) {
    return invalidInput(c, "productId, platform, state are required");
  }
  const payload = body as {
    productId?: string;
    platform?: ProductPlatform;
    state?: ProductState;
  };
  if (
    !isNonBlankString(payload.productId) ||
    !payload.platform ||
    !payload.state
  ) {
    return invalidInput(c, "productId, platform, state are required");
  }
  if (!isValidProductIdLength(payload.productId)) {
    return invalidInput(c, "productId must be ≤ 256 chars");
  }
  if (!isProductPlatform(payload.platform)) {
    return invalidInput(c, "platform must be IOS|Android");
  }
  if (!isProductState(payload.state)) {
    return invalidInput(c, "state must be Draft|Ready|Active|Removed");
  }
  try {
    const result = await client.mutation(
      api.products.mutation.setProductState,
      {
        apiKey,
        productId: payload.productId,
        platform: payload.platform,
        state: payload.state,
      },
    );
    return c.json(result);
  } catch (error) {
    return productRouteError(
      c,
      error,
      "PRODUCT_STATE_FAILED",
      "Product state update failed",
    );
  }
}

products.post(
  "/state",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  (c) => handleSetProductState(c, c.var.apiKey),
);
products.post("/:apiKey", pathApiKeyGuard, (c) =>
  handleUpsertProduct(c, guardedPathApiKey(c)),
);
products.post("/:apiKey/state", pathApiKeyGuard, (c) =>
  handleSetProductState(c, guardedPathApiKey(c)),
);

// Client payload draft, publish, history, and rollback. Registered before
// `/:apiKey/sync/:platform`, which would otherwise capture a product named
// `sync`. Drafts and history are admin-only; apps read only the published
// payload.
products.get(
  "/client-payload/:productId/draft",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  async (c) => {
    const target = clientPayloadTarget(c);
    if (!target.ok) return target.response;
    try {
      const state = await client.query(
        api.products.query.getProductClientPayloadDraftWithApiKey,
        {
          apiKey: c.var.apiKey,
          productId: target.productId,
          platform: target.platform,
        },
      );
      return state
        ? c.json(state)
        : notFound(c, "Product client payload draft state not found");
    } catch (error) {
      return productRouteError(
        c,
        error,
        "PRODUCT_CLIENT_PAYLOAD_DRAFT_LOOKUP_FAILED",
        "Product client payload draft lookup failed",
      );
    }
  },
);

products.put(
  "/client-payload/:productId/draft",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  async (c) => {
    const target = clientPayloadTarget(c);
    if (!target.ok) return target.response;
    const payload = await readClientPayloadObject(
      c,
      "format and body are required",
    );
    if (payload instanceof Response) return payload;
    if (!isClientPayloadFormat(payload.format)) {
      return invalidInput(c, "format must be toml|json|text");
    }
    if (typeof payload.body !== "string") {
      return invalidInput(c, "body must be a string");
    }
    const expectedDraftRevision = parseOptionalBodyVersion(
      payload.expectedDraftRevision,
    );
    if (expectedDraftRevision === null) {
      return invalidInput(
        c,
        "expectedDraftRevision must be a non-negative safe integer",
      );
    }
    const expectedVersion = parseOptionalBodyVersion(payload.expectedVersion);
    if (expectedVersion === null) {
      return invalidInput(
        c,
        "expectedVersion must be a non-negative safe integer",
      );
    }
    try {
      const result = await client.mutation(
        api.products.mutation.saveProductClientPayloadDraftWithApiKey,
        {
          apiKey: c.var.apiKey,
          productId: target.productId,
          platform: target.platform,
          format: payload.format,
          body: payload.body,
          ...(expectedDraftRevision !== undefined
            ? { expectedDraftRevision }
            : {}),
          ...(expectedVersion !== undefined ? { expectedVersion } : {}),
        },
      );
      return c.json(result);
    } catch (error) {
      return productRouteError(
        c,
        error,
        "PRODUCT_CLIENT_PAYLOAD_DRAFT_SAVE_FAILED",
        "Product client payload draft save failed",
      );
    }
  },
);

products.delete(
  "/client-payload/:productId/draft",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  async (c) => {
    const target = clientPayloadTarget(c);
    if (!target.ok) return target.response;
    const expectedDraftRevision = parseOptionalVersion(
      c.req.query("expectedDraftRevision"),
    );
    if (expectedDraftRevision === null) {
      return invalidInput(
        c,
        "expectedDraftRevision must be a non-negative safe integer",
      );
    }
    try {
      const result = await client.mutation(
        api.products.mutation.discardProductClientPayloadDraftWithApiKey,
        {
          apiKey: c.var.apiKey,
          productId: target.productId,
          platform: target.platform,
          ...(expectedDraftRevision !== undefined
            ? { expectedDraftRevision }
            : {}),
        },
      );
      return c.json(result);
    } catch (error) {
      return productRouteError(
        c,
        error,
        "PRODUCT_CLIENT_PAYLOAD_DRAFT_DISCARD_FAILED",
        "Product client payload draft discard failed",
      );
    }
  },
);

products.post(
  "/client-payload/:productId/publish",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  async (c) => {
    const target = clientPayloadTarget(c);
    if (!target.ok) return target.response;
    const payload = await readClientPayloadObject(
      c,
      "Body must be a JSON object",
      { emptyAsObject: true },
    );
    if (payload instanceof Response) return payload;
    const expectedVersion = parseOptionalBodyVersion(payload.expectedVersion);
    if (expectedVersion === null) {
      return invalidInput(
        c,
        "expectedVersion must be a non-negative safe integer",
      );
    }
    const expectedDraftRevision = parseOptionalBodyVersion(
      payload.expectedDraftRevision,
    );
    if (expectedDraftRevision === null) {
      return invalidInput(
        c,
        "expectedDraftRevision must be a non-negative safe integer",
      );
    }
    if (!isOptionalNote(payload.note)) {
      return invalidInput(c, NOTE_INPUT_MESSAGE);
    }
    try {
      const result = await client.mutation(
        api.products.mutation.publishProductClientPayloadDraftWithApiKey,
        {
          apiKey: c.var.apiKey,
          productId: target.productId,
          platform: target.platform,
          ...(expectedVersion !== undefined ? { expectedVersion } : {}),
          ...(expectedDraftRevision !== undefined
            ? { expectedDraftRevision }
            : {}),
          ...(payload.note !== undefined ? { note: payload.note } : {}),
        },
      );
      return c.json(result);
    } catch (error) {
      return productRouteError(
        c,
        error,
        "PRODUCT_CLIENT_PAYLOAD_PUBLISH_FAILED",
        "Product client payload publish failed",
      );
    }
  },
);

products.get(
  "/client-payload/:productId/history",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  async (c) => {
    const target = clientPayloadTarget(c);
    if (!target.ok) return target.response;
    try {
      const versions = await client.query(
        api.products.query.listProductClientPayloadHistoryWithApiKey,
        {
          apiKey: c.var.apiKey,
          productId: target.productId,
          platform: target.platform,
        },
      );
      return versions
        ? c.json({ versions })
        : notFound(c, "Product client payload history not found");
    } catch (error) {
      return productRouteError(
        c,
        error,
        "PRODUCT_CLIENT_PAYLOAD_HISTORY_LOOKUP_FAILED",
        "Product client payload history lookup failed",
      );
    }
  },
);

products.get(
  "/client-payload/:productId/history/:version",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  async (c) => {
    const target = clientPayloadTarget(c);
    if (!target.ok) return target.response;
    const version = parseOptionalVersion(c.req.param("version"));
    if (version === null || version === undefined || version < 1) {
      return invalidInput(c, "version must be a positive safe integer");
    }
    try {
      const entry = await client.query(
        api.products.query.getProductClientPayloadHistoryVersionWithApiKey,
        {
          apiKey: c.var.apiKey,
          productId: target.productId,
          platform: target.platform,
          version,
        },
      );
      return entry
        ? c.json({ version: entry })
        : notFound(c, "Product client payload version not found");
    } catch (error) {
      return productRouteError(
        c,
        error,
        "PRODUCT_CLIENT_PAYLOAD_HISTORY_LOOKUP_FAILED",
        "Product client payload history lookup failed",
      );
    }
  },
);

products.post(
  "/client-payload/:productId/rollback",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  async (c) => {
    const target = clientPayloadTarget(c);
    if (!target.ok) return target.response;
    const payload = await readClientPayloadObject(c, "toVersion is required");
    if (payload instanceof Response) return payload;
    const toVersion = parseOptionalBodyVersion(payload.toVersion);
    if (toVersion === null || toVersion === undefined || toVersion < 1) {
      return invalidInput(c, "toVersion must be a positive safe integer");
    }
    const expectedVersion = parseOptionalBodyVersion(payload.expectedVersion);
    if (expectedVersion === null) {
      return invalidInput(
        c,
        "expectedVersion must be a non-negative safe integer",
      );
    }
    if (!isOptionalNote(payload.note)) {
      return invalidInput(c, NOTE_INPUT_MESSAGE);
    }
    try {
      const result = await client.mutation(
        api.products.mutation.rollbackProductClientPayloadWithApiKey,
        {
          apiKey: c.var.apiKey,
          productId: target.productId,
          platform: target.platform,
          toVersion,
          ...(expectedVersion !== undefined ? { expectedVersion } : {}),
          ...(payload.note !== undefined ? { note: payload.note } : {}),
        },
      );
      return c.json(result);
    } catch (error) {
      return productRouteError(
        c,
        error,
        "PRODUCT_CLIENT_PAYLOAD_ROLLBACK_FAILED",
        "Product client payload rollback failed",
      );
    }
  },
);

// Enqueue an async sync job. Returns `{ jobId, deduped }`
// immediately. The caller polls `GET .../sync/jobs/:jobId` until
// `status` is `succeeded` or `failed`. The previous synchronous
// endpoint held the HTTP connection open for the entire sync, which
// iOS Safari aborted on cellular / backgrounded tabs as
// `TypeError: Load failed`.
async function handleEnqueueProductSync(
  c: Context,
  apiKey: string,
  maxBodyBytes: number,
) {
  const platformParam = c.req.param("platform");
  const direction = c.req.query("direction") ?? "both";
  const dryRunParam = c.req.query("dryRun");
  if (platformParam !== "ios" && platformParam !== "android") {
    return invalidInput(c, "platform must be ios|android");
  }
  if (!isSyncDirection(direction)) {
    return invalidInput(c, "direction must be pull|push|both|purge-local");
  }
  if (
    dryRunParam !== undefined &&
    dryRunParam !== "true" &&
    dryRunParam !== "false"
  ) {
    return invalidInput(c, "dryRun must be true|false");
  }
  const dryRun = dryRunParam === "true";
  const platform: "IOS" | "Android" =
    platformParam === "ios" ? "IOS" : "Android";
  // An optional `{ productIds, removeProductIds }` body limits a push to
  // those products; without either it pushes every eligible row.
  let body: unknown = {};
  if (c.req.raw.body) {
    try {
      body = await readJsonBodyWithLimit(
        c.req.raw,
        maxBodyBytes,
        "Product payload is too large",
        { emptyAsObject: true },
      );
    } catch (error) {
      if (error instanceof JsonBodyTooLargeError) return payloadTooLarge(c);
      return invalidInput(c, "Body is not JSON");
    }
  }
  if (!isJsonObject(body)) return invalidInput(c, "Body must be a JSON object");
  const isIdList = (ids: unknown): ids is string[] | undefined =>
    ids === undefined ||
    (Array.isArray(ids) &&
      ids.every((id) => isNonBlankString(id) && isValidProductIdLength(id)));
  const { productIds, removeProductIds } = body;
  if (!isIdList(productIds) || !isIdList(removeProductIds))
    return invalidInput(
      c,
      "productIds and removeProductIds must be arrays of product ids",
    );
  try {
    const result = await client.mutation(api.products.jobs.enqueueProductSync, {
      apiKey,
      platform,
      direction,
      dryRun,
      ...(productIds ? { productIds } : {}),
      ...(removeProductIds ? { removeProductIds } : {}),
    });
    return c.json(result, 202);
  } catch (error) {
    return productRouteError(
      c,
      error,
      "PRODUCT_SYNC_ENQUEUE_FAILED",
      "Product sync enqueue failed",
    );
  }
}

products.post(
  "/sync/:platform",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  (c) => handleEnqueueProductSync(c, c.var.apiKey, MAX_SYNC_BODY_BYTES),
);
// The legacy key-in-path route keeps the 64 KiB limit its guard checks, which
// a chunked body would otherwise pass.
products.post("/:apiKey/sync/:platform", pathApiKeyGuard, (c) =>
  handleEnqueueProductSync(c, guardedPathApiKey(c), MAX_PRODUCT_BODY_BYTES),
);

// Poll the job state with bounded backoff (for example, 3s). The typical sync
// finishes in tens of seconds and larger catalogs in 1-2 min. IAPKit does not
// expose server-to-client event streams.
async function handleGetProductSyncJob(c: Context, apiKey: string) {
  const jobId = c.req.param("jobId");
  if (!isNonBlankString(jobId)) {
    return invalidInput(c, "jobId must not be empty");
  }
  if (!isValidSyncJobIdLength(jobId)) {
    return invalidInput(c, "jobId must be ≤ 256 chars");
  }
  try {
    const job = await client.query(api.products.jobs.getSyncJobById, {
      apiKey,
      jobId,
    });
    return c.json(job);
  } catch (error) {
    return productRouteError(
      c,
      error,
      "PRODUCT_SYNC_LOOKUP_FAILED",
      "Product sync lookup failed",
    );
  }
}

products.get(
  "/sync/jobs/:jobId",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  (c) => handleGetProductSyncJob(c, c.var.apiKey),
);
products.get("/:apiKey/sync/jobs/:jobId", pathApiKeyGuard, (c) =>
  handleGetProductSyncJob(c, guardedPathApiKey(c)),
);

// Operator-initiated cancel. Workers observe it at phase/chunk boundaries and
// before remote requests, upload operations, and asset-delivery polls.
async function handleCancelProductSync(c: Context, apiKey: string) {
  const jobId = c.req.param("jobId");
  if (!isNonBlankString(jobId)) {
    return invalidInput(c, "jobId must not be empty");
  }
  if (!isValidSyncJobIdLength(jobId)) {
    return invalidInput(c, "jobId must be ≤ 256 chars");
  }
  try {
    const result = await client.mutation(api.products.jobs.cancelProductSync, {
      apiKey,
      jobId,
    });
    return c.json(result);
  } catch (error) {
    return productRouteError(
      c,
      error,
      "PRODUCT_SYNC_CANCEL_FAILED",
      "Product sync cancel failed",
    );
  }
}

products.post(
  "/sync/jobs/:jobId/cancel",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  (c) => handleCancelProductSync(c, c.var.apiKey),
);
products.post("/:apiKey/sync/jobs/:jobId/cancel", pathApiKeyGuard, (c) =>
  handleCancelProductSync(c, guardedPathApiKey(c)),
);

// Publishable keys may read the app-facing payload. The matching PUT/DELETE
// routes are administrative and enforce a secret key in Convex.
products.get(
  "/:apiKey/:productId/client-payload",
  pathApiKeyGuard,
  async (c) => {
    const apiKey = guardedPathApiKey(c);
    setPublicPayloadCacheHeaders(c);
    const target = clientPayloadTarget(c);
    if (!target.ok) return target.response;

    try {
      const scope = await clientPayloadEtagScope(
        apiKey,
        target.platform,
        target.productId,
      );
      const knownVersion = clientPayloadKnownVersion(
        c.req.header("if-none-match"),
        scope,
      );
      const result = await client.query(
        api.products.query.getProductClientPayloadIfChanged,
        {
          apiKey,
          productId: target.productId,
          platform: target.platform,
          ...(knownVersion !== undefined ? { knownVersion } : {}),
        },
      );
      const response = buildPublicClientPayloadResponse(result, scope);
      return response.status === 304
        ? c.body(null, 304, response.headers)
        : c.body(response.body, response.status, response.headers);
    } catch (error) {
      return productRouteError(
        c,
        error,
        "PRODUCT_CLIENT_PAYLOAD_LOOKUP_FAILED",
        "Product client payload lookup failed",
      );
    }
  },
);

products.get(
  "/client-payload/:productId",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  async (c) => {
    const target = clientPayloadTarget(c);
    if (!target.ok) return target.response;

    try {
      const editorState = await client.query(
        api.products.query.getProductClientPayloadEditorStateWithApiKey,
        {
          apiKey: c.var.apiKey,
          productId: target.productId,
          platform: target.platform,
        },
      );
      if (!editorState) {
        return notFound(c, "Product client payload state not found");
      }
      return c.json(editorState);
    } catch (error) {
      return productRouteError(
        c,
        error,
        "PRODUCT_CLIENT_PAYLOAD_LOOKUP_FAILED",
        "Product client payload lookup failed",
      );
    }
  },
);

products.put(
  "/client-payload/:productId",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  async (c) => {
    const target = clientPayloadTarget(c);
    if (!target.ok) return target.response;
    const payload = await readClientPayloadObject(
      c,
      "format and body are required",
    );
    if (payload instanceof Response) return payload;
    if (!isClientPayloadFormat(payload.format)) {
      return invalidInput(c, "format must be toml|json|text");
    }
    if (typeof payload.body !== "string") {
      return invalidInput(c, "body must be a string");
    }
    if (
      payload.expectedVersion !== undefined &&
      !isValidClientPayloadVersion(payload.expectedVersion)
    ) {
      return invalidInput(
        c,
        "expectedVersion must be a non-negative safe integer",
      );
    }

    try {
      const result = await client.mutation(
        api.products.mutation.upsertProductClientPayloadWithApiKey,
        {
          apiKey: c.var.apiKey,
          productId: target.productId,
          platform: target.platform,
          format: payload.format,
          body: payload.body,
          ...(payload.expectedVersion !== undefined
            ? { expectedVersion: payload.expectedVersion }
            : {}),
        },
      );
      return c.json(result);
    } catch (error) {
      return productRouteError(
        c,
        error,
        "PRODUCT_CLIENT_PAYLOAD_UPSERT_FAILED",
        "Product client payload update failed",
      );
    }
  },
);

products.delete(
  "/client-payload/:productId",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  async (c) => {
    const target = clientPayloadTarget(c);
    if (!target.ok) return target.response;
    const expectedVersion = parseOptionalVersion(
      c.req.query("expectedVersion"),
    );
    if (expectedVersion === null) {
      return invalidInput(
        c,
        "expectedVersion must be a non-negative safe integer",
      );
    }

    try {
      const result = await client.mutation(
        api.products.mutation.removeProductClientPayloadWithApiKey,
        {
          apiKey: c.var.apiKey,
          productId: target.productId,
          platform: target.platform,
          ...(expectedVersion !== undefined ? { expectedVersion } : {}),
        },
      );
      return c.json(result);
    } catch (error) {
      return productRouteError(
        c,
        error,
        "PRODUCT_CLIENT_PAYLOAD_REMOVE_FAILED",
        "Product client payload removal failed",
      );
    }
  },
);

async function handleRemoveProduct(c: Context, apiKey: string) {
  const productId = c.req.param("productId");
  const platformParam = c.req.query("platform");
  if (!isProductPlatform(platformParam)) {
    return invalidInput(c, "platform query param required (IOS | Android)");
  }
  if (!isNonBlankString(productId)) {
    return invalidInput(c, "productId must not be empty");
  }
  if (!isValidProductIdLength(productId)) {
    return invalidInput(c, "productId must be ≤ 256 chars");
  }
  try {
    const result = await client.mutation(api.products.mutation.removeProduct, {
      apiKey,
      productId,
      platform: platformParam,
    });
    return c.json(result);
  } catch (error) {
    return productRouteError(
      c,
      error,
      "PRODUCT_REMOVE_FAILED",
      "Product remove failed",
    );
  }
}

products.delete(
  "/:productId",
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  publicApiRateLimit,
  (c) => handleRemoveProduct(c, c.var.apiKey),
);
products.delete("/:apiKey/:productId", pathApiKeyGuard, (c) =>
  handleRemoveProduct(c, guardedPathApiKey(c)),
);

function isValidProductIdLength(productId: string): boolean {
  return productId.length <= MAX_PRODUCT_ID_LENGTH;
}

function isValidSyncJobIdLength(jobId: string): boolean {
  return jobId.length <= MAX_SYNC_JOB_ID_LENGTH;
}

function isValidPriceAmountMicros(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isProductPlatform(value: unknown): value is ProductPlatform {
  return typeof value === "string" && PRODUCT_PLATFORMS.has(value);
}

function isProductType(value: unknown): value is ProductType {
  return typeof value === "string" && PRODUCT_TYPES.has(value);
}

function isProductState(value: unknown): value is ProductState {
  return typeof value === "string" && PRODUCT_STATES.has(value);
}

function isClientPayloadFormat(value: unknown): value is ClientPayloadFormat {
  return typeof value === "string" && CLIENT_PAYLOAD_FORMATS.has(value);
}

function isValidClientPayloadVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function parseOptionalVersion(
  value: string | undefined,
): number | undefined | null {
  if (value === undefined) return undefined;
  if (!/^(0|[1-9]\d*)$/.test(value)) return null;
  const parsed = Number(value);
  return isValidClientPayloadVersion(parsed) ? parsed : null;
}

function isBillingPeriod(value: unknown): value is BillingPeriod {
  return typeof value === "string" && BILLING_PERIODS.has(value);
}

function isSyncDirection(direction: string): direction is SyncDirection {
  return SYNC_DIRECTIONS.has(direction);
}

function parseOptionalBoolean(
  value: string | undefined,
): boolean | undefined | null {
  if (value === undefined) return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

function areOptionalStrings(...values: unknown[]): boolean {
  return values.every(
    (value) => value === undefined || typeof value === "string",
  );
}

function isNonBlankString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseClientPayloadPageLimit(value: string | undefined): number | null {
  if (value === undefined) return DEFAULT_CLIENT_PAYLOAD_PAGE_SIZE;
  if (!/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= MAX_CLIENT_PAYLOAD_PAGE_SIZE
    ? parsed
    : null;
}

function isInvalidPaginationCursor(error: unknown): boolean {
  if (error instanceof ConvexError) {
    const data = error.data;
    if (
      typeof data === "object" &&
      data !== null &&
      "isConvexSystemError" in data &&
      data.isConvexSystemError === true &&
      "paginationError" in data &&
      data.paginationError === "InvalidCursor"
    ) {
      return true;
    }
  }
  return error instanceof Error && error.message.includes("InvalidCursor");
}

function invalidInput(c: Context, message: string) {
  return c.json({ errors: [{ code: "INVALID_INPUT", message }] }, 400);
}

// Convex names the failing field of a shape mismatch, e.g. `.products[0].type`;
// the path is reported as the plan reports it, `products[0].type`.
function argumentValidationPath(error: unknown): string | null {
  if (
    !(error instanceof Error) ||
    !error.message.includes("ArgumentValidationError")
  )
    return null;
  return /Path: \.?(\S+)/.exec(error.message)?.[1] ?? "products";
}

function payloadTooLarge(c: Context) {
  return c.json(
    {
      errors: [
        { code: "PAYLOAD_TOO_LARGE", message: "Product payload is too large" },
      ],
    },
    413,
  );
}

function readProductJsonBody(request: Request) {
  return readJsonBodyWithLimit(
    request,
    MAX_PRODUCT_BODY_BYTES,
    "Product payload is too large",
  );
}

function notFound(c: Context, message: string) {
  return c.json({ errors: [{ code: "NOT_FOUND", message }] }, 404);
}

async function readClientPayloadObject(
  c: Context,
  missingMessage: string,
  options?: { emptyAsObject: boolean },
): Promise<Record<string, unknown> | Response> {
  let body: unknown;
  try {
    body = await readJsonBodyWithLimit(
      c.req.raw,
      MAX_CLIENT_PAYLOAD_BODY_BYTES,
      "Product client payload is too large",
      options,
    );
  } catch (error) {
    if (error instanceof JsonBodyTooLargeError) {
      return payloadTooLarge(c);
    }
    return invalidInput(c, "Body is not JSON");
  }
  return isJsonObject(body) ? body : invalidInput(c, missingMessage);
}

function clientPayloadTarget(
  c: Context,
):
  | { ok: true; productId: string; platform: ProductPlatform }
  | { ok: false; response: Response } {
  const productId = c.req.param("productId");
  const platform = c.req.query("platform");
  if (!isProductPlatform(platform)) {
    return {
      ok: false,
      response: invalidInput(
        c,
        "platform query param required (IOS | Android)",
      ),
    };
  }
  if (!isNonBlankString(productId)) {
    return {
      ok: false,
      response: invalidInput(c, "productId must not be empty"),
    };
  }
  if (!isValidProductIdLength(productId)) {
    return {
      ok: false,
      response: invalidInput(c, "productId must be ≤ 256 chars"),
    };
  }
  return { ok: true, productId, platform };
}

const NOTE_INPUT_MESSAGE = `note must be a string of at most ${MAX_CLIENT_PAYLOAD_NOTE_LENGTH} characters`;

function isOptionalNote(value: unknown): value is string | undefined {
  return (
    value === undefined ||
    (typeof value === "string" &&
      value.length <= MAX_CLIENT_PAYLOAD_NOTE_LENGTH)
  );
}

function parseOptionalBodyVersion(value: unknown): number | undefined | null {
  if (value === undefined) return undefined;
  return isValidClientPayloadVersion(value) ? value : null;
}

async function pathApiKeyGuard(c: Context, next: Next) {
  const apiKey = c.req.param("apiKey");
  if (isSecretApiKey(apiKey)) {
    return secretKeyInUrl(c, apiKey);
  }
  const validationError = apiKeyValidationError(apiKey);
  if (validationError) {
    return c.json(
      { errors: [{ code: "INVALID_API_KEY", message: validationError }] },
      403,
    );
  }
  if (c.req.method !== "GET" && isPublishableApiKey(apiKey)) {
    return c.json(
      {
        errors: [
          {
            code: "INSUFFICIENT_SCOPE",
            message:
              "This operation requires a secret admin key. Publishable mobile keys cannot access administrative operations.",
          },
        ],
      },
      403,
    );
  }
  if (
    c.req.method !== "GET" &&
    isContentLengthOverLimit(
      c.req.header("content-length"),
      MAX_PRODUCT_BODY_BYTES,
    )
  ) {
    return payloadTooLarge(c);
  }
  c.set("apiKey", apiKey);
  await publicApiRateLimit(c, next);
}

function parseCatalogPageLimit(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const limit = Number(raw);
  return limit >= 1 && limit <= MAX_CATALOG_PAGE_SIZE ? limit : null;
}

function payloadCatalogRequestCost(c: Context): number {
  if (c.req.query("includeClientPayload") !== "true") {
    return 0;
  }
  const limit = Number(
    c.req.query("limit") ?? DEFAULT_CLIENT_PAYLOAD_PAGE_SIZE,
  );
  return Number.isSafeInteger(limit) &&
    limit >= 1 &&
    limit <= MAX_CLIENT_PAYLOAD_PAGE_SIZE
    ? limit
    : MAX_CLIENT_PAYLOAD_PAGE_SIZE;
}

function setPublicPayloadCacheHeaders(c: Context): void {
  for (const [name, value] of Object.entries(
    PUBLIC_CLIENT_PAYLOAD_CACHE_HEADERS,
  )) {
    c.header(name, value);
  }
}

function secretKeyInUrl(c: Context, apiKey: string) {
  // Rejecting is not containment: the URL already reached this process and
  // every proxy log in front of it. Record it so an operator sees a key that
  // needs rotating.
  console.warn(
    "[products] a secret key was presented in a URL path and must be rotated",
    {
      path: redactApiKeysInPath(c.req.path, apiKey),
      keyPreview: apiKeyPreview(apiKey),
    },
  );
  return c.json(
    {
      errors: [
        {
          code: "SECRET_API_KEY_IN_URL",
          message:
            "Secret API keys are not accepted in URLs. Use Authorization: Bearer <secret-key> on the canonical route. This key has been exposed in a URL — rotate it.",
        },
      ],
    },
    410,
  );
}

function guardedPathApiKey(c: Context): string {
  const apiKey = c.req.param("apiKey");
  if (apiKey === undefined) {
    throw new Error("pathApiKeyGuard did not provide apiKey");
  }
  return apiKey;
}

// Others are 400, INVALID_API_KEY for an unknown key included (llms.txt).
const PRODUCT_STATUS_BY_CODE: Record<string, 403 | 404> = {
  INSUFFICIENT_SCOPE: 403,
  NOT_FOUND: 404,
};

function productRouteError(
  c: Context,
  error: unknown,
  code: string,
  fallbackMessage: string,
) {
  const convexError = handleConvexError(error);
  if (convexError) {
    return c.json(
      { errors: [convexError] },
      PRODUCT_STATUS_BY_CODE[convexError.code] ?? 400,
    );
  }

  console.error(`[products] ${code}`, describeErrorForLog(error));
  return c.json({ errors: [{ code, message: fallbackMessage }] }, 500);
}

function describeErrorForLog(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

export { products as productsRoutes };
