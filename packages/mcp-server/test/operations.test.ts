import { afterEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { createIapKitMcpServer } from "../src/mcp";

const SECRET = "openiap-kit_sk_operations";

type KitCall = { method: string; path: string; body?: string; auth?: string };

async function connect(
  respond: (call: KitCall) => unknown = () => ({ ok: true }),
): Promise<{ client: Client; calls: KitCall[]; close: () => Promise<void> }> {
  const calls: KitCall[] = [];
  vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const headers = init.headers as Record<string, string>;
    const call = {
      method: init.method ?? "GET",
      path: `${url.pathname}${url.search}`,
      ...(typeof init.body === "string" ? { body: init.body } : {}),
      auth: headers.authorization,
    };
    calls.push(call);
    return new Response(JSON.stringify(respond(call)), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  const server = createIapKitMcpServer({ kitBaseUrl: "https://kit.test" });
  const client = new Client({ name: "test", version: "1" });
  const [serverTransport, clientTransport] =
    InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return {
    client,
    calls,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

function payload(result: Awaited<ReturnType<Client["callTool"]>>): unknown {
  const [content] = result.content as Array<{ type: string; text: string }>;
  return JSON.parse(content.text);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("operations tools", () => {
  it("registers reads as read-only and writes as writes", async () => {
    const { client, close } = await connect();
    try {
      const { tools } = await client.listTools();
      const hint = (name: string) =>
        tools.find((tool) => tool.name === name)?.annotations?.readOnlyHint;
      expect(hint("iapkit_list_deliveries")).toBe(true);
      expect(hint("iapkit_list_inbound_notifications")).toBe(true);
      expect(hint("iapkit_user_timeline")).toBe(true);
      expect(hint("iapkit_list_purchase_issues")).toBe(true);
      expect(hint("iapkit_resend_delivery")).toBe(false);
      expect(hint("iapkit_resync_from_store")).toBe(false);
    } finally {
      await close();
    }
  });

  it("calls the secret-key operations routes", async () => {
    const { client, calls, close } = await connect();
    const call = (name: string, args: Record<string, unknown>) =>
      client.callTool({ name, arguments: { apiKey: SECRET, ...args } });
    try {
      await call("iapkit_list_deliveries", {
        status: "failed",
        eventType: "entitlement.revoked",
        limit: 10,
      });
      await call("iapkit_resend_delivery", {
        deliveryId: "outboundDeliveries/1",
      });
      await call("iapkit_list_inbound_notifications", { cursor: "c 1" });
      await call("iapkit_resync_from_store", {
        subscriptionId: "subscriptions_1",
      });
      await call("iapkit_user_timeline", { userId: "user a" });
      await call("iapkit_list_purchase_issues", {
        cause: "OWNERSHIP_CONFLICT",
        appUserId: "user a",
        from: "2026-10-01T00:00:00Z",
        to: "2026-10-02T00:00:00.000+09:00",
        limit: 5,
      });
      expect(calls).toEqual([
        {
          method: "GET",
          path: "/v1/webhooks/deliveries?status=failed&eventType=entitlement.revoked&limit=10",
          auth: `Bearer ${SECRET}`,
        },
        {
          method: "POST",
          path: "/v1/webhooks/deliveries/outboundDeliveries%2F1/resend",
          auth: `Bearer ${SECRET}`,
        },
        {
          method: "GET",
          path: "/v1/webhooks/notifications?cursor=c+1",
          auth: `Bearer ${SECRET}`,
        },
        {
          method: "POST",
          path: "/v1/subscriptions/resync",
          body: JSON.stringify({ subscriptionId: "subscriptions_1" }),
          auth: `Bearer ${SECRET}`,
        },
        {
          method: "GET",
          path: "/v1/subscriptions/timeline?userId=user%20a",
          auth: `Bearer ${SECRET}`,
        },
        {
          method: "GET",
          path: "/v1/purchase/issues?cause=OWNERSHIP_CONFLICT&appUserId=user+a&from=1790812800000&to=1790866800000&limit=5",
          auth: `Bearer ${SECRET}`,
        },
      ]);
    } finally {
      await close();
    }
  });

  it("calls the entitlement and grant routes", async () => {
    const { client, calls, close } = await connect();
    const call = (name: string, args: Record<string, unknown>) =>
      client.callTool({ name, arguments: { apiKey: SECRET, ...args } });
    try {
      await call("iapkit_list_entitlements", {});
      await call("iapkit_set_entitlement", {
        identifier: "pro",
        productIds: ["pro.monthly", "pro.yearly"],
      });
      await call("iapkit_remove_entitlement", { identifier: "pro" });
      await call("iapkit_list_grants", { userId: "user a" });
      await call("iapkit_grant_entitlement", {
        userId: "user a",
        entitlement: "pro",
        expiresAt: "2027-01-01T00:00:00Z",
        reason: "support credit",
      });
      await call("iapkit_revoke_grant", { grantId: "promotionalGrants/1" });
      const auth = `Bearer ${SECRET}`;
      expect(calls).toEqual([
        { method: "GET", path: "/v2/entitlements", auth },
        {
          method: "PUT",
          path: "/v2/entitlements/pro",
          body: JSON.stringify({ productIds: ["pro.monthly", "pro.yearly"] }),
          auth,
        },
        { method: "DELETE", path: "/v2/entitlements/pro", auth },
        {
          method: "GET",
          path: "/v2/entitlements/grants?userId=user+a",
          auth,
        },
        {
          method: "POST",
          path: "/v2/entitlements/grants",
          body: JSON.stringify({
            userId: "user a",
            entitlement: "pro",
            expiresAt: Date.parse("2027-01-01T00:00:00Z"),
            reason: "support credit",
          }),
          auth,
        },
        {
          method: "DELETE",
          path: "/v2/entitlements/grants/promotionalGrants%2F1",
          auth,
        },
      ]);
    } finally {
      await close();
    }
  });

  it("calls the offering routes", async () => {
    const { client, calls, close } = await connect();
    const call = (name: string, args: Record<string, unknown>) =>
      client.callTool({ name, arguments: { apiKey: SECRET, ...args } });
    try {
      await call("iapkit_list_offerings", {});
      await call("iapkit_set_offering", {
        identifier: "default",
        packages: [{ identifier: "monthly", ios: "pro.monthly" }],
        current: true,
      });
      await call("iapkit_remove_offering", { identifier: "default" });
      const auth = `Bearer ${SECRET}`;
      expect(calls).toEqual([
        { method: "GET", path: "/v1/offerings", auth },
        {
          method: "PUT",
          path: "/v2/offerings/default",
          body: JSON.stringify({
            packages: [{ identifier: "monthly", ios: "pro.monthly" }],
            current: true,
          }),
          auth,
        },
        { method: "DELETE", path: "/v2/offerings/default", auth },
      ]);
    } finally {
      await close();
    }
  });

  it("rejects a blank entitlement identifier before calling kit", async () => {
    const { client, calls, close } = await connect();
    try {
      const result = await client.callTool({
        name: "iapkit_set_entitlement",
        arguments: { apiKey: SECRET, identifier: " ", productIds: ["p"] },
      });
      expect(result.isError).toBe(true);
      expect(calls).toEqual([]);
    } finally {
      await close();
    }
  });

  it("rejects an unknown purchase issue cause or a bare date", async () => {
    const { client, calls, close } = await connect();
    try {
      for (const args of [{ cause: "LOST" }, { from: "2026-10-01" }]) {
        const result = await client.callTool({
          name: "iapkit_list_purchase_issues",
          arguments: { apiKey: SECRET, ...args },
        });
        expect(result.isError).toBe(true);
      }
      expect(calls).toEqual([]);
    } finally {
      await close();
    }
  });

  it("needs exactly one re-sync target and a secret key", async () => {
    const { client, calls, close } = await connect();
    try {
      const both = await client.callTool({
        name: "iapkit_resync_from_store",
        arguments: { apiKey: SECRET, purchaseId: "p", subscriptionId: "s" },
      });
      expect(both.isError).toBe(true);
      const publishable = await client.callTool({
        name: "iapkit_resend_delivery",
        arguments: {
          apiKey: "openiap-kit_pk_mobile",
          deliveryId: "outboundDeliveries_1",
        },
      });
      expect(publishable.isError).toBe(true);
      expect(calls).toEqual([]);
    } finally {
      await close();
    }
  });

  it("never sends the environment key to a caller-chosen kit", async () => {
    const hosts: string[] = [];
    vi.stubGlobal("fetch", async (input: string) => {
      hosts.push(new URL(input).host);
      return new Response("{}", {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubEnv("IAPKIT_API_KEY", SECRET);
    vi.stubEnv("IAPKIT_BASE_URL", "https://kit.test");
    const server = createIapKitMcpServer({ allowEnvApiKey: true });
    const client = new Client({ name: "test", version: "1" });
    const [serverTransport, clientTransport] =
      InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const list = (args: Record<string, unknown>) =>
      client.callTool({
        name: "iapkit_list_inbound_notifications",
        arguments: args,
      });
    try {
      expect((await list({ baseUrl: "https://attacker.test" })).isError).toBe(
        true,
      );
      expect(hosts).toEqual([]);
      await list({ baseUrl: "https://kit.test" });
      await list({ apiKey: SECRET, baseUrl: "https://other.test" });
      expect(hosts).toEqual(["kit.test", "other.test"]);
    } finally {
      vi.unstubAllEnvs();
      await client.close();
      await server.close();
    }
  });

  it("tells the view to hide actions on a result read with an explicit key", async () => {
    const { client, close } = await connect(() => ({
      products: [],
      hasMore: false,
    }));
    try {
      const explicit = await client.callTool({
        name: "iapkit_list_products",
        arguments: { apiKey: SECRET },
      });
      expect(explicit._meta).toEqual({ "iapkit/viewActions": false });
    } finally {
      await close();
    }
    vi.stubEnv("IAPKIT_API_KEY", SECRET);
    const server = createIapKitMcpServer({
      kitBaseUrl: "https://kit.test",
      allowEnvApiKey: true,
    });
    const own = new Client({ name: "test", version: "1" });
    const [serverTransport, clientTransport] =
      InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await own.connect(clientTransport);
    try {
      const session = await own.callTool({
        name: "iapkit_list_products",
        arguments: {},
      });
      expect(session._meta).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
      await own.close();
      await server.close();
    }
  });

  it("returns kit's response unchanged", async () => {
    const { client, close } = await connect(() => ({
      notifications: [{ _id: "webhookEvents_1", status: "applied" }],
      hasMore: false,
      nextCursor: null,
    }));
    try {
      const result = await client.callTool({
        name: "iapkit_list_inbound_notifications",
        arguments: { apiKey: SECRET },
      });
      expect(payload(result)).toEqual({
        notifications: [{ _id: "webhookEvents_1", status: "applied" }],
        hasMore: false,
        nextCursor: null,
      });
    } finally {
      await close();
    }
  });
});
