import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";

const mocks = vi.hoisted(() => ({
  handleConvexError: vi.fn(),
  mutation: vi.fn(),
  query: vi.fn(),
}));

vi.mock("@/convex", () => ({
  api: {
    subscriptions: { query: {}, mutation: {} },
    entitlements: {
      query: {
        listEntitlementGroups: "listEntitlementGroups",
        listPromotionalGrants: "listPromotionalGrants",
      },
      mutation: {
        setEntitlementGroup: "setEntitlementGroup",
        removeEntitlementGroup: "removeEntitlementGroup",
        grantEntitlement: "grantEntitlement",
        revokePromotionalGrant: "revokePromotionalGrant",
      },
    },
  },
}));

vi.mock("../../convex", () => ({
  client: { mutation: mocks.mutation, query: mocks.query },
  handleConvexError: mocks.handleConvexError,
}));

const { entitlementRoutesV2 } = await import("./entitlements");

const SECRET = { authorization: "Bearer openiap-kit_sk_backend" };
const app = () => new Hono().route("/entitlements", entitlementRoutesV2);
const send = (method: string, path: string, body?: unknown, headers = SECRET) =>
  app().request(path, {
    method,
    headers: { ...headers, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

describe("v2 entitlement routes", () => {
  beforeEach(() => {
    mocks.handleConvexError.mockReset();
    mocks.handleConvexError.mockReturnValue(null);
    mocks.mutation.mockReset();
    mocks.query.mockReset();
  });

  it("rejects publishable keys before any Convex call", async () => {
    for (const [method, path] of [
      ["GET", "/entitlements"],
      ["POST", "/entitlements/grants"],
      ["DELETE", "/entitlements/pro"],
    ]) {
      const response = await send(
        method,
        path,
        method === "GET" ? undefined : {},
        {
          authorization: "Bearer openiap-kit_pk_mobile",
        },
      );
      expect(response.status).toBe(403);
    }
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("passes a saved entitlement and a grant to Convex with the caller's key", async () => {
    mocks.mutation.mockResolvedValue({ ok: true });
    expect(
      (await send("PUT", "/entitlements/pro", { productIds: ["pro.monthly"] }))
        .status,
    ).toBe(200);
    expect(
      (
        await send("POST", "/entitlements/grants", {
          userId: "u1",
          entitlement: "pro",
          expiresAt: 2_000_000_000_000,
          reason: "support",
          requestId: "ticket-42",
        })
      ).status,
    ).toBe(201);
    expect(mocks.mutation.mock.calls).toEqual([
      [
        "setEntitlementGroup",
        {
          apiKey: "openiap-kit_sk_backend",
          identifier: "pro",
          productIds: ["pro.monthly"],
        },
      ],
      [
        "grantEntitlement",
        {
          apiKey: "openiap-kit_sk_backend",
          userId: "u1",
          entitlement: "pro",
          expiresAt: 2_000_000_000_000,
          reason: "support",
          requestId: "ticket-42",
        },
      ],
    ]);
  });

  it("accepts the documented maximum in multi-byte product ids", async () => {
    mocks.mutation.mockResolvedValue({});
    const productIds = Array.from(
      { length: 100 },
      (_, i) => "界".repeat(253) + String(i).padStart(3, "0"),
    );
    const response = await send("PUT", "/entitlements/pro", {
      productIds,
      description: "界".repeat(500),
    });
    expect(response.status).toBe(200);
    expect(mocks.mutation).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed bodies before Convex", async () => {
    for (const [method, path, body] of [
      ["PUT", "/entitlements/pro", { productIds: "pro.monthly" }],
      ["POST", "/entitlements/grants", { userId: "u1", entitlement: "pro" }],
      ["POST", "/entitlements/grants", ["not", "an", "object"]],
    ] as const) {
      expect((await send(method, path, body)).status).toBe(400);
    }
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown grant or entitlement", async () => {
    mocks.mutation.mockResolvedValueOnce(null);
    expect((await send("DELETE", "/entitlements/grants/missing")).status).toBe(
      404,
    );
    mocks.mutation.mockResolvedValueOnce({ removed: false });
    expect((await send("DELETE", "/entitlements/pro")).status).toBe(404);
    mocks.mutation.mockRejectedValueOnce(new Error("NOT_FOUND"));
    mocks.handleConvexError.mockReturnValueOnce({
      code: "NOT_FOUND",
      message: "No entitlement named vip. Define it first.",
    });
    const missing = await send("POST", "/entitlements/grants", {
      userId: "u1",
      entitlement: "vip",
      expiresAt: 2_000_000_000_000,
    });
    expect(missing.status).toBe(404);
  });

  it("requires userId to list grants", async () => {
    expect((await send("GET", "/entitlements/grants")).status).toBe(400);
    mocks.query.mockResolvedValue({ userId: "u1", grants: [] });
    const response = await send("GET", "/entitlements/grants?userId=u1");
    expect(await response.json()).toEqual({ userId: "u1", grants: [] });
    expect(mocks.query).toHaveBeenCalledWith("listPromotionalGrants", {
      apiKey: "openiap-kit_sk_backend",
      userId: "u1",
    });
  });

  it("answers each route's success, parse and failure paths", async () => {
    const raw = (method: string, path: string, body: string) =>
      app().request(path, {
        method,
        headers: { ...SECRET, "content-type": "application/json" },
        body,
      });
    expect((await raw("PUT", "/entitlements/pro", "{nope")).status).toBe(400);
    expect(
      (await raw("PUT", "/entitlements/pro", "x".repeat(200 * 1024))).status,
    ).toBe(413);
    expect(
      (await send("GET", `/entitlements/grants?userId=u1&cursor=`)).status,
    ).toBe(400);

    mocks.query.mockResolvedValueOnce({ entitlements: [] });
    expect((await send("GET", "/entitlements")).status).toBe(200);
    mocks.mutation.mockResolvedValueOnce({ id: "g1", active: false });
    expect((await send("DELETE", "/entitlements/grants/g1")).status).toBe(200);
    mocks.mutation.mockResolvedValueOnce({ removed: true });
    expect(await (await send("DELETE", "/entitlements/pro")).json()).toEqual({
      removed: true,
    });

    // An unexpected failure is a 500 with the route's own code.
    mocks.query.mockRejectedValue(new Error("boom"));
    mocks.mutation.mockRejectedValue(new Error("boom"));
    const failures = await Promise.all([
      send("GET", "/entitlements"),
      send("GET", "/entitlements/grants?userId=u1"),
      send("PUT", "/entitlements/pro", { productIds: ["p"] }),
      send("DELETE", "/entitlements/pro"),
      send("DELETE", "/entitlements/grants/g1"),
      send("POST", "/entitlements/grants", {
        userId: "u1",
        entitlement: "pro",
        expiresAt: 2_000_000_000_000,
      }),
    ]);
    expect(failures.map((response) => response.status)).toEqual([
      500, 500, 500, 500, 500, 500,
    ]);
  });
});
