// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "./_generated/api";
import schema from "./schema";
import { hashApiKeyForStorage } from "./apiKeys/helpers";
import { USE_RECORD_INTERVAL_MS } from "./utils/helpers";

const modules = import.meta.glob("./**/*.ts");
const NOW = Date.UTC(2026, 10, 30, 12);

async function fixture() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", { email: "dev@example.test" });
    const organizationId = await ctx.db.insert("organizations", {
      name: "Acme",
      slug: "acme",
      createdAt: NOW,
      updatedAt: NOW,
    });
    const projectId = await ctx.db.insert("projects", {
      organizationId,
      name: "App",
      slug: "app",
      apiKey: "legacy",
      createdAt: NOW,
      updatedAt: NOW,
    });
    await ctx.db.insert("organizationMembers", {
      organizationId,
      userId,
      role: "owner",
      joinedAt: NOW,
      updatedAt: NOW,
    });
    return { userId, organizationId, projectId };
  });
  const owner = t.withIdentity({
    subject: `${ids.userId}|browser`,
    issuer: "https://test.convex.site",
  });
  const addKey = (key: string, fields: { isActive?: boolean } = {}) =>
    t.run((ctx) =>
      ctx.db.insert("apiKeys", {
        projectId: ids.projectId,
        organizationId: ids.organizationId,
        key,
        name: key,
        isActive: fields.isActive ?? true,
        createdBy: ids.userId,
        createdAt: NOW,
        updatedAt: NOW,
      }),
    );
  return { t, owner, ...ids, addKey };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe("apiKeys.markUsed", () => {
  it("stamps an active key at most once per interval", async () => {
    const f = await fixture();
    const keyId = await f.addKey("pk_live");
    const lastUsedAt = async () =>
      (await f.t.run((ctx) => ctx.db.get(keyId)))?.lastUsedAt;
    const markUsed = () =>
      f.t.mutation(api.apiKeys.mutation.markUsed, { apiKey: "pk_live" });

    // Hashing the key lets the fake clock tick, so read the stamp back.
    await markUsed();
    const first = (await lastUsedAt())!;
    expect(first).toBeGreaterThanOrEqual(NOW);

    vi.setSystemTime(first + USE_RECORD_INTERVAL_MS / 2);
    await markUsed();
    expect(await lastUsedAt()).toBe(first);

    vi.setSystemTime(first + USE_RECORD_INTERVAL_MS);
    await markUsed();
    expect(await lastUsedAt()).toBeGreaterThanOrEqual(
      first + USE_RECORD_INTERVAL_MS,
    );
  });

  it("finds a secret key by its stored hash", async () => {
    const f = await fixture();
    const keyId = await f.t.run(async (ctx) =>
      ctx.db.insert("apiKeys", {
        projectId: f.projectId,
        organizationId: f.organizationId,
        keyHash: await hashApiKeyForStorage("sk_live"),
        keyType: "secret",
        name: "Secret",
        isActive: true,
        createdBy: f.userId,
        createdAt: NOW,
        updatedAt: NOW,
      }),
    );

    await f.t.mutation(api.apiKeys.mutation.markUsed, { apiKey: "sk_live" });

    expect(
      (await f.t.run((ctx) => ctx.db.get(keyId)))?.lastUsedAt,
    ).toBeGreaterThanOrEqual(NOW);
  });

  it("leaves inactive and unknown keys alone", async () => {
    const f = await fixture();
    const keyId = await f.addKey("pk_revoked", { isActive: false });

    await f.t.mutation(api.apiKeys.mutation.markUsed, { apiKey: "pk_revoked" });
    await f.t.mutation(api.apiKeys.mutation.markUsed, { apiKey: "pk_nobody" });
    await f.t.mutation(api.apiKeys.mutation.markUsed, {
      apiKey: "k".repeat(129),
    });

    expect(
      (await f.t.run((ctx) => ctx.db.get(keyId)))?.lastUsedAt,
    ).toBeUndefined();
  });
});

describe("apiKeys.update", () => {
  it("never reactivates a revoked key", async () => {
    const f = await fixture();
    const keyId = await f.addKey("pk_leaked", { isActive: false });

    await expect(
      f.owner.mutation(api.apiKeys.mutation.update, { keyId, isActive: true }),
    ).rejects.toThrow("cannot be reactivated");

    expect((await f.t.run((ctx) => ctx.db.get(keyId)))?.isActive).toBe(false);
  });

  it("still renames and deactivates", async () => {
    const f = await fixture();
    const keyId = await f.addKey("pk_live");

    await f.owner.mutation(api.apiKeys.mutation.update, {
      keyId,
      name: "Renamed",
      isActive: true,
    });
    await f.owner.mutation(api.apiKeys.mutation.update, {
      keyId,
      isActive: false,
    });

    expect(await f.t.run((ctx) => ctx.db.get(keyId))).toMatchObject({
      name: "Renamed",
      isActive: false,
    });
  });
});

describe("API key labels", () => {
  it("rejects blank or oversized names and oversized descriptions", async () => {
    const f = await fixture();
    const keyId = await f.addKey("pk_live");
    const create = (name: string, description?: string) =>
      f.owner.mutation(api.apiKeys.mutation.create, {
        projectId: f.projectId,
        name,
        description,
        keyType: "secret",
      });

    await expect(create("  ")).rejects.toThrow("API key name");
    await expect(create("n".repeat(101))).rejects.toThrow("API key name");
    await expect(create("Key", "d".repeat(501))).rejects.toThrow(
      "API key description",
    );
    await expect(
      f.owner.mutation(api.apiKeys.mutation.update, {
        keyId,
        name: "n".repeat(101),
      }),
    ).rejects.toThrow("API key name");
    await expect(
      create("n".repeat(100), "d".repeat(500)),
    ).resolves.toMatchObject({ keyType: "secret" });
  });

  it("keeps one suffix when a key is regenerated again", async () => {
    const f = await fixture();
    const keyId = await f.addKey("pk_live");

    const first = await f.owner.mutation(api.apiKeys.mutation.regenerate, {
      keyId,
    });
    const second = await f.owner.mutation(api.apiKeys.mutation.regenerate, {
      keyId: first._id,
    });

    expect(first.name).toBe("pk_live (Regenerated)");
    expect(second.name).toBe("pk_live (Regenerated)");
  });

  it("keeps a regenerated name within the limit", async () => {
    const f = await fixture();
    const keyId = await f.addKey("n".repeat(100));

    const { name } = await f.owner.mutation(api.apiKeys.mutation.regenerate, {
      keyId,
    });

    expect(name).toHaveLength(100);
    expect(name.endsWith(" (Regenerated)")).toBe(true);
  });

  it("bounds an overlong name that already carries the suffix", async () => {
    const f = await fixture();
    const keyId = await f.addKey(`${"n".repeat(150)} (Regenerated)`);

    const { name } = await f.owner.mutation(api.apiKeys.mutation.regenerate, {
      keyId,
    });

    expect(name).toBe(`${"n".repeat(86)} (Regenerated)`);
  });
});
