import { request as httpRequest } from "node:http";

import { operationsSchema } from "@hyodotdev/openiap-commerce-protocol";
import { describe, expect, it, vi } from "vitest";

import type { HttpResult } from "../src/server/http.ts";
import {
  CheckoutServer,
  devAccountHeader,
  type CheckoutServerOptions,
} from "../src/server/app.ts";
import { isAllowedHost } from "../src/server/hosts.ts";
import {
  fileLedgerStore,
  SETTLE_LIMIT_MS,
  snapshotOf,
} from "../src/server/ledger.ts";
import { listen } from "../src/server/listen.ts";
import { SAMPLE_CATALOG } from "../src/server/catalog.ts";
import {
  CONSUMABLE,
  MONTHLY,
  newDataDir,
  PRODUCT,
  startServer,
  YEARLY,
} from "./harness.ts";
import type { Reversal } from "../src/server/provider.ts";
import { StubProvider } from "./stub-provider.ts";

const BASE = "http://localhost:8787";

interface ObjectSchema {
  required: string[];
  properties: Record<string, unknown>;
  additionalProperties: boolean;
}

type Call = (
  method: string,
  path: string,
  options?: { headers?: Record<string, string | undefined>; body?: string },
) => Promise<HttpResult & { json: Record<string, unknown> }>;

function setup(options: Partial<CheckoutServerOptions> = {}): {
  server: CheckoutServer;
  provider: StubProvider;
  call: Call;
  buy: () => Promise<{ id: string; sessionId: string }>;
  /** What the server told the app to take back or hand back, in order, as `revoked <id>` or `restored <id>`. */
  hooks: string[];
} {
  const provider = new StubProvider();
  const hooks: string[] = [];
  const server = new CheckoutServer({
    publicUrl: BASE,
    store: fileLedgerStore(newDataDir()),
    authenticate: devAccountHeader,
    catalog: SAMPLE_CATALOG,
    provider,
    onPurchaseRevoked: (purchase) => void hooks.push(`revoked ${purchase.id}`),
    onPurchaseRestored: (purchase) =>
      void hooks.push(`restored ${purchase.id}`),
    ...options,
  });
  const call: Call = async (method, path, options = {}) => {
    const result = await server.handle(
      method,
      new URL(path, BASE),
      {
        "content-type": "application/json",
        ...(options.headers ?? ACCOUNT_A),
      },
      options.body ?? "",
    );
    return {
      ...result,
      json:
        result.headers?.["content-type"] === "application/json"
          ? (JSON.parse(result.body ?? "{}") as Record<string, unknown>)
          : {},
    };
  };
  const buy = async (): Promise<{ id: string; sessionId: string }> => {
    const created = await call("POST", "/v1/purchase-attempts", {
      body: BUY,
    });
    const id = String(created.json.id);
    return { id, sessionId: server.ledger.attempt(id)?.sessionId ?? "" };
  };
  return { server, provider, call, buy, hooks };
}

const BUY = JSON.stringify({ productId: PRODUCT.id });
const ACCOUNT_A = { "x-openiap-account": "account-a" };
const ACCOUNT_B = { "x-openiap-account": "account-b" };

describe("sample server edges", () => {
  it("requires a well-formed account header on account routes", async () => {
    const { call } = setup();
    for (const headers of [
      {},
      { "x-openiap-account": "" },
      { "x-openiap-account": "a b" },
      { "x-openiap-account": "x".repeat(65) },
    ]) {
      expect((await call("GET", "/v1/entitlements", { headers })).status).toBe(
        401,
      );
    }
    expect((await call("GET", "/v1/products", { headers: {} })).status).toBe(
      200,
    );
  });

  it("trusts the development header only on a request made to this computer", async () => {
    const { call } = setup();
    const status = async (headers: Record<string, string>) =>
      (
        await call("GET", "/v1/entitlements", {
          headers: { ...ACCOUNT_A, ...headers },
        })
      ).status;
    for (const host of ["localhost:8787", "127.0.0.1:8787", "[::1]:8787"])
      expect([host, await status({ host })]).toEqual([host, 200]);
    // A tunnel keeps its own host name, or rewrites it and names the caller.
    expect(await status({ host: "shop.example" })).toBe(401);
    for (const header of [
      "forwarded",
      "via",
      "x-forwarded-for",
      "x-forwarded-host",
      "x-real-ip",
    ])
      expect([
        header,
        await status({ host: "localhost:8787", [header]: "203.0.113.7" }),
      ]).toEqual([header, 401]);
  });

  it("gives a tunnel a port that answers webhooks and nothing else", async () => {
    const running = await startServer();
    const webhooks = await listen(running.app, 0, "127.0.0.1", {
      webhooksOnly: true,
    });
    try {
      // `fetch` would resolve the dot segments itself.
      const status = (path: string, method = "GET") =>
        new Promise<number | undefined>((resolve, reject) => {
          const request = httpRequest(
            {
              host: "127.0.0.1",
              port: webhooks.port,
              path,
              method,
              headers: ACCOUNT_A,
            },
            (response) => {
              response.resume();
              resolve(response.statusCode);
            },
          );
          request.on("error", reject);
          request.end();
        });
      for (const path of [
        "/",
        "/v1/products",
        "/v1/entitlements",
        "/v1/webhooks/../entitlements",
        "/v1/webhooks/%2e%2e/entitlements",
      ])
        expect([path, await status(path)]).toEqual([path, 404]);
      expect(await status("/v1/webhooks/stub", "POST")).toBe(200);
    } finally {
      webhooks.server.closeAllConnections();
      webhooks.server.close();
      await running.close();
    }
  });

  it("acts for the account the app's own authenticate hook names", async () => {
    const sessions: Record<string, string> = { "Bearer token-a": "account-a" };
    const server = new CheckoutServer({
      publicUrl: BASE,
      store: fileLedgerStore(newDataDir()),
      authenticate: async (headers) =>
        sessions[headers.authorization ?? ""] ?? null,
      catalog: SAMPLE_CATALOG,
      provider: new StubProvider(),
    });
    const entitlements = (headers: Record<string, string>) =>
      server.handle("GET", new URL("/v1/entitlements", BASE), headers, "");

    const signedIn = await entitlements({ authorization: "Bearer token-a" });
    expect(signedIn.status).toBe(200);
    expect(JSON.parse(signedIn.body ?? "{}")).toMatchObject({
      userId: "account-a",
    });
    expect(
      (await entitlements({ authorization: "Bearer unknown" })).status,
    ).toBe(401);
    // The development header means nothing to a server with its own sessions.
    expect(
      (await entitlements({ "x-openiap-account": "account-a" })).status,
    ).toBe(401);
  });

  it("lists the catalog as Client Protocol web products, without the charge amount", async () => {
    const { call } = setup();
    const { json } = await call("GET", "/v1/products", { headers: {} });
    const products = json.products as Array<Record<string, unknown>>;
    const find = (id: string) => products.find((entry) => entry.id === id);

    expect(json.storeId).toBe("stub");
    expect(find(CONSUMABLE.id)).toEqual({
      __typename: "ProductWeb",
      id: CONSUMABLE.id,
      title: CONSUMABLE.title,
      description: CONSUMABLE.description,
      displayName: CONSUMABLE.title,
      displayPrice: "$0.99",
      currency: "USD",
      price: 0.99,
      platform: "web",
      type: "in-app",
      isConsumableWeb: true,
    });
    expect(find(PRODUCT.id)).toMatchObject({
      type: "in-app",
      isConsumableWeb: false,
    });
    expect(find(YEARLY.id)).toMatchObject({
      __typename: "ProductSubscriptionWeb",
      platform: "web",
      type: "subs",
      price: 49.99,
      subscriptionPeriodWeb: { unit: "year", value: 1 },
      subscriptionTierWeb: 2,
    });
  });

  it("prices a product in the provider's amount unit where it is not ISO 4217's", async () => {
    const krona = {
      ...PRODUCT,
      id: "krona",
      currency: "ISK",
      priceMinor: 9900,
    };
    const { provider, call } = setup({ catalog: [krona, CONSUMABLE] });
    const prices = async (): Promise<unknown[]> =>
      (
        (await call("GET", "/v1/products")).json.products as Array<{
          price: number;
        }>
      ).map((product) => product.price);

    expect(await prices()).toEqual([9900, 0.99]);
    provider.minorDigits = (currency) => (currency === "ISK" ? 2 : undefined);
    expect(await prices()).toEqual([99, 0.99]);
  });

  it("answers a malformed body with 400 developer-error and an unknown product with 404 item-unavailable", async () => {
    const { call } = setup();
    for (const path of [
      "/v1/purchase-attempts",
      "/v1/subscriptions/change",
      "/v1/subscriptions/auto-renew",
      "/v1/subscriptions/manage",
    ]) {
      for (const body of ["", "not json", "[]", "null", '"text"']) {
        const result = await call("POST", path, { body });
        expect([path, body, result.status]).toEqual([path, body, 400]);
        expect(result.json.code).toBe("developer-error");
      }
    }
    for (const [path, body] of [
      ["/v1/purchase-attempts", "{}"],
      ["/v1/purchase-attempts", JSON.stringify({ productId: 1 })],
      ["/v1/subscriptions/change", "{}"],
      ["/v1/subscriptions/auto-renew", JSON.stringify({ willRenew: "no" })],
    ]) {
      const result = await call("POST", path, { body });
      expect([path, result.status]).toEqual([path, 400]);
      expect(result.json.code).toBe("developer-error");
    }
    for (const path of ["/v1/purchase-attempts", "/v1/subscriptions/change"]) {
      const unknown = await call("POST", path, {
        body: JSON.stringify({ productId: "nope" }),
      });
      expect(unknown.status).toBe(404);
      expect(unknown.json.code).toBe("item-unavailable");
    }
  });

  it("refuses an account POST that is not JSON, which a cross-site form cannot send, but not a webhook", async () => {
    const { server, call } = setup();
    for (const contentType of [
      undefined,
      "text/plain",
      "application/x-www-form-urlencoded",
    ]) {
      for (const path of [
        "/v1/purchase-attempts",
        "/v1/purchases/pa_1/finish",
        "/v1/subscriptions/renew-now",
      ]) {
        const result = await call("POST", path, {
          headers: { ...ACCOUNT_A, "content-type": contentType },
          body: BUY,
        });
        expect([path, result.status]).toEqual([path, 415]);
        expect(result.json.code).toBe("developer-error");
      }
    }
    expect(server.ledger.openAttempts("account-a", PRODUCT)).toEqual([]);
    expect(
      (
        await call("POST", "/v1/purchase-attempts", {
          headers: {
            ...ACCOUNT_A,
            "content-type": "application/json; charset=utf-8",
          },
          body: BUY,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await call("POST", "/v1/webhooks/stub", {
          headers: { "content-type": "text/plain" },
          body: "{}",
        })
      ).json,
    ).toEqual({ ignored: true });
  });

  it("answers an unexpected failure with a fixed 500 and logs the cause", async () => {
    const lines: string[] = [];
    const { call } = setup({
      authenticate: () => {
        throw new Error("session store password=hunter2 unreachable");
      },
      log: (line) => lines.push(line),
    });
    const result = await call("GET", "/v1/entitlements");
    expect(result.status).toBe(500);
    expect(result.json).toEqual({
      code: "service-error",
      message: "internal error",
    });
    expect(lines.join("\n")).toContain("hunter2");
  });

  it("refuses a request body over the size cap", async () => {
    const running = await startServer();
    try {
      const response = await fetch(`${running.url}/v1/purchase-attempts`, {
        method: "POST",
        headers: { ...ACCOUNT_A, "content-type": "application/json" },
        body: JSON.stringify({ productId: "x".repeat(1_000_001) }),
      });
      expect(response.status).toBe(413);
      expect(await response.json()).toMatchObject({ code: "developer-error" });
    } finally {
      await running.close();
    }
  });

  it("answers only a Host that names it, so a DNS-rebound page cannot use the development header", async () => {
    const running = await startServer();
    const port = Number(new URL(running.url).port);
    const send = (host: string, path = "/v1/entitlements") =>
      new Promise<{ status: number; body: string }>((resolve, reject) => {
        const request = httpRequest(
          {
            host: "127.0.0.1",
            port,
            path,
            method: path.startsWith("/v1/webhooks/") ? "POST" : "GET",
            headers: { ...ACCOUNT_A, host },
          },
          (response) => {
            let body = "";
            response.setEncoding("utf8");
            response.on("data", (chunk: string) => (body += chunk));
            response.on("end", () =>
              resolve({ status: response.statusCode ?? 0, body }),
            );
          },
        );
        request.on("error", reject);
        request.end();
      });
    try {
      for (const host of [
        `127.0.0.1:${port}`,
        `localhost:${port}`,
        `LOCALHOST:${port}`,
        `[::1]:${port}`,
      ])
        expect([host, (await send(host)).status]).toEqual([host, 200]);
      for (const host of [
        `rebound.example:${port}`,
        "127.0.0.1",
        `localhost:${port + 1}`,
        `127.0.0.1.rebound.example:${port}`,
      ]) {
        const refused = await send(host);
        expect([host, refused.status]).toEqual([host, 421]);
        expect(JSON.parse(refused.body)).toMatchObject({
          code: "developer-error",
        });
      }
      // A signed webhook may arrive through a tunnel under another host name.
      expect((await send("tunnel.example", "/v1/webhooks/stub")).status).toBe(
        200,
      );
    } finally {
      await running.close();
    }
  });

  it("answers a request target that is no URL, and keeps serving", async () => {
    const running = await startServer();
    const port = Number(new URL(running.url).port);
    const status = (path: string) =>
      new Promise<number | undefined>((resolve, reject) => {
        const request = httpRequest({ host: "127.0.0.1", port, path });
        request.on("response", (response) => {
          response.resume();
          resolve(response.statusCode);
        });
        request.on("error", reject);
        request.end();
      });
    try {
      expect(await status("//")).toBe(400);
      expect(await status("/v1/products")).toBe(200);
    } finally {
      await running.close();
    }
  });

  it("rejects when its port is taken", async () => {
    const running = await startServer();
    try {
      await expect(
        listen(setup().server, Number(new URL(running.url).port)),
      ).rejects.toMatchObject({ code: "EADDRINUSE" });
    } finally {
      await running.close();
    }
  });

  it("matches the Host against the public URL and the bound port", () => {
    expect(isAllowedHost("shop.example", "https://shop.example/", 8787)).toBe(
      true,
    );
    expect(isAllowedHost("localhost:8787", "https://shop.example/", 8787)).toBe(
      true,
    );
    expect(
      isAllowedHost("shop.example:8787", "https://shop.example/", 8787),
    ).toBe(false);
    expect(isAllowedHost(undefined, "http://localhost:8787", 8787)).toBe(false);
  });

  it("refuses to start with a public URL no request could be answered under", () => {
    for (const publicUrl of ["", "shop.example", "localhost:8787", "https://"])
      expect(() => setup({ publicUrl })).toThrow("publicUrl");
  });

  it("accepts a loopback return URL only when the server allows it", async () => {
    const request = (context: ReturnType<typeof setup>, returnUrl: string) =>
      context.call("POST", "/v1/purchase-attempts", {
        body: JSON.stringify({ productId: PRODUCT.id, returnUrl }),
      });
    const closed = setup();
    const open = setup({ allowLoopbackReturn: true });
    for (const loopback of [
      "http://127.0.0.1:5123/return",
      "http://localhost:5123/return",
      "http://[::1]:5123/return",
    ]) {
      expect((await request(closed, loopback)).status).toBe(400);
      expect((await request(open, loopback)).status).toBeLessThan(300);
    }
    for (const context of [closed, open]) {
      expect((await request(context, `${BASE}/shop`)).status).toBeLessThan(300);
      for (const refused of [
        "https://evil.example/",
        "https://127.0.0.1:5123/return",
        "http://127.0.0.1.evil.example/return",
        "javascript:alert(1)",
      ]) {
        expect((await request(context, refused)).status).toBe(400);
      }
    }
  });

  it("refuses a return URL that is empty or not a string, and an oversized idempotency key", async () => {
    const context = setup();
    for (const path of ["/v1/purchase-attempts", "/v1/subscriptions/manage"]) {
      const answer = await context.call("POST", path, {
        body: JSON.stringify({ productId: PRODUCT.id, returnUrl: 5 }),
      });
      expect(answer.status).toBe(400);
      expect(answer.json.message).toBe("returnUrl must be a string");
      const empty = await context.call("POST", path, {
        body: JSON.stringify({ productId: PRODUCT.id, returnUrl: "" }),
      });
      expect([path, empty.status]).toEqual([path, 400]);
    }
    const long = await context.call("POST", "/v1/purchase-attempts", {
      headers: { ...ACCOUNT_A, "idempotency-key": "k".repeat(256) },
      body: JSON.stringify({ productId: PRODUCT.id }),
    });
    expect(long.status).toBe(400);
  });

  it("confirms a checkout paid after its window closed when the account lists its purchases", async () => {
    const context = setup();
    const { id, sessionId } = await context.buy();
    // No webhook came and the client never read the attempt again.
    context.provider.setStatus(sessionId, "paid");
    const listed = await context.call("GET", "/v1/purchases");
    expect(listed.json).toMatchObject([{ id }]);
    expect(context.server.ledger.attempt(id)?.status).toBe("succeeded");
  });

  it("refuses an idempotency key reused for another product", async () => {
    const { call } = setup();
    const headers = { ...ACCOUNT_A, "idempotency-key": "k1" };
    expect(
      (await call("POST", "/v1/purchase-attempts", { headers, body: BUY }))
        .status,
    ).toBe(201);
    const reused = await call("POST", "/v1/purchase-attempts", {
      headers,
      body: JSON.stringify({ productId: CONSUMABLE.id }),
    });
    expect(reused.status).toBe(409);
    expect(reused.json.code).toBe("developer-error");
  });

  it("reports a provider outage on create without recording an attempt", async () => {
    const { server, provider, call } = setup();
    provider.createFails = true;
    const result = await call("POST", "/v1/purchase-attempts", { body: BUY });
    expect(result.status).toBe(502);
    expect(result.json.code).toBe("service-error");
    expect(server.ledger.openAttempts("account-a", PRODUCT)).toEqual([]);
  });

  it("keeps an attempt pending while the provider cannot be read, then confirms", async () => {
    const { provider, call, buy } = setup();
    const { id, sessionId } = await buy();
    provider.setStatus(sessionId, "paid");
    provider.readFails = true;
    expect((await call("GET", `/v1/purchase-attempts/${id}`)).json.status).toBe(
      "pending",
    );
    provider.readFails = false;
    expect((await call("GET", `/v1/purchase-attempts/${id}`)).json.status).toBe(
      "succeeded",
    );
  });

  it("does not record a webhook it could not confirm, so a redelivery still grants", async () => {
    const { server, provider, call, buy } = setup();
    const { sessionId } = await buy();
    provider.setStatus(sessionId, "paid");
    provider.notice = { eventId: "evt_1", sessionId };
    provider.readFails = true;
    expect(
      (await call("POST", "/v1/webhooks/stub", { body: "{}" })).status,
    ).toBe(502);
    expect(server.ledger.isEventProcessed("stub", "evt_1")).toBe(false);

    provider.readFails = false;
    expect(
      (await call("POST", "/v1/webhooks/stub", { body: "{}" })).json,
    ).toEqual({ received: true });
    expect(server.ledger.ownedProducts("account-a")).toHaveLength(1);
  });

  it("grants once for a duplicate event and once when a provider read and a webhook overlap", async () => {
    const logs: string[] = [];
    const { server, provider, call, buy } = setup({
      log: (line) => logs.push(line),
    });
    const { id, sessionId } = await buy();
    provider.setStatus(sessionId, "paid");
    provider.notice = { eventId: "evt_overlap", sessionId };
    const held: Array<() => void> = [];
    provider.hold = () => new Promise((resolve) => held.push(resolve));
    const read = call("GET", `/v1/purchase-attempts/${id}`);
    const webhook = call("POST", "/v1/webhooks/stub", { body: "{}" });
    await vi.waitFor(() => expect(held).toHaveLength(2));
    expect(server.ledger.attempt(id)?.status).toBe("pending");
    for (const release of held) release();
    expect((await read).json.status).toBe("succeeded");
    expect((await webhook).json).toEqual({ received: true });
    expect(logs.filter((line) => line.includes("granted=true"))).toHaveLength(
      1,
    );
    provider.hold = undefined;

    provider.notice = { eventId: "evt_late", sessionId };
    for (const expected of [{ received: true }, { duplicate: true }]) {
      expect(
        (await call("POST", "/v1/webhooks/stub", { body: "{}" })).json,
      ).toEqual(expected);
    }
    expect(server.ledger.ownedProducts("account-a")).toHaveLength(1);
  });

  it("asks for a refund of a paid session only when this server sold it", async () => {
    const logs: string[] = [];
    const { provider, call, buy } = setup({ log: (line) => logs.push(line) });
    const { sessionId } = await buy();
    provider.setStatus(sessionId, "paid");
    const evidence = await provider.retrieveSession(sessionId);
    const retrieve = vi.spyOn(provider, "retrieveSession");
    const deliver = async (eventId: string, attemptId: string | null) => {
      const foreign = { ...evidence, sessionId: "cs_other", attemptId };
      retrieve.mockResolvedValueOnce(foreign);
      provider.notice = { eventId, sessionId: "cs_other" };
      return (await call("POST", "/v1/webhooks/stub", { body: "{}" })).json;
    };
    const refunds = () =>
      logs.filter((line) => line.startsWith("REFUND NEEDED"));

    // Another app on the same provider account sold this one.
    expect(await deliver("evt_1", null)).toEqual({
      rejected: "unknown attempt",
    });
    expect(refunds()).toEqual([]);
    expect(logs.join("\n")).toContain("cs_other");
    // This one names an attempt the ledger lost.
    await deliver("evt_2", "pa_lost");
    expect(refunds()).toHaveLength(1);
  });

  it("acknowledges ignored events, refuses bad signatures, and 404s another store's path", async () => {
    const { call, provider } = setup();
    provider.notice = null;
    expect(
      (await call("POST", "/v1/webhooks/stub", { body: "{}" })).json,
    ).toEqual({ ignored: true });
    provider.notice = "bad-signature";
    expect(
      (await call("POST", "/v1/webhooks/stub", { body: "{}" })).status,
    ).toBe(400);
    expect(
      (await call("POST", "/v1/webhooks/stripe", { body: "{}" })).status,
    ).toBe(404);
  });

  it("answers entitlements in the Commerce Protocol EntitlementsResult shape", async () => {
    const { provider, call, buy } = setup();
    const { id, sessionId } = await buy();
    provider.setStatus(sessionId, "paid");
    await call("GET", `/v1/purchase-attempts/${id}`);
    const { json } = await call("GET", "/v1/entitlements");

    const defs: unknown = Reflect.get(operationsSchema, "$defs");
    expect(defs).toBeTypeOf("object");
    const definition = Reflect.get(
      defs as object,
      "EntitlementsResult",
    ) as ObjectSchema;
    expect(definition.additionalProperties).toBe(false);
    expect(Object.keys(json).sort()).toEqual(
      Object.keys(definition.properties).sort(),
    );
    expect(definition.required.every((key) => key in json)).toBe(true);
    expect(json).toEqual({
      userId: "account-a",
      productIds: [PRODUCT.id],
      subscriptions: [],
    });
  });

  it("never lets the return page change state", async () => {
    const { server, provider, call, buy } = setup();
    const { id, sessionId } = await buy();
    provider.setStatus(sessionId, "paid");
    const page = await call(
      "GET",
      `/checkout/return?attempt=${id}&result=success`,
      { headers: {} },
    );
    expect(page.status).toBe(200);
    expect(server.ledger.attempt(id)?.status).toBe("pending");
    expect(server.ledger.ownedProducts("account-a")).toEqual([]);
  });
});

describe("open checkouts", () => {
  const request = (
    context: ReturnType<typeof setup>,
    productId: string,
    headers = ACCOUNT_A,
  ) =>
    context.call("POST", "/v1/purchase-attempts", {
      headers,
      body: JSON.stringify({ productId }),
    });
  const cancel = (
    context: ReturnType<typeof setup>,
    id: string,
    headers = ACCOUNT_A,
  ) => context.call("POST", `/v1/purchase-attempts/${id}/cancel`, { headers });

  it("cancels a pending attempt by closing its checkout at the provider", async () => {
    const context = setup();
    const { id, sessionId } = await context.buy();
    const cancelled = await cancel(context, id);
    expect(cancelled.status).toBe(200);
    expect(cancelled.json).toMatchObject({ id, status: "cancelled" });
    expect(
      (await context.provider.retrieveSession(sessionId)).paymentStatus,
    ).toBe("expired");
    // Cancelling again answers with the same settled attempt.
    expect((await cancel(context, id)).json).toMatchObject({
      status: "cancelled",
    });
    expect((await request(context, PRODUCT.id)).status).toBe(201);
  });

  it("answers a cancel with the confirmed attempt when the checkout was paid after all", async () => {
    const context = setup();
    const { id, sessionId } = await context.buy();
    context.provider.setStatus(sessionId, "paid");
    const result = await cancel(context, id);
    expect(result.status).toBe(200);
    expect(result.json).toMatchObject({ id, status: "succeeded" });
    expect(context.server.ledger.ownedProducts("account-a")).toHaveLength(1);
  });

  it("refuses to cancel another account's attempt, a payment being confirmed, and reports a checkout it could not close", async () => {
    const context = setup();
    const { id, sessionId } = await context.buy();
    const foreign = await cancel(context, id, ACCOUNT_B);
    expect(foreign.status).toBe(404);
    expect(context.server.ledger.attempt(id)?.status).toBe("pending");

    context.provider.closeFails = true;
    const open = await cancel(context, id);
    expect(open.status).toBe(502);
    expect(open.json.code).toBe("service-error");

    context.provider.setStatus(sessionId, "processing");
    const confirming = await cancel(context, id);
    expect(confirming.status).toBe(409);
    expect(confirming.json.code).toBe("purchase-in-progress");

    // A payment that arrives for a checkout the server could not close is still granted.
    context.provider.setStatus(sessionId, "paid");
    context.provider.notice = { eventId: "evt_late", sessionId };
    await context.call("POST", "/v1/webhooks/stub", { body: "{}" });
    expect(context.server.ledger.attempt(id)?.status).toBe("succeeded");
    expect(context.server.ledger.ownedProducts("account-a")).toHaveLength(1);
  });

  it("reuses the open checkout for the same product instead of opening a second one", async () => {
    const context = setup();
    const first = await request(context, CONSUMABLE.id);
    const second = await context.call("POST", "/v1/purchase-attempts", {
      body: JSON.stringify({
        productId: CONSUMABLE.id,
        returnUrl: `${BASE}/again`,
      }),
    });
    expect([first.status, second.status]).toEqual([201, 200]);
    expect(second.json).toEqual(first.json);
    expect(
      context.server.ledger.openAttempts("account-a", CONSUMABLE),
    ).toHaveLength(1);
    expect(
      context.server.ledger.attempt(String(first.json.id))?.returnUrl,
    ).toBe(`${BASE}/again`);

    // Another account and another one-time product each get their own.
    expect((await request(context, CONSUMABLE.id, ACCOUNT_B)).status).toBe(201);
    expect((await request(context, PRODUCT.id)).status).toBe(201);
  });

  it("answers a repeat of a later request's idempotency key with the checkout that request was given", async () => {
    const context = setup();
    const keyed = (key: string) =>
      context.call("POST", "/v1/purchase-attempts", {
        headers: { ...ACCOUNT_A, "idempotency-key": key },
        body: BUY,
      });
    const { id } = (await keyed("k1")).json;
    expect((await keyed("k2")).json.id).toBe(id);
    context.provider.setStatus(
      context.server.ledger.attempt(String(id))!.sessionId,
      "paid",
    );
    for (const key of ["k2", "k1"])
      expect((await keyed(key)).json).toMatchObject({
        id,
        status: "succeeded",
      });
  });

  it("opens one checkout for concurrent requests without an idempotency key", async () => {
    const context = setup();
    const results = await Promise.all(
      [1, 2, 3].map(() => request(context, MONTHLY.id)),
    );
    expect(new Set(results.map((result) => result.json.id)).size).toBe(1);
    expect(
      context.server.ledger.openAttempts("account-a", MONTHLY),
    ).toHaveLength(1);
  });

  it("closes a pending subscription checkout before opening one for another plan, or refuses", async () => {
    const context = setup();
    const monthly = await request(context, MONTHLY.id);
    const yearly = await request(context, YEARLY.id);
    expect(yearly.status).toBe(201);
    expect(context.server.ledger.attempt(String(monthly.json.id))?.status).toBe(
      "cancelled",
    );
    expect(
      context.server.ledger
        .openAttempts("account-a", MONTHLY)
        .map((attempt) => attempt.id),
    ).toEqual([yearly.json.id]);

    context.provider.closeFails = true;
    const refused = await request(context, MONTHLY.id);
    expect(refused.status).toBe(409);
    expect(refused.json.code).toBe("purchase-in-progress");
    expect(
      context.server.ledger.openAttempts("account-a", MONTHLY),
    ).toHaveLength(1);
  });

  it("replaces a checkout older than a week, which account reads no longer settle", async () => {
    for (const headers of [
      ACCOUNT_A,
      { ...ACCOUNT_A, "idempotency-key": "k1" },
    ]) {
      const context = setup();
      const { ledger } = context.server;
      const id = String((await request(context, PRODUCT.id, headers)).json.id);
      const createdAt = Date.now() - SETTLE_LIMIT_MS - 1;
      ledger.saveAttempt({ ...ledger.attempt(id)!, createdAt });
      expect(ledger.unsettledAttempts("account-a")).toEqual([]);

      const again = await request(context, PRODUCT.id, headers);
      expect(ledger.attempt(id)?.status).toBe("cancelled");
      // The same key keeps naming its own attempt.
      const isKeyed = headers !== ACCOUNT_A;
      expect(again.status).toBe(isKeyed ? 200 : 201);
      expect(again.json).toMatchObject(
        isKeyed ? { id, status: "cancelled" } : { status: "pending" },
      );
      if (!isKeyed)
        expect(ledger.unsettledAttempts("account-a")).toHaveLength(1);
    }
  });

  it("fails a paid checkout that names another product and lets the account buy a plan", async () => {
    const logs: string[] = [];
    const context = setup({ log: (line) => logs.push(line) });
    const { id } = (await request(context, MONTHLY.id)).json;
    const { sessionId } = context.server.ledger.attempt(String(id))!;
    context.provider.setStatus(sessionId, "paid");
    const evidence = await context.provider.retrieveSession(sessionId);
    vi.spyOn(context.provider, "retrieveSession").mockResolvedValueOnce({
      ...evidence,
      productId: null,
    });

    const read = await context.call("GET", `/v1/purchase-attempts/${id}`);
    expect(read.json.status).toBe("failed");
    expect(context.provider.cancelled).toEqual([
      context.provider.subscriptionOf(sessionId),
    ]);
    expect(
      logs.filter((line) => line.startsWith("REFUND NEEDED")),
    ).toHaveLength(1);
    expect((await request(context, YEARLY.id)).status).toBe(201);
  });

  it("grants a payment at the price its attempt was created with, and opens a new checkout at the new price", async () => {
    const catalog = [...SAMPLE_CATALOG];
    const context = setup({ catalog });
    const { id } = await context.buy();
    const index = catalog.findIndex((product) => product.id === PRODUCT.id);
    catalog[index] = { ...PRODUCT, priceMinor: PRODUCT.priceMinor + 100 };

    const repriced = await request(context, PRODUCT.id);
    expect(repriced.status).toBe(201);
    expect(context.server.ledger.attempt(id)?.status).toBe("cancelled");

    const second = String(repriced.json.id);
    catalog.splice(index, 1);
    context.provider.setStatus(
      context.server.ledger.attempt(second)!.sessionId,
      "paid",
    );
    expect(
      (await context.call("GET", `/v1/purchase-attempts/${second}`)).json
        .status,
    ).toBe("succeeded");
    expect(context.server.ledger.purchases("account-a")).toMatchObject([
      { id: second, productId: PRODUCT.id },
    ]);
  });

  it("opens a new checkout when the product is sold as another type", async () => {
    const catalog = [...SAMPLE_CATALOG];
    const context = setup({ catalog });
    const { id } = await context.buy();
    const index = catalog.findIndex((product) => product.id === PRODUCT.id);
    catalog[index] = { ...PRODUCT, type: "consumable" };
    expect((await request(context, PRODUCT.id)).status).toBe(201);
    expect(context.server.ledger.attempt(id)?.status).toBe("cancelled");
  });

  it("keeps a payment being confirmed when a read that began before it ends after it", async () => {
    const context = setup();
    const { id, sessionId } = await context.buy();
    const read = () => context.call("GET", `/v1/purchase-attempts/${id}`);
    let release = (): void => {};
    context.provider.hold = () =>
      new Promise((resolve) => {
        release = resolve;
        context.provider.hold = undefined;
      });
    const early = read();
    await vi.waitFor(() => expect(context.provider.hold).toBeUndefined());
    context.provider.setStatus(sessionId, "processing");
    expect((await read()).json.status).toBe("processing");
    release();
    expect((await early).json.status).toBe("processing");

    // A payment that really fell back to open is reported by a read that began later.
    context.provider.setStatus(sessionId, "open");
    expect((await read()).json.status).toBe("pending");
  });

  it("fails a paid checkout whose charge is not the attempt's price, logs it for a refund, and never serves it again", async () => {
    const logs: string[] = [];
    const context = setup({ log: (line) => logs.push(line) });
    const { id, sessionId } = await context.buy();
    context.provider.chargedMinor = PRODUCT.priceMinor - 1;
    context.provider.setStatus(sessionId, "paid");

    expect(
      (await context.call("GET", `/v1/purchase-attempts/${id}`)).json.status,
    ).toBe("failed");
    expect(context.server.ledger.ownedProducts("account-a")).toEqual([]);
    expect(logs.some((line) => line.startsWith("REFUND NEEDED"))).toBe(true);
    expect(logs.join("\n")).toContain(sessionId);

    context.provider.chargedMinor = null;
    const again = await request(context, PRODUCT.id);
    expect(again.status).toBe(201);
    expect(again.json.id).not.toBe(id);
  });
});

describe("consumables and subscriptions", () => {
  async function paid(
    context: ReturnType<typeof setup>,
    productId: string,
  ): Promise<{ id: string; sessionId: string }> {
    const created = await context.call("POST", "/v1/purchase-attempts", {
      body: JSON.stringify({ productId }),
    });
    expect(created.status).toBe(201);
    const id = String(created.json.id);
    const sessionId = context.server.ledger.attempt(id)?.sessionId ?? "";
    context.provider.setStatus(sessionId, "paid");
    expect(
      (await context.call("GET", `/v1/purchase-attempts/${id}`)).json.status,
    ).toBe("succeeded");
    return { id, sessionId };
  }

  async function list(
    context: ReturnType<typeof setup>,
    path: string,
  ): Promise<Array<Record<string, unknown>>> {
    const result = await context.server.handle(
      "GET",
      new URL(path, BASE),
      { "x-openiap-account": "account-a" },
      "",
    );
    return JSON.parse(result.body ?? "[]") as Array<Record<string, unknown>>;
  }

  it("sells a consumable again and drops it from available purchases once finished", async () => {
    const context = setup();
    const first = await paid(context, CONSUMABLE.id);
    await paid(context, CONSUMABLE.id);
    expect(context.server.ledger.ownedProducts("account-a")).toEqual([]);
    expect(await list(context, "/v1/purchases")).toHaveLength(2);

    const finished = await context.call(
      "POST",
      `/v1/purchases/${first.id}/finish`,
    );
    expect(finished.json).toEqual({
      __typename: "PurchaseWeb",
      id: first.id,
      transactionId: first.id,
      productId: CONSUMABLE.id,
      transactionDate: expect.any(Number),
      store: "unknown",
      storeId: "stub",
      quantity: 1,
      purchaseState: "purchased",
      isAutoRenewing: false,
      isFinishedWeb: true,
      // The checkout reference a verification service reads the payment from.
      purchaseToken: context.server.ledger.attempt(first.id)?.sessionId,
    });
    expect(finished.json).not.toHaveProperty("accountId");
    expect(await list(context, "/v1/purchases")).toHaveLength(1);
    expect(
      (
        await context.call("POST", `/v1/purchases/${first.id}/finish`, {
          headers: ACCOUNT_B,
        })
      ).status,
    ).toBe(404);
  });

  it("keeps an owned non-consumable in available purchases after it is finished", async () => {
    const context = setup();
    const { id } = await paid(context, PRODUCT.id);
    await context.call("POST", `/v1/purchases/${id}/finish`);
    expect(await list(context, "/v1/purchases")).toMatchObject([
      { id, productId: PRODUCT.id, isFinishedWeb: true },
    ]);
    const again = await context.call("POST", "/v1/purchase-attempts", {
      body: BUY,
    });
    expect(again.json.code).toBe("already-owned");
  });

  it("subscribes, reports a Commerce Protocol snapshot, and refuses a second subscription", async () => {
    const context = setup();
    const { id, sessionId } = await paid(context, MONTHLY.id);
    const [active] = await list(context, "/v1/subscriptions");
    expect(active).toEqual({
      productId: MONTHLY.id,
      currentPlanId: MONTHLY.id,
      // The same checkout reference its PurchaseWeb carries.
      purchaseToken: sessionId,
      isActive: true,
      transactionId: id,
      transactionDate: expect.any(Number),
      expirationDateWeb: expect.any(Number),
      willRenewWeb: true,
      environmentWeb: "sandbox",
    });

    const { json } = await context.call("GET", "/v1/entitlements");
    expect(json.productIds).toEqual([MONTHLY.id]);
    const defs = Reflect.get(operationsSchema, "$defs") as object;
    const snapshot = Reflect.get(
      defs,
      "SubscriptionStatusSnapshot",
    ) as ObjectSchema;
    const [entry] = json.subscriptions as Array<Record<string, unknown>>;
    expect(Object.keys(entry).every((key) => key in snapshot.properties)).toBe(
      true,
    );
    expect(snapshot.required.every((key) => key in entry)).toBe(true);

    for (const productId of [MONTHLY.id, YEARLY.id]) {
      const second = await context.call("POST", "/v1/purchase-attempts", {
        body: JSON.stringify({ productId }),
      });
      expect(second.json.code).toBe("already-owned");
    }
  });

  it("upgrades now, schedules a downgrade for the renewal, and choosing the current plan drops it", async () => {
    const context = setup();
    await paid(context, MONTHLY.id);
    const change = (productId: string) =>
      context.call("POST", "/v1/subscriptions/change", {
        body: JSON.stringify({ productId }),
      });

    expect((await change(MONTHLY.id)).json.code).toBe("already-owned");
    expect((await change(YEARLY.id)).json).toMatchObject({
      productId: YEARLY.id,
    });
    const downgraded = (await change(MONTHLY.id)).json;
    expect(downgraded).toMatchObject({
      productId: YEARLY.id,
      pendingProductIdWeb: MONTHLY.id,
    });
    const kept = (await change(YEARLY.id)).json;
    expect(kept).toMatchObject({ productId: YEARLY.id, isActive: true });
    expect(kept).not.toHaveProperty("pendingProductIdWeb");
    expect(context.server.ledger.subscriptions("account-a")).toMatchObject([
      { productId: YEARLY.id, pendingProductId: null, pendingAt: null },
    ]);
    expect(context.provider.changes.map((c) => c.when)).toEqual([
      "now",
      "renewal",
      "renewal",
    ]);
  });

  it("changes the plan once for two presses at the same time", async () => {
    const context = setup();
    await paid(context, MONTHLY.id);
    const change = () =>
      context.call("POST", "/v1/subscriptions/change", {
        body: JSON.stringify({ productId: YEARLY.id }),
      });
    const [first, second] = await Promise.all([change(), change()]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(second.json.code).toBe("already-owned");
    expect(context.provider.changes).toHaveLength(1);
  });

  it("refuses a plan change while the subscription is set to cancel, until renewal is back on", async () => {
    const context = setup();
    await paid(context, YEARLY.id);
    const renew = (willRenew: boolean) =>
      context.call("POST", "/v1/subscriptions/auto-renew", {
        body: JSON.stringify({ willRenew }),
      });
    const change = () =>
      context.call("POST", "/v1/subscriptions/change", {
        body: JSON.stringify({ productId: MONTHLY.id }),
      });
    await renew(false);
    const refused = await change();
    expect(refused.status).toBe(409);
    expect(refused.json).toMatchObject({
      code: "purchase-error",
      message: expect.stringContaining("turn renewal back on"),
    });
    expect(context.provider.changes).toEqual([]);

    await renew(true);
    expect((await change()).status).toBe(200);
  });

  it("says that the paid period is over when the provider has not renewed or ended the subscription yet", async () => {
    const context = setup();
    const { sessionId } = await paid(context, MONTHLY.id);
    context.provider.updateSubscription(
      context.provider.subscriptionOf(sessionId),
      { currentPeriodEnd: Date.now() - 1 },
    );
    for (const [path, status] of [
      ["/v1/purchase-attempts", 409],
      ["/v1/subscriptions/change", 404],
    ] as const) {
      const refused = await context.call("POST", path, {
        body: JSON.stringify({ productId: YEARLY.id }),
      });
      expect([path, refused.status]).toEqual([path, status]);
      expect(refused.json.message).toMatch(/paid period .* is over/);
      expect(refused.json.message).not.toContain("Active");
    }
  });

  it("reports the environment its provider names", async () => {
    const context = setup();
    await paid(context, MONTHLY.id);
    context.provider.environment = "production";
    expect(await list(context, "/v1/subscriptions")).toMatchObject([
      { environmentWeb: "production" },
    ]);
  });

  it("keeps a change when a provider read that began before it ends after it", async () => {
    const context = setup();
    await paid(context, YEARLY.id);
    let release = (): void => {};
    context.provider.hold = () =>
      new Promise((resolve) => {
        release = resolve;
        context.provider.hold = undefined;
      });
    const early = list(context, "/v1/subscriptions");
    await vi.waitFor(() => expect(context.provider.hold).toBeUndefined());
    const cancelled = await context.call(
      "POST",
      "/v1/subscriptions/auto-renew",
      { body: JSON.stringify({ willRenew: false }) },
    );
    expect(cancelled.json).toMatchObject({ willRenewWeb: false });
    release();
    expect(await early).toMatchObject([{ willRenewWeb: false }]);
    expect(
      context.server.ledger.subscriptions("account-a")[0]?.cancelAtPeriodEnd,
    ).toBe(true);
  });

  it("drops a subscription that expired while the provider was read", async () => {
    const context = setup();
    const { sessionId } = await paid(context, MONTHLY.id);
    const expiry = Date.now() + 20;
    context.provider.updateSubscription(
      context.provider.subscriptionOf(sessionId),
      { currentPeriodEnd: expiry },
    );
    context.provider.hold = () =>
      vi.waitUntil(() => Date.now() > expiry).then(() => {});
    expect(await list(context, "/v1/subscriptions")).toEqual([]);
  });

  it("cancels at the period end and reactivates, still entitled until it expires", async () => {
    const context = setup();
    const { sessionId } = await paid(context, YEARLY.id);
    const renew = (willRenew: boolean) =>
      context.call("POST", "/v1/subscriptions/auto-renew", {
        body: JSON.stringify({ willRenew }),
      });

    const cancelled = (await renew(false)).json;
    expect(cancelled).toMatchObject({ isActive: true, willRenewWeb: false });
    expect((await renew(true)).json).toMatchObject({ willRenewWeb: true });

    // The provider ends it: the next read drops the entitlement.
    context.provider.updateSubscription(
      context.provider.subscriptionOf(sessionId),
      { status: "canceled", currentPeriodEnd: Date.now() - 1 },
    );
    expect(await list(context, "/v1/subscriptions")).toEqual([]);
    expect(
      (await context.call("GET", "/v1/entitlements")).json.productIds,
    ).toEqual([]);
    expect(await list(context, "/v1/purchases")).toEqual([]);
  });

  it("updates a known subscription from its webhook and ignores one it never sold", async () => {
    const context = setup();
    const { sessionId } = await paid(context, MONTHLY.id);
    const subscriptionId = context.provider.subscriptionOf(sessionId);
    context.provider.updateSubscription(subscriptionId, {
      cancelAtPeriodEnd: true,
    });
    context.provider.notice = { eventId: "evt_sub_1", subscriptionId };
    expect(
      (await context.call("POST", "/v1/webhooks/stub", { body: "{}" })).json,
    ).toEqual({ received: true });
    expect(
      context.server.ledger.subscriptions("account-a")[0]?.cancelAtPeriodEnd,
    ).toBe(true);

    // One the provider knows but this server never sold is not adopted.
    const other = await context.provider.createSession({
      attemptId: "pa_other",
      accountId: "account-a",
      product: YEARLY,
      successUrl: BASE,
      cancelUrl: BASE,
    });
    context.provider.setStatus(other.sessionId, "paid");
    await context.provider.retrieveSession(other.sessionId);
    context.provider.notice = {
      eventId: "evt_sub_2",
      subscriptionId: context.provider.subscriptionOf(other.sessionId),
    };
    expect(
      (await context.call("POST", "/v1/webhooks/stub", { body: "{}" })).json,
    ).toEqual({ ignored: true });
    expect(context.server.ledger.subscriptions("account-a")).toHaveLength(1);
  });

  async function reverse(
    context: ReturnType<typeof setup>,
    eventId: string,
    paymentId: string,
  ): ReturnType<Call> {
    context.provider.notice = { eventId, paymentId };
    return context.call("POST", "/v1/webhooks/stub", { body: "{}" });
  }

  it("revokes a refunded non-consumable once, then sells it again", async () => {
    const context = setup();
    const { id, sessionId } = await paid(context, PRODUCT.id);
    context.provider.setPayment("pi_1", { sessionId }, "refunded");
    expect((await reverse(context, "evt_refund_1", "pi_1")).json).toEqual({
      received: true,
    });
    expect(context.server.ledger.ownedProducts("account-a")).toEqual([]);
    expect(await list(context, "/v1/purchases")).toEqual([]);
    expect(
      (await context.call("GET", "/v1/entitlements")).json.productIds,
    ).toEqual([]);

    expect((await reverse(context, "evt_refund_1", "pi_1")).json).toEqual({
      duplicate: true,
    });
    await reverse(context, "evt_refund_2", "pi_1");
    expect(context.hooks).toEqual([`revoked ${id}`]);

    const again = await context.call("POST", "/v1/purchase-attempts", {
      body: BUY,
    });
    expect(again.status).toBe(201);
  });

  it("revokes on an open dispute, restores when it is won, and never restores a refund", async () => {
    const context = setup();
    const { id, sessionId } = await paid(context, PRODUCT.id);
    context.provider.setPayment("pi_1", { sessionId }, "disputed");
    await reverse(context, "evt_dispute_1", "pi_1");
    expect(context.server.ledger.ownedProducts("account-a")).toEqual([]);

    context.provider.setPayment("pi_1", { sessionId }, "none");
    await reverse(context, "evt_dispute_2", "pi_1");
    expect(context.server.ledger.ownedProducts("account-a")).toHaveLength(1);
    expect(await list(context, "/v1/purchases")).toMatchObject([{ id }]);

    context.provider.setPayment("pi_1", { sessionId }, "refunded");
    await reverse(context, "evt_refund_1", "pi_1");
    context.provider.setPayment("pi_1", { sessionId }, "none");
    await reverse(context, "evt_refund_2", "pi_1");
    expect(context.server.ledger.ownedProducts("account-a")).toEqual([]);
    // The app hears of the restore between the two revocations.
    expect(context.hooks).toEqual([
      `revoked ${id}`,
      `restored ${id}`,
      `revoked ${id}`,
    ]);
  });

  it("tells the app once when a disputed purchase is then refunded", async () => {
    const context = setup();
    const { id, sessionId } = await paid(context, PRODUCT.id);
    context.provider.setPayment("pi_1", { sessionId }, "disputed");
    await reverse(context, "evt_dispute_1", "pi_1");
    context.provider.setPayment("pi_1", { sessionId }, "refunded");
    await reverse(context, "evt_refund_1", "pi_1");
    expect(context.hooks).toEqual([`revoked ${id}`]);
    expect(context.server.ledger.purchase(id)?.revocation).toBe("refunded");
  });

  it("tells the app to take back a refunded consumable it already consumed", async () => {
    const context = setup();
    const { id, sessionId } = await paid(context, CONSUMABLE.id);
    await context.call("POST", `/v1/purchases/${id}/finish`);
    context.provider.setPayment("pi_1", { sessionId }, "refunded");
    await reverse(context, "evt_refund_1", "pi_1");
    expect(context.hooks).toEqual([`revoked ${id}`]);
  });

  it("refuses to finish a consumable whose payment was taken back first, and finishes it once a dispute is won", async () => {
    const context = setup();
    const { id, sessionId } = await paid(context, CONSUMABLE.id);
    context.provider.setPayment("pi_1", { sessionId }, "disputed");
    await reverse(context, "evt_dispute_1", "pi_1");

    const refused = await context.call("POST", `/v1/purchases/${id}/finish`);
    expect(refused.status).toBe(404);
    expect(refused.json).toMatchObject({
      code: "item-not-owned",
      message: expect.stringContaining("disputed"),
    });
    expect(context.server.ledger.purchase(id)?.isFinished).toBe(false);

    context.provider.setPayment("pi_1", { sessionId }, "none");
    await reverse(context, "evt_dispute_2", "pi_1");
    const finished = await context.call("POST", `/v1/purchases/${id}/finish`);
    expect(finished.status).toBe(200);
    expect(finished.json).toMatchObject({ isFinishedWeb: true });
  });

  it("refuses to finish a purchase from the moment the app is told to take it back", async () => {
    let finishing: ReturnType<Call> | undefined;
    let appDown = true;
    const context = setup({
      onPurchaseRevoked: async (purchase) => {
        finishing = context.call("POST", `/v1/purchases/${purchase.id}/finish`);
        await finishing;
        if (appDown) throw new Error("app database down");
      },
    });
    const { id, sessionId } = await paid(context, CONSUMABLE.id);
    context.provider.setPayment("pi_1", { sessionId }, "refunded");
    const refused = {
      status: 404,
      json: {
        code: "item-not-owned",
        message: "the purchase is being taken back, so it cannot be finished",
      },
    };

    expect((await reverse(context, "evt_1", "pi_1")).status).toBe(502);
    expect(await finishing).toMatchObject(refused);
    // The hook may have taken the goods back before it failed.
    expect(
      await context.call("POST", `/v1/purchases/${id}/finish`),
    ).toMatchObject(refused);

    appDown = false;
    expect((await reverse(context, "evt_1", "pi_1")).status).toBe(200);
    expect(context.server.ledger.purchase(id)).toMatchObject({
      revocation: "refunded",
      isFinished: false,
    });
  });

  it("revokes only after the app's hook succeeded, so the provider retries a failed one", async () => {
    let appDown = true;
    const taken: string[] = [];
    const context = setup({
      onPurchaseRevoked: async (purchase) => {
        await Promise.resolve();
        if (appDown) throw new Error("app database down");
        taken.push(`${purchase.id} ${purchase.revocation}`);
      },
    });
    const { id, sessionId } = await paid(context, PRODUCT.id);
    context.provider.setPayment("pi_1", { sessionId }, "refunded");

    const failed = await reverse(context, "evt_refund_1", "pi_1");
    expect(failed.status).toBe(502);
    expect(failed.json.code).toBe("service-error");
    expect(context.server.ledger.isEventProcessed("stub", "evt_refund_1")).toBe(
      false,
    );
    expect(context.server.ledger.ownedProducts("account-a")).toHaveLength(1);

    appDown = false;
    expect((await reverse(context, "evt_refund_1", "pi_1")).json).toEqual({
      received: true,
    });
    expect(taken).toEqual([`${id} refunded`]);
    expect(context.server.ledger.ownedProducts("account-a")).toEqual([]);
  });

  it("gives back what a hook took when the revoke was never saved and the dispute is won", async () => {
    const inner = fileLedgerStore(newDataDir());
    let failing = false;
    const context = setup({
      store: {
        load: () => inner.load(),
        save: (state) => {
          // The revoke itself cannot be saved; the note that its hook began was saved before.
          if (
            failing &&
            Object.values(state.purchases).some((p) => p.revocation)
          )
            throw new Error("disk full");
          inner.save(state);
        },
      },
    });
    const { id, sessionId } = await paid(context, CONSUMABLE.id);
    context.provider.setPayment("pi_1", { sessionId }, "disputed");
    failing = true;
    expect((await reverse(context, "evt_1", "pi_1")).status).toBe(502);
    const { ledger } = context.server;
    expect(ledger.isHandoffOpen(id)).toBe(true);
    expect(ledger.isEventProcessed("stub", "evt_1")).toBe(false);

    failing = false;
    context.provider.setPayment("pi_1", { sessionId }, "none");
    expect((await reverse(context, "evt_1", "pi_1")).status).toBe(200);
    expect(context.hooks).toEqual([`revoked ${id}`, `restored ${id}`]);
    expect(ledger.isHandoffOpen(id)).toBe(false);
    expect(ledger.isEventProcessed("stub", "evt_1")).toBe(true);
    expect((await reverse(context, "evt_2", "pi_1")).status).toBe(200);
    expect(context.hooks).toHaveLength(2);
  });

  it("tells the second of two overlapping refunds of one product what the first one left, and holds up no other product", async () => {
    const OTHER = { ...PRODUCT, id: "dev.hyo.martie.other" };
    const entitled: string[] = [];
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const context = setup({
      catalog: [...SAMPLE_CATALOG, OTHER],
      onPurchaseRevoked: async (purchase, { productIds }) => {
        entitled.push(`${purchase.id}: ${productIds.join()}`);
        if (entitled.length === 2) await held;
      },
    });
    const first = await paid(context, PRODUCT.id);
    const pay = (id: string, sessionId: string, reversal: Reversal) =>
      context.provider.setPayment(id, { sessionId }, reversal);
    pay("pi_1", first.sessionId, "disputed");
    await reverse(context, "evt_1", "pi_1");
    const second = await paid(context, PRODUCT.id);
    pay("pi_1", first.sessionId, "none");
    await reverse(context, "evt_2", "pi_1");
    const other = await paid(context, OTHER.id);
    entitled.length = 1;

    pay("pi_1", first.sessionId, "refunded");
    pay("pi_2", second.sessionId, "refunded");
    pay("pi_3", other.sessionId, "refunded");
    const one = reverse(context, "evt_3", "pi_1");
    await vi.waitFor(() => expect(entitled).toHaveLength(2));
    const two = reverse(context, "evt_4", "pi_2");
    await reverse(context, "evt_5", "pi_3");
    expect(entitled.slice(1)).toEqual([
      `${first.id}: ${[PRODUCT.id, OTHER.id].join()}`,
      `${other.id}: ${PRODUCT.id}`,
    ]);
    release();
    await Promise.all([one, two]);
    expect(entitled.at(-1)).toBe(`${second.id}: `);
    expect(context.server.ledger.ownedProducts("account-a")).toEqual([]);
  });

  it("hands each hook the account's entitlements as the change leaves them", async () => {
    const entitled: string[] = [];
    const note =
      (name: string): CheckoutServerOptions["onPurchaseRevoked"] =>
      (purchase, { productIds }) =>
        void entitled.push(`${name} ${purchase.id}: ${productIds.join()}`);
    const context = setup({
      onPurchaseRevoked: note("revoked"),
      onPurchaseRestored: note("restored"),
    });
    const first = await paid(context, PRODUCT.id);
    const pay = { sessionId: first.sessionId };
    context.provider.setPayment("pi_1", pay, "disputed");
    await reverse(context, "evt_1", "pi_1");
    // Bought again while the dispute is open, so the account then has two purchases of it.
    await paid(context, PRODUCT.id);
    context.provider.setPayment("pi_1", pay, "none");
    await reverse(context, "evt_2", "pi_1");
    context.provider.setPayment("pi_1", pay, "refunded");
    await reverse(context, "evt_3", "pi_1");
    expect(entitled).toEqual([
      `revoked ${first.id}: `,
      `restored ${first.id}: ${PRODUCT.id}`,
      `revoked ${first.id}: ${PRODUCT.id}`,
    ]);
  });

  it("handles two notices of one payment in turn, and another payment beside them", async () => {
    const done: string[] = [];
    let release: (() => void) | undefined;
    const context = setup({
      onPurchaseRevoked: async (purchase) => {
        if (purchase.productId === PRODUCT.id)
          await new Promise<void>((resolve) => (release = resolve));
        done.push(`revoked ${purchase.productId}`);
      },
      onPurchaseRestored: (purchase) =>
        void done.push(`restored ${purchase.productId}`),
    });
    const first = await paid(context, PRODUCT.id);
    const other = await paid(context, CONSUMABLE.id);
    context.provider.setPayment(
      "pi_1",
      { sessionId: first.sessionId },
      "disputed",
    );
    const revoking = reverse(context, "evt_1", "pi_1");
    await vi.waitFor(() => expect(release).toBeDefined());
    context.provider.setPayment("pi_1", { sessionId: first.sessionId }, "none");
    const restoring = reverse(context, "evt_2", "pi_1");
    context.provider.setPayment(
      "pi_2",
      { sessionId: other.sessionId },
      "refunded",
    );
    await reverse(context, "evt_3", "pi_2");
    expect(done).toEqual([`revoked ${CONSUMABLE.id}`]);

    release?.();
    await Promise.all([revoking, restoring]);
    expect(done.slice(1)).toEqual([
      `revoked ${PRODUCT.id}`,
      `restored ${PRODUCT.id}`,
    ]);
    expect(context.server.ledger.ownedProducts("account-a")).toHaveLength(1);
  });

  it("grants a payment disputed before it was confirmed once the dispute is won, without another payment notice", async () => {
    const context = setup();
    const { id, sessionId } = await context.buy();
    context.provider.setStatus(sessionId, "paid");
    context.provider.setPayment("pi_1", { sessionId }, "disputed");
    context.provider.sessionReversal = "disputed";
    await reverse(context, "evt_dispute_1", "pi_1");
    expect(
      (await context.call("GET", `/v1/purchase-attempts/${id}`)).json.status,
    ).toBe("processing");
    expect(context.server.ledger.ownedProducts("account-a")).toEqual([]);
    // An answer without the payment says nothing about the dispute.
    context.provider.sessionReversal = null;
    expect(
      (await context.call("GET", `/v1/purchase-attempts/${id}`)).json.status,
    ).toBe("processing");
    expect(context.server.ledger.ownedProducts("account-a")).toEqual([]);

    context.provider.setPayment("pi_1", { sessionId }, "none");
    context.provider.sessionReversal = "none";
    await reverse(context, "evt_dispute_2", "pi_1");
    expect(context.server.ledger.attempt(id)?.status).toBe("succeeded");
    expect(context.server.ledger.ownedProducts("account-a")).toHaveLength(1);
    expect(context.hooks).toEqual([]);
  });

  it("grants a payment whose dispute was won when only the checkout says so, but not from a read older than the dispute", async () => {
    const context = setup();
    const { id, sessionId } = await context.buy();
    const read = () => context.call("GET", `/v1/purchase-attempts/${id}`);
    context.provider.setStatus(sessionId, "paid");
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const reading = vi.fn(() => held);
    context.provider.hold = reading;
    const older = read();
    await vi.waitFor(() => expect(reading).toHaveBeenCalled());
    context.provider.hold = undefined;
    context.provider.setPayment("pi_1", { sessionId }, "disputed");
    await reverse(context, "evt_dispute_1", "pi_1");
    release();
    expect((await older).json.status).toBe("processing");
    expect(context.server.ledger.ownedProducts("account-a")).toEqual([]);

    // The notice of the win never comes.
    expect((await read()).json.status).toBe("succeeded");
    expect(context.server.ledger.ownedProducts("account-a")).toHaveLength(1);
  });

  it("refuses to grant a payment that was refunded before it was confirmed", async () => {
    const context = setup();
    const { id, sessionId } = await context.buy();
    context.provider.setPayment("pi_1", { sessionId }, "refunded");
    expect((await reverse(context, "evt_refund_1", "pi_1")).json).toEqual({
      received: true,
    });

    context.provider.setStatus(sessionId, "paid");
    context.provider.notice = { eventId: "evt_paid", sessionId };
    await context.call("POST", "/v1/webhooks/stub", { body: "{}" });
    expect(context.server.ledger.attempt(id)?.status).toBe("failed");
    expect(
      (await context.call("GET", `/v1/purchase-attempts/${id}`)).json.status,
    ).toBe("failed");
    expect(context.server.ledger.ownedProducts("account-a")).toEqual([]);
    expect(await list(context, "/v1/purchases")).toEqual([]);
    expect(context.hooks).toEqual([]);
  });

  it("refuses to start a subscription whose first payment was refunded before it was confirmed", async () => {
    const context = setup();
    const created = await context.call("POST", "/v1/purchase-attempts", {
      body: JSON.stringify({ productId: MONTHLY.id }),
    });
    const id = String(created.json.id);
    const sessionId = context.server.ledger.attempt(id)!.sessionId;
    context.provider.setPayment(
      "pi_sub",
      { subscriptionId: context.provider.subscriptionOf(sessionId) },
      "refunded",
    );
    await reverse(context, "evt_refund_1", "pi_sub");

    context.provider.setStatus(sessionId, "paid");
    // The attempt fails only once the provider stopped billing.
    context.provider.cancelFails = true;
    expect(
      (await context.call("GET", `/v1/purchase-attempts/${id}`)).json.status,
    ).toBe("pending");
    context.provider.cancelFails = false;
    expect(
      (await context.call("GET", `/v1/purchase-attempts/${id}`)).json.status,
    ).toBe("failed");
    expect(context.provider.cancelled).toEqual([
      context.provider.subscriptionOf(sessionId),
    ]);
    expect(await list(context, "/v1/subscriptions")).toEqual([]);
    expect(
      (await context.call("GET", "/v1/entitlements")).json.productIds,
    ).toEqual([]);
  });

  it("ends the billing of a paid subscription checkout that grants nothing", async () => {
    const logs: string[] = [];
    const context = setup({ log: (line) => logs.push(line) });
    const created = await context.call("POST", "/v1/purchase-attempts", {
      body: JSON.stringify({ productId: MONTHLY.id }),
    });
    const id = String(created.json.id);
    const sessionId = context.server.ledger.attempt(id)!.sessionId;
    context.provider.chargedMinor = MONTHLY.priceMinor - 1;
    context.provider.setStatus(sessionId, "paid");

    // The attempt fails only once the provider stopped billing.
    context.provider.cancelFails = true;
    expect(
      (await context.call("GET", `/v1/purchase-attempts/${id}`)).json.status,
    ).toBe("pending");
    context.provider.cancelFails = false;
    expect(
      (await context.call("GET", `/v1/purchase-attempts/${id}`)).json.status,
    ).toBe("failed");
    expect(context.provider.cancelled).toEqual([
      context.provider.subscriptionOf(sessionId),
    ]);
    expect(logs.some((line) => line.startsWith("REFUND NEEDED"))).toBe(true);
    expect(await list(context, "/v1/subscriptions")).toEqual([]);
  });

  it("grants nothing for a payment whose refund notice never came", async () => {
    const context = setup();
    const { id, sessionId } = await context.buy();
    context.provider.setStatus(sessionId, "paid");
    context.provider.sessionReversal = "refunded";
    expect(
      (await context.call("GET", `/v1/purchase-attempts/${id}`)).json.status,
    ).toBe("failed");
    expect(await list(context, "/v1/purchases")).toEqual([]);
  });

  it("keeps access through a past-due grace period and blocks a second subscription", async () => {
    const context = setup();
    const { id, sessionId } = await paid(context, MONTHLY.id);
    const subscriptionId = context.provider.subscriptionOf(sessionId);
    context.provider.updateSubscription(subscriptionId, { status: "past_due" });

    expect(await list(context, "/v1/subscriptions")).toMatchObject([
      { productId: MONTHLY.id, isActive: true, willRenewWeb: true },
    ]);
    const { json } = await context.call("GET", "/v1/entitlements");
    expect(json).toMatchObject({
      productIds: [MONTHLY.id],
      subscriptions: [{ state: "InGracePeriod", active: true }],
    });
    expect(await list(context, "/v1/purchases")).toMatchObject([{ id }]);
    for (const productId of [MONTHLY.id, YEARLY.id]) {
      const second = await context.call("POST", "/v1/purchase-attempts", {
        body: JSON.stringify({ productId }),
      });
      expect(second.status).toBe(409);
      expect(second.json.code).toBe("already-owned");
    }
    // An upgrade would hand out the higher tier while the renewal is still unpaid.
    const change = await context.call("POST", "/v1/subscriptions/change", {
      body: JSON.stringify({ productId: YEARLY.id }),
    });
    expect(change.status).toBe(409);
    expect(change.json).toMatchObject({
      code: "purchase-error",
      message: expect.stringContaining("InGracePeriod"),
    });
    expect(context.provider.changes).toEqual([]);
    expect(await list(context, "/v1/subscriptions")).toMatchObject([
      { productId: MONTHLY.id, isActive: true },
    ]);
  });

  it.each([
    ["unpaid", "InBillingRetry"],
    ["paused", "Paused"],
  ] as const)(
    "drops access to a %s subscription, names its state when it blocks a new one, and still lets the account stop or manage it",
    async (status, state) => {
      const context = setup();
      const { sessionId } = await paid(context, MONTHLY.id);
      const subscriptionId = context.provider.subscriptionOf(sessionId);
      context.provider.updateSubscription(subscriptionId, { status });

      expect(await list(context, "/v1/subscriptions")).toEqual([]);
      expect(
        (await context.call("GET", "/v1/entitlements")).json,
      ).toMatchObject({ productIds: [], subscriptions: [] });
      for (const productId of [MONTHLY.id, YEARLY.id]) {
        const second = await context.call("POST", "/v1/purchase-attempts", {
          body: JSON.stringify({ productId }),
        });
        expect(second.status).toBe(409);
        expect(second.json).toMatchObject({
          code: "already-owned",
          message: expect.stringContaining(state),
        });
      }
      const change = await context.call("POST", "/v1/subscriptions/change", {
        body: JSON.stringify({ productId: YEARLY.id }),
      });
      expect(change.status).toBe(404);
      expect(change.json.message).toContain(state);
      expect(context.provider.changes).toEqual([]);

      const stopped = await context.call(
        "POST",
        "/v1/subscriptions/auto-renew",
        { body: JSON.stringify({ willRenew: false }) },
      );
      expect(stopped.status).toBe(200);
      expect(stopped.json).toMatchObject({ isActive: false });
      expect(
        (await context.provider.retrieveSubscription(subscriptionId))
          .cancelAtPeriodEnd,
      ).toBe(true);
      expect(
        (
          await context.call("POST", "/v1/subscriptions/manage", {
            body: "{}",
          })
        ).json,
      ).toEqual({ url: "https://billing.example/cus_account-a" });
    },
  );

  it("moves the subscription's purchase to the new plan after an upgrade", async () => {
    const context = setup();
    const { id } = await paid(context, MONTHLY.id);
    await context.call("POST", "/v1/subscriptions/change", {
      body: JSON.stringify({ productId: YEARLY.id }),
    });
    expect(await list(context, "/v1/purchases")).toMatchObject([
      { id, productId: YEARLY.id },
    ]);
  });

  it("never lets another account read, change, stop, manage, or renew a subscription", async () => {
    const context = setup();
    const { id } = await paid(context, MONTHLY.id);
    const asOther = (method: string, path: string, body?: object) =>
      context.call(method, path, {
        headers: ACCOUNT_B,
        body: body && JSON.stringify(body),
      });
    const { provider } = context;
    const changes = [
      vi.spyOn(provider, "changeSubscription"),
      vi.spyOn(provider, "setWillRenew"),
      vi.spyOn(provider, "createManagementUrl"),
      vi.spyOn(provider, "renewNow"),
    ];

    for (const [path, body] of [
      ["/v1/subscriptions/change", { productId: YEARLY.id }],
      ["/v1/subscriptions/auto-renew", { willRenew: false }],
      ["/v1/subscriptions/manage", {}],
      ["/v1/subscriptions/renew-now", undefined],
    ] as const) {
      const result = await asOther("POST", path, body);
      expect([path, result.status]).toEqual([path, 404]);
      expect(result.json.code).toBe("item-not-owned");
    }
    expect(
      (await asOther("GET", `/v1/purchase-attempts/${id}`)).json.code,
    ).toBe("developer-error");
    expect((await asOther("GET", "/v1/subscriptions")).body).toBe("[]");
    expect((await asOther("GET", "/v1/purchases")).body).toBe("[]");
    expect((await asOther("GET", "/v1/entitlements")).json.productIds).toEqual(
      [],
    );
    for (const change of changes) expect(change).not.toHaveBeenCalled();
    expect(await list(context, "/v1/subscriptions")).toMatchObject([
      { productId: MONTHLY.id, willRenewWeb: true },
    ]);
  });

  it("tells a refused change from one it could not read back", async () => {
    const context = setup();
    await paid(context, MONTHLY.id);
    const { provider } = context;
    const turnOff = () =>
      context.call("POST", "/v1/subscriptions/auto-renew", {
        body: JSON.stringify({ willRenew: false }),
      });
    const setWillRenew = provider.setWillRenew.bind(provider);
    const spy = vi.spyOn(provider, "setWillRenew");

    spy.mockRejectedValueOnce(new Error("refused"));
    expect(await turnOff()).toMatchObject({
      status: 502,
      json: { message: "the provider did not update renewal" },
    });

    spy.mockImplementationOnce(async (id, willRenew) => {
      await setWillRenew(id, willRenew);
      provider.readFails = true;
    });
    const unread = await turnOff();
    expect(unread.status).toBe(502);
    expect(unread.json.message).toMatch(/made the change/);
    provider.readFails = false;
    expect(await list(context, "/v1/subscriptions")).toMatchObject([
      { willRenewWeb: false },
    ]);
  });

  it("does not rewrite the ledger when a read finds nothing changed", async () => {
    const inner = fileLedgerStore(newDataDir());
    let saves = 0;
    const context = setup({
      store: {
        load: () => inner.load(),
        save: (state) => {
          saves += 1;
          inner.save(state);
        },
      },
    });
    await paid(context, MONTHLY.id);
    const [before] = context.server.ledger.subscriptions("account-a");
    const { updatedAt } = before!;
    const saved = saves;

    for (const path of [
      "/v1/subscriptions",
      "/v1/entitlements",
      "/v1/purchases",
    ]) {
      expect((await context.call("GET", path)).status).toBe(200);
    }
    expect(saves).toBe(saved);
    expect(context.server.ledger.subscriptions("account-a")[0]?.updatedAt).toBe(
      updatedAt,
    );
  });

  it("ends a subscription whose latest payment was refunded, and lets the account subscribe again", async () => {
    const context = setup();
    const { sessionId } = await paid(context, MONTHLY.id);
    const subscriptionId = context.provider.subscriptionOf(sessionId);
    context.provider.setPayment("pi_sub", { subscriptionId }, "refunded");

    context.provider.cancelFails = true;
    expect((await reverse(context, "evt_refund_1", "pi_sub")).status).toBe(502);
    expect(await list(context, "/v1/subscriptions")).toHaveLength(1);

    context.provider.cancelFails = false;
    expect((await reverse(context, "evt_refund_1", "pi_sub")).json).toEqual({
      received: true,
    });
    expect(context.provider.cancelled).toEqual([subscriptionId]);
    expect(await list(context, "/v1/subscriptions")).toEqual([]);
    expect(await list(context, "/v1/purchases")).toEqual([]);
    const [record] = context.server.ledger.subscriptions("account-a");
    expect(record && snapshotOf(record)).toMatchObject({
      state: "Refunded",
      active: false,
    });

    const again = await context.call("POST", "/v1/purchase-attempts", {
      body: JSON.stringify({ productId: MONTHLY.id }),
    });
    expect(again.status).toBe(201);
  });

  it("refuses to finish a subscription purchase from the moment its refund is handled", async () => {
    const context = setup();
    const { id, sessionId } = await paid(context, MONTHLY.id);
    const subscriptionId = context.provider.subscriptionOf(sessionId);
    const finish = () => context.call("POST", `/v1/purchases/${id}/finish`);
    const refused = { status: 404, json: { code: "item-not-owned" } };
    context.provider.setPayment("pi_sub", { subscriptionId }, "refunded");

    context.provider.cancelFails = true;
    expect((await reverse(context, "evt_1", "pi_sub")).status).toBe(502);
    expect(await finish()).toMatchObject(refused);

    context.provider.cancelFails = false;
    expect((await reverse(context, "evt_1", "pi_sub")).status).toBe(200);
    expect(await finish()).toMatchObject(refused);
    expect(context.server.ledger.purchase(id)).toMatchObject({
      revocation: "refunded",
      isFinished: false,
    });
    expect(context.server.ledger.isHandoffOpen(id)).toBe(false);
    expect(context.hooks).toEqual([]);
  });

  it("finishes a subscription purchase whose dispute was won before the subscription could be ended", async () => {
    const context = setup();
    const { id, sessionId } = await paid(context, MONTHLY.id);
    const subscriptionId = context.provider.subscriptionOf(sessionId);
    context.provider.setPayment("pi_sub", { subscriptionId }, "disputed");
    context.provider.cancelFails = true;
    expect((await reverse(context, "evt_1", "pi_sub")).status).toBe(502);

    context.provider.setPayment("pi_sub", { subscriptionId }, "none");
    expect((await reverse(context, "evt_2", "pi_sub")).status).toBe(200);
    expect(
      await context.call("POST", `/v1/purchases/${id}/finish`),
    ).toMatchObject({ status: 200, json: { isFinishedWeb: true } });
    expect(await list(context, "/v1/subscriptions")).toHaveLength(1);
  });

  it("leaves the account's subscription alone when the refunded payment belongs to one this server never sold", async () => {
    const context = setup();
    await paid(context, MONTHLY.id);
    context.provider.setPayment(
      "pi_old",
      { subscriptionId: "sub_unknown" },
      "refunded",
    );
    expect((await reverse(context, "evt_refund_1", "pi_old")).json).toEqual({
      received: true,
    });
    expect(context.provider.cancelled).toEqual([]);
    expect(await list(context, "/v1/subscriptions")).toHaveLength(1);
  });

  it("does not record a refund notice whose payment could not be read, so it is retried", async () => {
    const context = setup();
    const { sessionId } = await paid(context, PRODUCT.id);
    context.provider.setPayment("pi_1", { sessionId }, "refunded");

    context.provider.readFails = true;
    expect((await reverse(context, "evt_refund_1", "pi_1")).status).toBe(502);
    expect(context.server.ledger.isEventProcessed("stub", "evt_refund_1")).toBe(
      false,
    );
    expect(context.server.ledger.ownedProducts("account-a")).toHaveLength(1);

    context.provider.readFails = false;
    expect((await reverse(context, "evt_refund_1", "pi_1")).json).toEqual({
      received: true,
    });
    expect(context.server.ledger.ownedProducts("account-a")).toEqual([]);
  });

  it("renews now in the sandbox: next period, then the scheduled plan, then a cancelled subscription ends", async () => {
    const context = setup();
    const renew = () => context.call("POST", "/v1/subscriptions/renew-now");
    expect((await renew()).json.code).toBe("item-not-owned");
    await paid(context, YEARLY.id);
    const [before] = await list(context, "/v1/subscriptions");

    const renewed = (await renew()).json.subscription as Record<
      string,
      unknown
    >;
    expect(renewed).toMatchObject({ productId: YEARLY.id, isActive: true });
    expect(Number(renewed.expirationDateWeb)).toBeGreaterThan(
      Number(before.expirationDateWeb),
    );

    await context.call("POST", "/v1/subscriptions/change", {
      body: JSON.stringify({ productId: MONTHLY.id }),
    });
    expect((await renew()).json.subscription).toMatchObject({
      productId: MONTHLY.id,
    });
    expect(
      (await context.call("GET", "/v1/entitlements")).json.productIds,
    ).toEqual([MONTHLY.id]);

    await context.call("POST", "/v1/subscriptions/auto-renew", {
      body: JSON.stringify({ willRenew: false }),
    });
    expect((await renew()).json).toEqual({ subscription: null });
    expect(
      (await context.call("GET", "/v1/entitlements")).json.productIds,
    ).toEqual([]);
  });

  it("offers sandbox renewal only when the provider has it", async () => {
    const context = setup();
    expect(
      (await context.call("GET", "/v1/products")).json.sandboxRenewal,
    ).toBe(true);
    context.provider.renewNow = undefined;
    expect(
      (await context.call("GET", "/v1/products")).json.sandboxRenewal,
    ).toBe(false);
    await paid(context, MONTHLY.id);
    expect(
      (await context.call("POST", "/v1/subscriptions/renew-now")).status,
    ).toBe(404);
  });

  it("opens the provider's management page only for a subscriber and a safe return URL", async () => {
    const context = setup();
    const manage = (returnUrl?: string) =>
      context.call("POST", "/v1/subscriptions/manage", {
        body: JSON.stringify({ returnUrl }),
      });
    expect((await manage()).json.code).toBe("item-not-owned");
    await paid(context, MONTHLY.id);
    expect((await manage()).json).toEqual({
      url: "https://billing.example/cus_account-a",
    });
    expect((await manage("https://evil.example/")).status).toBe(400);
  });
});
