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
    offerings: {
      query: { listOfferings: "listOfferings" },
      mutation: {
        setOffering: "setOffering",
        removeOffering: "removeOffering",
      },
    },
  },
}));

vi.mock("../../convex", () => ({
  client: { mutation: mocks.mutation, query: mocks.query },
  handleConvexError: mocks.handleConvexError,
}));

const { offeringRoutesV2 } = await import("./offerings");
const { offeringsRoutes } = await import("../v1/offerings");

const app = () =>
  new Hono()
    .route("/v2/offerings", offeringRoutesV2)
    .route("/v1/offerings", offeringsRoutes);
const request = (method: string, path: string, key: string, body?: unknown) =>
  app().request(path, {
    method,
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const SECRET = "openiap-kit_sk_backend";
const PUBLISHABLE = "openiap-kit_pk_app";

describe("offering routes", () => {
  beforeEach(() => {
    mocks.handleConvexError.mockReset();
    mocks.handleConvexError.mockReturnValue(null);
    mocks.mutation.mockReset();
    mocks.query.mockReset();
  });

  it("lets an app read offerings with its publishable key", async () => {
    mocks.query.mockResolvedValue({ current: null, offerings: [] });
    const response = await request("GET", "/v1/offerings", PUBLISHABLE);
    expect(response.status).toBe(200);
    expect(mocks.query).toHaveBeenCalledWith("listOfferings", {
      apiKey: PUBLISHABLE,
    });
  });

  it("keeps writes on the secret key", async () => {
    const response = await request(
      "PUT",
      "/v2/offerings/default",
      PUBLISHABLE,
      {
        packages: [{ identifier: "monthly", ios: "pro.monthly" }],
      },
    );
    expect(response.status).toBe(403);
    expect(mocks.mutation).not.toHaveBeenCalled();
  });

  it("validates the body and forwards a saved offering", async () => {
    expect(
      (
        await request("PUT", "/v2/offerings/default", SECRET, {
          packages: [{ identifier: 1 }],
        })
      ).status,
    ).toBe(400);
    mocks.mutation.mockResolvedValue({});
    await request("PUT", "/v2/offerings/default", SECRET, {
      packages: [{ identifier: "monthly", ios: "pro.monthly" }],
      current: true,
    });
    expect(mocks.mutation).toHaveBeenCalledWith("setOffering", {
      apiKey: SECRET,
      identifier: "default",
      packages: [{ identifier: "monthly", ios: "pro.monthly" }],
      current: true,
    });
    mocks.mutation.mockResolvedValue({ removed: false });
    expect(
      (await request("DELETE", "/v2/offerings/default", SECRET)).status,
    ).toBe(404);
  });

  it("answers each field error, success and failure path", async () => {
    for (const body of [
      { packages: ["monthly"] },
      { packages: [{ identifier: "m", ios: "p", price: 1 }] },
      { packages: [{ identifier: "m" }], description: 1 },
      { packages: [{ identifier: "m" }], current: "yes" },
    ]) {
      expect(
        (await request("PUT", "/v2/offerings/default", SECRET, body)).status,
      ).toBe(400);
    }
    mocks.mutation.mockResolvedValueOnce({ removed: true });
    expect(
      (await request("DELETE", "/v2/offerings/default", SECRET)).status,
    ).toBe(200);
    mocks.query.mockRejectedValue(new Error("boom"));
    mocks.mutation.mockRejectedValue(new Error("boom"));
    expect((await request("GET", "/v1/offerings", PUBLISHABLE)).status).toBe(
      500,
    );
    expect(
      (
        await request("PUT", "/v2/offerings/default", SECRET, {
          packages: [{ identifier: "m", ios: "p" }],
        })
      ).status,
    ).toBe(500);
    expect(
      (await request("DELETE", "/v2/offerings/default", SECRET)).status,
    ).toBe(500);
  });
});
