import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { ConvexError } from "convex/values";

const mocks = vi.hoisted(() => ({
  handleConvexError: vi.fn(),
  query: vi.fn(),
  mutation: vi.fn(),
}));

vi.mock("@/convex", () => ({
  api: {
    products: {
      query: {
        listProducts: "listProducts",
        listProductsPage: "listProductsPage",
        getCatalog: "getCatalog",
        listProductsWithClientPayloads: "listProductsWithClientPayloads",
        getProductClientPayload: "getProductClientPayload",
        getProductClientPayloadIfChanged: "getProductClientPayloadIfChanged",
        getProductClientPayloadEditorStateWithApiKey:
          "getProductClientPayloadEditorStateWithApiKey",
        getProductClientPayloadDraftWithApiKey:
          "getProductClientPayloadDraftWithApiKey",
        listProductClientPayloadHistoryWithApiKey:
          "listProductClientPayloadHistoryWithApiKey",
        getProductClientPayloadHistoryVersionWithApiKey:
          "getProductClientPayloadHistoryVersionWithApiKey",
      },
      mutation: {
        upsertProduct: "upsertProduct",
        applyCatalog: "applyCatalog",
        setProductState: "setProductState",
        upsertProductClientPayloadWithApiKey:
          "upsertProductClientPayloadWithApiKey",
        removeProductClientPayloadWithApiKey:
          "removeProductClientPayloadWithApiKey",
        saveProductClientPayloadDraftWithApiKey:
          "saveProductClientPayloadDraftWithApiKey",
        discardProductClientPayloadDraftWithApiKey:
          "discardProductClientPayloadDraftWithApiKey",
        publishProductClientPayloadDraftWithApiKey:
          "publishProductClientPayloadDraftWithApiKey",
        rollbackProductClientPayloadWithApiKey:
          "rollbackProductClientPayloadWithApiKey",
        removeProduct: "removeProduct",
      },
      jobs: {
        enqueueProductSync: "enqueueProductSync",
        getSyncJobById: "getSyncJobById",
        cancelProductSync: "cancelProductSync",
      },
    },
  },
}));

vi.mock("../../convex", () => ({
  client: {
    query: mocks.query,
    mutation: mocks.mutation,
  },
  handleConvexError: mocks.handleConvexError,
}));

const { productsRoutes } = await import("./products");

function buildApp() {
  const app = new Hono();
  app.route("/products", productsRoutes);
  return app;
}

describe("productsRoutes", () => {
  beforeEach(() => {
    mocks.handleConvexError.mockReset();
    mocks.handleConvexError.mockReturnValue(null);
    mocks.query.mockReset();
    mocks.mutation.mockReset();
  });

  it("supports Bearer-authenticated admin routes without keys in URLs", async () => {
    const app = buildApp();
    const headers = {
      authorization: "Bearer openiap-kit_sk_admin",
      "content-type": "application/json",
    };

    mocks.query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce({ _id: "job_1", status: "queued" });
    mocks.mutation
      .mockResolvedValueOnce({ id: "product_1", created: true })
      .mockResolvedValueOnce({ id: "product_1", state: "Active" })
      .mockResolvedValueOnce({ jobId: "job_1", deduped: false })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: true });

    const responses = await Promise.all([
      app.request("/products?platform=IOS", { headers }),
      app.request("/products", {
        method: "POST",
        headers,
        body: JSON.stringify({
          productId: "coins_100",
          platform: "IOS",
          type: "Consumable",
          title: "100 coins",
        }),
      }),
      app.request("/products/openiap-kit_pk_mobile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productId: "coins_100",
          platform: "IOS",
          type: "Consumable",
          title: "100 coins",
        }),
      }),
      app.request("/products/state", {
        method: "POST",
        headers,
        body: JSON.stringify({
          productId: "coins_100",
          platform: "IOS",
          state: "Active",
        }),
      }),
      app.request("/products/sync/ios?direction=pull&dryRun=true", {
        method: "POST",
        headers,
      }),
      app.request("/products/sync/jobs/job_1", { headers }),
      app.request("/products/sync/jobs/job_1/cancel", {
        method: "POST",
        headers,
      }),
      app.request("/products/coins_100?platform=IOS", {
        method: "DELETE",
        headers,
      }),
    ]);

    expect(responses.map((response) => response.status)).toEqual([
      200, 200, 403, 200, 202, 200, 200, 200,
    ]);
    expect(mocks.query).toHaveBeenNthCalledWith(1, "listProductsPage", {
      apiKey: "openiap-kit_sk_admin",
      platform: "IOS",
      limit: 25,
    });
    expect(mocks.query).toHaveBeenNthCalledWith(2, "getSyncJobById", {
      apiKey: "openiap-kit_sk_admin",
      jobId: "job_1",
    });
    for (const [, args] of mocks.mutation.mock.calls) {
      expect(args).toMatchObject({ apiKey: "openiap-kit_sk_admin" });
    }
  });

  it("reads and plans catalog files with a secret key only", async () => {
    const app = buildApp();
    const headers = {
      authorization: "Bearer openiap-kit_sk_admin",
      "content-type": "application/json",
    };
    const products = [{ productId: "coins_100", platforms: ["IOS"] }];
    mocks.query.mockResolvedValueOnce({ products });
    mocks.mutation.mockResolvedValue({ applied: false });

    const read = await app.request("/products/catalog", { headers });
    expect(read.status).toBe(200);
    expect(await read.json()).toEqual({ products });
    expect(mocks.query).toHaveBeenCalledWith("getCatalog", {
      apiKey: "openiap-kit_sk_admin",
    });

    // A plan is the default; applying is explicit.
    for (const body of [{ products }, { products, dryRun: false }]) {
      const response = await app.request("/products/catalog", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(200);
    }
    expect(mocks.mutation.mock.calls).toEqual([
      [
        "applyCatalog",
        { apiKey: "openiap-kit_sk_admin", products, dryRun: true },
      ],
      [
        "applyCatalog",
        { apiKey: "openiap-kit_sk_admin", products, dryRun: false },
      ],
    ]);

    for (const body of [
      {},
      { products, dryRun: "no" },
      { products, dryRun: null },
    ]) {
      const invalid = await app.request("/products/catalog", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      expect(invalid.status).toBe(400);
    }

    mocks.mutation.mockRejectedValueOnce(
      new Error(
        'ArgumentValidationError: Value does not match validator.\nPath: .products[0].type\nValue: "Gem"',
      ),
    );
    const mismatch = await app.request("/products/catalog", {
      method: "POST",
      headers,
      body: JSON.stringify({ products }),
    });
    expect(mismatch.status).toBe(400);
    expect(await mismatch.json()).toEqual({
      errors: [
        {
          code: "INVALID_INPUT",
          message: "Catalog field products[0].type has an invalid value",
        },
      ],
    });

    const publishable = await Promise.all([
      app.request("/products/catalog", {
        headers: { authorization: "Bearer openiap-kit_pk_mobile" },
      }),
      app.request("/products/catalog", {
        method: "POST",
        headers: {
          authorization: "Bearer openiap-kit_pk_mobile",
          "content-type": "application/json",
        },
        body: JSON.stringify({ products }),
      }),
    ]);
    expect(publishable.map((response) => response.status)).toEqual([403, 403]);
    expect(mocks.mutation).toHaveBeenCalledTimes(3);
  });

  it("reads one catalog page when a limit or cursor is given", async () => {
    const app = buildApp();
    const headers = { authorization: "Bearer openiap-kit_sk_admin" };
    const page = { products: [], status: [], hasMore: false };
    mocks.query.mockResolvedValue(page);

    const first = await app.request("/products/catalog?limit=50", { headers });
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual(page);
    const next = await app.request("/products/catalog?cursor=pro.monthly", {
      headers,
    });
    expect(next.status).toBe(200);
    expect(mocks.query.mock.calls).toEqual([
      ["getCatalog", { apiKey: "openiap-kit_sk_admin", limit: 50 }],
      ["getCatalog", { apiKey: "openiap-kit_sk_admin", cursor: "pro.monthly" }],
    ]);

    for (const query of [
      "limit=0",
      "limit=501",
      "limit=1.5",
      "limit=ten",
      "cursor=",
      `cursor=${"a".repeat(257)}`,
    ]) {
      const invalid = await app.request(`/products/catalog?${query}`, {
        headers,
      });
      expect(invalid.status).toBe(400);
    }
    expect(mocks.query).toHaveBeenCalledTimes(2);
  });

  it("limits a store push to the products in its body", async () => {
    const app = buildApp();
    const headers = {
      authorization: "Bearer openiap-kit_sk_admin",
      "content-type": "application/json",
    };
    mocks.mutation.mockResolvedValue({ jobId: "job_1", deduped: false });
    const push = (body?: string) =>
      app.request("/products/sync/ios?direction=push&dryRun=false", {
        method: "POST",
        headers,
        ...(body === undefined ? {} : { body }),
      });

    expect(
      (await push(JSON.stringify({ productIds: ["coins_100"] }))).status,
    ).toBe(202);
    expect((await push()).status).toBe(202);
    // Older clients may send an empty body; it still means every product.
    expect((await push("")).status).toBe(202);
    expect(mocks.mutation.mock.calls.map(([, args]) => args)).toEqual([
      {
        apiKey: "openiap-kit_sk_admin",
        platform: "IOS",
        direction: "push",
        dryRun: false,
        productIds: ["coins_100"],
      },
      {
        apiKey: "openiap-kit_sk_admin",
        platform: "IOS",
        direction: "push",
        dryRun: false,
      },
      {
        apiKey: "openiap-kit_sk_admin",
        platform: "IOS",
        direction: "push",
        dryRun: false,
      },
    ]);
    for (const body of [
      "{",
      "null",
      JSON.stringify(["coins_100"]),
      JSON.stringify({ productIds: [""] }),
      JSON.stringify({ removeProductIds: "coins_100" }),
    ])
      expect((await push(body)).status).toBe(400);
    expect(
      (await push(JSON.stringify({ removeProductIds: ["old"] }))).status,
    ).toBe(202);
    // A scope naming every product of a full project still fits.
    const ids = Array.from(
      { length: 2_000 },
      (_, i) => `p.${"x".repeat(100)}.${i}`,
    );
    expect((await push(JSON.stringify({ productIds: ids }))).status).toBe(202);
    expect(mocks.mutation).toHaveBeenCalledTimes(5);
    expect(mocks.mutation.mock.calls[3][1]).toMatchObject({
      removeProductIds: ["old"],
    });
  });

  it("answers catalog body and server failures without leaking details", async () => {
    const app = buildApp();
    const headers = {
      authorization: "Bearer openiap-kit_sk_admin",
      "content-type": "application/json",
    };
    const post = (body: string) =>
      app.request("/products/catalog", { method: "POST", headers, body });

    const notJson = await post("{");
    expect(notJson.status).toBe(400);
    expect(await notJson.json()).toEqual({
      errors: [{ code: "INVALID_INPUT", message: "Body is not JSON" }],
    });
    const tooLarge = await post(
      JSON.stringify({ products: [], pad: "x".repeat(600 * 1024) }),
    );
    expect(tooLarge.status).toBe(413);
    expect(mocks.mutation).not.toHaveBeenCalled();

    // Anything but a shape mismatch is a generic 500.
    mocks.mutation.mockRejectedValueOnce(new Error("database unavailable"));
    const failed = await post(JSON.stringify({ products: [] }));
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({
      errors: [
        {
          code: "PRODUCT_CATALOG_FAILED",
          message: "Product catalog apply failed",
        },
      ],
    });
    mocks.query.mockRejectedValueOnce(new Error("database unavailable"));
    const read = await app.request("/products/catalog", { headers });
    expect(read.status).toBe(500);
    expect(await read.json()).toEqual({
      errors: [
        {
          code: "PRODUCT_CATALOG_FAILED",
          message: "Product catalog read failed",
        },
      ],
    });
  });

  it("returns 403 before any catalog admin access with a publishable key", async () => {
    const app = buildApp();
    const headers = {
      authorization: "Bearer openiap-kit_pk_mobile",
      "content-type": "application/json",
    };
    const requests = [
      app.request("/products", {
        method: "POST",
        headers,
        body: JSON.stringify({
          productId: "coins_100",
          platform: "IOS",
          type: "Consumable",
          title: "100 coins",
        }),
      }),
      app.request("/products/state", {
        method: "POST",
        headers,
        body: JSON.stringify({
          productId: "coins_100",
          platform: "IOS",
          state: "Active",
        }),
      }),
      app.request("/products/sync/ios?direction=pull&dryRun=true", {
        method: "POST",
        headers,
      }),
      app.request("/products/sync/jobs/job_1", { headers }),
      app.request("/products/sync/jobs/job_1/cancel", {
        method: "POST",
        headers,
      }),
      app.request("/products/client-payload/coins_100?platform=IOS", {
        headers,
      }),
      app.request("/products/client-payload/coins_100?platform=IOS", {
        method: "PUT",
        headers,
        body: JSON.stringify({ format: "json", body: "{}" }),
      }),
      app.request(
        "/products/client-payload/coins_100?platform=IOS&expectedVersion=1",
        { method: "DELETE", headers },
      ),
      app.request("/products/client-payload/coins_100/draft?platform=IOS", {
        headers,
      }),
      app.request("/products/client-payload/coins_100/draft?platform=IOS", {
        method: "PUT",
        headers,
        body: JSON.stringify({ format: "json", body: "{}" }),
      }),
      app.request("/products/client-payload/coins_100/publish?platform=IOS", {
        method: "POST",
        headers,
        body: "{}",
      }),
      app.request("/products/client-payload/coins_100/history?platform=IOS", {
        headers,
      }),
      app.request("/products/client-payload/coins_100/rollback?platform=IOS", {
        method: "POST",
        headers,
        body: JSON.stringify({ toVersion: 1 }),
      }),
      app.request("/products/coins_100?platform=IOS", {
        method: "DELETE",
        headers,
      }),
    ];

    for (const request of requests) {
      const response = await request;
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({
        errors: [
          {
            code: "INSUFFICIENT_SCOPE",
            message:
              "This operation requires a secret admin key. Publishable mobile keys cannot access administrative operations.",
          },
        ],
      });
    }
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("keeps publishable product and client-payload reads available", async () => {
    const app = buildApp();
    const headers = {
      authorization: "Bearer openiap-kit_pk_mobile",
    };
    const clientPayload = {
      format: "toml",
      body: 'tier = "premium"',
      version: 1,
      updatedAt: 123,
    };
    mocks.query
      .mockResolvedValueOnce({
        products: [{ productId: "premium", clientPayload }],
        hasMore: false,
      })
      .mockResolvedValueOnce({ status: "found", clientPayload });

    const listResponse = await app.request(
      "/products?platform=IOS&includeClientPayload=true",
      { headers },
    );
    const payloadResponse = await app.request(
      "/products/openiap-kit_pk_mobile/premium/client-payload?platform=IOS",
    );

    expect(listResponse.status).toBe(200);
    expect(payloadResponse.status).toBe(200);
    await expect(payloadResponse.json()).resolves.toEqual({
      clientPayload,
    });
    expect(mocks.query).toHaveBeenNthCalledWith(
      1,
      "listProductsWithClientPayloads",
      {
        apiKey: "openiap-kit_pk_mobile",
        platform: "IOS",
        limit: 25,
      },
    );
    expect(mocks.query).toHaveBeenNthCalledWith(
      2,
      "getProductClientPayloadIfChanged",
      {
        apiKey: "openiap-kit_pk_mobile",
        productId: "premium",
        platform: "IOS",
      },
    );
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("requires Bearer authentication on keyless admin routes", async () => {
    const app = buildApp();
    const response = await app.request("/products/sync/ios", {
      method: "POST",
    });

    expect(response.status).toBe(401);
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("retires secret-key-in-path product routes", async () => {
    const app = buildApp();
    const response = await app.request(
      "/products/openiap-kit_sk_secret/sync/ios",
      { method: "POST" },
    );

    expect(response.status).toBe(410);
    await expect(response.json()).resolves.toEqual({
      errors: [
        {
          code: "SECRET_API_KEY_IN_URL",
          message:
            "Secret API keys are not accepted in URLs. Use Authorization: Bearer <secret-key> on the canonical route. This key has been exposed in a URL — rotate it.",
        },
      ],
    });
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("rejects oversized path apiKey before calling Convex", async () => {
    const app = buildApp();
    const response = await app.request(`/products/${"a".repeat(129)}`);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      errors: [{ code: "INVALID_API_KEY", message: "API key is too long" }],
    });
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("rejects blank path apiKey before calling Convex", async () => {
    const app = buildApp();
    const response = await app.request("/products/%20%20");

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      errors: [{ code: "INVALID_API_KEY", message: "API key is required" }],
    });
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("rejects oversized productId inputs before calling Convex", async () => {
    const app = buildApp();
    const productId = "p".repeat(257);

    const cases = [
      app.request("/products/key", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productId,
          platform: "IOS",
          type: "Subscription",
          title: "Premium",
        }),
      }),
      app.request("/products/key/state", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productId,
          platform: "IOS",
          state: "Draft",
        }),
      }),
      app.request(`/products/key/${productId}?platform=IOS`, {
        method: "DELETE",
      }),
    ];

    for (const responsePromise of cases) {
      const response = await responsePromise;
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        errors: [
          { code: "INVALID_INPUT", message: "productId must be ≤ 256 chars" },
        ],
      });
    }

    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("rejects blank productId path params before calling Convex", async () => {
    const app = buildApp();

    const response = await app.request("/products/key/%20%20?platform=IOS", {
      method: "DELETE",
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      errors: [
        { code: "INVALID_INPUT", message: "productId must not be empty" },
      ],
    });
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("rejects oversized product bodies before calling Convex", async () => {
    const app = buildApp();

    const response = await app.request("/products/key", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        productId: "premium_monthly",
        platform: "IOS",
        type: "Subscription",
        title: "Premium",
        description: "x".repeat(64 * 1024),
      }),
    });

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      errors: [
        { code: "PAYLOAD_TOO_LARGE", message: "Product payload is too large" },
      ],
    });
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("rejects oversized product content-length before reading the body", async () => {
    const app = buildApp();

    const response = await app.request("/products/key", {
      method: "POST",
      headers: { "content-length": String(64 * 1024 + 1) },
    });

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      errors: [
        { code: "PAYLOAD_TOO_LARGE", message: "Product payload is too large" },
      ],
    });
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("rejects non-object product bodies before calling Convex", async () => {
    const app = buildApp();
    const cases = [
      [
        app.request("/products/key", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "null",
        }),
        {
          code: "INVALID_INPUT",
          message: "productId, platform, type, title are required",
        },
      ],
      [
        app.request("/products/key/state", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "null",
        }),
        {
          code: "INVALID_INPUT",
          message: "productId, platform, state are required",
        },
      ],
    ] as const;

    for (const [responsePromise, error] of cases) {
      const response = await responsePromise;
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({ errors: [error] });
    }

    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("rejects invalid product enum inputs before calling Convex", async () => {
    const app = buildApp();

    const cases = [
      [
        app.request("/products/key?platform=Web"),
        { code: "INVALID_INPUT", message: "platform must be IOS|Android" },
      ],
      [
        app.request("/products/key", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            productId: "premium_monthly",
            platform: "IOS",
            type: "Rental",
            title: "Premium",
          }),
        }),
        {
          code: "INVALID_INPUT",
          message: "type must be Subscription|NonConsumable|Consumable",
        },
      ],
      [
        app.request("/products/key/state", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            productId: "premium_monthly",
            platform: "IOS",
            state: "Deleted",
          }),
        }),
        {
          code: "INVALID_INPUT",
          message: "state must be Draft|Ready|Active|Removed",
        },
      ],
    ] as const;

    for (const [responsePromise, error] of cases) {
      const response = await responsePromise;
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({ errors: [error] });
    }

    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("rejects invalid product string fields before calling Convex", async () => {
    const app = buildApp();
    const cases = [
      [
        {
          productId: "   ",
          platform: "IOS",
          type: "Subscription",
          title: "Premium",
          subscriptionGroupName: "premium_tiers",
        },
        {
          code: "INVALID_INPUT",
          message: "productId, platform, type, title are required",
        },
      ],
      [
        {
          productId: "premium_monthly",
          platform: "IOS",
          type: "Subscription",
          title: "   ",
          subscriptionGroupName: "premium_tiers",
        },
        {
          code: "INVALID_INPUT",
          message: "productId, platform, type, title are required",
        },
      ],
      [
        {
          productId: "premium_monthly",
          platform: "IOS",
          type: "Subscription",
          title: 42,
          subscriptionGroupName: "premium_tiers",
        },
        { code: "INVALID_INPUT", message: "title must be a string" },
      ],
      [
        {
          productId: "premium_monthly",
          platform: "IOS",
          type: "Subscription",
          title: "Premium",
          subscriptionGroupName: {},
        },
        {
          code: "INVALID_INPUT",
          message:
            "description, currency, subscriptionGroupName, reviewNote must be strings",
        },
      ],
    ] as const;

    for (const [body, error] of cases) {
      const response = await app.request("/products/key", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({ errors: [error] });
    }

    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("rejects malformed localizations and forwards valid ones", async () => {
    const app = buildApp();
    const base = {
      productId: "coins_100",
      platform: "Android",
      type: "Consumable",
      title: "100 coins",
    };
    const message =
      "localizations must be an array of { locale, title, description? } strings";
    const rejected = [
      { ...base, localizations: "ko-KR" },
      { ...base, localizations: [{ locale: "ko-KR" }] },
      { ...base, localizations: [{ locale: 1, title: "코인" }] },
      {
        ...base,
        localizations: [{ locale: "ko-KR", title: "코인", description: 5 }],
      },
      { ...base, localizations: [null] },
    ];

    for (const body of rejected) {
      const response = await app.request("/products/key", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        errors: [{ code: "INVALID_INPUT", message }],
      });
    }
    expect(mocks.mutation).not.toHaveBeenCalled();

    // The shape check must not become the validation: locale format,
    // length, and duplicate rules live in the Convex mutation so every
    // surface shares them, which only works if a well-shaped payload
    // actually reaches it intact.
    mocks.mutation.mockResolvedValueOnce({ id: "product_1", created: true });
    const accepted = await app.request("/products/key", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...base,
        localizations: [
          { locale: "ko-KR", title: "코인 100개", description: "코인" },
          { locale: "ja-JP", title: "コイン100個" },
        ],
      }),
    });

    expect(accepted.status).toBe(200);
    expect(mocks.mutation.mock.calls[0]?.[1]).toMatchObject({
      localizations: [
        { locale: "ko-KR", title: "코인 100개", description: "코인" },
        { locale: "ja-JP", title: "コイン100個" },
      ],
    });
  });

  it("rejects invalid product prices before calling Convex", async () => {
    const app = buildApp();

    const cases = [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, "990000"] as const;

    for (const priceAmountMicros of cases) {
      const response = await app.request("/products/key", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productId: "premium_monthly",
          platform: "IOS",
          type: "Subscription",
          title: "Premium",
          subscriptionGroupName: "premium_tiers",
          priceAmountMicros,
        }),
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        errors: [
          {
            code: "INVALID_INPUT",
            message: "priceAmountMicros must be a non-negative safe integer",
          },
        ],
      });
    }

    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("keeps the legacy sync route at 64 KiB for a chunked body", async () => {
    const app = buildApp();
    const chunk = new TextEncoder().encode(
      JSON.stringify({ productIds: ["x".repeat(70 * 1024)] }),
    );
    const response = await app.request(
      "/products/key/sync/ios?direction=push",
      {
        method: "POST",
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(chunk);
            controller.close();
          },
        }),
        duplex: "half",
      } as RequestInit,
    );
    expect(response.status).toBe(413);
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("rejects invalid sync query params before calling Convex", async () => {
    const app = buildApp();
    const cases = [
      [
        app.request("/products/key/sync/ios?direction=sideways", {
          method: "POST",
        }),
        {
          code: "INVALID_INPUT",
          message: "direction must be pull|push|both|purge-local",
        },
      ],
      [
        app.request("/products/key/sync/ios?dryRun=banana", {
          method: "POST",
        }),
        {
          code: "INVALID_INPUT",
          message: "dryRun must be true|false",
        },
      ],
    ] as const;

    for (const [responsePromise, error] of cases) {
      const response = await responsePromise;
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({ errors: [error] });
    }
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("enqueues product sync jobs", async () => {
    const app = buildApp();
    mocks.mutation.mockResolvedValueOnce({
      jobId: "job_123",
      deduped: false,
    });

    const response = await app.request(
      "/products/key/sync/android?direction=push&dryRun=true",
      {
        method: "POST",
      },
    );

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toEqual({
      jobId: "job_123",
      deduped: false,
    });
    expect(mocks.mutation).toHaveBeenCalledWith("enqueueProductSync", {
      apiKey: "key",
      platform: "Android",
      direction: "push",
      dryRun: true,
    });
  });

  it("rejects oversized sync job ids before calling Convex", async () => {
    const app = buildApp();
    const jobId = "j".repeat(257);

    const cases = [
      app.request(`/products/key/sync/jobs/${jobId}`),
      app.request(`/products/key/sync/jobs/${jobId}/cancel`, {
        method: "POST",
      }),
    ];

    for (const responsePromise of cases) {
      const response = await responsePromise;
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        errors: [
          { code: "INVALID_INPUT", message: "jobId must be ≤ 256 chars" },
        ],
      });
    }

    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("rejects blank sync job ids before calling Convex", async () => {
    const app = buildApp();

    const cases = [
      app.request("/products/key/sync/jobs/%20%20"),
      app.request("/products/key/sync/jobs/%20%20/cancel", {
        method: "POST",
      }),
    ];

    for (const responsePromise of cases) {
      const response = await responsePromise;
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        errors: [{ code: "INVALID_INPUT", message: "jobId must not be empty" }],
      });
    }

    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("requires iOS subscription group names before calling Convex", async () => {
    const app = buildApp();

    const response = await app.request("/products/key", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        productId: "premium_monthly",
        platform: "IOS",
        type: "Subscription",
        title: "Premium",
      }),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      errors: [
        {
          code: "INVALID_INPUT",
          message:
            "subscriptionGroupName is required for iOS Subscription products",
        },
      ],
    });
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("forwards subscription metadata to Convex", async () => {
    const app = buildApp();
    mocks.mutation.mockResolvedValueOnce({ id: "product-id", created: true });

    const response = await app.request("/products/key", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        productId: "premium_monthly",
        platform: "IOS",
        type: "Subscription",
        title: "Premium",
        billingPeriod: "P1M",
        subscriptionGroupName: "premium_tiers",
        reviewNote: "Sandbox review note",
      }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      id: "product-id",
      created: true,
    });
    expect(mocks.mutation).toHaveBeenCalledWith("upsertProduct", {
      apiKey: "key",
      productId: "premium_monthly",
      platform: "IOS",
      type: "Subscription",
      title: "Premium",
      description: undefined,
      localizations: undefined,
      regions: undefined,
      priceAmountMicros: undefined,
      currency: undefined,
      billingPeriod: "P1M",
      subscriptionGroupName: "premium_tiers",
      reviewNote: "Sandbox review note",
      state: undefined,
    });
  });

  it('forwards "all" and [] sales-region states to Convex', async () => {
    const app = buildApp();
    mocks.mutation.mockResolvedValue({ id: "product-id", created: false });

    for (const regions of ["all", []] as const) {
      const response = await app.request("/products/key", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productId: "coins",
          platform: "Android",
          type: "Consumable",
          title: "Coins",
          regions,
        }),
      });

      expect(response.status).toBe(200);
      expect(mocks.mutation).toHaveBeenLastCalledWith(
        "upsertProduct",
        expect.objectContaining({ regions }),
      );
    }
  });

  it("rejects malformed sales-region states before calling Convex", async () => {
    const app = buildApp();
    for (const regions of ["inherit", { mode: "all" }, ["US", 1]]) {
      mocks.mutation.mockClear();
      const response = await app.request("/products/key", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productId: "coins",
          platform: "Android",
          type: "Consumable",
          title: "Coins",
          regions,
        }),
      });

      expect(response.status).toBe(400);
      expect(mocks.mutation).not.toHaveBeenCalled();
    }
  });

  it("strictly parses and forwards the bounded client-payload list opt-in", async () => {
    const app = buildApp();
    mocks.query.mockResolvedValueOnce({
      products: [{ productId: "premium" }],
      hasMore: true,
      nextCursor: "opaque/next=2",
    });

    const response = await app.request(
      "/products/key?platform=IOS&includeClientPayload=true&limit=10&cursor=opaque%2Fstart%3D1",
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      products: [{ productId: "premium" }],
      hasMore: true,
      nextCursor: "opaque/next=2",
    });
    expect(mocks.query).toHaveBeenLastCalledWith(
      "listProductsWithClientPayloads",
      {
        apiKey: "key",
        platform: "IOS",
        limit: 10,
        cursor: "opaque/start=1",
      },
    );

    mocks.query.mockResolvedValue({ products: [], hasMore: false });
    const explicitFalse = await app.request(
      "/products/key?platform=IOS&includeClientPayload=false",
    );
    expect(explicitFalse.status).toBe(200);
    await expect(explicitFalse.json()).resolves.toEqual({
      products: [],
      hasMore: false,
    });
    expect(mocks.query).toHaveBeenLastCalledWith("listProductsPage", {
      apiKey: "key",
      platform: "IOS",
      limit: 25,
    });

    mocks.query.mockClear();
    const invalid = await app.request(
      "/products/key?includeClientPayload=TRUE",
    );
    expect(invalid.status).toBe(400);
    await expect(invalid.json()).resolves.toEqual({
      errors: [
        {
          code: "INVALID_INPUT",
          message: "includeClientPayload must be true|false",
        },
      ],
    });
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("requires a platform and validates payload-page inputs before Convex", async () => {
    const app = buildApp();
    const cases = [
      [
        "/products/key?includeClientPayload=true",
        "platform is required when includeClientPayload=true",
      ],
      [
        "/products/key?platform=IOS&includeClientPayload=true&limit=0",
        "limit must be an integer between 1 and 50",
      ],
      [
        "/products/key?platform=IOS&includeClientPayload=true&limit=51",
        "limit must be an integer between 1 and 50",
      ],
      [
        "/products/key?platform=IOS&includeClientPayload=true&limit=1.5",
        "limit must be an integer between 1 and 50",
      ],
      [
        "/products/key?platform=IOS&includeClientPayload=true&cursor=%20",
        "cursor must be a non-empty string of at most 4096 characters",
      ],
    ] as const;

    for (const [url, message] of cases) {
      const response = await app.request(url);
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        errors: [{ code: "INVALID_INPUT", message }],
      });
    }
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("requires bounded pagination on the default catalog path", async () => {
    const app = buildApp();
    for (const url of [
      "/products/key?platform=IOS&limit=not-a-number",
      "/products/key?platform=IOS&limit=51",
      "/products/key?platform=IOS&cursor=%20",
      `/products/key?platform=IOS&cursor=${"x".repeat(4097)}`,
    ]) {
      const response = await app.request(url);
      expect(response.status).toBe(400);
    }
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("uses the 25-item payload page default", async () => {
    const app = buildApp();
    mocks.query.mockResolvedValueOnce({ products: [], hasMore: false });

    const response = await app.request(
      "/products/key?platform=Android&includeClientPayload=true",
    );

    expect(response.status).toBe(200);
    expect(mocks.query).toHaveBeenCalledWith("listProductsWithClientPayloads", {
      apiKey: "key",
      platform: "Android",
      limit: 25,
    });
  });

  it("returns a restartable 400 when catalog churn invalidates a cursor", async () => {
    const app = buildApp();
    mocks.query.mockRejectedValueOnce(
      new ConvexError({
        isConvexSystemError: true,
        paginationError: "InvalidCursor",
      }),
    );

    const response = await app.request(
      "/products/key?platform=IOS&includeClientPayload=true&cursor=stale",
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      errors: [
        {
          code: "INVALID_CURSOR",
          message:
            "cursor is no longer valid; restart from the first page without cursor",
        },
      ],
    });
  });

  it("keeps the default product list read opted out", async () => {
    const app = buildApp();
    mocks.query.mockResolvedValueOnce({ products: [], hasMore: false });

    const response = await app.request("/products/key");

    expect(response.status).toBe(200);
    expect(mocks.query).toHaveBeenCalledWith("listProductsPage", {
      apiKey: "key",
      platform: undefined,
      limit: 25,
    });
  });

  it("rate-limits every Bearer admin route like its key-in-path alias", async () => {
    const app = buildApp();
    const headers = {
      authorization: "Bearer openiap-kit_sk_admin",
      "content-type": "application/json",
    };
    mocks.query.mockResolvedValue(null);
    mocks.mutation.mockResolvedValue({ ok: true });
    const routes: Array<[string, string]> = [
      ["POST", "/products"],
      ["GET", "/products/catalog"],
      ["POST", "/products/catalog"],
      ["POST", "/products/state"],
      ["POST", "/products/sync/ios"],
      ["GET", "/products/sync/jobs/job_1"],
      ["POST", "/products/sync/jobs/job_1/cancel"],
      ["GET", "/products/client-payload/premium?platform=IOS"],
      ["PUT", "/products/client-payload/premium?platform=IOS"],
      ["DELETE", "/products/client-payload/premium?platform=IOS"],
      ["GET", "/products/client-payload/premium/draft?platform=IOS"],
      ["PUT", "/products/client-payload/premium/draft?platform=IOS"],
      ["DELETE", "/products/client-payload/premium/draft?platform=IOS"],
      ["POST", "/products/client-payload/premium/publish?platform=IOS"],
      ["GET", "/products/client-payload/premium/history?platform=IOS"],
      ["GET", "/products/client-payload/premium/history/2?platform=IOS"],
      ["POST", "/products/client-payload/premium/rollback?platform=IOS"],
      ["DELETE", "/products/premium?platform=IOS"],
    ];

    for (const [method, path] of routes) {
      const response = await app.request(path, {
        method,
        headers,
        ...(method === "GET" || method === "DELETE" ? {} : { body: "{}" }),
      });
      expect(
        response.headers.get("x-ratelimit-limit"),
        `${method} ${path}`,
      ).toBe("600");
    }
  });

  it("serves the product client-payload read endpoint", async () => {
    const app = buildApp();
    const clientPayload = {
      format: "toml",
      body: 'rule = "premium"',
      version: 3,
      updatedAt: 123,
    };
    mocks.query.mockResolvedValueOnce({ status: "found", clientPayload });

    const response = await app.request(
      "/products/key/premium.monthly/client-payload?platform=Android",
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ clientPayload });
    expect(mocks.query).toHaveBeenCalledWith(
      "getProductClientPayloadIfChanged",
      {
        apiKey: "key",
        productId: "premium.monthly",
        platform: "Android",
      },
    );
    expect(response.headers.get("cache-control")).toBe("private, no-cache");
    expect(response.headers.get("vary")).toBe("Authorization");
    expect(response.headers.get("x-ratelimit-limit")).toBe("600");
    expect(response.headers.get("x-ratelimit-remaining")).not.toBeNull();
    expect(response.headers.get("etag")).toMatch(
      /^"iapkit-client-payload-[A-Za-z0-9_-]{16}-v3"$/,
    );
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  // Golden: shipped SDK caches key on these exact bytes. Change only with a
  // client migration.
  it("pins the public client-payload GET wire format", async () => {
    const app = buildApp();
    const path =
      "/products/openiap-kit_pk_golden/premium_monthly/client-payload?platform=IOS";
    const etag = '"iapkit-client-payload-SqWgLnewTVKwyBe5-v7"';
    mocks.query
      .mockResolvedValueOnce({
        status: "found",
        clientPayload: {
          format: "json",
          body: '{"a":1}',
          version: 7,
          updatedAt: 1784160000000,
        },
      })
      .mockResolvedValueOnce({ status: "not_modified", version: 7 })
      .mockResolvedValueOnce({ status: "not_found" });

    const found = await app.request(path);
    expect(found.status).toBe(200);
    expect(found.headers.get("content-type")).toBe("application/json");
    expect(found.headers.get("cache-control")).toBe("private, no-cache");
    expect(found.headers.get("vary")).toBe("Authorization");
    expect(found.headers.get("etag")).toBe(etag);
    expect(await found.text()).toBe(
      '{"clientPayload":{"format":"json","body":"{\\"a\\":1}","version":7,"updatedAt":1784160000000}}',
    );

    const notModified = await app.request(path, {
      headers: { "if-none-match": `W/${etag}, "other"` },
    });
    expect(notModified.status).toBe(304);
    expect(notModified.headers.get("etag")).toBe(etag);
    expect(notModified.headers.get("cache-control")).toBe("private, no-cache");
    expect(notModified.headers.get("vary")).toBe("Authorization");
    expect(notModified.headers.get("content-type")).toBeNull();
    expect(await notModified.text()).toBe("");
    expect(mocks.query).toHaveBeenNthCalledWith(
      2,
      "getProductClientPayloadIfChanged",
      expect.objectContaining({ knownVersion: 7 }),
    );

    const missing = await app.request(path, {
      headers: { "if-none-match": etag },
    });
    expect(missing.status).toBe(404);
    expect(missing.headers.get("etag")).toBeNull();
    expect(missing.headers.get("content-type")).toBe("application/json");
    expect(missing.headers.get("cache-control")).toBe("private, no-cache");
    expect(await missing.text()).toBe(
      '{"errors":[{"code":"NOT_FOUND","message":"Product client payload not found"}]}',
    );
  });

  it("returns a scoped 304 without accepting another key's ETag", async () => {
    const app = buildApp();
    const clientPayload = {
      format: "text",
      body: "rules",
      version: 4,
      updatedAt: 123,
    };
    mocks.query
      .mockResolvedValueOnce({ status: "found", clientPayload })
      .mockResolvedValueOnce({ status: "not_modified", version: 4 })
      .mockResolvedValueOnce({ status: "found", clientPayload });

    const first = await app.request(
      "/products/openiap-kit_pk_a/premium/client-payload?platform=IOS",
    );
    const etag = first.headers.get("etag");
    expect(etag).toBeTruthy();

    const unchanged = await app.request(
      "/products/openiap-kit_pk_a/premium/client-payload?platform=IOS",
      { headers: { "if-none-match": etag! } },
    );
    expect(unchanged.status).toBe(304);
    expect(await unchanged.text()).toBe("");
    expect(unchanged.headers.get("etag")).toBe(etag);
    expect(mocks.query).toHaveBeenNthCalledWith(
      2,
      "getProductClientPayloadIfChanged",
      {
        apiKey: "openiap-kit_pk_a",
        productId: "premium",
        platform: "IOS",
        knownVersion: 4,
      },
    );

    const otherProject = await app.request(
      "/products/openiap-kit_pk_b/premium/client-payload?platform=IOS",
      { headers: { "if-none-match": etag! } },
    );
    expect(otherProject.status).toBe(200);
    expect(mocks.query).toHaveBeenNthCalledWith(
      3,
      "getProductClientPayloadIfChanged",
      {
        apiKey: "openiap-kit_pk_b",
        productId: "premium",
        platform: "IOS",
      },
    );
  });

  it("serves the secret-key editor revision after payload deletion", async () => {
    const app = buildApp();
    mocks.query.mockResolvedValueOnce({ expectedVersion: 4 });

    const response = await app.request(
      "/products/client-payload/premium.monthly?platform=IOS",
      {
        headers: { authorization: "Bearer openiap-kit_sk_secret" },
      },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ expectedVersion: 4 });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.query).toHaveBeenCalledWith(
      "getProductClientPayloadEditorStateWithApiKey",
      {
        apiKey: "openiap-kit_sk_secret",
        productId: "premium.monthly",
        platform: "IOS",
      },
    );
  });

  it("forwards secret-key client-payload updates and removals", async () => {
    const app = buildApp();
    mocks.mutation
      .mockResolvedValueOnce({
        id: "payload-id",
        created: true,
        changed: true,
        version: 1,
        updatedAt: 123,
      })
      .mockResolvedValueOnce({ ok: true });

    const updateResponse = await app.request(
      "/products/client-payload/premium.monthly?platform=IOS",
      {
        method: "PUT",
        headers: {
          authorization: "Bearer openiap-kit_sk_secret",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          format: "toml",
          body: 'rule = "premium"',
          expectedVersion: 0,
        }),
      },
    );
    expect(updateResponse.status).toBe(200);
    await expect(updateResponse.json()).resolves.toMatchObject({
      version: 1,
      changed: true,
    });
    expect(mocks.mutation).toHaveBeenNthCalledWith(
      1,
      "upsertProductClientPayloadWithApiKey",
      {
        apiKey: "openiap-kit_sk_secret",
        productId: "premium.monthly",
        platform: "IOS",
        format: "toml",
        body: 'rule = "premium"',
        expectedVersion: 0,
      },
    );

    const removeResponse = await app.request(
      "/products/client-payload/premium.monthly?platform=IOS&expectedVersion=1",
      {
        method: "DELETE",
        headers: { authorization: "Bearer openiap-kit_sk_secret" },
      },
    );
    expect(removeResponse.status).toBe(200);
    await expect(removeResponse.json()).resolves.toEqual({ ok: true });
    expect(mocks.mutation).toHaveBeenNthCalledWith(
      2,
      "removeProductClientPayloadWithApiKey",
      {
        apiKey: "openiap-kit_sk_secret",
        productId: "premium.monthly",
        platform: "IOS",
        expectedVersion: 1,
      },
    );
  });

  it("forwards the secret-key payload draft, publish, history, and rollback routes", async () => {
    const app = buildApp();
    const auth = { authorization: "Bearer openiap-kit_sk_secret" };
    const json = { ...auth, "content-type": "application/json" };
    const target = {
      apiKey: "openiap-kit_sk_secret",
      productId: "premium.monthly",
      platform: "IOS",
    };
    const write = {
      id: "payload-id",
      created: false,
      changed: true,
      version: 5,
      updatedAt: 123,
    };
    mocks.query
      .mockResolvedValueOnce({ expectedDraftRevision: 0 })
      .mockResolvedValueOnce([{ version: 4, action: "publish", createdAt: 1 }])
      .mockResolvedValueOnce({ version: 4, action: "publish", createdAt: 1 });
    mocks.mutation
      .mockResolvedValueOnce({
        changed: true,
        revision: 1,
        baseVersion: 4,
        updatedAt: 9,
      })
      .mockResolvedValueOnce(write)
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ...write, version: 6 });
    const base = "/products/client-payload/premium.monthly";

    const draft = await app.request(`${base}/draft?platform=IOS`, {
      headers: auth,
    });
    await expect(draft.json()).resolves.toEqual({ expectedDraftRevision: 0 });
    expect(draft.headers.get("cache-control")).toBe("private, no-store");

    const saved = await app.request(`${base}/draft?platform=IOS`, {
      method: "PUT",
      headers: json,
      body: JSON.stringify({
        format: "json",
        body: '{"a":1}',
        expectedDraftRevision: 0,
        expectedVersion: 4,
      }),
    });
    expect(saved.status).toBe(200);
    const published = await app.request(`${base}/publish?platform=IOS`, {
      method: "POST",
      headers: json,
      body: JSON.stringify({
        expectedVersion: 4,
        expectedDraftRevision: 1,
        note: "Spring copy",
      }),
    });
    await expect(published.json()).resolves.toEqual(write);
    const discarded = await app.request(
      `${base}/draft?platform=IOS&expectedDraftRevision=2`,
      { method: "DELETE", headers: auth },
    );
    await expect(discarded.json()).resolves.toEqual({ ok: true });
    const history = await app.request(`${base}/history?platform=IOS`, {
      headers: auth,
    });
    await expect(history.json()).resolves.toEqual({
      versions: [{ version: 4, action: "publish", createdAt: 1 }],
    });
    const version = await app.request(`${base}/history/4?platform=IOS`, {
      headers: auth,
    });
    await expect(version.json()).resolves.toEqual({
      version: { version: 4, action: "publish", createdAt: 1 },
    });
    const rolledBack = await app.request(`${base}/rollback?platform=IOS`, {
      method: "POST",
      headers: json,
      body: JSON.stringify({ toVersion: 4, expectedVersion: 5 }),
    });
    await expect(rolledBack.json()).resolves.toMatchObject({ version: 6 });

    expect(mocks.query.mock.calls).toEqual([
      ["getProductClientPayloadDraftWithApiKey", target],
      ["listProductClientPayloadHistoryWithApiKey", target],
      [
        "getProductClientPayloadHistoryVersionWithApiKey",
        { ...target, version: 4 },
      ],
    ]);
    expect(mocks.mutation.mock.calls).toEqual([
      [
        "saveProductClientPayloadDraftWithApiKey",
        {
          ...target,
          format: "json",
          body: '{"a":1}',
          expectedDraftRevision: 0,
          expectedVersion: 4,
        },
      ],
      [
        "publishProductClientPayloadDraftWithApiKey",
        {
          ...target,
          expectedVersion: 4,
          expectedDraftRevision: 1,
          note: "Spring copy",
        },
      ],
      [
        "discardProductClientPayloadDraftWithApiKey",
        { ...target, expectedDraftRevision: 2 },
      ],
      [
        "rollbackProductClientPayloadWithApiKey",
        { ...target, toVersion: 4, expectedVersion: 5 },
      ],
    ]);
  });

  it("routes a product named sync to the payload publish route", async () => {
    const app = buildApp();
    mocks.mutation.mockResolvedValueOnce({
      id: "payload-id",
      created: true,
      changed: true,
      version: 1,
      updatedAt: 1,
    });

    const response = await app.request(
      "/products/client-payload/sync/publish?platform=IOS",
      {
        method: "POST",
        headers: {
          authorization: "Bearer openiap-kit_sk_secret",
          "content-type": "application/json",
        },
        body: "{}",
      },
    );

    expect(response.status).toBe(200);
    expect(mocks.mutation).toHaveBeenCalledWith(
      "publishProductClientPayloadDraftWithApiKey",
      { apiKey: "openiap-kit_sk_secret", productId: "sync", platform: "IOS" },
    );
  });

  it("publishes the draft when the body is empty, since every field is optional", async () => {
    const app = buildApp();
    mocks.mutation.mockResolvedValueOnce({
      id: "payload-id",
      created: false,
      changed: true,
      version: 2,
      updatedAt: 1,
    });

    const response = await app.request(
      "/products/client-payload/premium/publish?platform=IOS",
      {
        method: "POST",
        headers: { authorization: "Bearer openiap-kit_sk_secret" },
      },
    );

    expect(response.status).toBe(200);
    expect(mocks.mutation).toHaveBeenCalledWith(
      "publishProductClientPayloadDraftWithApiKey",
      {
        apiKey: "openiap-kit_sk_secret",
        productId: "premium",
        platform: "IOS",
      },
    );
  });

  it("validates payload lifecycle inputs before Convex", async () => {
    const app = buildApp();
    const headers = {
      authorization: "Bearer openiap-kit_sk_secret",
      "content-type": "application/json",
    };
    const base = "/products/client-payload/premium";
    const cases: Array<[string, RequestInit]> = [
      [
        `${base}/draft?platform=IOS`,
        {
          method: "PUT",
          headers,
          body: JSON.stringify({ format: "yaml", body: "a: 1" }),
        },
      ],
      [
        `${base}/draft?platform=IOS`,
        {
          method: "PUT",
          headers,
          body: JSON.stringify({
            format: "text",
            body: "a",
            expectedDraftRevision: -1,
          }),
        },
      ],
      [
        `${base}/draft?platform=IOS`,
        {
          method: "PUT",
          headers,
          body: JSON.stringify({
            format: "text",
            body: "a",
            expectedVersion: "4",
          }),
        },
      ],
      [
        `${base}/draft?platform=IOS&expectedDraftRevision=x`,
        { method: "DELETE", headers },
      ],
      [`${base}/publish?platform=IOS`, { method: "POST", headers, body: "[]" }],
      [
        `${base}/publish?platform=IOS`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ note: "n".repeat(501) }),
        },
      ],
      [
        `${base}/publish?platform=IOS`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ expectedDraftRevision: 1.5 }),
        },
      ],
      [`${base}/history/0?platform=IOS`, { headers }],
      [`${base}/history/latest?platform=IOS`, { headers }],
      [`${base}/history?platform=Web`, { headers }],
      [
        `${base}/rollback?platform=IOS`,
        { method: "POST", headers, body: JSON.stringify({ toVersion: 0 }) },
      ],
      [
        `${base}/rollback?platform=IOS`,
        { method: "POST", headers, body: JSON.stringify({}) },
      ],
    ];

    for (const [path, init] of cases) {
      const response = await app.request(path, init);
      expect(response.status, `${init.method ?? "GET"} ${path}`).toBe(400);
    }
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("returns 404 when the secret key cannot read payload history", async () => {
    const app = buildApp();
    mocks.query.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    const headers = { authorization: "Bearer openiap-kit_sk_secret" };

    const list = await app.request(
      "/products/client-payload/premium/history?platform=IOS",
      { headers },
    );
    const entry = await app.request(
      "/products/client-payload/premium/history/3?platform=IOS",
      { headers },
    );

    expect([list.status, entry.status]).toEqual([404, 404]);
  });

  it("accepts a fully escaped 16 KiB text client payload envelope", async () => {
    const app = buildApp();
    const payloadBody = "\0".repeat(16 * 1024);
    const encodedBody = JSON.stringify({
      format: "text",
      body: payloadBody,
      expectedVersion: 0,
    });
    expect(new TextEncoder().encode(encodedBody).byteLength).toBeGreaterThan(
      64 * 1024,
    );
    mocks.mutation.mockResolvedValueOnce({
      id: "payload-id",
      created: true,
      changed: true,
      version: 1,
      updatedAt: 123,
    });

    const response = await app.request(
      "/products/client-payload/premium.monthly?platform=IOS",
      {
        method: "PUT",
        headers: {
          authorization: "Bearer openiap-kit_sk_secret",
          "content-type": "application/json",
        },
        body: encodedBody,
      },
    );

    expect(response.status).toBe(200);
    expect(mocks.mutation).toHaveBeenCalledWith(
      "upsertProductClientPayloadWithApiKey",
      expect.objectContaining({ body: payloadBody }),
    );
  });

  it("requires a Bearer key for client-payload writes", async () => {
    const app = buildApp();
    const response = await app.request(
      "/products/client-payload/premium?platform=IOS",
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ format: "json", body: "{}" }),
      },
    );

    expect(response.status).toBe(401);
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("validates client-payload write inputs before Convex", async () => {
    const app = buildApp();
    const headers = {
      authorization: "Bearer openiap-kit_sk_secret",
      "content-type": "application/json",
    };
    const cases = [
      app.request("/products/client-payload/premium?platform=IOS", {
        method: "PUT",
        headers,
        body: JSON.stringify({ format: "yaml", body: "rule: premium" }),
      }),
      app.request("/products/client-payload/premium?platform=IOS", {
        method: "PUT",
        headers,
        body: JSON.stringify({ format: "json", body: {} }),
      }),
      app.request("/products/client-payload/premium?platform=IOS", {
        method: "PUT",
        headers,
        body: JSON.stringify({
          format: "json",
          body: "{}",
          expectedVersion: -1,
        }),
      }),
      app.request(
        "/products/client-payload/premium?platform=IOS&expectedVersion=1.5",
        {
          method: "DELETE",
          headers: { authorization: "Bearer openiap-kit_sk_secret" },
        },
      ),
    ];

    for (const responsePromise of cases) {
      const response = await responsePromise;
      expect(response.status).toBe(400);
    }
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("maps backend scope failures for legacy keys to HTTP 403", async () => {
    const app = buildApp();
    const scopeError = {
      code: "INSUFFICIENT_SCOPE",
      message: "This operation requires a secret admin key.",
    };
    mocks.mutation.mockRejectedValueOnce(new Error("scope"));
    mocks.handleConvexError.mockReturnValueOnce(scopeError);

    const response = await app.request(
      "/products/client-payload/premium?platform=IOS",
      {
        method: "PUT",
        headers: {
          authorization: "Bearer openiap-kit_legacy",
          "content-type": "application/json",
        },
        body: JSON.stringify({ format: "json", body: "{}" }),
      },
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ errors: [scopeError] });
  });

  it("answers an unknown key with 400 and a missing sync job with 404", async () => {
    const app = buildApp();
    const headers = {
      authorization: "Bearer openiap-kit_sk_unknown",
      "content-type": "application/json",
    };
    const respond = async (error: { code: string; message: string }) => {
      mocks.mutation.mockRejectedValueOnce(new Error("backend"));
      mocks.query.mockRejectedValueOnce(new Error("backend"));
      mocks.handleConvexError.mockReturnValueOnce(error);
      return error;
    };

    const invalid = await respond({
      code: "INVALID_API_KEY",
      message: "API key is invalid or inactive",
    });
    const created = await app.request("/products", {
      method: "POST",
      headers,
      body: JSON.stringify({
        productId: "premium",
        platform: "IOS",
        type: "NonConsumable",
        title: "Premium",
      }),
    });
    expect(created.status).toBe(400);
    await expect(created.json()).resolves.toEqual({ errors: [invalid] });

    const missing = await respond({
      code: "NOT_FOUND",
      message: "Sync job not found",
    });
    const job = await app.request("/products/sync/jobs/job_1", { headers });
    expect(job.status).toBe(404);
    await expect(job.json()).resolves.toEqual({ errors: [missing] });

    // Other published codes, such as PRODUCT_NOT_FOUND, stay 400.
    await respond({ code: "PRODUCT_NOT_FOUND", message: "Product not found" });
    const state = await app.request("/products/state", {
      method: "POST",
      headers,
      body: JSON.stringify({
        productId: "premium",
        platform: "IOS",
        state: "Active",
      }),
    });
    expect(state.status).toBe(400);
  });

  it("returns 404 for a missing client payload", async () => {
    const app = buildApp();
    mocks.query.mockResolvedValueOnce({ status: "not_found" });

    const response = await app.request(
      "/products/key/premium.monthly/client-payload?platform=IOS",
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      errors: [
        {
          code: "NOT_FOUND",
          message: "Product client payload not found",
        },
      ],
    });
  });

  it("validates direct client-payload lookup inputs before Convex", async () => {
    const app = buildApp();
    const cases = [
      app.request("/products/key/premium/client-payload"),
      app.request("/products/key/premium/client-payload?platform=Web"),
      app.request(
        `/products/key/${"p".repeat(257)}/client-payload?platform=IOS`,
      ),
    ];

    for (const responsePromise of cases) {
      const response = await responsePromise;
      expect(response.status).toBe(400);
    }
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("does not return raw internal product mutation errors", async () => {
    const app = buildApp();
    mocks.mutation.mockRejectedValueOnce(
      new Error("database password leaked in stack"),
    );

    const response = await app.request("/products/key", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        productId: "premium_monthly",
        platform: "IOS",
        type: "Subscription",
        title: "Premium",
        subscriptionGroupName: "premium_tiers",
      }),
    });

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      errors: [
        {
          code: "PRODUCT_UPSERT_FAILED",
          message: "Product upsert failed",
        },
      ],
    });
    expect(mocks.mutation).toHaveBeenCalledOnce();
  });

  it("does not return raw internal product list errors", async () => {
    const app = buildApp();
    mocks.query.mockRejectedValueOnce(new Error("internal query detail"));

    const response = await app.request("/products/key");

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      errors: [
        {
          code: "PRODUCT_LIST_FAILED",
          message: "Product list failed",
        },
      ],
    });
    expect(mocks.query).toHaveBeenCalledOnce();
  });

  it("does not return raw internal product delete errors", async () => {
    const app = buildApp();
    mocks.mutation.mockRejectedValueOnce(new Error("internal delete detail"));

    const response = await app.request(
      "/products/key/premium_monthly?platform=IOS",
      { method: "DELETE" },
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      errors: [
        {
          code: "PRODUCT_REMOVE_FAILED",
          message: "Product remove failed",
        },
      ],
    });
    expect(mocks.mutation).toHaveBeenCalledOnce();
  });
});
