import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { userId: "users_1" as string | null };
vi.mock(import("@convex-dev/auth/server"), async (importOriginal) => ({
  ...(await importOriginal()),
  getAuthUserId: async () => auth.userId as never,
}));

const { MemoryDb, seedProject } = await import("../test.memoryDb");
const { testableFunction } = await import("../test.setup");
const { sha256Hex } = await import("../utils/sha256");
const { listOfferings } = await import("./query");
const { setOffering, removeOffering } = await import("./mutation");

type Db = InstanceType<typeof MemoryDb>;
let db: Db;
const run = <A, R>(
  fn: { _handler: (ctx: never, args: A) => R },
  args: Record<string, unknown>,
) => fn._handler({ db } as never, args as A);
const list = testableFunction(listOfferings);
const set = testableFunction(setOffering);
const remove = testableFunction(removeOffering);
const project = { projectId: "projects_1" };
const code = (error: unknown) =>
  (error as { data?: { code?: string } }).data?.code;
const monthly = {
  identifier: "monthly",
  ios: "pro.monthly",
  android: "pro_monthly",
};

beforeEach(() => {
  auth.userId = "users_1";
  db = new MemoryDb();
  seedProject(db, "admin");
});

describe("offerings", () => {
  it("makes the first offering current and moves current on request", async () => {
    await run(set, { ...project, identifier: "default", packages: [monthly] });
    await run(set, { ...project, identifier: "sale", packages: [monthly] });
    expect((await run(list, project)).current).toBe("default");
    await run(set, {
      ...project,
      identifier: "sale",
      packages: [monthly],
      current: true,
    });
    const after = await run(list, project);
    expect(after.current).toBe("sale");
    expect(after.offerings.map((o) => o.identifier)).toEqual([
      "default",
      "sale",
    ]);
    // Current only moves: it cannot be cleared or removed while others exist.
    await expect(
      run(remove, { ...project, identifier: "sale" }),
    ).rejects.toSatisfy((error) => code(error) === "INVALID_INPUT");
    await expect(
      run(set, {
        ...project,
        identifier: "sale",
        packages: [monthly],
        current: false,
      }),
    ).rejects.toSatisfy((error) => code(error) === "INVALID_INPUT");
    expect(await run(remove, { ...project, identifier: "default" })).toEqual({
      removed: true,
    });
    expect(await run(remove, { ...project, identifier: "sale" })).toEqual({
      removed: true,
    });
    expect((await run(list, project)).current).toBeNull();
  });

  it("lets an app read with its publishable key", async () => {
    const key = "openiap-kit_pk_app";
    db.rows("apiKeys").push({
      _id: "apiKeys_1",
      _creationTime: 0,
      projectId: "projects_1",
      organizationId: "organizations_1",
      keyHash: await sha256Hex(key),
      keyType: "publishable",
      isActive: true,
    });
    await run(set, { ...project, identifier: "default", packages: [monthly] });
    const read = await run(list, { apiKey: key });
    expect(read.offerings[0].packages).toEqual([monthly]);
    await expect(
      run(set, { apiKey: key, identifier: "x", packages: [monthly] }),
    ).rejects.toSatisfy((error) => code(error) === "INSUFFICIENT_SCOPE");
  });

  it("never leaves offerings without a current one", async () => {
    await expect(
      run(set, {
        ...project,
        identifier: "default",
        packages: [monthly],
        current: false,
      }),
    ).rejects.toSatisfy((error) => code(error) === "INVALID_INPUT");
    await run(set, { ...project, identifier: "default", packages: [monthly] });
    await expect(
      run(set, {
        ...project,
        identifier: "default",
        packages: [monthly],
        current: false,
      }),
    ).rejects.toSatisfy((error) => code(error) === "INVALID_INPUT");
  });

  it("rejects packages without a product, duplicates and bad names", async () => {
    for (const packages of [
      [],
      [{ identifier: "monthly" }],
      [monthly, monthly],
      [{ ...monthly, identifier: "../x" }],
    ]) {
      await expect(
        run(set, { ...project, identifier: "default", packages }),
      ).rejects.toSatisfy((error) => code(error) === "INVALID_INPUT");
    }
  });
});
