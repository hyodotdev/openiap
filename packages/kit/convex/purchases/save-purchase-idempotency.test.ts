import { beforeEach, describe, expect, it } from "vitest";

import { savePurchaseInternal } from "./internal";
import { HarmonizedPurchaseState } from "./purchaseState";
import { readPurchaseStats } from "./stats";
import { AMAZON_RECONCILE_INTERVAL_MS } from "./shared";

/**
 * Pins the dedup that keeps `purchases` from double-counting. Google reissues
 * `purchaseToken` for one order across re-validations and state changes (seen
 * as 3x Play Console's order count), so `orderId` is a secondary key.
 *
 *   - same (projectId, remoteId) always upserts;
 *   - stats.total moves only on the first insert;
 *   - different remoteIds with the same orderId collapse onto the first row;
 *   - different orderIds, or no orderId (pre-acknowledgement), stay separate;
 *   - orderId dedup is Google-only; Apple keys on `originalTransactionId`;
 *   - a missing remoteId disables dedup (every call inserts).
 */

type Row = Record<string, unknown> & { _id: string; _creationTime: number };

class MemQuery {
  constructor(private rows: Row[]) {}

  withIndex(_name: string, cb?: (q: IndexBuilder) => IndexBuilder): MemQuery {
    if (!cb) return this;
    const builder = new IndexBuilder();
    cb(builder);
    const filtered = this.rows.filter((row) =>
      builder.predicates.every((pred) => pred(row)),
    );
    return new MemQuery(filtered);
  }

  filter(
    build: (query: {
      field: (name: string) => string;
      eq: (field: string, value: unknown) => (row: Row) => boolean;
    }) => (row: Row) => boolean,
  ): MemQuery {
    return new MemQuery(
      this.rows.filter(
        build({
          field: (name) => name,
          eq: (field, value) => (row) => row[field] === value,
        }),
      ),
    );
  }

  async first(): Promise<Row | null> {
    return this.rows[0] ?? null;
  }

  async unique(): Promise<Row | null> {
    if (this.rows.length > 1) {
      throw new Error("unique() called on a query that returned > 1 row");
    }
    return this.rows[0] ?? null;
  }

  async collect(): Promise<Row[]> {
    return [...this.rows];
  }

  async *[Symbol.asyncIterator](): AsyncIterator<Row> {
    for (const row of this.rows) {
      yield row;
    }
  }
}

class IndexBuilder {
  predicates: Array<(row: Row) => boolean> = [];
  eq(field: string, value: unknown): IndexBuilder {
    this.predicates.push((row) => row[field] === value);
    return this;
  }
}

class MemDb {
  tables = new Map<string, Map<string, Row>>();
  private counter = 0;

  private table(name: string): Map<string, Row> {
    let t = this.tables.get(name);
    if (!t) {
      t = new Map();
      this.tables.set(name, t);
    }
    return t;
  }

  query(tableName: string): MemQuery {
    return new MemQuery([...this.table(tableName).values()]);
  }

  async insert(
    tableName: string,
    doc: Record<string, unknown>,
  ): Promise<string> {
    const id = `${tableName}_${++this.counter}`;
    const row: Row = {
      ...doc,
      _id: id,
      _creationTime: Date.now(),
    };
    this.table(tableName).set(id, row);
    return id;
  }

  async get(id: string): Promise<Row | null> {
    for (const table of this.tables.values()) {
      const row = table.get(id);
      if (row) return row;
    }
    return null;
  }

  async patch(id: string, patch: Record<string, unknown>): Promise<void> {
    for (const table of this.tables.values()) {
      const row = table.get(id);
      if (row) {
        Object.assign(row, patch);
        return;
      }
    }
    throw new Error(`patch: no doc with id ${id}`);
  }

  async delete(id: string): Promise<void> {
    for (const table of this.tables.values()) {
      if (table.delete(id)) return;
    }
    throw new Error(`delete: no doc with id ${id}`);
  }

  // Helpers for test setup (not part of the ctx.db contract).
  seedOrg(id: string, doc: Record<string, unknown> = {}): string {
    this.table("organizations").set(id, {
      _id: id,
      _creationTime: Date.now(),
      name: "Test Org",
      slug: "test-org",
      monthlyRequestCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      ...doc,
    });
    return id;
  }

  seedProject(id: string, organizationId: string): string {
    this.table("projects").set(id, {
      _id: id,
      _creationTime: Date.now(),
      organizationId,
      name: "Test Project",
      slug: "test-project",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    return id;
  }

  purchaseCount(): number {
    return this.tables.get("purchases")?.size ?? 0;
  }
}

function makeCtx(db: MemDb) {
  // No-op stub for the first-receipt Mixpanel emit.
  const scheduler = {
    runAfter: async () => undefined,
  };
  return { db, scheduler } as unknown as Parameters<
    typeof savePurchaseInternal
  >[0]["ctx"];
}

const ORG_ID = "organizations_seed_1";
const PROJECT_ID = "projects_seed_1";
const TOKEN = "token_ABCDEF123";

const GOOGLE_REQUEST = {
  store: "google" as const,
  purchaseToken: TOKEN,
};

function buildArgs(overrides: {
  remoteId?: string;
  state?: HarmonizedPurchaseState;
  isValid?: boolean;
  remoteResponse?: string;
  store?: "apple" | "google" | "horizon" | "amazon";
  applicationId?: string;
  environment?: "Sandbox" | "Production";
  requestData?:
    | {
        store: "google";
        purchaseToken: string;
        expectedProductId?: string;
      }
    | { store: "apple"; jws: string }
    | { store: "horizon"; userId: string; sku: string }
    | {
        store: "amazon";
        userId: string;
        receiptId: string;
        sandbox?: boolean;
        expectedProductId?: string;
      };
}) {
  return {
    projectId: PROJECT_ID as never,
    store: overrides.store ?? ("google" as const),
    applicationId: overrides.applicationId ?? "com.test.app",
    remoteId: overrides.remoteId,
    requestData: (overrides.requestData ?? GOOGLE_REQUEST) as never,
    remoteResponse:
      overrides.remoteResponse ??
      // No orderId, like a pending-acknowledgement response; orderId tests pass
      // their own.
      JSON.stringify({
        productLineItem: [{ productId: "premium_monthly" }],
      }),
    state: overrides.state ?? HarmonizedPurchaseState.ENTITLED,
    isValid: overrides.isValid ?? true,
    environment: overrides.environment,
  };
}

describe("savePurchaseInternal — idempotency regression guard", () => {
  let db: MemDb;
  let ctx: ReturnType<typeof makeCtx>;

  beforeEach(() => {
    db = new MemDb();
    db.seedOrg(ORG_ID);
    db.seedProject(PROJECT_ID, ORG_ID);
    ctx = makeCtx(db);
  });

  it("does not overwrite another store with the same opaque remote identity", async () => {
    await savePurchaseInternal({ ctx, ...buildArgs({ remoteId: "same-id" }) });
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: "same-id",
        store: "horizon",
        requestData: { store: "horizon", userId: "viewer", sku: "premium" },
        remoteResponse: JSON.stringify({ success: true, sku: "premium" }),
      }),
    });
    const rows = await db.query("purchases").collect();
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.store).sort()).toEqual(["google", "horizon"]);
  });

  it("same (projectId, remoteId) twice produces exactly one purchase row", async () => {
    await savePurchaseInternal({ ctx, ...buildArgs({ remoteId: TOKEN }) });
    await savePurchaseInternal({ ctx, ...buildArgs({ remoteId: TOKEN }) });

    expect(db.purchaseCount()).toBe(1);
    const rows = await db.query("purchases").collect();
    expect(rows[0]).toMatchObject({
      statsCounted: true,
      storeStatsCounted: true,
    });
  });

  describe.each([
    ["stripe", { store: "stripe", checkoutSessionId: "cs_test_fixture0001" }],
    ["paddle", { store: "paddle", transactionId: "txn_fixture" }],
    [
      "microsoft",
      {
        store: "microsoft",
        productId: "premium",
        storeProductId: "9TESTFIXTURE",
      },
    ],
  ] as const)("overlapping %s verifications", (store, requestData) => {
    const save = (
      state: HarmonizedPurchaseState,
      [startedAt, endedAt]: [number, number],
      persistIfChanged = false,
    ) =>
      savePurchaseInternal({
        ctx,
        ...buildArgs({ remoteId: "purchase_fixture" }),
        store,
        requestData,
        state,
        isValid: state === HarmonizedPurchaseState.ENTITLED,
        remoteResponse: JSON.stringify({ state }),
        providerRead: { startedAt, endedAt },
        persistIfChanged,
      });
    const stored = async () => {
      const rows = await db.query("purchases").collect();
      expect(rows).toHaveLength(1);
      return rows[0];
    };

    it.each([
      ["began first", 1, 4],
      ["began last", 3, 6],
      ["began in the same millisecond", 2, 5],
      ["began in the millisecond the saved one ended", 5, 6],
    ])(
      "asks for another read when the one that %s answers differently",
      async (_name, startedAt, endedAt) => {
        const { ENTITLED, CANCELED } = HarmonizedPurchaseState;
        expect(await save(ENTITLED, [2, 5])).not.toBeNull();
        expect(await save(CANCELED, [startedAt, endedAt])).toBeNull();
        expect(await stored()).toMatchObject({
          state: "ENTITLED",
          providerReadEndedAt: 5,
        });
        // The store as it is now, read after both.
        expect(await save(CANCELED, [6, 7])).not.toBeNull();
        expect(await stored()).toMatchObject({
          state: "CANCELED",
          isValid: false,
        });
      },
    );

    it("takes the same answer from overlapping reads without another read", async () => {
      const { CANCELED, ENTITLED } = HarmonizedPurchaseState;
      const first = await save(CANCELED, [1, 3]);
      expect(await save(CANCELED, [2, 5])).toBe(first);
      expect(await save(CANCELED, [1, 2])).toBe(first);
      expect(await stored()).toMatchObject({ providerReadEndedAt: 5 });
      expect(await save(ENTITLED, [4, 6])).toBeNull();
      expect(await readPurchaseStats(ctx, PROJECT_ID as never)).toMatchObject({
        total: 1,
        valid: 0,
        invalid: 1,
      });
    });

    it("lets a later renewal or reversal restore a canceled purchase", async () => {
      await save(HarmonizedPurchaseState.ENTITLED, [1, 2]);
      await save(HarmonizedPurchaseState.CANCELED, [3, 4]);
      await save(HarmonizedPurchaseState.ENTITLED, [5, 6]);
      expect(await stored()).toMatchObject({
        state: "ENTITLED",
        isValid: true,
      });
    });

    const answer = (
      body: { productId?: string; expiresAt?: number },
      [startedAt, endedAt]: [number, number],
      persistIfChanged = true,
    ) =>
      savePurchaseInternal({
        ctx,
        ...buildArgs({ remoteId: "purchase_fixture" }),
        store,
        requestData,
        state: HarmonizedPurchaseState.ENTITLED,
        isValid: true,
        remoteResponse: JSON.stringify(body),
        providerRead: { startedAt, endedAt },
        persistIfChanged,
      });

    it("drops the old product once the store names none", async () => {
      await answer({ productId: "premium" }, [1, 2], false);
      expect(await stored()).toMatchObject({ productId: "premium" });
      await answer({}, [3, 4]);
      const row = await stored();
      expect(row.isValid).toBe(true);
      expect(row.productId).toBeUndefined();
    });

    it("takes overlapping rechecks that agree on a renewed period", async () => {
      const row = await answer({ productId: "premium", expiresAt: 10 }, [1, 2]);
      const renewed = { productId: "premium", expiresAt: 20 };
      expect(await answer(renewed, [3, 5])).toBe(row);
      expect(await answer(renewed, [4, 6])).toBe(row);
    });

    it("counts an unchanged recheck as the latest answer", async () => {
      await save(HarmonizedPurchaseState.CANCELED, [1, 2]);
      await save(HarmonizedPurchaseState.CANCELED, [3, 5], true);
      await save(HarmonizedPurchaseState.ENTITLED, [4, 6]);
      expect(await stored()).toMatchObject({
        state: "CANCELED",
        providerReadEndedAt: 5,
      });
    });
  });

  describe("a checkout saved before its subscription existed", () => {
    const EARLY = "cs_test_fixture0001";
    const save = (remoteId: string, entitled: boolean, readAt?: number) =>
      savePurchaseInternal({
        ...(readAt === undefined
          ? {}
          : { providerRead: { startedAt: readAt, endedAt: readAt + 1 } }),
        ctx,
        ...buildArgs({ remoteId }),
        store: "stripe",
        requestData: {
          store: "stripe",
          checkoutSessionId: EARLY,
        } as never,
        earlyRemoteId: EARLY,
        state: entitled
          ? HarmonizedPurchaseState.ENTITLED
          : HarmonizedPurchaseState.PENDING,
        isValid: entitled,
        remoteResponse: JSON.stringify({ entitled }),
        persistIfChanged: true,
      });
    const stats = () => readPurchaseStats(ctx, PROJECT_ID as never);

    it("moves to the subscription id and is counted once", async () => {
      const early = await save(EARLY, false);
      expect(await save("sub_fixture", true)).toBe(early);
      await save("sub_fixture", true);
      const rows = await db.query("purchases").collect();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        remoteId: "sub_fixture",
        state: "ENTITLED",
      });
      expect(await stats()).toMatchObject({
        total: 1,
        stripe: 1,
        valid: 1,
        invalid: 0,
      });
    });

    it("folds into the subscription's row and hands over its owner", async () => {
      const subscription = await savePurchaseInternal({
        ctx,
        ...buildArgs({ remoteId: "sub_fixture" }),
        store: "stripe",
      });
      const early = await save(EARLY, false);
      await db.patch(early!, { appUserId: "user-1" });
      expect(await save("sub_fixture", true)).toBe(subscription);
      const rows = await db.query("purchases").collect();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ appUserId: "user-1" });
      expect(await stats()).toMatchObject({ total: 1, stripe: 1, invalid: 0 });
    });

    it.each([
      ["moved to", true],
      ["was first saved under", false],
    ])(
      "drops a delayed unpaid answer once the row %s the subscription",
      async (_name, savedEarly) => {
        if (savedEarly) await save(EARLY, false, 1);
        await save("sub_fixture", true, 3);
        expect(await save(EARLY, false, 2)).toBeNull();
        const rows = await db.query("purchases").collect();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          remoteId: "sub_fixture",
          state: "ENTITLED",
        });
        expect(await stats()).toMatchObject({ total: 1, valid: 1, invalid: 0 });
      },
    );

    it("applies a newer answer without the subscription to its row", async () => {
      const row = await save("sub_fixture", true, 1);
      expect(await save(EARLY, false, 3)).toBe(row);
      const rows = await db.query("purchases").collect();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        remoteId: "sub_fixture",
        state: "PENDING",
        isValid: false,
      });
    });

    it("keeps the starting payment's id when a renewal was verified first", async () => {
      const pay = (earlyRemoteId: string, laterPayment?: boolean) =>
        savePurchaseInternal({
          ctx,
          ...buildArgs({ remoteId: "sub_fixture" }),
          store: "paddle",
          requestData: { store: "paddle", transactionId: earlyRemoteId },
          earlyRemoteId,
          laterPayment,
        });
      const row = await pay("txn_renewal", true);
      expect(
        (await db.query("purchases").collect())[0].earlyRemoteId,
      ).toBeUndefined();
      expect(await pay("txn_start")).toBe(row);
      await pay("txn_renewal", true);
      const rows = await db.query("purchases").collect();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ earlyRemoteId: "txn_start" });
    });

    it("keeps two rows that belong to two users", async () => {
      const subscription = await savePurchaseInternal({
        ctx,
        ...buildArgs({ remoteId: "sub_fixture" }),
        store: "stripe",
      });
      const early = await save(EARLY, false);
      await db.patch(subscription!, { appUserId: "user-1" });
      await db.patch(early!, { appUserId: "user-2" });
      await save("sub_fixture", true);
      expect(db.purchaseCount()).toBe(2);
      expect(await stats()).toMatchObject({ total: 2, stripe: 2 });
    });
  });

  it("keeps the correlation id of the request that last wrote the row", async () => {
    const first = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const second = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
    await savePurchaseInternal({
      ctx,
      ...buildArgs({ remoteId: TOKEN }),
      correlationId: first,
    });
    expect((await db.query("purchases").collect())[0].correlationId).toBe(
      first,
    );

    await savePurchaseInternal({
      ctx,
      ...buildArgs({ remoteId: TOKEN }),
      correlationId: second,
    });
    // A direct Convex caller's free text is not a correlation id.
    await savePurchaseInternal({
      ctx,
      ...buildArgs({ remoteId: TOKEN }),
      correlationId: "x".repeat(4_000),
    });
    expect((await db.query("purchases").collect())[0].correlationId).toBe(
      second,
    );
  });

  it("bootstraps both sentinels before transitioning an uncounted legacy row", async () => {
    await db.insert("purchases", {
      projectId: PROJECT_ID,
      store: "amazon",
      applicationId: "com.test.app",
      remoteId: "legacy-shared-id",
      requestData: {
        store: "amazon",
        userId: "amazon-user",
        receiptId: "legacy-shared-id",
      },
      state: HarmonizedPurchaseState.ENTITLED,
      isValid: true,
    });

    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        store: "amazon",
        remoteId: "legacy-shared-id",
        requestData: {
          store: "amazon",
          userId: "amazon-user",
          receiptId: "legacy-shared-id",
        },
        remoteResponse: JSON.stringify({ sku: "premium_monthly" }),
        state: HarmonizedPurchaseState.INAUTHENTIC,
        isValid: false,
      }),
    });

    const rows = await db.query("purchases").collect();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      store: "amazon",
      isValid: false,
      statsCounted: true,
      storeStatsCounted: true,
    });
    await expect(readPurchaseStats(ctx, PROJECT_ID as never)).resolves.toEqual({
      total: 1,
      apple: 0,
      google: 0,
      horizon: 0,
      amazon: 1,
      stripe: 0,
      paddle: 0,
      microsoft: 0,
      googleOrders: 0,
      valid: 0,
      invalid: 1,
    });
  });

  it("persists Amazon environment and schedules valid upserts on the 48-hour due cadence", async () => {
    const before = Date.now();
    const args = buildArgs({
      store: "amazon",
      remoteId: "production:amazon-user:amazon-receipt",
      requestData: {
        store: "amazon",
        userId: "amazon-user",
        receiptId: "amazon-receipt",
        sandbox: false,
        expectedProductId: "premium_monthly",
      },
      remoteResponse: JSON.stringify({
        productId: "premium_monthly",
        productType: "SUBSCRIPTION",
      }),
      environment: "Production",
    });

    await savePurchaseInternal({ ctx, ...args });
    await savePurchaseInternal({ ctx, ...args });

    const rows = await db.query("purchases").collect();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.environment).toBe("Production");
    expect(rows[0]?.productId).toBe("premium_monthly");
    expect(rows[0]?.nextAmazonReconcileAt).toBeGreaterThanOrEqual(
      before + AMAZON_RECONCILE_INTERVAL_MS,
    );
    expect(rows[0]?.nextAmazonReconcileAt).toBeLessThanOrEqual(
      Date.now() + AMAZON_RECONCILE_INTERVAL_MS,
    );
  });

  it("stores the environment Apple and Google state, and keeps it through an error body", async () => {
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        store: "apple",
        remoteId: "2000000000000001",
        requestData: { store: "apple", jws: "header.payload.signature" },
        remoteResponse: JSON.stringify({
          productId: "premium_monthly",
          environment: "Sandbox",
        }),
      }),
    });
    const sandboxResponse = JSON.stringify({
      productLineItem: [{ productId: "premium_monthly" }],
      testPurchaseContext: { fopType: "TEST" },
    });
    await savePurchaseInternal({
      ctx,
      ...buildArgs({ remoteId: TOKEN, remoteResponse: sandboxResponse }),
    });
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: TOKEN,
        state: HarmonizedPurchaseState.INAUTHENTIC,
        isValid: false,
        remoteResponse: JSON.stringify({ message: "Google returned 500" }),
      }),
    });

    const rows = await db.query("purchases").collect();
    expect(rows.map((row) => [row.store, row.environment])).toEqual([
      ["apple", "Sandbox"],
      ["google", "Sandbox"],
    ]);
  });

  it("lets a Horizon label follow the last verify that set one, and never guesses one", async () => {
    const horizon = (
      userId: string,
      environment?: "Sandbox" | null,
      overrides: {
        state?: HarmonizedPurchaseState;
        persistIfChanged?: boolean;
      } = {},
    ) => ({
      ...buildArgs({
        store: "horizon",
        remoteId: `${userId}:premium_monthly`,
        requestData: { store: "horizon", userId, sku: "premium_monthly" },
        remoteResponse: JSON.stringify({
          success: true,
          sku: "premium_monthly",
        }),
        state: overrides.state,
        isValid: overrides.state === undefined,
      }),
      environment,
      persistIfChanged: overrides.persistIfChanged,
    });
    const stored = async () =>
      (await db.query("purchases").collect()).map((row) => [
        row.remoteId,
        row.environment,
      ]);

    // `sandbox: true` from a debug build.
    await savePurchaseInternal({ ctx, ...horizon("tester", "Sandbox") });
    // An SDK from before the flag sends nothing: kept.
    await savePurchaseInternal({ ctx, ...horizon("tester") });
    // A recheck has no caller: kept, even when the verdict changes.
    await savePurchaseInternal({
      ctx,
      ...horizon("tester", undefined, {
        state: HarmonizedPurchaseState.INAUTHENTIC,
        persistIfChanged: true,
      }),
    });
    expect(await stored()).toEqual([["tester:premium_monthly", "Sandbox"]]);

    // `sandbox: false` from a release build: cleared, and it stays cleared.
    await savePurchaseInternal({ ctx, ...horizon("tester", null) });
    expect(await stored()).toEqual([["tester:premium_monthly", undefined]]);
    await savePurchaseInternal({ ctx, ...horizon("tester") });
    // A first verify with `sandbox: false` or no label stores nothing.
    await savePurchaseInternal({ ctx, ...horizon("release-false", null) });
    await savePurchaseInternal({ ctx, ...horizon("release-absent") });
    expect(await stored()).toEqual([
      ["tester:premium_monthly", undefined],
      ["release-false:premium_monthly", undefined],
      ["release-absent:premium_monthly", undefined],
    ]);
  });

  it("clears nothing when another store's save carries null", async () => {
    const saves = [
      buildArgs({
        store: "apple",
        remoteId: "2000000000000001",
        requestData: { store: "apple", jws: "header.payload.signature" },
        remoteResponse: JSON.stringify({ environment: "Sandbox" }),
      }),
      buildArgs({
        remoteId: TOKEN,
        remoteResponse: JSON.stringify({
          productLineItem: [{ productId: "premium_monthly" }],
          testPurchaseContext: { fopType: "TEST" },
        }),
      }),
      buildArgs({
        store: "amazon",
        remoteId: "sandbox:amazon-user:amazon-receipt",
        requestData: {
          store: "amazon",
          userId: "amazon-user",
          receiptId: "amazon-receipt",
          sandbox: true,
        },
        remoteResponse: JSON.stringify({ productId: "premium_monthly" }),
        environment: "Sandbox",
      }),
    ];
    for (const args of saves) await savePurchaseInternal({ ctx, ...args });
    // The second save's response says nothing, so only the stored value is left.
    for (const args of saves)
      await savePurchaseInternal({
        ctx,
        ...args,
        remoteResponse: JSON.stringify({ message: "store error" }),
        environment: null,
      });

    const rows = await db.query("purchases").collect();
    expect(rows.map((row) => [row.store, row.environment])).toEqual([
      ["apple", "Sandbox"],
      ["google", "Sandbox"],
      ["amazon", "Sandbox"],
    ]);
  });

  it("keeps the environment of a row saved before the column when an error body replaces its response", async () => {
    const id = await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: TOKEN,
        remoteResponse: JSON.stringify({
          lineItems: [{ productId: "premium_monthly" }],
          testPurchase: {},
        }),
      }),
    });
    await db.patch(id!, { environment: undefined });

    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: TOKEN,
        state: HarmonizedPurchaseState.INAUTHENTIC,
        isValid: false,
        remoteResponse: JSON.stringify({ message: "Google returned 410" }),
      }),
    });

    expect((await db.get(id!))?.environment).toBe("Sandbox");
  });

  it("persists the verified expected item from a multi-item token", async () => {
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: "multi-item-token",
        requestData: {
          store: "google",
          purchaseToken: "multi-item-token",
          expectedProductId: "premium_monthly",
        },
        remoteResponse: JSON.stringify({
          productLineItem: [
            { productId: "coins_100" },
            { productId: "premium_monthly" },
          ],
        }),
      }),
    });

    const rows = await db.query("purchases").collect();
    expect(rows[0]?.productId).toBe("premium_monthly");
  });

  it("rejects writes while the project or organization deletion is pending", async () => {
    const project = await db.get(PROJECT_ID);
    expect(project).not.toBeNull();
    await db.patch(PROJECT_ID, { pendingDeletion: true });

    await expect(
      savePurchaseInternal({ ctx, ...buildArgs({ remoteId: TOKEN }) }),
    ).rejects.toThrow("Project not found");
    expect(db.purchaseCount()).toBe(0);

    await db.patch(PROJECT_ID, { pendingDeletion: false });
    await db.patch(ORG_ID, { pendingDeletion: true });
    await expect(
      savePurchaseInternal({ ctx, ...buildArgs({ remoteId: TOKEN }) }),
    ).rejects.toThrow("Organization not found for project");
    expect(db.purchaseCount()).toBe(0);
  });

  it("re-validation with the same remoteId does NOT re-increment stats.total", async () => {
    await savePurchaseInternal({ ctx, ...buildArgs({ remoteId: TOKEN }) });

    const afterFirst = await readPurchaseStats(ctx, PROJECT_ID as never);
    expect(afterFirst.total).toBe(1);
    expect(afterFirst.google).toBe(1);

    // Simulate a re-validation pass: same token, possibly changed state.
    await savePurchaseInternal({ ctx, ...buildArgs({ remoteId: TOKEN }) });
    await savePurchaseInternal({ ctx, ...buildArgs({ remoteId: TOKEN }) });

    const afterRepeat = await readPurchaseStats(ctx, PROJECT_ID as never);
    expect(afterRepeat.total).toBe(1);
    expect(afterRepeat.google).toBe(1);
  });

  it("re-validation with a validity flip updates state without inserting a new row", async () => {
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: TOKEN,
        state: HarmonizedPurchaseState.ENTITLED,
        isValid: true,
      }),
    });

    // Flip to invalid (e.g. purchase was later revoked / refund).
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: TOKEN,
        state: HarmonizedPurchaseState.CANCELED,
        isValid: false,
      }),
    });

    expect(db.purchaseCount()).toBe(1);

    const stats = await readPurchaseStats(ctx, PROJECT_ID as never);
    // Total stays at 1. Valid moves 1 → 0, invalid moves 0 → 1.
    expect(stats.total).toBe(1);
    expect(stats.valid).toBe(0);
    expect(stats.invalid).toBe(1);
  });

  it("different remoteIds under the same project produce distinct rows", async () => {
    await savePurchaseInternal({
      ctx,
      ...buildArgs({ remoteId: "token_AAA" }),
    });
    await savePurchaseInternal({
      ctx,
      ...buildArgs({ remoteId: "token_BBB" }),
    });

    expect(db.purchaseCount()).toBe(2);
    const stats = await readPurchaseStats(ctx, PROJECT_ID as never);
    expect(stats.total).toBe(2);
    expect(stats.google).toBe(2);
  });

  it("omitting remoteId disables dedup — every call inserts a new row", async () => {
    // Verification always sets remoteId, but a call with no identifier must
    // still append.
    await savePurchaseInternal({ ctx, ...buildArgs({ remoteId: undefined }) });
    await savePurchaseInternal({ ctx, ...buildArgs({ remoteId: undefined }) });

    expect(db.purchaseCount()).toBe(2);
  });

  it("two google receipts sharing an orderId collapse onto a single row even when purchaseToken changes", async () => {
    // A reissued token misses the remoteId dedup; the secondary
    // (projectId, applicationId, orderId) key collapses it.
    const response = JSON.stringify({
      kind: "androidpublisher#productPurchase",
      orderId: "GPA.3328-5001-2345-67890",
      acknowledgementState: "ACKNOWLEDGMENT_STATE_ACKNOWLEDGED",
      productLineItem: [{ productId: "dlc_mt_karnak" }],
    });

    await savePurchaseInternal({
      ctx,
      ...buildArgs({ remoteId: "token_initial", remoteResponse: response }),
    });
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: "token_after_reissue",
        remoteResponse: response,
      }),
    });

    expect(db.purchaseCount()).toBe(1);

    // The surviving row should carry the latest purchaseToken so a
    // future client replay hits the primary dedup branch instead of
    // landing back on the secondary one.
    const rows = await db.query("purchases").collect();
    expect(rows[0]?.remoteId).toBe("token_after_reissue");
    expect(rows[0]?.orderId).toBe("GPA.3328-5001-2345-67890");

    const stats = await readPurchaseStats(ctx, PROJECT_ID as never);
    expect(stats.total).toBe(1);
    expect(stats.google).toBe(1);
    // Distinct Play Console orders: exactly one, because the two
    // purchaseTokens collapsed onto the same orderId.
    expect(stats.googleOrders).toBe(1);
  });

  it("different orderIds under the same project stay as distinct rows", async () => {
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: "token_order_A",
        remoteResponse: JSON.stringify({
          orderId: "GPA.order-A",
          productLineItem: [{ productId: "dlc_mt_karnak" }],
        }),
      }),
    });
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: "token_order_B",
        remoteResponse: JSON.stringify({
          orderId: "GPA.order-B",
          productLineItem: [{ productId: "dlc_mt_karnak" }],
        }),
      }),
    });

    expect(db.purchaseCount()).toBe(2);
    const stats = await readPurchaseStats(ctx, PROJECT_ID as never);
    expect(stats.total).toBe(2);
    expect(stats.google).toBe(2);
    expect(stats.googleOrders).toBe(2);
  });

  it("pending-acknowledgement google responses (no orderId) still produce separate rows", async () => {
    // Most rows are pre-acknowledgement with no orderId; two such purchases
    // must not merge on the missing orderId.
    await savePurchaseInternal({
      ctx,
      ...buildArgs({ remoteId: "token_pending_1" }),
    });
    await savePurchaseInternal({
      ctx,
      ...buildArgs({ remoteId: "token_pending_2" }),
    });

    expect(db.purchaseCount()).toBe(2);

    const stats = await readPurchaseStats(ctx, PROJECT_ID as never);
    // Two rows but no distinct orders yet — googleOrders stays at 0
    // until a later re-verify surfaces an orderId.
    expect(stats.google).toBe(2);
    expect(stats.googleOrders).toBe(0);
  });

  it("pre-ack row that later gains an orderId bumps googleOrders on the second verify", async () => {
    // Same purchaseToken, first call lands pre-ack (no orderId),
    // second call returns an orderId. Primary dedup hits on both
    // calls; the stats delta on the second call must move
    // googleOrders from 0 -> 1 even though no new row was inserted.
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: "token_same",
        state: HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT,
      }),
    });

    const beforeAck = await readPurchaseStats(ctx, PROJECT_ID as never);
    expect(beforeAck.googleOrders).toBe(0);

    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: "token_same",
        state: HarmonizedPurchaseState.ENTITLED,
        remoteResponse: JSON.stringify({
          kind: "androidpublisher#productPurchase",
          orderId: "GPA.newly-issued",
          acknowledgementState: "ACKNOWLEDGMENT_STATE_ACKNOWLEDGED",
          productLineItem: [{ productId: "premium_monthly" }],
        }),
      }),
    });

    expect(db.purchaseCount()).toBe(1);
    const afterAck = await readPurchaseStats(ctx, PROJECT_ID as never);
    expect(afterAck.google).toBe(1);
    expect(afterAck.googleOrders).toBe(1);
    expect(afterAck.total).toBe(1);
  });

  it("orderId secondary dedup does not apply to apple receipts", async () => {
    // Apple keys on originalTransactionId; orderId dedup there could merge
    // unrelated receipts that share an `orderId` field.
    const sameResponse = JSON.stringify({
      productId: "pro_monthly",
      orderId: "GPA.spurious-order-id-in-apple-payload",
    });

    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        store: "apple",
        requestData: { store: "apple", jws: "JWS_A" },
        remoteId: "original_txn_A",
        remoteResponse: sameResponse,
      }),
    });
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        store: "apple",
        requestData: { store: "apple", jws: "JWS_B" },
        remoteId: "original_txn_B",
        remoteResponse: sameResponse,
      }),
    });

    expect(db.purchaseCount()).toBe(2);
  });

  it("re-verify returning an error body (no orderId) preserves googleOrders on an already-acked row", async () => {
    // persistFailedGoogleReceipt stores an error envelope on a Google 4xx. The
    // stored orderId is kept (the patch writes one only when present), so
    // googleOrders must not move.
    const ackResponse = JSON.stringify({
      kind: "androidpublisher#productPurchase",
      orderId: "GPA.order-stable",
      acknowledgementState: "ACKNOWLEDGMENT_STATE_ACKNOWLEDGED",
      productLineItem: [{ productId: "premium_monthly" }],
    });

    await savePurchaseInternal({
      ctx,
      ...buildArgs({ remoteId: TOKEN, remoteResponse: ackResponse }),
    });

    const beforeError = await readPurchaseStats(ctx, PROJECT_ID as never);
    expect(beforeError.googleOrders).toBe(1);

    // A later re-verify gets a transient Google failure — we persist
    // an error body that carries no orderId. The patch leaves the
    // stored orderId untouched on disk.
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: TOKEN,
        state: HarmonizedPurchaseState.INAUTHENTIC,
        isValid: false,
        remoteResponse: JSON.stringify({
          errorCode: "PLAYSTORE_PURCHASE_VERIFICATION_FAILED",
          message: "Google returned 500",
        }),
      }),
    });

    const rows = await db.query("purchases").collect();
    expect(rows[0]?.orderId).toBe("GPA.order-stable");

    const afterError = await readPurchaseStats(ctx, PROJECT_ID as never);
    // googleOrders must stay at 1: the distinct orderId on this row
    // is still present in the database, just not in the latest
    // response payload.
    expect(afterError.googleOrders).toBe(1);
  });

  it("primary dedup resolves orderId conflicts — late pre-ack→ack patch cannot create two rows with the same orderId", async () => {
    // Race: a pre-ack row under token_initial (no orderId) and an ack row under
    // token_reissue (O1) exist, and a delayed replay of token_initial resolves
    // to O1. Without the conflict guard two rows would claim O1.
    const ackResponse = JSON.stringify({
      kind: "androidpublisher#productPurchase",
      orderId: "GPA.only-one-logical-order",
      acknowledgementState: "ACKNOWLEDGMENT_STATE_ACKNOWLEDGED",
      productLineItem: [{ productId: "premium_monthly" }],
    });

    // Keep an unrelated counted row in the same project. This pins the
    // conflict delta to exactly one removed sibling; counter clamping cannot
    // hide an accidental double subtraction.
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: "token_baseline",
        remoteResponse: JSON.stringify({
          kind: "androidpublisher#productPurchase",
          orderId: "GPA.unrelated-baseline-order",
          acknowledgementState: "ACKNOWLEDGMENT_STATE_ACKNOWLEDGED",
          productLineItem: [{ productId: "premium_monthly" }],
        }),
      }),
    });

    // Step 1: pre-ack row on token_initial (no orderId)
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: "token_initial",
        state: HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT,
      }),
    });
    // Step 2: ack row on token_reissue carrying the orderId
    await savePurchaseInternal({
      ctx,
      ...buildArgs({ remoteId: "token_reissue", remoteResponse: ackResponse }),
    });
    expect(db.purchaseCount()).toBe(3);

    // Step 3: delayed replay with token_initial returns orderId=O1
    await savePurchaseInternal({
      ctx,
      ...buildArgs({ remoteId: "token_initial", remoteResponse: ackResponse }),
    });

    // The pre-existing ack row under token_reissue was collapsed into
    // the primary-dedup survivor (token_initial). Together with the unrelated
    // baseline there are two rows and two orderIds; only one duplicate row's
    // contribution may be reversed.
    expect(db.purchaseCount()).toBe(2);
    const rows = await db.query("purchases").collect();
    const survivor = rows.find((row) => row.remoteId === "token_initial");
    expect(survivor?.orderId).toBe("GPA.only-one-logical-order");

    const stats = await readPurchaseStats(ctx, PROJECT_ID as never);
    expect(stats.google).toBe(2);
    expect(stats.googleOrders).toBe(2);
    expect(stats.total).toBe(2);
    expect(stats.valid).toBe(2);
  });

  describe("an order collapse never frees an owner", () => {
    const ackResponse = JSON.stringify({
      orderId: "GPA.linked-order",
      acknowledgementState: "ACKNOWLEDGMENT_STATE_ACKNOWLEDGED",
      productLineItem: [{ productId: "lifetime" }],
    });

    // A pre-ack row on token_initial and an acked, linked row on token_reissue.
    async function seedRace(
      initialOwner?: string,
      linkedFields: Record<string, unknown> = { appUserId: "alice" },
    ) {
      await savePurchaseInternal({
        ctx,
        ...buildArgs({
          remoteId: "token_initial",
          state: HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT,
        }),
      });
      const linked = await savePurchaseInternal({
        ctx,
        ...buildArgs({
          remoteId: "token_reissue",
          remoteResponse: ackResponse,
        }),
      });
      await db.patch(linked!, linkedFields);
      if (initialOwner) {
        const [initial] = (await db.query("purchases").collect()).filter(
          (row) => row.remoteId === "token_initial",
        );
        await db.patch(initial._id, { appUserId: initialOwner });
      }
      // The delayed replay resolves token_initial to the same order.
      await savePurchaseInternal({
        ctx,
        ...buildArgs({
          remoteId: "token_initial",
          remoteResponse: ackResponse,
        }),
      });
      return db.query("purchases").collect();
    }

    it("moves the deleted row's owner to the survivor", async () => {
      const rows = await seedRace();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        remoteId: "token_initial",
        orderId: "GPA.linked-order",
        appUserId: "alice",
      });
    });

    it("keeps both rows when each has its own owner", async () => {
      const rows = await seedRace("bob");
      expect(
        rows.map((row) => [row.remoteId, row.appUserId, row.orderId]),
      ).toEqual([
        ["token_initial", "bob", undefined],
        ["token_reissue", "alice", "GPA.linked-order"],
      ]);
      const stats = await readPurchaseStats(ctx, PROJECT_ID as never);
      expect(stats.googleOrders).toBe(1);
    });

    it("carries an erased owner's marker only to an unowned survivor", async () => {
      const [survivor] = await seedRace(undefined, { accountErased: true });
      expect(survivor).toMatchObject({ accountErased: true });
      expect(survivor.appUserId).toBeUndefined();
    });
  });

  it("orderId dedup scopes by applicationId — same orderId under different apps do not collide", async () => {
    // applicationId is packageName for Google. Two different apps
    // owned by the same project config would be a misconfiguration,
    // but if it ever happens the secondary key must not cross that
    // boundary.
    const response = (orderId: string) =>
      JSON.stringify({
        orderId,
        productLineItem: [{ productId: "pro_monthly" }],
      });

    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        applicationId: "com.app.one",
        remoteId: "token_app_one",
        remoteResponse: response("GPA.same-order-id"),
      }),
    });
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        applicationId: "com.app.two",
        remoteId: "token_app_two",
        remoteResponse: response("GPA.same-order-id"),
      }),
    });

    expect(db.purchaseCount()).toBe(2);
  });

  it("failed verify + successful re-verify under same remoteId yields one row with the final state", async () => {
    // Simulates: transient Google 5xx → persistFailedGoogleReceipt
    // saves INAUTHENTIC; retry succeeds → success path patches the
    // same row back to ENTITLED. Stats must not double-count.
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: TOKEN,
        state: HarmonizedPurchaseState.INAUTHENTIC,
        isValid: false,
      }),
    });
    await savePurchaseInternal({
      ctx,
      ...buildArgs({
        remoteId: TOKEN,
        state: HarmonizedPurchaseState.ENTITLED,
        isValid: true,
      }),
    });

    expect(db.purchaseCount()).toBe(1);

    const rows = await db.query("purchases").collect();
    expect(rows[0]?.state).toBe(HarmonizedPurchaseState.ENTITLED);
    expect(rows[0]?.isValid).toBe(true);

    const stats = await readPurchaseStats(ctx, PROJECT_ID as never);
    expect(stats.total).toBe(1);
    expect(stats.valid).toBe(1);
    expect(stats.invalid).toBe(0);
  });
});

describe("savePurchaseInternal — persistIfChanged", () => {
  it("leaves an unchanged verdict untouched and still writes a changed one", async () => {
    const db = new MemDb();
    db.seedOrg(ORG_ID);
    db.seedProject(PROJECT_ID, ORG_ID);
    const ctx = makeCtx(db);
    const horizon = buildArgs({
      store: "horizon",
      remoteId: "viewer:premium",
      requestData: { store: "horizon", userId: "viewer", sku: "premium" },
      remoteResponse: JSON.stringify({ success: true, sku: "premium" }),
    });
    await savePurchaseInternal({ ctx, ...horizon });
    await savePurchaseInternal({ ctx, ...horizon, persistIfChanged: true });
    // A moving store body with the same verdict is still a read.
    await savePurchaseInternal({
      ctx,
      ...horizon,
      persistIfChanged: true,
      remoteResponse: JSON.stringify({
        success: true,
        sku: "premium",
        grantTimeMs: 1,
      }),
    });
    let [row] = await db.query("purchases").collect();
    expect(db.purchaseCount()).toBe(1);
    expect(row.updatedAt).toBeUndefined();

    await savePurchaseInternal({
      ctx,
      ...horizon,
      persistIfChanged: true,
      state: HarmonizedPurchaseState.INAUTHENTIC,
      isValid: false,
      remoteResponse: JSON.stringify({ success: false, sku: "premium" }),
    });
    [row] = await db.query("purchases").collect();
    expect(row).toMatchObject({
      state: HarmonizedPurchaseState.INAUTHENTIC,
      isValid: false,
    });
    expect(row.updatedAt).toEqual(expect.any(Number));
  });
});

describe("savePurchaseInternal — Amazon recheck metadata", () => {
  it("refreshes lifecycle metadata even when the entitlement verdict is unchanged", async () => {
    const db = new MemDb();
    db.seedOrg(ORG_ID);
    db.seedProject(PROJECT_ID, ORG_ID);
    const ctx = makeCtx(db);
    const body = {
      productId: "premium",
      productType: "ENTITLED",
      receiptId: "receipt",
      purchaseDate: 1,
      cancelDate: null,
    };
    const amazon = buildArgs({
      store: "amazon",
      remoteId: "sandbox:store-alice:receipt",
      requestData: {
        store: "amazon",
        userId: "store-alice",
        receiptId: "receipt",
        sandbox: true,
      },
      remoteResponse: JSON.stringify(body),
      environment: "Sandbox",
    });
    await savePurchaseInternal({ ctx, ...amazon });
    const [before] = await db.query("purchases").collect();
    expect(before.nextAmazonReconcileAt).toEqual(expect.any(Number));

    await savePurchaseInternal({
      ctx,
      ...amazon,
      persistIfChanged: true,
      remoteResponse: JSON.stringify({ ...body, renewalDate: 2 }),
    });
    const [after] = await db.query("purchases").collect();
    expect(after.nextAmazonReconcileAt).toEqual(expect.any(Number));
    expect(after._id).toBe(before._id);
    expect(after.isValid).toBe(true);
    expect(after.remoteResponse).toBe(
      JSON.stringify({ ...body, renewalDate: 2 }),
    );
    expect(after.updatedAt).toEqual(expect.any(Number));
  });
});
