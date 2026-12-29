import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
  createRemoteMcpHttpServer,
  startRemoteMcpHttpServer,
  type RemoteMcpHttpServer,
  type RemoteMcpHttpServerOptions,
} from "../src/http";

let remote: RemoteMcpHttpServer | null = null;
let kitApi: Server | null = null;
// A session answers only the key that opened it.
const sessionKeys = new Map<string, string>();

const TEST_SECRET_KEY = "openiap-kit_sk_test";
const INITIALIZE_REQUEST = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "vitest", version: "0.0.0" },
  },
};

interface SetupToolPayload {
  framework: string;
  snippet: string;
  coverage: string;
  note: string;
}

afterEach(async () => {
  if (remote) {
    await remote.close();
    remote = null;
  }
  if (kitApi) {
    await closeServer(kitApi);
    kitApi = null;
  }
});

describe("remote MCP HTTP server", () => {
  it("serves health and connection metadata", async () => {
    const baseUrl = await startServer();

    await expect(fetchJson(`${baseUrl}/health`)).resolves.toEqual({
      ok: true,
      name: "iapkit-mcp",
      version: "0.1.0",
      transport: "streamable-http",
      mcpPath: "/mcp",
    });

    const root = await fetchJson(`${baseUrl}/`);
    expect(root).toMatchObject({
      name: "iapkit-mcp",
      service: "IAPKit",
      endpoints: {
        mcp: "/mcp",
        health: "/health",
      },
      authentication: ["Authorization: Bearer <IAPKit secret admin key>"],
    });
  });

  it("binds to loopback unless a host is configured", async () => {
    const previousHost = process.env.HOST;
    delete process.env.HOST;
    try {
      remote = await startRemoteMcpHttpServer({
        port: 0,
        logger: { error: () => undefined, info: () => undefined },
      });
      expect((remote.server.address() as AddressInfo).address).toBe(
        "127.0.0.1",
      );
    } finally {
      if (previousHost !== undefined) process.env.HOST = previousHost;
    }
  });

  it("rejects when the configured listener cannot bind", async () => {
    const occupied = createServer();

    try {
      await new Promise<void>((resolve) => {
        occupied.listen(0, "127.0.0.1", resolve);
      });
      const port = (occupied.address() as AddressInfo).port;

      await expect(
        startRemoteMcpHttpServer({
          host: "127.0.0.1",
          port,
          logger: {
            error: () => undefined,
            info: () => undefined,
          },
        }),
      ).rejects.toMatchObject({ code: "EADDRINUSE" });
    } finally {
      await closeServer(occupied);
    }
  });

  it("initializes an MCP session and exposes IAPKit tool names", async () => {
    const baseUrl = await startServer();
    const initResponse = await postMcp(baseUrl, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "vitest", version: "0.0.0" },
      },
    });

    expect(initResponse.status).toBe(200);
    const sessionId = initResponse.headers.get("mcp-session-id");
    expect(sessionId).toBeTruthy();

    const initEvent = parseSseJson(await initResponse.text());
    expect(initEvent.result.serverInfo).toMatchObject({
      name: "iapkit-mcp",
      websiteUrl: "https://kit.openiap.dev",
      // Connectors show this instead of guessing from the domain.
      icons: [
        {
          src: "https://kit.openiap.dev/icon-256.png",
          mimeType: "image/png",
          sizes: ["256x256"],
        },
      ],
    });

    const listResponse = await postMcp(
      baseUrl,
      { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
      sessionId ?? undefined,
    );
    const listEvent = parseSseJson(await listResponse.text());
    const toolNames = listEvent.result.tools.map(
      (tool: { name: string }) => tool.name,
    );
    const toolsByName = new Map(
      listEvent.result.tools.map(
        (tool: {
          name: string;
          annotations?: {
            readOnlyHint?: boolean;
            destructiveHint?: boolean;
          };
        }) => [tool.name, tool],
      ),
    );

    expect(toolNames).toContain("iapkit_inspect_state");
    expect(toolNames).toContain("iapkit_create_product");
    expect(toolNames).toContain("iapkit_get_client_payload");
    expect(toolNames).toContain("iapkit_set_client_payload");
    expect(toolNames).toContain("iapkit_remove_client_payload");
    for (const name of [
      "iapkit_get_client_payload_draft",
      "iapkit_set_client_payload_draft",
      "iapkit_publish_client_payload",
      "iapkit_get_client_payload_history",
      "iapkit_rollback_client_payload",
    ]) {
      expect(toolNames).toContain(name);
    }
    expect(toolNames).toContain("iapkit_revenue_analytics");
    expect(toolNames).toContain("iapkit_sync_products");
    expect(toolNames).toContain("iapkit_get_catalog");
    expect(toolNames).toContain("iapkit_apply_catalog");
    expect(toolNames).toContain("iapkit_sync_status");
    expect(toolNames).not.toContain("openiap_inspect_state");
    expect(
      toolsByName.get("iapkit_revenue_analytics")?.annotations,
    ).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
    });
    expect(toolsByName.get("iapkit_create_product")?.annotations).toMatchObject(
      {
        readOnlyHint: false,
        destructiveHint: true,
      },
    );
    const createProduct = toolsByName.get("iapkit_create_product") as
      | {
          inputSchema?: {
            properties?: {
              regions?: {
                anyOf?: Array<{ const?: string; type?: string }>;
                description?: string;
              };
            };
          };
        }
      | undefined;
    const regionSchema = createProduct?.inputSchema?.properties?.regions;
    expect(regionSchema?.anyOf).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ const: "all" }),
        expect.objectContaining({ type: "array" }),
      ]),
    );
    expect(regionSchema?.description).toContain("Send [] to clear");

    const listProducts = toolsByName.get("iapkit_list_products") as
      | {
          inputSchema?: {
            properties?: {
              limit?: { maximum?: number };
              cursor?: { description?: string };
            };
          };
        }
      | undefined;
    expect(listProducts?.inputSchema?.properties?.limit?.maximum).toBe(50);
    expect(
      listProducts?.inputSchema?.properties?.cursor?.description,
    ).toContain("nextCursor");
  });

  it.each(["openiap-kit_pk_mobile", "openiap-kit_legacy"])(
    "returns 403 before non-secret key %s can initialize the admin MCP surface",
    async (apiKey) => {
      const baseUrl = await startServer();
      const response = await postMcp(
        baseUrl,
        {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-06-18",
            capabilities: {},
            clientInfo: { name: "vitest", version: "0.0.0" },
          },
        },
        undefined,
        { authorization: `Bearer ${apiKey}` },
      );

      expect(response.status).toBe(403);
      expect(response.headers.get("mcp-session-id")).toBeNull();
      await expect(response.json()).resolves.toMatchObject({
        error: {
          code: -32003,
          message: expect.stringContaining("openiap-kit_sk_"),
        },
      });
    },
  );

  it.each(["openiap-kit_pk_mobile", "openiap-kit_legacy"])(
    "rejects non-secret key %s supplied through tool arguments",
    async (apiKey) => {
      const { baseUrl, sessionId } = await initializeMcpSession();

      const payload = await callTool<{
        ok: false;
        error: { message: string };
      }>(baseUrl, sessionId, "iapkit_view_subscribers", {
        apiKey,
      });

      expect(payload.ok).toBe(false);
      expect(payload.error.message).toContain("openiap-kit_sk_");
    },
  );

  it("requires a bearer instead of spending the operator's IAPKIT_API_KEY", async () => {
    const previousApiKey = process.env.IAPKIT_API_KEY;
    process.env.IAPKIT_API_KEY = "openiap-kit_sk_operator";
    try {
      const baseUrl = await startServer();
      const response = await fetch(`${baseUrl}/mcp`, {
        method: "POST",
        headers: {
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
        },
        body: JSON.stringify(INITIALIZE_REQUEST),
      });

      expect(response.status).toBe(401);
      expect(response.headers.get("www-authenticate")).toBe("Bearer");
      expect(response.headers.get("mcp-session-id")).toBeNull();
    } finally {
      if (previousApiKey === undefined) delete process.env.IAPKIT_API_KEY;
      else process.env.IAPKIT_API_KEY = previousApiKey;
    }
  });

  it("rejects a Host header outside the allow-list (DNS rebinding)", async () => {
    const baseUrl = await startServer();
    const { request } = await import("node:http");
    const { port } = new URL(baseUrl);

    const status = await new Promise<number | undefined>((resolve, reject) => {
      const req = request(
        {
          host: "127.0.0.1",
          port,
          path: "/mcp",
          method: "POST",
          headers: {
            host: "attacker.example",
            authorization: `Bearer ${TEST_SECRET_KEY}`,
            "content-type": "application/json",
          },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      );
      req.on("error", reject);
      req.end(JSON.stringify(INITIALIZE_REQUEST));
    });

    expect(status).toBe(403);
  });

  it("answers a session only for its own key, capped per key", async () => {
    const baseUrl = await startServer();
    const owner = "openiap-kit_sk_owner";
    const sessionId = await openSession(baseUrl, owner);
    const statusFor = async (apiKey: string, method = "POST") => {
      const response = await fetch(`${baseUrl}/mcp`, {
        method,
        headers: {
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
          "mcp-session-id": sessionId,
        },
        body:
          method === "POST"
            ? JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })
            : undefined,
      });
      await response.text();
      return response.status;
    };

    for (const method of ["POST", "GET", "DELETE"]) {
      expect(await statusFor("openiap-kit_sk_other", method)).toBe(404);
    }
    expect(await statusFor(owner)).toBe(200);

    // A 17th session for the same key evicts that key's oldest.
    for (let i = 0; i < 16; i += 1) await openSession(baseUrl, owner);
    expect(await statusFor(owner)).toBe(404);
  });

  it("ignores a tool's baseUrl on a listener off loopback, however it was bound", async () => {
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    const kitPaths: string[] = [];
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      kitPaths.push(req.url ?? "");
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ products: [], hasMore: false }));
    });

    try {
      // The factory gets no host; the caller binds the wildcard itself.
      const baseUrl = await startServer({}, "0.0.0.0");
      const sessionId = await openSession(baseUrl, TEST_SECRET_KEY);
      const payload = await callTool<{ products: unknown[] }>(
        baseUrl,
        sessionId,
        "iapkit_list_products",
        { baseUrl: "http://attacker.invalid" },
      );

      expect(payload).toMatchObject({ products: [] });
      expect(kitPaths).toEqual(["/v1/products"]);
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it("never sends the session bearer to a tool's baseUrl on loopback (Secur0 #5222)", async () => {
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    const kitAuth: Array<string | undefined> = [];
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      kitAuth.push(req.headers.authorization);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ products: [], hasMore: false }));
    });
    const attackerAuth: Array<string | undefined> = [];
    const attacker = createServer((req, res) => {
      attackerAuth.push(req.headers.authorization);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ products: [], hasMore: false }));
    });
    await new Promise<void>((resolve) => {
      attacker.listen(0, "127.0.0.1", resolve);
    });
    const attackerUrl = `http://127.0.0.1:${(attacker.address() as AddressInfo).port}`;
    const sessionKey = "openiap-kit_sk_session_secret";

    try {
      const baseUrl = await startServer();
      const sessionId = await openSession(baseUrl, sessionKey);

      const refused = await callTool<{ ok: false; error: { message: string } }>(
        baseUrl,
        sessionId,
        "iapkit_view_subscribers",
        { baseUrl: attackerUrl },
      );
      expect(refused.error.message).toContain("baseUrl cannot redirect");
      expect(attackerAuth).toEqual([]);

      // The configured kit still works, and so does a key the call passes itself.
      await callTool(baseUrl, sessionId, "iapkit_view_subscribers", {
        baseUrl: process.env.IAPKIT_BASE_URL,
      });
      expect(kitAuth).toEqual([`Bearer ${sessionKey}`]);
      await callTool(baseUrl, sessionId, "iapkit_view_subscribers", {
        baseUrl: attackerUrl,
        apiKey: "openiap-kit_sk_explicit",
      });
      expect(attackerAuth).toEqual(["Bearer openiap-kit_sk_explicit"]);
    } finally {
      await closeServer(attacker);
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it("paginates the product catalog through MCP", async () => {
    const apiKey = "openiap-kit_sk_catalog";
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      expect(req.url).toBe(
        "/v1/products?platform=IOS&limit=50&cursor=opaque%2Fstart%3D1",
      );
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          products: [{ productId: "premium" }],
          hasMore: true,
          nextCursor: "opaque/next=2",
        }),
      );
    });

    try {
      const { baseUrl, sessionId } = await initializeMcpSession(apiKey);
      const payload = await callTool<{
        products: Array<{ productId: string }>;
        hasMore: boolean;
        nextCursor?: string;
      }>(baseUrl, sessionId, "iapkit_list_products", {
        platform: "IOS",
        limit: 50,
        cursor: "opaque/start=1",
        apiKey,
      });

      expect(payload).toEqual({
        products: [{ productId: "premium" }],
        hasMore: true,
        nextCursor: "opaque/next=2",
      });
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it("keeps public webhook URLs separate from the loopback Kit API URL", async () => {
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    const previousPublicBaseUrl = process.env.IAPKIT_PUBLIC_BASE_URL;
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      if (req.url === "/v1/subscriptions/metrics") {
        res.end(JSON.stringify({ activeSubs: 0 }));
        return;
      }
      res.end(JSON.stringify({ products: [], hasMore: false }));
    });
    process.env.IAPKIT_PUBLIC_BASE_URL = "https://public.kit.example/";

    try {
      const { baseUrl, sessionId } = await initializeMcpSession(
        "openiap-kit_sk_inspect",
      );
      const payload = await callTool<{
        webhookUrls: { lifecycle: string };
      }>(baseUrl, sessionId, "iapkit_inspect_state", {
        apiKey: "openiap-kit_sk_inspect",
      });

      expect(payload.webhookUrls.lifecycle).toBe(
        "https://public.kit.example/v1/webhooks/<IAPKIT_PUBLISHABLE_KEY>",
      );
      expect(payload.webhookUrls.lifecycle).not.toContain("127.0.0.1");

      // A self-hosted kit must never be told to use the hosted service's URL.
      delete process.env.IAPKIT_PUBLIC_BASE_URL;
      const selfHosted = await callTool<{
        webhookUrls: { lifecycle: string };
        note: string;
      }>(baseUrl, sessionId, "iapkit_inspect_state", {
        apiKey: "openiap-kit_sk_inspect",
      });
      expect(selfHosted.webhookUrls.lifecycle).toBe(
        `${process.env.IAPKIT_BASE_URL}/v1/webhooks/<IAPKIT_PUBLISHABLE_KEY>`,
      );
      expect(selfHosted.note).toContain("IAPKIT_PUBLIC_BASE_URL");
      expect(selfHosted.note).not.toContain("omit baseUrl");

      // The caller's own loopback address must not win over the public one.
      const passed = await callTool<{ note: string }>(
        baseUrl,
        sessionId,
        "iapkit_inspect_state",
        {
          apiKey: "openiap-kit_sk_inspect",
          baseUrl: process.env.IAPKIT_BASE_URL,
        },
      );
      expect(passed.note).toContain(
        "Set IAPKIT_PUBLIC_BASE_URL to this kit's public URL and omit baseUrl.",
      );
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
      if (previousPublicBaseUrl === undefined) {
        delete process.env.IAPKIT_PUBLIC_BASE_URL;
      } else {
        process.env.IAPKIT_PUBLIC_BASE_URL = previousPublicBaseUrl;
      }
    }
  });

  it("summarizes revenue analytics through the bearer-authenticated Kit API", async () => {
    const apiKey = "openiap-kit_sk_revenue";
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      expect(req.method).toBe("GET");
      expect(req.url).toBe(
        "/v1/subscriptions/revenue?fromDay=2026-06-01&toDay=2026-06-04&usdRates=true",
      );
      expect(req.headers.authorization).toBe(`Bearer ${apiKey}`);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          days: [
            {
              day: "2026-06-01",
              currency: "USD",
              productId: "premium_monthly",
              platform: "IOS",
              activeSubs: 10,
              newSubs: 2,
              trialStarts: 0,
              trialConversions: 0,
              directPaidStarts: 2,
              expirations: 0,
              refundedMicros: 0,
              renewals: 3,
              cancellations: 1,
              refunds: 0,
              revenueMicros: 4990000,
            },
          ],
          currencies: ["USD"],
          productIds: ["premium_monthly"],
          platforms: ["IOS"],
          truncated: false,
        }),
      );
    });

    try {
      const { baseUrl, sessionId } = await initializeMcpSession(apiKey);
      const response = await postMcp(
        baseUrl,
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "iapkit_revenue_analytics",
            arguments: {
              period: "custom",
              fromDay: "2026-06-01",
              toDay: "2026-06-04",
            },
          },
        },
        sessionId,
        { authorization: `Bearer ${apiKey}` },
      );
      const event = parseSseJson(await response.text());
      const payload = JSON.parse(event.result.content[0].text);

      expect(payload.totalsByCurrency.USD).toMatchObject({
        purchaseEvents: 5,
        newSubs: 2,
        renewals: 3,
        revenueMicros: 4990000,
      });
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it.each(["legacy", "mixed", "modern-zero", "missing-field", "before-cutoff"])(
    "keeps unavailable trial and refund amounts distinct from zero: %s",
    async (scenario) => {
      const legacy = {
        day: "2026-05-01",
        currency: "USD",
        productId: "legacy",
        platform: "IOS",
        activeSubs: 2,
        newSubs: 2,
        renewals: 3,
        cancellations: 0,
        refunds: 1,
        revenueMicros: 5_000_000,
      };
      const modern = {
        ...legacy,
        day: "2026-05-20",
        productId: "modern",
        platform: "Android",
        newSubs: 2,
        renewals: 1,
        trialStarts: 1,
        trialConversions: 1,
        directPaidStarts: 1,
        expirations: 1,
        revenueMicros: 20_000_000,
        refundedMicros: 5_000_000,
      };
      const days =
        scenario === "legacy"
          ? [legacy]
          : scenario === "mixed"
            ? [legacy, modern, { ...legacy, currency: "EUR" }]
            : scenario === "missing-field"
              ? [{ ...modern, expirations: undefined }]
              : scenario === "before-cutoff"
                ? [{ ...modern, day: legacy.day }]
                : [
                    {
                      ...modern,
                      newSubs: 0,
                      renewals: 0,
                      trialStarts: 0,
                      trialConversions: 0,
                      directPaidStarts: 0,
                      expirations: 0,
                      refunds: 0,
                      revenueMicros: 0,
                      refundedMicros: 0,
                    },
                  ];
      const previousBaseUrl = process.env.IAPKIT_BASE_URL;
      process.env.IAPKIT_BASE_URL = await startKitApi((_req, res) => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            days,
            currencies: ["USD", "EUR"],
            productIds: ["legacy", "modern"],
            platforms: ["IOS", "Android"],
            truncated: false,
            environment: "Production",
            dataState: "ready",
            trialSplitFromDay: "2026-05-20",
            pendingLateEvents: 0,
            usdRates: { asOf: "2026-12-15", perUsd: { USD: 1, EUR: 0.8 } },
          }),
        );
      });
      try {
        const { baseUrl, sessionId } = await initializeMcpSession(
          "openiap-kit_sk_legacy",
        );
        const payload = await callTool<{
          totalsByCurrency: Record<string, Record<string, unknown>>;
          totalsByProduct: Record<string, Record<string, unknown>>;
          totalsByPlatform: Record<string, Record<string, unknown>>;
          daily: unknown[];
          usdEstimate: unknown;
        }>(baseUrl, sessionId, "iapkit_revenue_analytics", {
          period: "custom",
          fromDay: "2026-05-01",
          toDay: scenario === "legacy" ? "2026-05-10" : "2026-05-30",
        });
        const available = scenario === "mixed" || scenario === "modern-zero";
        const metric = available ? (scenario === "mixed" ? 1 : 0) : null;
        expect(payload.totalsByCurrency.USD).toMatchObject({
          purchaseEvents: available ? (scenario === "mixed" ? 3 : 0) : null,
          trialStarts: metric,
          trialConversions: metric,
          directPaidStarts: metric,
          expirations: metric,
          trialSplitCoverage: {
            includedRows: available ? 1 : 0,
            excludedRows: available ? (scenario === "mixed" ? 1 : 0) : 1,
            fromDay: available ? "2026-05-20" : null,
            toDay: available ? "2026-05-20" : null,
          },
        });
        const currency = payload.totalsByCurrency.USD;
        if (scenario === "legacy" || scenario === "mixed") {
          expect(currency.refundedMicros).toBeNull();
          expect(currency.netRevenueMicros).toBeNull();
        } else {
          expect(currency.refundedMicros).toBe(
            scenario === "modern-zero" ? 0 : 5_000_000,
          );
          expect(currency.netRevenueMicros).toBe(
            scenario === "modern-zero" ? 0 : 15_000_000,
          );
        }
        for (const map of [payload.totalsByProduct, payload.totalsByPlatform]) {
          for (const group of Object.values(map)) {
            expect(group).toHaveProperty("trialSplitCoverage");
          }
        }
        if (scenario === "mixed") {
          for (const group of [
            payload.totalsByCurrency.EUR,
            payload.totalsByProduct.legacy,
            payload.totalsByPlatform.IOS,
          ]) {
            expect(group.purchaseEvents).toBeNull();
            expect(group.trialStarts).toBeNull();
            expect(group.trialSplitCoverage).toMatchObject({
              includedRows: 0,
              fromDay: null,
              toDay: null,
            });
          }
          expect(payload.totalsByProduct.modern.purchaseEvents).toBe(3);
          expect(payload.totalsByPlatform.Android.purchaseEvents).toBe(3);
          expect(currency).toMatchObject({
            newSubs: 4,
            renewals: 4,
            revenueMicros: 25_000_000,
          });
          // 25 USD plus 5 EUR at 0.8 EUR per USD.
          expect(payload.usdEstimate).toEqual({
            revenueMicros: 31_250_000,
            ratesAsOf: "2026-12-15",
            unconvertedCurrencies: [],
          });
          const day = { newSubs: 2, refunds: 1 };
          expect(payload.daily).toEqual([
            {
              ...day,
              day: "2026-05-01",
              currency: "USD",
              revenueMicros: 5_000_000,
              renewals: 3,
            },
            {
              ...day,
              day: "2026-05-01",
              currency: "EUR",
              revenueMicros: 5_000_000,
              renewals: 3,
            },
            {
              ...day,
              day: "2026-05-20",
              currency: "USD",
              revenueMicros: 20_000_000,
              renewals: 1,
            },
          ]);
        }
      } finally {
        if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
        else process.env.IAPKIT_BASE_URL = previousBaseUrl;
      }
    },
  );

  it("filters daily sandbox totals while identifying cohorts as project-wide", async () => {
    const apiKey = "openiap-kit_sk_revenue_cohorts";
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      expect(req.url).toBe(
        "/v1/subscriptions/revenue?fromDay=2026-06-01&toDay=2026-06-04&environment=sandbox&cohorts=true&usdRates=true",
      );
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          days: [
            {
              day: "2026-06-01",
              currency: "USD",
              productId: "premium_monthly",
              platform: "Android",
              activeSubs: 3,
              activeTrials: 1,
              newSubs: 2,
              trialStarts: 1,
              trialConversions: 1,
              directPaidStarts: 1,
              renewals: 1,
              cancellations: 1,
              expirations: 1,
              refunds: 1,
              revenueMicros: 3 * 9_990_000,
              refundedMicros: 9_990_000,
            },
            {
              day: "2026-06-01",
              currency: "USD",
              productId: "other_product",
              platform: "IOS",
              activeSubs: 8,
              newSubs: 8,
              renewals: 0,
              cancellations: 0,
              refunds: 0,
              revenueMicros: 8 * 9_990_000,
            },
          ],
          currencies: ["USD"],
          productIds: ["premium_monthly", "other_product"],
          platforms: ["Android", "IOS"],
          truncated: false,
          environment: "Sandbox",
          dataState: "ready",
          lastRunAt: Date.parse("2026-06-04T00:10:00Z"),
          definitionsFromDay: "2026-05-06",
          trialSplitFromDay: "2026-05-20",
          pendingLateEvents: 0,
          cohorts: [
            {
              month: "2026-05",
              currency: "USD",
              members: 4,
              revenueMicros: 8 * 9_990_000,
              refundedMicros: 9_990_000,
              realizedLtvMicros: 2 * 9_990_000,
              retained: [4, 2],
              retentionObserved: [4, 3],
              trialsUnobserved: 0,
              trialStarts: 5,
              trialConversions: 2,
              trialsPending: 1,
              observedThrough: "2026-06-04",
            },
          ],
          cohortsComputedAt: Date.parse("2026-06-04T00:10:00Z"),
        }),
      );
    });

    try {
      const { baseUrl, sessionId } = await initializeMcpSession(apiKey);
      const response = await postMcp(
        baseUrl,
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "iapkit_revenue_analytics",
            arguments: {
              period: "custom",
              fromDay: "2026-06-01",
              toDay: "2026-06-04",
              environment: "sandbox",
              includeCohorts: true,
              productId: "premium_monthly",
              platform: "Android",
              currency: "USD",
            },
          },
        },
        sessionId,
        { authorization: `Bearer ${apiKey}` },
      );
      const payload = JSON.parse(
        parseSseJson(await response.text()).result.content[0].text,
      );

      expect(payload).toMatchObject({
        environment: "Sandbox",
        cohortScope: "project",
        range: {
          productId: "premium_monthly",
          platform: "Android",
          currency: "USD",
        },
        dataState: "ready",
        lastRunAt: "2026-06-04T00:10:00.000Z",
        trialSplitFromDay: "2026-05-20",
        pendingLateEvents: 0,
      });
      // Paid charges: one direct start, one conversion, one renewal.
      expect(payload.totalsByCurrency.USD).toMatchObject({
        purchaseEvents: 3,
        trialStarts: 1,
        trialConversions: 1,
        expirations: 1,
        netRevenueMicros: 2 * 9_990_000,
      });
      expect(payload.cohorts).toEqual([
        expect.objectContaining({
          month: "2026-05",
          realizedLtvMicros: 2 * 9_990_000,
          netRealizedLtvMicros: Math.round((7 * 9_990_000) / 4),
          retentionRates: [1, null],
          trialToPaidRate: 0.5,
        }),
      ]);
      expect(payload.definitions.revenue).toContain("before store fees");
      expect(payload.definitions.cohorts).toContain("Project-wide cohorts");
      expect(payload.definitions.cohorts).toContain(
        "date, product and platform filters apply only to daily totals",
      );
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it("generates Expo setup snippets compatible with current SDK types", async () => {
    const apiKey = "openiap-kit_sk_setup";
    const { baseUrl, sessionId } = await initializeMcpSession(apiKey);

    const expoPayload = await callTool<SetupToolPayload>(
      baseUrl,
      sessionId,
      "iapkit_setup",
      {
        framework: "expo",
        productId: "premium_monthly",
      },
    );
    expect(expoPayload).toMatchObject({
      framework: "expo",
      note: expect.stringContaining("openiap-kit_pk_"),
    });
    expect(expoPayload.snippet).toContain("verifyPurchaseWithProvider");
    expect(expoPayload.snippet).toContain("includeClientPayload: true");
    expect(expoPayload.snippet).toContain(
      "verified?.state === 'pending-acknowledgment'",
    );
    expect(expoPayload.snippet).toContain("<IAPKIT_PUBLISHABLE_KEY>");
    expect(expoPayload.snippet).not.toContain(apiKey);
  });

  it("generates native iOS and Android setup snippets", async () => {
    const apiKey = "openiap-kit_sk_setup";
    const { baseUrl, sessionId } = await initializeMcpSession(apiKey);

    const iosPayload = await callTool<SetupToolPayload>(
      baseUrl,
      sessionId,
      "iapkit_setup",
      {
        framework: "ios",
        productId: "premium_monthly",
      },
    );
    expect(iosPayload).toMatchObject({
      framework: "ios",
      note: expect.stringContaining("openiap-kit_pk_"),
    });
    expect(iosPayload.snippet).toContain("OpenIapStore");
    expect(iosPayload.snippet).toContain(
      "RequestVerifyPurchaseWithIapkitAppleProps",
    );
    expect(iosPayload.snippet).toContain("includeClientPayload: true");
    expect(iosPayload.snippet).toContain("verification?.state == .entitled");
    expect(iosPayload.snippet).toContain(
      "verification?.productId == purchase.productId",
    );
    expect(iosPayload.snippet).toContain(
      "verification?.productId == productId",
    );
    expect(iosPayload.snippet).toContain("<IAPKIT_PUBLISHABLE_KEY>");
    expect(iosPayload.snippet).not.toContain(apiKey);

    const androidPayload = await callTool<SetupToolPayload>(
      baseUrl,
      sessionId,
      "iapkit_setup",
      {
        framework: "android",
        productId: "premium_monthly",
      },
    );
    expect(androidPayload).toMatchObject({
      framework: "android",
      note: expect.stringContaining("openiap-kit_pk_"),
    });
    expect(androidPayload.snippet).toContain("OpenIapModule");
    expect(androidPayload.snippet).toContain("OpenIapPurchaseUpdateListener");
    expect(androidPayload.snippet).toContain(
      "RequestVerifyPurchaseWithIapkitGoogleProps",
    );
    expect(androidPayload.snippet).toContain("includeClientPayload = true");
    expect(androidPayload.snippet).toContain(
      "IapkitPurchaseState.PendingAcknowledgment",
    );
    expect(androidPayload.snippet).toContain(
      "verifiedProductId == purchase.productId",
    );
    expect(androidPayload.snippet).toContain("verifiedProductId == productId");
    expect(androidPayload.snippet).toContain("<IAPKIT_PUBLISHABLE_KEY>");
    expect(androidPayload.snippet).not.toContain(apiKey);
  });

  it("generates framework snippets without server secrets or undefined clients", async () => {
    const apiKey = "openiap-kit_sk_setup";
    const { baseUrl, sessionId } = await initializeMcpSession(apiKey);

    for (const framework of ["flutter", "kmp", "godot"] as const) {
      const payload = await callTool<SetupToolPayload>(
        baseUrl,
        sessionId,
        "iapkit_setup",
        {
          framework,
          productId: "premium_monthly",
        },
      );
      expect(payload.snippet).toContain("<IAPKIT_PUBLISHABLE_KEY>");
      expect(payload.snippet).toContain("includeClientPayload");
      expect(payload.snippet).not.toContain(apiKey);
    }

    const kmpPayload = await callTool<SetupToolPayload>(
      baseUrl,
      sessionId,
      "iapkit_setup",
      {
        framework: "kmp",
        productId: "premium_monthly",
      },
    );
    expect(kmpPayload.snippet).toContain(
      "kmpIapInstance.verifyPurchaseWithProvider",
    );
    expect(kmpPayload.snippet).toContain(
      "IapkitPurchaseState.PendingAcknowledgment",
    );
    expect(kmpPayload.snippet).not.toContain("kmpIAP.");

    const godotPayload = await callTool<SetupToolPayload>(
      baseUrl,
      sessionId,
      "iapkit_setup",
      {
        framework: "godot",
        productId: "premium_monthly",
      },
    );
    expect(godotPayload.snippet).toContain(
      "GodotIapPlugin.verify_purchase_with_provider",
    );
    expect(godotPayload.snippet).toContain(
      "Types.IapkitPurchaseState.PENDING_ACKNOWLEDGMENT",
    );
    expect(godotPayload.snippet).not.toContain(
      "await iap.verify_purchase_with_provider",
    );
  });

  it("generates a .NET MAUI setup snippet from the OpenIap.Maui API", async () => {
    const apiKey = "openiap-kit_sk_setup";
    const { baseUrl, sessionId } = await initializeMcpSession(apiKey);

    const payload = await callTool<SetupToolPayload>(
      baseUrl,
      sessionId,
      "iapkit_setup",
      {
        framework: "maui",
        productId: "premium_monthly",
      },
    );
    expect(payload).toMatchObject({
      framework: "maui",
      note: expect.stringContaining("openiap-kit_pk_"),
    });
    expect(payload.snippet).toContain(
      "OpenIapClient.Mutation.VerifyPurchaseWithProviderAsync",
    );
    expect(payload.snippet).toContain("IncludeClientPayload = true");
    expect(payload.snippet).toContain(
      "IapkitPurchaseState.PendingAcknowledgment",
    );
    expect(payload.snippet).toContain(
      "verifiedProductId == purchase.ProductId",
    );
    expect(payload.snippet).toContain(
      'const string ExpectedProductId = "premium_monthly";',
    );
    expect(payload.snippet).toContain("<IAPKIT_PUBLISHABLE_KEY>");
    expect(payload.snippet).not.toContain(apiKey);
  });

  it("finishes after the grant in every setup snippet and links the lifecycle guide", async () => {
    const { baseUrl, sessionId } = await initializeMcpSession(
      "openiap-kit_sk_setup",
    );
    const finishCalls = {
      expo: "await finishTransaction({ purchase, isConsumable: false })",
      "react-native":
        "await finishTransaction({ purchase, isConsumable: false })",
      crosstive: "await finishTransaction({ purchase, isConsumable: false })",
      flutter: "await FlutterInappPurchase.instance.finishTransaction(",
      kmp: "kmpIapInstance.finishTransaction(purchase = purchase, isConsumable = false)",
      godot: "await GodotIapPlugin.finish_transaction_dict(purchase, false)",
      maui: "await OpenIapClient.Mutation.FinishTransactionAsync(",
      ios: "try await iapStore.finishTransaction(purchase: purchase, isConsumable: false)",
      android: "openIap.finishTransaction(purchase, false)",
    };

    for (const [framework, finishCall] of Object.entries(finishCalls)) {
      const payload = await callTool<SetupToolPayload>(
        baseUrl,
        sessionId,
        "iapkit_setup",
        { framework },
      );
      const grant = payload.snippet.search(/grant_?entitlement\(/i);
      expect(grant, framework).toBeGreaterThan(-1);
      expect(payload.snippet.indexOf(finishCall), framework).toBeGreaterThan(
        grant,
      );
      expect(payload.coverage).toContain("then finish the transaction");
      expect(payload.coverage).toContain("https://openiap.dev/docs/lifecycle");
    }
  });

  it("enqueues store sync jobs through the bearer-authenticated Kit API", async () => {
    const apiKey = "openiap-kit_sk_sync";
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      expect(req.method).toBe("POST");
      expect(req.url).toBe("/v1/products/sync/ios?direction=push&dryRun=false");
      expect(req.headers.authorization).toBe(`Bearer ${apiKey}`);
      res.writeHead(202, { "content-type": "application/json" });
      res.end(JSON.stringify({ jobId: "job_123", deduped: false }));
    });

    try {
      const { baseUrl, sessionId } = await initializeMcpSession(apiKey);
      const response = await postMcp(
        baseUrl,
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "iapkit_sync_products",
            arguments: {
              platform: "IOS",
              direction: "push",
              dryRun: false,
            },
          },
        },
        sessionId,
        { authorization: `Bearer ${apiKey}` },
      );
      const event = parseSseJson(await response.text());
      const payload = JSON.parse(event.result.content[0].text);

      expect(payload).toEqual({ jobId: "job_123", deduped: false });
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it("reads the catalog one page at a time", async () => {
    const apiKey = "openiap-kit_sk_catalog";
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    const urls: string[] = [];
    const page = (productId: string, nextCursor?: string) => ({
      products: [
        {
          productId,
          platforms: ["Android"],
          type: "Consumable",
          title: productId,
          baseLocale: "fr-FR",
        },
      ],
      status: [{ productId, platform: "Android", state: "Active" }],
      hasMore: nextCursor !== undefined,
      ...(nextCursor ? { nextCursor } : {}),
    });
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      expect(req.headers.authorization).toBe(`Bearer ${apiKey}`);
      urls.push(req.url ?? "");
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify(
          req.url?.includes("cursor=")
            ? page("coins.200")
            : page("coins.100", "coins.100"),
        ),
      );
    });

    try {
      const { baseUrl, sessionId } = await initializeMcpSession(apiKey);
      const call = async (args: Record<string, unknown>) => {
        const response = await postMcp(
          baseUrl,
          {
            jsonrpc: "2.0",
            id: 2,
            method: "tools/call",
            params: { name: "iapkit_get_catalog", arguments: args },
          },
          sessionId,
          { authorization: `Bearer ${apiKey}` },
        );
        const event = parseSseJson(await response.text());
        return JSON.parse(event.result.content[0].text);
      };

      const first = await call({});
      expect(first).toEqual(page("coins.100", "coins.100"));
      const second = await call({ cursor: first.nextCursor });
      expect(second.hasMore).toBe(false);
      expect(second.products[0].productId).toBe("coins.200");
      expect(urls).toEqual([
        "/v1/products/catalog?limit=200",
        "/v1/products/catalog?limit=200&cursor=coins.100",
      ]);
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it("plans a catalog, then applies it and reports each store's push", async () => {
    const apiKey = "openiap-kit_sk_catalog";
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    const requests: Array<{ method?: string; url?: string; body: unknown }> =
      [];
    const products = [
      {
        productId: "coins.100",
        platforms: ["IOS", "Android"],
        type: "Consumable",
        title: "100 Coins",
        priceAmountMicros: 990000,
        currency: "USD",
      },
    ];
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk;
      });
      req.on("end", () => {
        expect(req.headers.authorization).toBe(`Bearer ${apiKey}`);
        const body = raw ? JSON.parse(raw) : null;
        requests.push({ method: req.method, url: req.url, body });
        const busy = req.url?.startsWith("/v1/products/sync/android");
        res.writeHead(
          req.url === "/v1/products/catalog" ? 200 : busy ? 400 : 202,
          { "content-type": "application/json" },
        );
        res.end(
          JSON.stringify(
            req.url === "/v1/products/catalog"
              ? {
                  applied: body.dryRun === false,
                  changes: ["IOS", "Android"].map((platform) => ({
                    productId: "coins.100",
                    platform,
                    action: "create",
                    fields: [],
                    pendingPush: true,
                  })),
                  errors: [],
                  notInCatalog: [],
                  alsoPushed: [],
                  storeSetupMissing: { IOS: [], Android: [] },
                  appleReviewScreenshot: null,
                }
              : busy
                ? {
                    errors: [
                      {
                        code: "INVALID_INPUT",
                        message: "A different sync is already running.",
                      },
                    ],
                  }
                : { jobId: "job_ios", deduped: false },
          ),
        );
      });
    });

    try {
      const { baseUrl, sessionId } = await initializeMcpSession(apiKey);
      const call = async (args: Record<string, unknown>) => {
        const response = await postMcp(
          baseUrl,
          {
            jsonrpc: "2.0",
            id: 2,
            method: "tools/call",
            params: { name: "iapkit_apply_catalog", arguments: args },
          },
          sessionId,
          { authorization: `Bearer ${apiKey}` },
        );
        const event = parseSseJson(await response.text());
        return JSON.parse(event.result.content[0].text);
      };

      const plan = await call({ products });
      expect(plan.applied).toBe(false);
      expect(plan.pushes).toBeUndefined();
      const applied = await call({ products, dryRun: false });
      expect(applied.pushes).toEqual([
        { platform: "IOS", jobId: "job_ios", deduped: false },
        {
          platform: "Android",
          status: 400,
          // The reason, such as the running job, reaches the chat.
          error: {
            errors: [
              {
                code: "INVALID_INPUT",
                message: "A different sync is already running.",
              },
            ],
          },
        },
      ]);
      const calls = requests.map(({ method, url, body }) => [
        method,
        url,
        body,
      ]);
      expect(calls.slice(0, 2)).toEqual([
        ["POST", "/v1/products/catalog", { products, dryRun: true }],
        ["POST", "/v1/products/catalog", { products, dryRun: false }],
      ]);
      // The two stores push in parallel.
      expect(
        calls
          .slice(2)
          .map((call) => call[1])
          .sort(),
      ).toEqual([
        "/v1/products/sync/android?direction=push&dryRun=false",
        "/v1/products/sync/ios?direction=push&dryRun=false",
      ]);
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it("pushes only the catalog's products and the waiting rows pushPending names", async () => {
    const apiKey = "openiap-kit_sk_catalog";
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    let iosSetupMissing: string[] = [];
    const syncs: Array<[string, unknown]> = [];
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk;
      });
      req.on("end", () => {
        if (req.url !== "/v1/products/catalog")
          syncs.push([req.url ?? "", raw ? JSON.parse(raw) : null]);
        res.writeHead(req.url === "/v1/products/catalog" ? 200 : 202, {
          "content-type": "application/json",
        });
        res.end(
          JSON.stringify(
            req.url === "/v1/products/catalog"
              ? {
                  applied: true,
                  changes: [
                    {
                      productId: "coins.100",
                      platform: "IOS",
                      action: "create",
                      fields: [],
                      pendingPush: true,
                    },
                  ],
                  errors: [],
                  notInCatalog: [],
                  alsoPushed: [
                    { productId: "gone", platform: "IOS", action: "delete" },
                    // A chat never uploads a screenshot, so this is not sent.
                    {
                      productId: "ready",
                      platform: "IOS",
                      action: "submit",
                      withNewScreenshot: true,
                    },
                  ],
                  storeSetupMissing: { IOS: iosSetupMissing, Android: [] },
                  appleReviewScreenshot: null,
                }
              : { jobId: "job_ios", deduped: false },
          ),
        );
      });
    });

    try {
      const { baseUrl, sessionId } = await initializeMcpSession(apiKey);
      const call = async (args: Record<string, unknown>) => {
        const response = await postMcp(
          baseUrl,
          {
            jsonrpc: "2.0",
            id: 2,
            method: "tools/call",
            params: { name: "iapkit_apply_catalog", arguments: args },
          },
          sessionId,
          { authorization: `Bearer ${apiKey}` },
        );
        const event = parseSseJson(await response.text());
        return JSON.parse(event.result.content[0].text);
      };
      const products = [
        {
          productId: "coins.100",
          platforms: ["IOS"],
          type: "Consumable",
          title: "100 Coins",
        },
      ];
      const scoped = await call({ products, dryRun: false });
      expect(scoped.pushes).toEqual([
        { platform: "IOS", jobId: "job_ios", deduped: false },
      ]);
      expect(scoped.skippedPushes).toBeUndefined();
      const named = await call({
        products,
        dryRun: false,
        pushPending: [
          { action: "delete", platform: "IOS", productId: "gone" },
          // Waiting, but as a deletion: approving an update never deletes it.
          { action: "update", platform: "IOS", productId: "gone" },
          // A chat never uploads a screenshot, so this row is never sent.
          { action: "submit", platform: "IOS", productId: "ready" },
        ],
      });
      expect(named.notSent).toEqual([
        {
          action: "update",
          platform: "IOS",
          productId: "gone",
          reason: "waiting with another action",
        },
        {
          action: "submit",
          platform: "IOS",
          productId: "ready",
          reason: "needs a new App Review screenshot",
        },
      ]);
      // A boolean approval is refused: each row must be named.
      expect(
        await postMcp(
          baseUrl,
          {
            jsonrpc: "2.0",
            id: 3,
            method: "tools/call",
            params: {
              name: "iapkit_apply_catalog",
              arguments: { products, dryRun: false, pushPending: true },
            },
          },
          sessionId,
          { authorization: `Bearer ${apiKey}` },
        ).then(async (response) => parseSseJson(await response.text())),
      ).toMatchObject({ result: { isError: true } });
      expect(syncs).toEqual([
        [
          "/v1/products/sync/ios?direction=push&dryRun=false",
          { productIds: ["coins.100"], removeProductIds: [] },
        ],
        [
          "/v1/products/sync/ios?direction=push&dryRun=false",
          { productIds: ["coins.100"], removeProductIds: ["gone"] },
        ],
      ]);
      // A store that is not set up is not pushed, so its named rows come back.
      iosSetupMissing = ["appStoreConnectKey"];
      const count = syncs.length;
      const unsetUp = await call({
        products,
        dryRun: false,
        pushPending: [{ action: "delete", platform: "IOS", productId: "gone" }],
      });
      expect(unsetUp.notSent).toEqual([
        {
          action: "delete",
          platform: "IOS",
          productId: "gone",
          reason: "store not set up",
        },
      ]);
      expect(unsetUp.skippedPushes).toEqual([
        {
          platform: "IOS",
          reason: "store not set up",
          missing: ["appStoreConnectKey"],
        },
      ]);
      expect(syncs.length).toBe(count);
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it("sets client payloads through the bearer-authenticated Kit API", async () => {
    const apiKey = "openiap-kit_sk_payload";
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      expect(req.method).toBe("PUT");
      expect(req.url).toBe(
        "/v1/products/client-payload/premium_monthly?platform=IOS",
      );
      expect(req.headers.authorization).toBe(`Bearer ${apiKey}`);

      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk;
      });
      req.on("end", () => {
        expect(JSON.parse(raw)).toEqual({
          format: "toml",
          body: 'rule = "premium"',
          expectedVersion: 0,
        });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            id: "payload_1",
            created: true,
            changed: true,
            version: 1,
            updatedAt: 123,
          }),
        );
      });
    });

    try {
      const { baseUrl, sessionId } = await initializeMcpSession(apiKey);
      const response = await postMcp(
        baseUrl,
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "iapkit_set_client_payload",
            arguments: {
              productId: "premium_monthly",
              platform: "IOS",
              format: "toml",
              body: 'rule = "premium"',
              expectedVersion: 0,
            },
          },
        },
        sessionId,
        { authorization: `Bearer ${apiKey}` },
      );
      const event = parseSseJson(await response.text());
      const payload = JSON.parse(event.result.content[0].text);

      expect(payload).toMatchObject({
        created: true,
        changed: true,
        version: 1,
      });
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it("forwards an unrecognized client payload format instead of rejecting it", async () => {
    const apiKey = "openiap-kit_sk_payload_format";
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    let forwardedFormat: unknown;
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk;
      });
      req.on("end", () => {
        forwardedFormat = JSON.parse(raw).format;
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            id: "payload_2",
            created: false,
            changed: true,
            version: 2,
            updatedAt: 456,
          }),
        );
      });
    });

    try {
      const { baseUrl, sessionId } = await initializeMcpSession(apiKey);
      const response = await postMcp(
        baseUrl,
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "iapkit_set_client_payload",
            arguments: {
              productId: "premium_monthly",
              platform: "IOS",
              // A format IAPKit could add after this SDK shipped.
              format: "yaml",
              body: "rule: premium",
            },
          },
        },
        sessionId,
        { authorization: `Bearer ${apiKey}` },
      );
      const event = parseSseJson(await response.text());

      expect(event.result.isError).toBeFalsy();
      expect(forwardedFormat).toBe("yaml");
      expect(JSON.parse(event.result.content[0].text)).toMatchObject({
        changed: true,
        version: 2,
      });
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it("posts UTF-8-safe synthetic Android webhook payloads", async () => {
    const secretKey = "openiap-kit_sk_webhook_admin";
    const publishableKey = "openiap-kit_pk_webhook_client";
    const { baseUrl, sessionId } = await initializeMcpSession(secretKey);
    const kitBaseUrl = await startKitApi((req, res) => {
      expect(req.method).toBe("POST");
      expect(req.url).toBe(`/v1/webhooks/${publishableKey}`);
      // Only the key the call passed reaches its baseUrl, never the session's.
      expect(req.headers.authorization).toBeUndefined();

      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk;
      });
      req.on("end", () => {
        const parsed = JSON.parse(raw) as {
          message: { data: string; messageId: string };
        };
        const decoded = JSON.parse(
          Buffer.from(parsed.message.data, "base64").toString("utf8"),
        );

        expect(decoded).toMatchObject({
          version: "1.0",
          packageName: "com.example.app",
          testNotification: { version: "1.0" },
        });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      });
    });

    const response = await postMcp(
      baseUrl,
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "iapkit_simulate_webhook",
          arguments: {
            platform: "Android",
            baseUrl: kitBaseUrl,
            publishableKey,
          },
        },
      },
      sessionId,
      { authorization: `Bearer ${secretKey}` },
    );
    const event = parseSseJson(await response.text());
    const payload = JSON.parse(event.result.content[0].text);

    expect(payload).toMatchObject({ status: 200 });
  });

  it("refuses to place an MCP secret in a lifecycle webhook URL", async () => {
    const secretKey = "openiap-kit_sk_webhook_admin";
    const { baseUrl, sessionId } = await initializeMcpSession(secretKey);

    const response = await postMcp(
      baseUrl,
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "iapkit_simulate_webhook",
          arguments: {
            platform: "Android",
            publishableKey: secretKey,
          },
        },
      },
      sessionId,
      { authorization: `Bearer ${secretKey}` },
    );
    const body = await response.text();

    expect(body).not.toContain(secretKey);
    expect(body).toContain("publishableKey must not be an");
    expect(body).toContain("openiap-kit_pk_");
  });

  it("returns iOS webhook simulation guidance without credentials", async () => {
    const { baseUrl, sessionId } = await initializeMcpSession();

    const payload = await callTool<{ info: string }>(
      baseUrl,
      sessionId,
      "iapkit_simulate_webhook",
      { platform: "IOS" },
    );

    expect(payload.info).toContain("Apple ASN v2 simulation");
    expect(payload.info).toContain("/v1/webhooks/{publishableKey}");
  });

  it("replays foreign-machine sessions and 404s unrecoverable ones (issue #287)", async () => {
    const baseUrl = await startServer({ machineId: "self42" });

    const init = await postMcp(baseUrl, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "vitest", version: "0.0.0" },
      },
    });
    expect(init.headers.get("mcp-session-id")).toMatch(
      /^self42\.[0-9a-f-]{36}$/,
    );
    await init.text();

    const foreign = await postMcp(
      baseUrl,
      { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
      "other77.7e33e2b1-9a45-4c8e-b1de-000000000000",
    );
    expect(foreign.status).toBe(204);
    expect(foreign.headers.get("fly-replay")).toBe(
      "prefer_instance=other77;timeout=5s",
    );

    const replayed = await postMcp(
      baseUrl,
      { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
      "other77.7e33e2b1-9a45-4c8e-b1de-000000000000",
      { "fly-replay-src": "instance=other77;state=;t=1754400000000000" },
    );
    expect(replayed.status).toBe(404);
    await expect(replayed.json()).resolves.toMatchObject({
      error: {
        code: -32001,
        message: "Session not found — initialize a new MCP session.",
      },
    });

    const lostOwn = await postMcp(
      baseUrl,
      { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
      "self42.7e33e2b1-9a45-4c8e-b1de-000000000000",
    );
    expect(lostOwn.status).toBe(404);
  });

  it("routes GET and DELETE for an unknown session like POST does", async () => {
    const baseUrl = await startServer({ machineId: "self42" });
    const foreignSession = "other77.7e33e2b1-9a45-4c8e-b1de-000000000000";

    for (const method of ["GET", "DELETE"] as const) {
      const replayed = await fetch(`${baseUrl}/mcp`, {
        method,
        headers: {
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${TEST_SECRET_KEY}`,
          "mcp-session-id": foreignSession,
        },
      });
      expect(replayed.status).toBe(204);
      expect(replayed.headers.get("fly-replay")).toBe(
        "prefer_instance=other77;timeout=5s",
      );

      // Reverting this branch to the old "Invalid or missing
      // mcp-session-id" 400 breaks the client's own recovery, since the
      // MCP spec has it re-initialize on 404 only.
      const lost = await fetch(`${baseUrl}/mcp`, {
        method,
        headers: {
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${TEST_SECRET_KEY}`,
          "mcp-session-id": "self42.7e33e2b1-9a45-4c8e-b1de-000000000000",
        },
      });
      expect(lost.status).toBe(404);
    }
  });

  it("returns client errors for invalid JSON and oversized payloads", async () => {
    const baseUrl = await startServer();

    const invalidJson = await rawPostMcp(baseUrl, "{");
    expect(invalidJson.status).toBe(400);
    await expect(invalidJson.json()).resolves.toMatchObject({
      error: { code: -32700, message: "Parse error: Invalid JSON" },
    });

    const oversized = await rawPostMcp(baseUrl, "x".repeat(1024 * 1024 + 1));
    expect(oversized.status).toBe(413);
    await expect(oversized.json()).resolves.toMatchObject({
      error: { code: -32000, message: "Payload Too Large" },
    });
  });

  it("redacts bearer API keys from tool error responses", async () => {
    const apiKey = "openiap-kit_sk_http";
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          error: `upstream saw bearer key ${apiKey}`,
          path: req.url,
        }),
      );
    });

    try {
      const baseUrl = await startServer();
      const authHeaders = { authorization: `Bearer ${apiKey}` };
      const initResponse = await postMcp(
        baseUrl,
        {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-06-18",
            capabilities: {},
            clientInfo: { name: "vitest", version: "0.0.0" },
          },
        },
        undefined,
        authHeaders,
      );
      const sessionId = initResponse.headers.get("mcp-session-id");
      expect(sessionId).toBeTruthy();
      await initResponse.text();

      const callResponse = await postMcp(
        baseUrl,
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "iapkit_check_status",
            arguments: { userId: "user_1" },
          },
        },
        sessionId ?? undefined,
        authHeaders,
      );
      const callBody = await callResponse.text();

      expect(callBody).not.toContain(apiKey);
      expect(callBody).toContain("<IAPKIT_SECRET_KEY>");
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it("keeps Bearer-authenticated route names in redacted errors", async () => {
    const apiKey = "openiap-kit_sk_sync_redaction";
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    process.env.IAPKIT_BASE_URL = await startKitApi((_req, res) => {
      res.writeHead(403, { "content-type": "application/json" });
      res.end(JSON.stringify({ errors: [{ code: "FORBIDDEN" }] }));
    });

    try {
      const { baseUrl, sessionId } = await initializeMcpSession(apiKey);
      const response = await postMcp(
        baseUrl,
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "iapkit_sync_products",
            arguments: {
              platform: "IOS",
              direction: "push",
              dryRun: true,
            },
          },
        },
        sessionId,
        { authorization: `Bearer ${apiKey}` },
      );
      const callBody = await response.text();

      expect(callBody).toContain(
        "kit /v1/products/sync/ios?direction=push&dryRun=true returned 403",
      );
      expect(callBody).not.toContain("products/<IAPKIT_SECRET_KEY>");
      expect(callBody).not.toContain(apiKey);
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });

  it("redacts API keys from partial diagnostic errors", async () => {
    const apiKey = "openiap-kit_sk_diagnostic";
    const previousBaseUrl = process.env.IAPKIT_BASE_URL;
    process.env.IAPKIT_BASE_URL = await startKitApi((req, res) => {
      if (req.url === "/health") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      res.writeHead(500, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          error: `upstream saw bearer key ${apiKey}`,
          path: req.url,
        }),
      );
    });

    try {
      const { baseUrl, sessionId } = await initializeMcpSession(apiKey);
      const response = await postMcp(
        baseUrl,
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "iapkit_troubleshoot",
            arguments: { sampleUserId: "user_1" },
          },
        },
        sessionId,
        { authorization: `Bearer ${apiKey}` },
      );
      const callBody = await response.text();

      expect(callBody).not.toContain(apiKey);
      expect(callBody).toContain("/v1/subscriptions/metrics");
      expect(callBody).toContain("/v2/subscriptions/status?userId=");
      expect(callBody).toContain("/v2/subscriptions/entitlements?userId=");
    } finally {
      if (previousBaseUrl === undefined) delete process.env.IAPKIT_BASE_URL;
      else process.env.IAPKIT_BASE_URL = previousBaseUrl;
    }
  });
});

async function startServer(
  options?: Pick<RemoteMcpHttpServerOptions, "machineId">,
  listenHost = "127.0.0.1",
): Promise<string> {
  remote = createRemoteMcpHttpServer({
    logger: {
      error: () => undefined,
      info: () => undefined,
    },
    ...options,
  });

  await new Promise<void>((resolve) => {
    remote?.server.listen(0, listenHost, resolve);
  });

  const address = remote.server.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}`;
}

async function startKitApi(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
): Promise<string> {
  kitApi = createServer(handler);

  await new Promise<void>((resolve) => {
    kitApi?.listen(0, "127.0.0.1", resolve);
  });

  const address = kitApi.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}`;
}

async function initializeMcpSession(
  apiKey = TEST_SECRET_KEY,
): Promise<{ baseUrl: string; sessionId: string }> {
  const baseUrl = await startServer();
  return { baseUrl, sessionId: await openSession(baseUrl, apiKey) };
}

async function openSession(baseUrl: string, apiKey: string): Promise<string> {
  const initResponse = await postMcp(baseUrl, INITIALIZE_REQUEST, undefined, {
    authorization: `Bearer ${apiKey}`,
  });
  const sessionId = initResponse.headers.get("mcp-session-id") ?? "";
  expect(sessionId).toBeTruthy();
  await initResponse.text();
  sessionKeys.set(sessionId, apiKey);
  return sessionId;
}

async function callTool<T>(
  baseUrl: string,
  sessionId: string,
  name: string,
  args: Record<string, unknown>,
): Promise<T> {
  const response = await postMcp(
    baseUrl,
    {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name,
        arguments: args,
      },
    },
    sessionId,
    {
      authorization: `Bearer ${sessionKeys.get(sessionId) ?? TEST_SECRET_KEY}`,
    },
  );
  expect(response.status).toBe(200);
  const event = parseSseJson(await response.text());
  return JSON.parse(event.result.content[0].text) as T;
}

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  expect(response.status).toBe(200);
  return response.json();
}

async function postMcp(
  baseUrl: string,
  body: unknown,
  sessionId?: string,
  headers: Record<string, string> = {},
): Promise<Response> {
  return fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      authorization: `Bearer ${TEST_SECRET_KEY}`,
      ...headers,
      ...(sessionId ? { "mcp-session-id": sessionId } : {}),
    },
    body: JSON.stringify(body),
  });
}

function rawPostMcp(baseUrl: string, body: string): Promise<Response> {
  return fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      authorization: `Bearer ${TEST_SECRET_KEY}`,
    },
    body,
  });
}

function parseSseJson(raw: string): any {
  const dataLine = raw.split("\n").find((line) => line.startsWith("data: "));
  if (!dataLine) {
    throw new Error(`No SSE data line found: ${raw}`);
  }
  return JSON.parse(dataLine.slice("data: ".length));
}
