import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { userId: "users_1" as string | null };
vi.mock(import("@convex-dev/auth/server"), async (importOriginal) => ({
  ...(await importOriginal()),
  getAuthUserId: async () => auth.userId as never,
}));

const { MemoryDb, seedProject } = await import("../test.memoryDb");
const { testableFunction } = await import("../test.setup");
const { sha256Hex } = await import("../utils/sha256");
const { heldEntitlements } = await import("./logic");
const queries = await import("./query");
const mutations = await import("./mutation");
const { entitlementsV2 } = await import("../subscriptions/query");

type Db = InstanceType<typeof MemoryDb>;
const setGroup = testableFunction(mutations.setEntitlementGroup);
const removeGroup = testableFunction(mutations.removeEntitlementGroup);
const grant = testableFunction(mutations.grantEntitlement);
const revoke = testableFunction(mutations.revokePromotionalGrant);
const listGroups = testableFunction(queries.listEntitlementGroups);
const listGrants = testableFunction(queries.listPromotionalGrants);
const readEntitlements = testableFunction(entitlementsV2);

const project = { projectId: "projects_1" };
const DAY = 86_400_000;
let db: Db;
const ctx = () => ({ db }) as never;
// Ids are plain strings in MemoryDb.
const run = <A, R>(
  fn: { _handler: (ctx: never, args: A) => R },
  args: Record<string, unknown>,
) => fn._handler(ctx(), args as A);
const code = (error: unknown): string | undefined =>
  (error as { data?: { code?: string } }).data?.code;

async function seedSecretKey(): Promise<string> {
  const key = "openiap-kit_sk_projects_1";
  db.rows("apiKeys").push({
    _id: "apiKeys_1",
    _creationTime: 0,
    projectId: "projects_1",
    organizationId: "organizations_1",
    keyHash: await sha256Hex(key),
    keyType: "secret",
    isActive: true,
  });
  return key;
}

beforeEach(() => {
  auth.userId = "users_1";
  db = new MemoryDb();
  seedProject(db, "admin");
});

describe("heldEntitlements", () => {
  it("holds a group through any active product or an active grant", () => {
    const groups = [
      { identifier: "pro", productIds: ["pro.monthly", "pro.yearly"] },
      { identifier: "coins", productIds: ["coins_500"] },
      { identifier: "beta", productIds: ["beta.access"] },
    ];
    const grants = [
      { entitlement: "beta", expiresAt: 200, revokedAt: undefined },
      { entitlement: "vip", expiresAt: 50, revokedAt: undefined },
      { entitlement: "staff", expiresAt: 200, revokedAt: 10 },
    ];
    expect(
      heldEntitlements(groups, new Set(["pro.yearly"]), grants, 100),
    ).toEqual(["beta", "pro"]);
  });
});

describe("entitlement groups", () => {
  it("saves, replaces, lists and removes a group", async () => {
    await run(setGroup, {
      ...project,
      identifier: "pro",
      productIds: ["a", "a", " b "],
    });
    await run(setGroup, {
      ...project,
      identifier: "pro",
      productIds: ["c"],
      description: "Pro tier",
    });
    const { entitlements } = await run(listGroups, project);
    expect(entitlements).toEqual([
      expect.objectContaining({
        identifier: "pro",
        productIds: ["c"],
        description: "Pro tier",
      }),
    ]);
    expect(await run(removeGroup, { ...project, identifier: "pro" })).toEqual({
      removed: true,
    });
    expect(await run(removeGroup, { ...project, identifier: "pro" })).toEqual({
      removed: false,
    });
  });

  it("rejects bad identifiers and product lists", async () => {
    for (const args of [
      { identifier: "../pro", productIds: ["a"] },
      { identifier: "grants", productIds: ["a"] },
      { identifier: "pro", productIds: [] },
      { identifier: "pro", productIds: ["  "] },
    ]) {
      await expect(run(setGroup, { ...project, ...args })).rejects.toSatisfy(
        (error) => code(error) === "INVALID_INPUT",
      );
    }
  });

  it("lets members read but only owners and admins write", async () => {
    db = new MemoryDb();
    seedProject(db, "member");
    await expect(run(listGroups, project)).resolves.toEqual({
      entitlements: [],
    });
    await expect(
      run(setGroup, { ...project, identifier: "pro", productIds: ["a"] }),
    ).rejects.toSatisfy((error) => code(error) === "INSUFFICIENT_PERMISSIONS");
  });
});

describe("promotional grants", () => {
  it("grants only a defined entitlement with a future expiry", async () => {
    const future = Date.now() + DAY;
    await expect(
      run(grant, {
        ...project,
        userId: "u1",
        entitlement: "pro",
        expiresAt: future,
      }),
    ).rejects.toSatisfy((error) => code(error) === "NOT_FOUND");
    await run(setGroup, {
      ...project,
      identifier: "pro",
      productIds: ["pro.monthly"],
    });
    await expect(
      run(grant, {
        ...project,
        userId: "u1",
        entitlement: "pro",
        expiresAt: Date.now() - 1,
      }),
    ).rejects.toSatisfy((error) => code(error) === "INVALID_INPUT");
    const created = await run(grant, {
      ...project,
      userId: "u1",
      entitlement: "pro",
      expiresAt: future,
      reason: "support credit",
    });
    expect(created).toMatchObject({
      entitlement: "pro",
      active: true,
      reason: "support credit",
    });
    await db.insert("promotionalGrants", {
      projectId: "projects_1",
      userId: "u1",
      entitlement: "pro",
      expiresAt: Date.now() - 1,
      createdAt: 1,
    });
    const listed = await run(listGrants, { ...project, userId: "u1" });
    expect(listed.grants.map((g) => g.active).sort()).toEqual([false, true]);
    expect(listed.active).toHaveLength(1);
    // A retried grant returns the one already made.
    const retried = await run(grant, {
      ...project,
      userId: "u1",
      entitlement: "pro",
      expiresAt: future,
      reason: "support credit",
    });
    expect(retried.id).toBe(created.id);
  });

  it("reports grants and product groups in the /v2 entitlements read", async () => {
    const apiKey = await seedSecretKey();
    const now = Date.now();
    await run(setGroup, {
      ...project,
      identifier: "pro",
      productIds: ["pro.monthly"],
    });
    await run(setGroup, {
      ...project,
      identifier: "beta",
      productIds: ["beta.access"],
    });
    await db.insert("subscriptions", {
      projectId: "projects_1",
      purchaseToken: "t1",
      userId: "u1",
      productId: "pro.monthly",
      platform: "IOS",
      state: "Active",
      expiresAt: now + DAY,
      startedAt: 1,
      updatedAt: 2,
    });
    const before = await run(readEntitlements, { apiKey, userId: "u1", now });
    expect(before).toMatchObject({
      productIds: ["pro.monthly"],
      entitlements: ["pro"],
      grants: [],
    });

    const created = await run(grant, {
      ...project,
      userId: "u1",
      entitlement: "beta",
      expiresAt: now + DAY,
    });
    const after = await run(readEntitlements, { apiKey, userId: "u1", now });
    expect(after.entitlements).toEqual(["beta", "pro"]);
    expect(after.grants.map((g: { id: string }) => g.id)).toEqual([created.id]);

    const revoked = await run(revoke, { ...project, grantId: created.id });
    expect(revoked).toMatchObject({ active: false });
    const last = await run(readEntitlements, { apiKey, userId: "u1", now });
    expect(last).toMatchObject({ entitlements: ["pro"], grants: [] });
  });

  it("caps active grants per user and frees a slot on revoke", async () => {
    await run(setGroup, { ...project, identifier: "pro", productIds: ["p"] });
    const future = Date.now() + DAY;
    for (let i = 0; i < 300; i++) {
      await db.insert("promotionalGrants", {
        projectId: "projects_1",
        userId: "u1",
        entitlement: "pro",
        // The active grants are the oldest, behind 250 newer expired ones.
        expiresAt: i < 50 ? future : 1,
        createdAt: 1,
      });
    }
    const args = {
      ...project,
      userId: "u1",
      entitlement: "pro",
      // A different expiry, so this is a new grant rather than a retry.
      expiresAt: future + 1000,
    };
    await expect(run(grant, args)).rejects.toSatisfy(
      (error) => code(error) === "INVALID_INPUT",
    );
    // Every active grant is listed though all are behind newer history.
    const first = await run(listGrants, { ...project, userId: "u1" });
    expect(first.active).toHaveLength(50);
    expect(first.hasMore).toBe(true);
    const second = await run(listGrants, {
      ...project,
      userId: "u1",
      cursor: first.nextCursor,
    });
    // History pages never repeat a grant.
    const history = [...first.grants, ...second.grants].map((g) => g.id);
    expect(new Set(history).size).toBe(300);
    expect(history).toHaveLength(300);
    expect(second.hasMore).toBe(false);
    await run(revoke, { ...project, grantId: first.active[0].id });
    await expect(run(grant, args)).resolves.toMatchObject({ active: true });
  });

  it("returns the same grant for a reused request id, even after a revoke", async () => {
    await run(setGroup, { ...project, identifier: "pro", productIds: ["p"] });
    const args = {
      ...project,
      userId: "u1",
      entitlement: "pro",
      expiresAt: Date.now() + DAY,
      requestId: "ticket-42",
    };
    const first = await run(grant, args);
    await run(revoke, { ...project, grantId: first.id });
    const retried = await run(grant, args);
    expect(retried).toMatchObject({ id: first.id, active: false });
    await expect(run(grant, { ...args, userId: "u2" })).rejects.toSatisfy(
      (error) => code(error) === "INVALID_INPUT",
    );
    await expect(run(grant, { ...args, requestId: "" })).rejects.toSatisfy(
      (error) => code(error) === "INVALID_INPUT",
    );
    // A new request id is an intentional regrant.
    const again = await run(grant, { ...args, requestId: "ticket-43" });
    expect(again).toMatchObject({ active: true });
    expect(again.id).not.toBe(first.id);
  });

  it("keeps each request id once a matching grant exists", async () => {
    await run(setGroup, { ...project, identifier: "pro", productIds: ["p"] });
    const args = {
      ...project,
      userId: "u1",
      entitlement: "pro",
      expiresAt: Date.now() + DAY,
    };
    const a = await run(grant, { ...args, requestId: "ticket-a" });
    const b = await run(grant, { ...args, requestId: "ticket-b" });
    expect(b.id).not.toBe(a.id);
    await run(revoke, { ...project, grantId: a.id });
    await run(revoke, { ...project, grantId: b.id });
    // A late retry of either ticket does not grant access again.
    await expect(
      run(grant, { ...args, requestId: "ticket-b" }),
    ).resolves.toMatchObject({ id: b.id, active: false });
  });

  it("refuses a grant for a user whose erasure was requested", async () => {
    await run(setGroup, { ...project, identifier: "pro", productIds: ["p"] });
    await db.insert("subscriptionUserErasureJobs", {
      projectId: "projects_1",
      userIdHash: await sha256Hex("erased-user"),
      status: "completed",
      subscriptionsErased: 0,
      commerceEventsErased: 0,
      createdAt: 1,
      updatedAt: 1,
    });
    await expect(
      run(grant, {
        ...project,
        userId: "erased-user",
        entitlement: "pro",
        expiresAt: Date.now() + DAY,
      }),
    ).rejects.toSatisfy((error) => code(error) === "NOT_FOUND");
  });

  it("cannot revoke another project's grant", async () => {
    db.seed("projects", {
      _id: "projects_2",
      organizationId: "organizations_2",
    });
    const id = await db.insert("promotionalGrants", {
      projectId: "projects_2",
      userId: "u1",
      entitlement: "pro",
      expiresAt: Date.now() + DAY,
      createdAt: 1,
    });
    expect(await run(revoke, { ...project, grantId: id })).toBeNull();
    expect(await run(revoke, { ...project, grantId: "not-an-id" })).toBeNull();
  });
});
