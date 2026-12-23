import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { compareValues } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { accessAt } from "./accessHistory";
import { addSubscriptionToCohorts, type CohortBucket } from "./revenueCohorts";
import { normalizeAppleAsn } from "../webhooks/shared";
import { HarmonizedPurchaseState } from "../purchases/purchaseState";
import { hmacSha256Hex } from "../utils/sha256";
import {
  applySubscriptionEventHandler,
  bindSubscriptionToUserHandler,
  rebindSubscriptionToUserHandler,
  drainSubscriptionUserErasurePage,
  buildVerifiedSubscriptionSnapshot,
  getCurrentProductIdByTokenHandler,
  getSourceProductIdByTokenHandler,
  mergeVerifiedSubscriptionSnapshot,
  recordVerifiedSubscriptionHandler,
  persistSubscriptionSnapshot,
} from "./internal";

type Row = Record<string, unknown> & { _id: string; _creationTime: number };

class MemQuery {
  constructor(private rows: Row[]) {}

  withIndex(_name: string, cb?: (q: IndexBuilder) => IndexBuilder): MemQuery {
    if (!cb) return this;
    const builder = new IndexBuilder();
    cb(builder);
    return new MemQuery(
      this.rows.filter((row) =>
        builder.predicates.every((predicate) => predicate(row)),
      ),
    );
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

  async paginate(options: { numItems: number; cursor: string | null }) {
    const key = (row: Row) => [row._creationTime, row._id];
    const boundary =
      options.cursor === null ? null : JSON.parse(options.cursor);
    const ordered = [...this.rows].sort((a, b) =>
      compareValues(key(a), key(b)),
    );
    const remaining = ordered.filter(
      (row) => boundary === null || compareValues(key(row), boundary) > 0,
    );
    const page = remaining.slice(0, options.numItems);
    return {
      page: structuredClone(page),
      isDone: page.length === remaining.length,
      continueCursor: page.length
        ? JSON.stringify(key(page[page.length - 1]))
        : (options.cursor ?? ""),
    };
  }

  async take(count: number): Promise<Row[]> {
    return this.rows.slice(0, count);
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

  constructor() {
    this.table("organizations").set("organizations_seed_1", {
      _id: "organizations_seed_1",
      _creationTime: Date.now(),
    });
    this.table("projects").set("projects_seed_1", {
      _id: "projects_seed_1",
      _creationTime: Date.now(),
      organizationId: "organizations_seed_1",
    });
  }

  private table(name: string): Map<string, Row> {
    let table = this.tables.get(name);
    if (!table) {
      table = new Map();
      this.tables.set(name, table);
    }
    return table;
  }

  query(tableName: string): MemQuery {
    return new MemQuery([...this.table(tableName).values()]);
  }

  async insert(
    tableName: string,
    doc: Record<string, unknown>,
  ): Promise<string> {
    const id = `${tableName}_${++this.counter}`;
    this.table(tableName).set(id, {
      ...doc,
      _id: id,
      _creationTime: Date.now() + this.counter / 1_000,
    });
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
  }

  rows(tableName: string): Row[] {
    return [...this.table(tableName).values()];
  }

  seedProduct(doc: {
    projectId: string;
    platform: "IOS" | "Android";
    productId: string;
    billingPeriod?: string;
  }): void {
    this.table("products").set(`products_${++this.counter}`, {
      _id: `products_${this.counter}`,
      _creationTime: Date.now(),
      ...doc,
    });
  }
}

function makeCtx(db: MemDb) {
  return { db, scheduler: { runAfter: async () => null } } as never;
}

const PROJECT_ID = "projects_seed_1";
const TOKEN = "purchase_token_1";

describe("entitlement events across the expiry deadline", () => {
  it.each([false, true])(
    "revokes once when the clock expires before notifications (cancel first: %s)",
    async (cancelFirst) => {
      vi.useFakeTimers();
      try {
        vi.setSystemTime(1_000);
        const db = new MemDb();
        const started = await seedWebhookEvent(db, {
          type: "SubscriptionStarted",
          notificationId: "clock-start",
          occurredAt: 1_000,
        });
        await db.patch(started, { expiresAt: 2_000, renewsAt: 2_000 });
        await applySubscriptionEventHandler(makeCtx(db), {
          projectId: PROJECT_ID as never,
          eventId: started as never,
        });
        await bindSubscriptionToUserHandler(makeCtx(db), {
          projectId: PROJECT_ID as never,
          purchaseToken: TOKEN,
          userId: "clock-user",
        });
        vi.setSystemTime(3_000);
        if (cancelFirst) {
          const canceled = await seedWebhookEvent(db, {
            type: "SubscriptionStarted",
            notificationId: "clock-cancel",
            occurredAt: 2_500,
          });
          await db.patch(canceled, {
            type: "SubscriptionCanceled",
            expiresAt: 2_000,
            renewsAt: undefined,
            willRenew: false,
          });
          await applySubscriptionEventHandler(makeCtx(db), {
            projectId: PROJECT_ID as never,
            eventId: canceled as never,
          });
        }
        const expired = await seedWebhookEvent(db, {
          type: "SubscriptionExpired",
          notificationId: "clock-expire",
          occurredAt: 3_000,
        });
        await db.patch(expired, { expiresAt: 2_000 });
        const args = {
          projectId: PROJECT_ID as never,
          eventId: expired as never,
        };
        await applySubscriptionEventHandler(makeCtx(db), args);
        await applySubscriptionEventHandler(makeCtx(db), args);
        expect(
          db
            .rows("commerceEvents")
            .filter((row) => String(row.eventType).startsWith("entitlement."))
            .map((row) => row.eventType),
        ).toEqual(["entitlement.granted", "entitlement.revoked"]);
      } finally {
        vi.useRealTimers();
      }
    },
  );
});

async function seedWebhookEvent(
  db: MemDb,
  args: {
    type:
      | "SubscriptionStarted"
      | "SubscriptionRenewed"
      | "SubscriptionExpired"
      | "SubscriptionProductChanged";
    notificationId: string;
    occurredAt: number;
    platform?: "IOS" | "Android";
    productId?: string;
    environment?: "Production" | "Sandbox";
  },
): Promise<string> {
  const platform = args.platform ?? "Android";
  return await db.insert("webhookEvents", {
    projectId: PROJECT_ID,
    type: args.type,
    source:
      platform === "IOS"
        ? "AppleAppStoreServerNotificationsV2"
        : "GooglePlayRealTimeDeveloperNotifications",
    platform,
    environment: args.environment ?? "Production",
    purchaseToken: TOKEN,
    sourceNotificationId: args.notificationId,
    productId: args.productId ?? "premium_monthly",
    subscriptionState:
      args.type === "SubscriptionExpired" ? "Expired" : "Active",
    expiresAt: 1_800_000_000_000,
    renewsAt: 1_800_000_000_000,
    currency: "USD",
    priceAmountMicros: 9_990_000,
    occurredAt: args.occurredAt,
    receivedAt: args.occurredAt,
  });
}

describe("subscription erasure across replacement tokens", () => {
  it.each([false, true])(
    "reconciles a granted successor without restoring erased identities (successor erasure requested: %s)",
    async (successorErased) => {
      const db = new MemDb();
      const ctx = makeCtx(db);
      const hashKey = "erasure-test-key";
      await db.patch(PROJECT_ID, { userErasureHashKey: hashKey });
      async function erasureJob(userId: string): Promise<string> {
        return db.insert("subscriptionUserErasureJobs", {
          projectId: PROJECT_ID,
          userId,
          userIdHash: await hmacSha256Hex(hashKey, userId),
          status: "queued",
          subscriptionsErased: 0,
          commerceEventsErased: 0,
        });
      }
      await recordVerifiedSubscriptionHandler(ctx, {
        projectId: PROJECT_ID as never,
        platform: "Android",
        purchaseToken: TOKEN,
        productId: "premium_monthly",
        purchaseState: "ENTITLED",
      });
      await bindSubscriptionToUserHandler(ctx, {
        projectId: PROJECT_ID as never,
        purchaseToken: TOKEN,
        userId: "erased-owner",
      });
      await drainSubscriptionUserErasurePage(
        ctx,
        (await erasureJob("erased-owner")) as never,
      );
      const startedId = await seedWebhookEvent(db, {
        type: "SubscriptionStarted",
        notificationId: "successor-granted",
        occurredAt: 1_000,
      });
      await db.patch(startedId, {
        purchaseToken: "replacement",
        expiresAt: Date.now() + 60_000,
      });
      await applySubscriptionEventHandler(ctx, {
        projectId: PROJECT_ID as never,
        eventId: startedId as never,
      });
      await bindSubscriptionToUserHandler(ctx, {
        projectId: PROJECT_ID as never,
        purchaseToken: "replacement",
        userId: "successor-owner",
      });
      const grant = db
        .rows("commerceEvents")
        .find((event) => event.eventType === "entitlement.granted");
      expect(grant?.userId).toBe("successor-owner");

      const successorErasureJob = successorErased
        ? await erasureJob("successor-owner")
        : undefined;
      // A destination exists so an emitted revocation would be delivered;
      // none is, which is the point of the assertions below.
      await db.insert("outboundDestinations", {
        projectId: PROJECT_ID,
        enabled: true,
        eventTypes: ["entitlement.revoked"],
      });
      const linkedId = await seedWebhookEvent(db, {
        type: "SubscriptionProductChanged",
        notificationId: "late-erased-link",
        occurredAt: 2_000,
      });
      await db.patch(linkedId, {
        purchaseToken: "replacement",
        linkedPurchaseToken: TOKEN,
      });
      const args = {
        projectId: PROJECT_ID as never,
        eventId: linkedId as never,
      };
      await applySubscriptionEventHandler(ctx, args);
      await applySubscriptionEventHandler(ctx, args);

      // The erased owner was unlinked, not the subscription. The successor
      // bound the replacement token afterwards, so that live association
      // survives the merge and nothing is revoked.
      expect(db.rows("subscriptions")).toHaveLength(1);
      expect(db.rows("subscriptions")[0].accountErased).toBeUndefined();
      expect(db.rows("subscriptions")[0].userId).toBe("successor-owner");
      expect(
        db
          .rows("commerceEvents")
          .filter((event) => event.eventType === "entitlement.revoked"),
      ).toEqual([]);
      expect(db.rows("outboundDeliveries")).toEqual([]);
      if (successorErased) {
        await drainSubscriptionUserErasurePage(
          ctx,
          successorErasureJob as never,
        );
        expect(
          db.rows("commerceEvents").some((event) => event.userId !== undefined),
        ).toBe(false);
      }
      expect(
        JSON.stringify(
          [...db.tables.values()].map((rows) => [...rows.values()]),
        ),
      ).not.toContain("erased-owner");
    },
  );

  it.each([
    { erasedToken: TOKEN, successorExists: false, boundToken: undefined },
    { erasedToken: TOKEN, successorExists: true, boundToken: undefined },
    { erasedToken: TOKEN, successorExists: true, boundToken: "replacement" },
    { erasedToken: "replacement", successorExists: true, boundToken: TOKEN },
  ])(
    "merges an erased record without dropping a live binding: %j",
    async (testCase) => {
      const db = new MemDb();
      const ctx = makeCtx(db);
      for (const purchaseToken of testCase.successorExists
        ? [TOKEN, "replacement"]
        : [TOKEN]) {
        const id = await recordVerifiedSubscriptionHandler(ctx, {
          projectId: PROJECT_ID as never,
          platform: "Android",
          purchaseToken,
          productId: "premium_monthly",
          purchaseState: "ENTITLED",
          subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
        });
        if (purchaseToken === testCase.erasedToken)
          await db.patch(id!, { accountErased: true });
        if (purchaseToken === testCase.boundToken)
          await bindSubscriptionToUserHandler(ctx, {
            projectId: PROJECT_ID as never,
            purchaseToken,
            userId: "linked-owner",
          });
      }
      const eventId = await seedWebhookEvent(db, {
        type: "SubscriptionStarted",
        notificationId: "erased-replacement",
        occurredAt: Date.now(),
      });
      await db.patch(eventId, {
        purchaseToken: "replacement",
        linkedPurchaseToken: TOKEN,
      });
      await applySubscriptionEventHandler(ctx, {
        projectId: PROJECT_ID as never,
        eventId: eventId as never,
      });

      expect(db.rows("subscriptions")).toHaveLength(1);
      const merged = db.rows("subscriptions")[0];
      expect(merged.purchaseToken).toBe("replacement");
      // The merge must not attribute the record to anyone who did not bind it,
      // and it must not revoke the binder who did.
      expect(
        db
          .rows("commerceEvents")
          .every(
            (event) =>
              event.userId === undefined || event.userId === "linked-owner",
          ),
      ).toBe(true);
      expect(
        db
          .rows("commerceEvents")
          .some((event) => event.eventType === "entitlement.revoked"),
      ).toBe(false);
      if (testCase.boundToken) {
        // A live binding on either side is a later association than the erasure,
        // so it survives and the marker does not carry.
        expect(merged.userId).toBe("linked-owner");
        expect(merged.accountErased).toBeUndefined();
      } else {
        expect(merged.userId).toBeUndefined();
        expect(merged.accountErased).toBe(true);
        // Unowned again, so the record can be associated with someone new.
        expect(
          await bindSubscriptionToUserHandler(ctx, {
            projectId: PROJECT_ID as never,
            purchaseToken: "replacement",
            userId: "new-owner",
          }),
        ).not.toBeNull();
        expect(db.rows("subscriptions")[0].accountErased).toBeUndefined();
      }
    },
  );
});

describe("bindSubscriptionToUser amount handling", () => {
  it("does not repeat an amount the webhook already reported", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    const eventId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "message-webhook-first",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: eventId as never,
    });
    const afterWebhook = db
      .rows("commerceEvents")
      .filter((row) => row.amountMicros !== undefined).length;

    await bindSubscriptionToUserHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      purchaseToken: TOKEN,
      userId: "user_1",
    });

    const priced = db
      .rows("commerceEvents")
      .filter((row) => row.amountMicros !== undefined);
    // The bind grant correlates an existing purchase to a user; it is not a
    // second billing, so the count must not move.
    expect(priced.length).toBe(afterWebhook);
    expect(db.rows("commerceEvents").at(-1)?.eventType).toBe(
      "entitlement.granted",
    );
    expect(db.rows("commerceEvents").at(-1)?.amountMicros).toBeUndefined();
  });
});

describe("applySubscriptionEventHandler", () => {
  beforeEach(() => {
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Commerce Protocol's `whenNoPriorStoreEvent` turns on store history, not on
  // whether a record exists — a purchase learned from a client receipt but
  // never from the store still begins the story. That distinction lives here,
  // in the override, and nowhere in the state machine, so it is tested here.
  it("starts rather than recovers when a record exists with no store history", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    // A client receipt created this row; no store notification ever touched it,
    // so it carries no lastEventId.
    await db.insert("subscriptions", {
      projectId: PROJECT_ID,
      platform: "Android",
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      state: "Unknown",
      willRenew: true,
      updatedAt: 0,
    });
    const eventId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "message-first-store-event",
      occurredAt: 1_000,
    });

    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: eventId as never,
    });
    // Assert on what was emitted, not what the handler returned: the override
    // applies to the commerce event, while the return value carries the state
    // machine's own transition.
    expect(db.rows("commerceEvents").map((row) => row.eventType)).toContain(
      "subscription.started",
    );
  });

  it.each([["SubscriptionPriceChange"], ["SubscriptionDeferred"]])(
    "emits no commerce event when %s is the first store event for a receipt-bootstrapped row",
    async (storeEventType) => {
      // store-event-mapping.json pins whenNoPriorStoreEvent -> event: null for
      // price changes and deferrals: with no earlier store event there is no
      // baseline the event could describe.
      const db = new MemDb();
      db.seedProduct({
        projectId: PROJECT_ID,
        platform: "Android",
        productId: "premium_monthly",
        billingPeriod: "P1M",
      });
      await db.insert("subscriptions", {
        projectId: PROJECT_ID,
        platform: "Android",
        purchaseToken: TOKEN,
        productId: "premium_monthly",
        state: "Active",
        expiresAt: 9_999_999_999_999,
        willRenew: true,
        updatedAt: 0,
      });
      const eventId = await seedWebhookEvent(db, {
        type: storeEventType as never,
        notificationId: `message-${storeEventType}`,
        occurredAt: 1_000,
      });

      await applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: eventId as never,
      });
      expect(db.rows("commerceEvents")).toEqual([]);
    },
  );

  // Rows written before `lastEventOccurredAt` existed carry only `lastEventId`,
  // so the timestamp guard cannot judge them. Both of its fallbacks protect a
  // money path: a redelivery re-applies the transition and books it twice.
  it.each([
    ["the same event redelivered", "message-legacy", 500, "Expired"],
    ["an older event arriving late", "message-older", 200, "Expired"],
  ])(
    "drops %s against a legacy row",
    async (_name, notificationId, occurredAt, expected) => {
      const db = new MemDb();
      db.seedProduct({
        projectId: PROJECT_ID,
        platform: "Android",
        productId: "premium_monthly",
        billingPeriod: "P1M",
      });
      const priorId = await seedWebhookEvent(db, {
        type: "SubscriptionExpired",
        notificationId: "message-legacy",
        occurredAt: 500,
      });
      await db.insert("subscriptions", {
        projectId: PROJECT_ID,
        platform: "Android",
        purchaseToken: TOKEN,
        productId: "premium_monthly",
        state: "Expired",
        willRenew: false,
        lastEventId: priorId,
        updatedAt: 0,
      });
      const replayId =
        notificationId === "message-legacy"
          ? priorId
          : await seedWebhookEvent(db, {
              type: "SubscriptionStarted",
              notificationId,
              occurredAt,
            });

      await expect(
        applySubscriptionEventHandler(makeCtx(db), {
          projectId: PROJECT_ID as never,
          eventId: replayId as never,
        }),
      ).resolves.toMatchObject({ transition: null });
      expect(db.rows("subscriptions")).toMatchObject([{ state: expected }]);
      expect(db.rows("commerceEvents")).toEqual([]);
    },
  );

  it("recovers when the record already has store history", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    const priorId = await seedWebhookEvent(db, {
      type: "SubscriptionExpired",
      notificationId: "message-prior",
      occurredAt: 500,
    });
    await db.insert("subscriptions", {
      projectId: PROJECT_ID,
      platform: "Android",
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      state: "Expired",
      willRenew: false,
      lastEventId: priorId,
      updatedAt: 0,
    });
    const eventId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "message-after-history",
      occurredAt: 1_000,
    });

    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: eventId as never,
    });
    expect(db.rows("commerceEvents").map((row) => row.eventType)).toContain(
      "subscription.recovered",
    );
  });

  it("applies a recorded-but-unapplied event exactly once on redelivery", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    const eventId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "message-a",
      occurredAt: 1_000,
    });
    const args = {
      projectId: PROJECT_ID as never,
      eventId: eventId as never,
    };

    await expect(
      applySubscriptionEventHandler(makeCtx(db), args),
    ).resolves.toMatchObject({ transition: "Started", active: true });
    const appliedAt = db.rows("webhookEvents")[0]?.appliedAt;

    await expect(
      applySubscriptionEventHandler(makeCtx(db), args),
    ).resolves.toMatchObject({ transition: null, active: true });
    expect(db.rows("webhookEvents")[0]?.appliedAt).toBe(appliedAt);
    expect(db.rows("subscriptions")).toMatchObject([
      { state: "Active", lastEventId: eventId },
    ]);
    expect(db.rows("subscriptionStats")).toMatchObject([
      { activeSubs: 1, mrrMicros: 9_990_000 },
    ]);
  });

  it("applies distinct same-timestamp events without replaying the old one", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "message-a",
      occurredAt: 1_000,
    });
    const expiredId = await seedWebhookEvent(db, {
      type: "SubscriptionExpired",
      notificationId: "message-b",
      occurredAt: 1_000,
    });

    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: expiredId as never,
    });
    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: startedId as never,
      }),
    ).resolves.toMatchObject({ transition: null, active: false });

    expect(db.rows("subscriptions")).toMatchObject([
      { state: "Expired", lastEventId: expiredId },
    ]);
    expect(db.rows("subscriptionStats")).toMatchObject([
      { activeSubs: 0, mrrMicros: 0 },
    ]);
  });

  it("uses ingestion order to backfill a same-timestamp legacy event", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "legacy-a",
      occurredAt: 1_000,
    });
    const expiredId = await seedWebhookEvent(db, {
      type: "SubscriptionExpired",
      notificationId: "legacy-b",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: expiredId as never,
    });
    await db.patch(startedId, { appliedAt: undefined });

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: startedId as never,
      }),
    ).resolves.toMatchObject({ transition: null, active: false });

    expect(
      db.rows("webhookEvents").find((row) => row._id === startedId),
    ).toHaveProperty("appliedAt", Date.now());
    expect(db.rows("subscriptions")).toMatchObject([
      { state: "Expired", lastEventId: expiredId },
    ]);
    expect(db.rows("subscriptionStats")).toMatchObject([
      { activeSubs: 0, mrrMicros: 0 },
    ]);
  });

  it("keeps durable ordering after the previous webhook row is pruned", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "newer",
      occurredAt: 2_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    await db.delete(startedId);
    const staleId = await seedWebhookEvent(db, {
      type: "SubscriptionExpired",
      notificationId: "older",
      occurredAt: 1_000,
    });

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: staleId as never,
      }),
    ).resolves.toMatchObject({ transition: null, active: true });
    expect(db.rows("subscriptions")).toMatchObject([
      {
        state: "Active",
        lastEventOccurredAt: 2_000,
        lastEventSourceNotificationId: "newer",
      },
    ]);
  });

  it("does not grant entitlement for an already-expired start event", async () => {
    const db = new MemDb();
    const eventId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "expired-start",
      occurredAt: 1_000,
    });
    await db.patch(eventId, { expiresAt: Date.now() - 1 });

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: eventId as never,
      }),
    ).resolves.toMatchObject({ transition: "Started", active: false });
    expect(db.rows("commerceEvents").map((row) => row.eventType)).toEqual([
      "subscription.started",
    ]);
  });

  it("records one-time events without creating subscription commerce", async () => {
    const db = new MemDb();
    const eventId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "one-time",
      occurredAt: 1_000,
    });
    await db.patch(eventId, { productKind: "one_time" });

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: eventId as never,
      }),
    ).resolves.toEqual({ transition: null, active: false });
    expect(db.rows("subscriptions")).toHaveLength(0);
    expect(db.rows("commerceEvents")).toHaveLength(0);
  });

  it("keeps an Apple renewal preference separate from the active product", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "IOS",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "apple-started",
      occurredAt: 1_000,
      platform: "IOS",
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const changedId = await seedWebhookEvent(db, {
      type: "SubscriptionProductChanged",
      notificationId: "apple-next-product",
      occurredAt: 2_000,
      platform: "IOS",
      productId: "premium_yearly",
    });
    await db.patch(changedId, { priceAmountMicros: 99_990_000 });

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: changedId as never,
      }),
    ).resolves.toMatchObject({ transition: "ProductChanged", active: true });
    expect(db.rows("subscriptions")).toMatchObject([
      {
        productId: "premium_monthly",
        platform: "IOS",
        priceAmountMicros: 9_990_000,
      },
    ]);
    expect(db.rows("commerceEvents").at(-1)).toMatchObject({
      eventType: "subscription.product_changed",
      productId: "premium_yearly",
      amountMicros: 99_990_000,
      subscription: { productId: "premium_monthly" },
    });
    await db.delete(changedId);

    await bindSubscriptionToUserHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      purchaseToken: TOKEN,
      userId: "user-1",
    });
    expect(db.rows("commerceEvents").at(-1)).toMatchObject({
      eventType: "entitlement.granted",
      productId: "premium_monthly",
      userId: "user-1",
    });
    expect(db.rows("commerceEvents").at(-1)?.amountMicros).toBeUndefined();

    const renewedId = await seedWebhookEvent(db, {
      type: "SubscriptionRenewed",
      notificationId: "apple-renewed-on-new-product",
      occurredAt: 3_000,
      platform: "IOS",
      productId: "premium_yearly",
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: renewedId as never,
    });
    expect(db.rows("commerceEvents").at(-1)).toMatchObject({
      eventType: "subscription.renewed",
      productId: "premium_yearly",
      previousProductId: "premium_monthly",
      userId: "user-1",
    });
  });

  it("applies an Apple upgrade product immediately", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "apple-started",
      occurredAt: 1_000,
      platform: "IOS",
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const changedId = await seedWebhookEvent(db, {
      type: "SubscriptionProductChanged",
      notificationId: "apple-upgrade",
      occurredAt: 2_000,
      platform: "IOS",
      productId: "premium_yearly",
    });
    await db.patch(changedId, { effectiveImmediately: true });

    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: changedId as never,
    });

    expect(db.rows("subscriptions")[0]).toMatchObject({
      productId: "premium_yearly",
      lastEventId: changedId,
    });
  });

  it("includes the previous product for an applied Google item change", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-started",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const changedId = await seedWebhookEvent(db, {
      type: "SubscriptionProductChanged",
      notificationId: "google-item-change",
      occurredAt: 2_000,
      productId: "premium_yearly",
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: changedId as never,
    });

    expect(db.rows("commerceEvents").at(-1)).toMatchObject({
      eventType: "subscription.product_changed",
      previousProductId: "premium_monthly",
      productId: "premium_yearly",
      subscription: { productId: "premium_yearly" },
    });
  });

  it("does not guess a product for a multi-item Google change", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-bundle-started",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const changedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionProductChanged",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: TOKEN,
      productKind: "subscription",
      sourceNotificationId: "google-bundle-change",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: changedId as never,
      }),
    ).resolves.toMatchObject({ transition: null, active: true });
    expect(db.rows("subscriptions")[0]).toMatchObject({
      productId: "premium_monthly",
      lastEventId: changedId,
      lastEventOccurredAt: 2_000,
    });
    expect(db.rows("commerceEvents")).toHaveLength(1);

    const delayedId = await seedWebhookEvent(db, {
      type: "SubscriptionExpired",
      notificationId: "google-delayed-expiry",
      occurredAt: 1_500,
    });
    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: delayedId as never,
      }),
    ).resolves.toMatchObject({ transition: null, active: true });
    expect(db.rows("subscriptions")[0]).toMatchObject({
      state: "Active",
      lastEventId: changedId,
    });
  });

  it("moves a Google replacement flow onto the linked token row", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-old-token",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const changedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionProductChanged",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_yearly",
      subscriptionState: "Active",
      sourceNotificationId: "google-new-token",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: changedId as never,
    });

    expect(db.rows("subscriptions")).toHaveLength(1);
    expect(db.rows("subscriptions")[0]).toMatchObject({
      purchaseToken: "purchase_token_2",
      productId: "premium_yearly",
    });
    expect(db.rows("commerceEvents").at(-1)).toMatchObject({
      eventType: "subscription.product_changed",
      previousProductId: "premium_monthly",
      productId: "premium_yearly",
    });
  });

  it("classifies a linked Google purchase with a new product as a change", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-linked-start-old",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const replacementId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionStarted",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_yearly",
      subscriptionState: "Active",
      sourceNotificationId: "google-linked-start-new",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: replacementId as never,
      }),
    ).resolves.toMatchObject({ transition: "ProductChanged", active: true });

    expect(
      db
        .rows("commerceEvents")
        .filter((event) => event.sourceEventId === replacementId),
    ).toEqual([
      expect.objectContaining({
        eventType: "subscription.product_changed",
        previousProductId: "premium_monthly",
        productId: "premium_yearly",
      }),
    ]);
  });

  it("defers a same-product token handoff until the replacement renews", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-deferred-start-old",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const handoffId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionStarted",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_monthly",
      subscriptionState: "Active",
      sourceNotificationId: "google-deferred-token-handoff",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });
    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: handoffId as never,
      }),
    ).resolves.toMatchObject({ transition: null, active: true });
    expect(
      db
        .rows("commerceEvents")
        .filter((event) => event.sourceEventId === handoffId),
    ).toEqual([]);

    const predecessorExpiryId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionExpired",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_monthly",
      subscriptionState: "Expired",
      expiresAt: 2_500,
      sourceNotificationId: "google-deferred-predecessor-expired",
      occurredAt: 2_500,
      receivedAt: 2_500,
    });
    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: predecessorExpiryId as never,
      }),
    ).resolves.toMatchObject({ transition: null, active: true });
    expect(db.rows("subscriptions")).toHaveLength(1);
    expect(db.rows("subscriptions")[0]).toMatchObject({
      purchaseToken: "purchase_token_2",
      state: "Active",
    });
    expect(
      db
        .rows("commerceEvents")
        .filter((event) => event.sourceEventId === predecessorExpiryId),
    ).toEqual([]);
    expect(db.rows("subscriptionTokenAliases")).toMatchObject([
      {
        purchaseToken: TOKEN,
        successorPurchaseToken: "purchase_token_2",
      },
    ]);

    const successor = db.rows("subscriptions")[0];
    const statsBeforeStaleVerification = structuredClone(
      db.rows("subscriptionStats"),
    );
    await expect(
      recordVerifiedSubscriptionHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        platform: "Android",
        purchaseToken: TOKEN,
        productId: "stale_monthly",
        purchaseState: "ENTITLED",
        subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
        expiresAt: 2_600,
        willRenew: false,
      }),
    ).resolves.toBe(successor._id);
    expect(db.rows("subscriptions")).toMatchObject([
      {
        _id: successor._id,
        purchaseToken: "purchase_token_2",
        productId: "premium_monthly",
        state: "Active",
      },
    ]);
    expect(db.rows("subscriptionStats")).toEqual(statsBeforeStaleVerification);

    await expect(
      bindSubscriptionToUserHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        purchaseToken: TOKEN,
        userId: "user-after-handoff",
      }),
    ).resolves.toBe(successor._id);
    expect(db.rows("subscriptions")).toMatchObject([
      {
        _id: successor._id,
        purchaseToken: "purchase_token_2",
        userId: "user-after-handoff",
      },
    ]);
    expect(db.rows("subscriptions")).toHaveLength(1);

    const renewalId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionRenewed",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_yearly",
      subscriptionState: "Active",
      sourceNotificationId: "google-deferred-first-renewal",
      occurredAt: 3_000,
      receivedAt: 3_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: renewalId as never,
    });

    expect(db.rows("subscriptions")[0]).toMatchObject({
      purchaseToken: "purchase_token_2",
      productId: "premium_yearly",
    });
    expect(
      db
        .rows("commerceEvents")
        .filter((event) => event.sourceEventId === renewalId),
    ).toEqual([
      expect.objectContaining({
        eventType: "subscription.renewed",
        previousProductId: "premium_monthly",
        productId: "premium_yearly",
      }),
    ]);
  });

  it("resolves predecessor aliases beyond 32 replacement hops", async () => {
    const db = new MemDb();
    const hopCount = 40;
    for (let index = 0; index < hopCount; index += 1) {
      await db.insert("subscriptionTokenAliases", {
        projectId: PROJECT_ID,
        purchaseToken: `token_${index}`,
        successorPurchaseToken: `token_${index + 1}`,
        predecessorProductId:
          index === 0 ? "premium_monthly" : "premium_yearly",
        createdAt: index,
        updatedAt: index,
      });
    }
    const subscriptionId = await db.insert("subscriptions", {
      projectId: PROJECT_ID,
      purchaseToken: `token_${hopCount}`,
      productKind: "subscription",
      productId: "premium_yearly",
      platform: "Android",
      state: "Active",
      expiresAt: 1_900_000_000_000,
      willRenew: true,
      startedAt: 1,
      updatedAt: 1,
    });
    await db.insert("subscriptions", {
      projectId: PROJECT_ID,
      purchaseToken: "token_20",
      productKind: "subscription",
      productId: "stale_intermediate",
      platform: "Android",
      state: "Expired",
      expiresAt: 2_000,
      willRenew: false,
      startedAt: 1,
      updatedAt: 1,
    });
    const expiredId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionExpired",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "token_0",
      productKind: "subscription",
      productId: "premium_monthly",
      sourceNotificationId: "old-chain-expired",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });

    await expect(
      getSourceProductIdByTokenHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        purchaseToken: "token_0",
      }),
    ).resolves.toBe("premium_monthly");
    await expect(
      getCurrentProductIdByTokenHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        purchaseToken: "token_0",
      }),
    ).resolves.toBe("premium_yearly");

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: expiredId as never,
      }),
    ).resolves.toEqual({
      transition: null,
      active: true,
      subscriptionId,
    });
    expect(db.rows("subscriptions")).toHaveLength(2);
    expect(
      db.rows("subscriptions").find((row) => row._id === subscriptionId),
    ).toMatchObject({
      purchaseToken: `token_${hopCount}`,
      productId: "premium_yearly",
      state: "Active",
    });
    expect(db.rows("commerceEvents")).toEqual([]);
  });

  it("emits predecessor refunds and revocations without deactivating the successor", async () => {
    const db = new MemDb();
    const subscriptionId = await db.insert("subscriptions", {
      projectId: PROJECT_ID,
      purchaseToken: "current_token",
      productKind: "subscription",
      productId: "premium_yearly",
      platform: "Android",
      state: "Active",
      expiresAt: 1_900_000_000_000,
      willRenew: true,
      startedAt: 1,
      updatedAt: 1,
    });
    await db.insert("subscriptionTokenAliases", {
      projectId: PROJECT_ID,
      purchaseToken: "old_token",
      successorPurchaseToken: "current_token",
      predecessorProductId: "premium_monthly",
      createdAt: 1,
      updatedAt: 1,
    });

    const cases = [
      ["PurchaseRefunded", "Refunded", "subscription.refunded"],
      ["SubscriptionRevoked", "Revoked", "subscription.revoked"],
    ] as const;
    for (const [type, transition, eventType] of cases) {
      const eventId = await db.insert("webhookEvents", {
        projectId: PROJECT_ID,
        type,
        source: "GooglePlayRealTimeDeveloperNotifications",
        platform: "Android",
        environment: "Production",
        purchaseToken: "old_token",
        productKind: "subscription",
        productId: "premium_monthly",
        sourceNotificationId: `old-token-${type}`,
        occurredAt: 2_000,
        receivedAt: 2_000,
      });
      await expect(
        applySubscriptionEventHandler(makeCtx(db), {
          projectId: PROJECT_ID as never,
          eventId: eventId as never,
        }),
      ).resolves.toEqual({ transition, active: true, subscriptionId });
      expect(
        db
          .rows("commerceEvents")
          .filter((event) => event.sourceEventId === eventId)
          .map((event) => [
            event.eventType,
            event.productId,
            (event.subscription as { state?: string } | undefined)?.state,
            event.entitlementActive,
          ]),
      ).toEqual([[eventType, "premium_monthly", transition, false]]);
    }
    expect(db.rows("subscriptions")).toMatchObject([
      {
        purchaseToken: "current_token",
        productId: "premium_yearly",
        state: "Active",
      },
    ]);
  });

  it("classifies a same-product linked prepaid extension as a renewal", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-prepaid-start",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const topUpId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionStarted",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_monthly",
      subscriptionState: "Active",
      expiresAt: 1_900_000_000_000,
      willRenew: false,
      sourceNotificationId: "google-prepaid-top-up",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: topUpId as never,
      }),
    ).resolves.toMatchObject({ transition: "Renewed", active: true });
    expect(
      db
        .rows("commerceEvents")
        .filter((event) => event.sourceEventId === topUpId),
    ).toEqual([
      expect.objectContaining({
        eventType: "subscription.renewed",
        productId: "premium_monthly",
        subscription: expect.objectContaining({
          expiresAt: 1_900_000_000_000,
          willRenew: false,
        }),
      }),
    ]);
    expect(
      db.rows("commerceEvents").find((event) => event.sourceEventId === topUpId)
        ?.subscription,
    ).not.toHaveProperty("renewsAt");
    expect(db.rows("subscriptions")[0]).toMatchObject({
      willRenew: false,
      expiresAt: 1_900_000_000_000,
    });
    expect(db.rows("subscriptions")[0]?.renewsAt).toBeUndefined();
  });

  it("classifies an active same-product linked resubscribe as uncanceled", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-resubscribe-start",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const canceledId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionCanceled",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_monthly",
      subscriptionState: "Active",
      expiresAt: 1_800_000_000_000,
      willRenew: false,
      sourceNotificationId: "google-resubscribe-canceled",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: canceledId as never,
    });
    const resubscribedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionStarted",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_monthly",
      subscriptionState: "Active",
      expiresAt: 1_800_000_000_000,
      willRenew: true,
      sourceNotificationId: "google-resubscribe-linked",
      occurredAt: 3_000,
      receivedAt: 3_000,
    });

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: resubscribedId as never,
      }),
    ).resolves.toMatchObject({ transition: "Uncanceled", active: true });
    expect(
      db
        .rows("commerceEvents")
        .filter((event) => event.sourceEventId === resubscribedId)
        .map((event) => event.eventType),
    ).toEqual(["subscription.uncanceled"]);
  });

  it("recovers a linked inactive predecessor regardless of verification order", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-order-start",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const expiredId = await seedWebhookEvent(db, {
      type: "SubscriptionExpired",
      notificationId: "google-order-expired",
      occurredAt: 2_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: expiredId as never,
    });
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      platform: "Android",
      purchaseToken: "purchase_token_2",
      productId: "premium_monthly",
      purchaseState: "ENTITLED",
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      expiresAt: 1_900_000_000_000,
    });
    const recoveredId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionStarted",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_monthly",
      subscriptionState: "Active",
      expiresAt: 1_900_000_000_000,
      willRenew: true,
      sourceNotificationId: "google-order-linked",
      occurredAt: 3_000,
      receivedAt: 3_000,
    });

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: recoveredId as never,
      }),
    ).resolves.toMatchObject({ transition: "Recovered", active: true });
    expect(
      db
        .rows("commerceEvents")
        .filter((event) => event.sourceEventId === recoveredId)
        .map((event) => event.eventType),
    ).toEqual(["subscription.recovered"]);
  });

  it("recovers an inactive predecessor through a linked Google purchase", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-linked-inactive-start",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const expiredId = await seedWebhookEvent(db, {
      type: "SubscriptionExpired",
      notificationId: "google-linked-inactive-expired",
      occurredAt: 2_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: expiredId as never,
    });
    const recoveredId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionStarted",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_monthly",
      subscriptionState: "Active",
      sourceNotificationId: "google-linked-inactive-repurchase",
      occurredAt: 3_000,
      receivedAt: 3_000,
    });

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: recoveredId as never,
      }),
    ).resolves.toMatchObject({ transition: "Recovered", active: true });
    expect(
      db
        .rows("commerceEvents")
        .filter((event) => event.sourceEventId === recoveredId)
        .map((event) => event.eventType),
    ).toEqual(["subscription.recovered"]);
  });

  it("applies a delayed replacement after the predecessor expires", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-predecessor-started",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const expiredId = await seedWebhookEvent(db, {
      type: "SubscriptionExpired",
      notificationId: "google-predecessor-expired",
      occurredAt: 3_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: expiredId as never,
    });
    const changedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionProductChanged",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_yearly",
      subscriptionState: "Active",
      sourceNotificationId: "google-delayed-replacement",
      occurredAt: 2_000,
      receivedAt: 4_000,
    });

    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: changedId as never,
    });

    expect(db.rows("subscriptions")).toHaveLength(1);
    expect(db.rows("subscriptions")[0]).toMatchObject({
      purchaseToken: "purchase_token_2",
      productId: "premium_yearly",
      state: "Active",
      lastEventId: changedId,
    });
    expect(
      db.rows("webhookEvents").find((row) => row._id === changedId),
    ).toHaveProperty("appliedAt");
    expect(db.rows("commerceEvents")).toContainEqual(
      expect.objectContaining({
        eventType: "subscription.product_changed",
        previousProductId: "premium_monthly",
        productId: "premium_yearly",
      }),
    );
  });

  it("keeps verification-first replacement state over a later predecessor expiry", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_yearly",
      billingPeriod: "P1Y",
    });
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-old-token",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    await bindSubscriptionToUserHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      purchaseToken: TOKEN,
      userId: "user_1",
    });
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      platform: "Android",
      purchaseToken: "purchase_token_2",
      productId: "premium_yearly",
      purchaseState: "ENTITLED",
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
    });
    expect(db.rows("subscriptions")).toHaveLength(2);
    expect(
      db
        .rows("subscriptionStats")
        .reduce((total, row) => total + Number(row.activeSubs), 0),
    ).toBe(2);

    const expiredId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionExpired",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_monthly",
      subscriptionState: "Expired",
      sourceNotificationId: "google-old-token-expired",
      occurredAt: 3_000,
      receivedAt: 3_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: expiredId as never,
    });

    const changedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionProductChanged",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_yearly",
      subscriptionState: "Active",
      sourceNotificationId: "google-new-token",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: changedId as never,
    });

    expect(db.rows("subscriptions")).toHaveLength(1);
    expect(db.rows("subscriptions")[0]).toMatchObject({
      purchaseToken: "purchase_token_2",
      productId: "premium_yearly",
      userId: "user_1",
      state: "Active",
      lastEventId: changedId,
    });
    expect(
      db
        .rows("subscriptionStats")
        .reduce((total, row) => total + Number(row.activeSubs), 0),
    ).toBe(1);
  });

  it("preserves active predecessor semantics after replacement verification", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-active-predecessor",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      platform: "Android",
      purchaseToken: "purchase_token_2",
      productId: "premium_yearly",
      purchaseState: "ENTITLED",
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
    });
    const changedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionProductChanged",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_yearly",
      subscriptionState: "Active",
      sourceNotificationId: "google-verified-replacement",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });

    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: changedId as never,
    });

    expect(db.rows("subscriptions")).toHaveLength(1);
    expect(db.rows("subscriptions")[0]).toMatchObject({
      purchaseToken: "purchase_token_2",
      productId: "premium_yearly",
      state: "Active",
      lastEventId: changedId,
    });
    expect(
      db
        .rows("commerceEvents")
        .filter((event) => event.sourceEventId === changedId),
    ).toEqual([
      expect.objectContaining({
        eventType: "subscription.product_changed",
        previousProductId: "premium_monthly",
        productId: "premium_yearly",
      }),
    ]);
  });

  it("emits a verified replacement when multi-item enrichment omits the product", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-active-predecessor-ambiguous",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      platform: "Android",
      purchaseToken: "purchase_token_2",
      productId: "premium_yearly",
      purchaseState: "ENTITLED",
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
    });
    const changedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionProductChanged",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      subscriptionState: "Active",
      sourceNotificationId: "google-verified-ambiguous-replacement",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });

    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: changedId as never,
    });

    expect(db.rows("subscriptions")).toHaveLength(1);
    expect(db.rows("subscriptions")[0]).toMatchObject({
      purchaseToken: "purchase_token_2",
      productId: "premium_yearly",
      state: "Active",
      lastEventId: changedId,
    });
    expect(
      db
        .rows("commerceEvents")
        .filter((event) => event.sourceEventId === changedId),
    ).toEqual([
      expect.objectContaining({
        eventType: "subscription.product_changed",
        previousProductId: "premium_monthly",
        productId: "premium_yearly",
      }),
    ]);
  });

  it("rejects linked Google tokens bound to different users", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-old-token",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    await bindSubscriptionToUserHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      purchaseToken: TOKEN,
      userId: "user_1",
    });
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      platform: "Android",
      purchaseToken: "purchase_token_2",
      productId: "premium_yearly",
      purchaseState: "ENTITLED",
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
    });
    await bindSubscriptionToUserHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      purchaseToken: "purchase_token_2",
      userId: "user_2",
    });
    const changedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionProductChanged",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_yearly",
      sourceNotificationId: "google-conflicting-token",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });

    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: changedId as never,
      }),
    ).rejects.toThrow("different users");
    expect(db.rows("subscriptions")).toHaveLength(2);
  });

  it("keeps a newer store-governed replacement row over an older linked event", async () => {
    const db = new MemDb();
    const oldStartedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-old-token",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: oldStartedId as never,
    });
    const newStartedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionStarted",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      productKind: "subscription",
      productId: "premium_monthly",
      subscriptionState: "Active",
      sourceNotificationId: "google-new-token-started",
      occurredAt: 3_000,
      receivedAt: 3_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: newStartedId as never,
    });
    const olderLinkedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionProductChanged",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_yearly",
      subscriptionState: "Active",
      sourceNotificationId: "google-older-linked-event",
      occurredAt: 2_000,
      receivedAt: 4_000,
    });

    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: olderLinkedId as never,
    });

    expect(db.rows("subscriptions")).toHaveLength(1);
    expect(db.rows("subscriptions")[0]).toMatchObject({
      purchaseToken: "purchase_token_2",
      productId: "premium_monthly",
      lastEventId: newStartedId,
    });
    expect(
      db.rows("webhookEvents").find((row) => row._id === olderLinkedId),
    ).toHaveProperty("appliedAt");
    expect(db.rows("subscriptionTokenAliases")).toMatchObject([
      {
        purchaseToken: TOKEN,
        successorPurchaseToken: "purchase_token_2",
      },
    ]);

    const latePredecessorExpiryId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionExpired",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_monthly",
      subscriptionState: "Expired",
      sourceNotificationId: "google-late-predecessor-expired",
      occurredAt: 4_000,
      receivedAt: 4_000,
    });
    await expect(
      applySubscriptionEventHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        eventId: latePredecessorExpiryId as never,
      }),
    ).resolves.toMatchObject({ transition: null, active: true });
    expect(db.rows("subscriptions")).toHaveLength(1);
    expect(
      db
        .rows("commerceEvents")
        .filter((event) => event.sourceEventId === latePredecessorExpiryId),
    ).toEqual([]);
  });

  it("keeps current-token state when the predecessor expires later", async () => {
    const db = new MemDb();
    const oldStartedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-predecessor-started",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: oldStartedId as never,
    });
    const replacementStartedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionStarted",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      productKind: "subscription",
      productId: "premium_monthly",
      subscriptionState: "Active",
      sourceNotificationId: "google-replacement-started",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: replacementStartedId as never,
    });
    const predecessorExpiredId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionExpired",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_monthly",
      subscriptionState: "Expired",
      sourceNotificationId: "google-predecessor-expired",
      occurredAt: 3_000,
      receivedAt: 3_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: predecessorExpiredId as never,
    });
    const linkedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionProductChanged",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_yearly",
      subscriptionState: "Active",
      sourceNotificationId: "google-linked-replacement",
      occurredAt: 4_000,
      receivedAt: 4_000,
    });

    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: linkedId as never,
    });

    expect(db.rows("subscriptions")).toHaveLength(1);
    expect(db.rows("subscriptions")[0]).toMatchObject({
      purchaseToken: "purchase_token_2",
      productId: "premium_yearly",
      state: "Active",
      lastEventId: linkedId,
    });
  });

  it("moves a multi-item Google replacement token without guessing a product", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "google-old-token",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const changedId = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      type: "SubscriptionProductChanged",
      source: "GooglePlayRealTimeDeveloperNotifications",
      platform: "Android",
      environment: "Production",
      purchaseToken: "purchase_token_2",
      linkedPurchaseToken: TOKEN,
      productKind: "subscription",
      sourceNotificationId: "google-bundle-change",
      occurredAt: 2_000,
      receivedAt: 2_000,
    });

    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: changedId as never,
    });

    expect(db.rows("subscriptions")).toHaveLength(1);
    expect(db.rows("subscriptions")[0]).toMatchObject({
      purchaseToken: "purchase_token_2",
      productId: "premium_monthly",
      lastEventId: changedId,
    });
    expect(db.rows("commerceEvents")).toHaveLength(1);
  });
});

describe("buildVerifiedSubscriptionSnapshot", () => {
  it("bootstraps an active subscription from an entitled Google verification", () => {
    const snapshot = buildVerifiedSubscriptionSnapshot({
      platform: "Android",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      expiresAt: 2_000_000_000_000,
    });

    expect(snapshot).toEqual({
      productId: "premium_monthly",
      state: "Active",
      expiresAt: 2_000_000_000_000,
      renewsAt: undefined,
      willRenew: true,
      cancellationReason: undefined,
      clearCancellationReason: true,
      currency: undefined,
      priceAmountMicros: undefined,
    });
  });

  it("treats pending-acknowledgment subscriptions as entitled while still bindable", () => {
    const snapshot = buildVerifiedSubscriptionSnapshot({
      platform: "Android",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT,
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
    });

    expect(snapshot).toMatchObject({
      productId: "premium_monthly",
      state: "Active",
      willRenew: true,
      clearCancellationReason: true,
    });
  });

  it("stamps Refunded only when Apple says the revocation was a refund", () => {
    // revocationReason 1 is Apple's app-issue refund; 0 also covers Family
    // Sharing loss, where asserting money moved back would be false.
    const refunded = buildVerifiedSubscriptionSnapshot({
      platform: "IOS",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.CANCELED,
      revocationReasonIOS: 1,
    });
    expect(refunded).toMatchObject({
      state: "Revoked",
      willRenew: false,
      cancellationReason: "Refunded",
    });

    const familySharingLoss = buildVerifiedSubscriptionSnapshot({
      platform: "IOS",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.CANCELED,
      revocationReasonIOS: 0,
    });
    expect(familySharingLoss).toMatchObject({
      state: "Revoked",
      willRenew: false,
    });
    expect(familySharingLoss?.cancellationReason).toBeUndefined();

    const unknown = buildVerifiedSubscriptionSnapshot({
      platform: "IOS",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.CANCELED,
    });
    expect(unknown?.cancellationReason).toBeUndefined();
  });

  it("preserves access for canceled Google subscriptions until expiry", () => {
    const snapshot = buildVerifiedSubscriptionSnapshot({
      platform: "Android",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.CANCELED,
      subscriptionState: "SUBSCRIPTION_STATE_CANCELED",
      expiresAt: 2_000_000_000_000,
    });

    expect(snapshot).toMatchObject({
      productId: "premium_monthly",
      state: "Active",
      willRenew: false,
      expiresAt: 2_000_000_000_000,
    });
    expect(snapshot?.cancellationReason).toBeUndefined();
  });

  it("maps on-hold Google subscriptions to billing retry", () => {
    const snapshot = buildVerifiedSubscriptionSnapshot({
      platform: "Android",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.PENDING,
      subscriptionState: "SUBSCRIPTION_STATE_ON_HOLD",
    });

    expect(snapshot).toMatchObject({
      productId: "premium_monthly",
      state: "InBillingRetry",
      cancellationReason: "BillingError",
    });
  });

  it("does not infer renewal status when Google omits subscriptionState", () => {
    const snapshot = buildVerifiedSubscriptionSnapshot({
      platform: "Android",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT,
    });

    expect(snapshot).toMatchObject({
      productId: "premium_monthly",
      state: "Active",
    });
    expect(snapshot?.willRenew).toBeUndefined();
    expect(snapshot?.cancellationReason).toBeUndefined();
    expect(snapshot?.clearCancellationReason).toBeUndefined();
  });

  it("does not create a subscription row for expected-product mismatches", () => {
    const snapshot = buildVerifiedSubscriptionSnapshot({
      platform: "Android",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.INAUTHENTIC,
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
    });

    expect(snapshot).toBeNull();
  });

  it("does not create a subscription row when Google omits the product id", () => {
    const snapshot = buildVerifiedSubscriptionSnapshot({
      platform: "Android",
      productId: "unknown",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
    });

    expect(snapshot).toBeNull();
  });

  it("bootstraps an Apple subscription without guessing auto-renew status", () => {
    const snapshot = buildVerifiedSubscriptionSnapshot({
      platform: "IOS",
      productId: "com.example.premium",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      expiresAt: 2_000_000_000_000,
      currency: "USD",
      priceAmountMicros: 9_990_000,
    });

    expect(snapshot).toEqual({
      productId: "com.example.premium",
      state: "Active",
      expiresAt: 2_000_000_000_000,
      renewsAt: undefined,
      cancellationReason: undefined,
      clearCancellationReason: true,
      currency: "USD",
      priceAmountMicros: 9_990_000,
    });
  });
});

describe("mergeVerifiedSubscriptionSnapshot", () => {
  it("preserves existing timing and price fields when verify omits them", () => {
    const snapshot = mergeVerifiedSubscriptionSnapshot(
      {
        expiresAt: 2_000_000_000_000,
        renewsAt: 2_000_000_000_000,
        willRenew: true,
        cancellationReason: undefined,
        currency: "USD",
        priceAmountMicros: 9_990_000,
      },
      {
        productId: "premium_monthly",
        state: "Active",
        willRenew: true,
      },
    );

    expect(snapshot).toEqual({
      productId: "premium_monthly",
      state: "Active",
      expiresAt: 2_000_000_000_000,
      renewsAt: 2_000_000_000_000,
      willRenew: true,
      cancellationReason: undefined,
      currency: "USD",
      priceAmountMicros: 9_990_000,
    });
  });

  it("clears stale cancellation reason when verified snapshots request it", () => {
    const existing = {
      expiresAt: undefined,
      renewsAt: undefined,
      willRenew: false,
      cancellationReason: "UserCanceled" as const,
      currency: undefined,
      priceAmountMicros: undefined,
    };
    const appleSnapshot = buildVerifiedSubscriptionSnapshot({
      platform: "IOS",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
    });
    const graceSnapshot = buildVerifiedSubscriptionSnapshot({
      platform: "Android",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      subscriptionState: "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
    });

    expect(appleSnapshot?.clearCancellationReason).toBe(true);
    expect(graceSnapshot?.clearCancellationReason).toBe(true);

    const appleMerged = mergeVerifiedSubscriptionSnapshot(
      existing,
      appleSnapshot!,
    );
    const graceMerged = mergeVerifiedSubscriptionSnapshot(
      existing,
      graceSnapshot!,
    );

    expect(appleMerged.cancellationReason).toBeUndefined();
    expect(graceMerged.cancellationReason).toBeUndefined();
    expect(graceMerged.willRenew).toBe(true);
  });

  it("preserves cancellation reason when verify cannot prove auto-renew is enabled", () => {
    const snapshot = mergeVerifiedSubscriptionSnapshot(
      {
        expiresAt: undefined,
        renewsAt: undefined,
        willRenew: false,
        cancellationReason: "UserCanceled",
        currency: undefined,
        priceAmountMicros: undefined,
      },
      {
        productId: "premium_monthly",
        state: "Active",
      },
    );

    expect(snapshot.cancellationReason).toBe("UserCanceled");
    expect(snapshot.willRenew).toBe(false);
  });
});

describe("recordVerifiedSubscriptionHandler", () => {
  beforeEach(() => {
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("rejects a receipt-verification write once project deletion starts", async () => {
    const db = new MemDb();
    await db.patch(PROJECT_ID, { pendingDeletion: true });

    await expect(
      recordVerifiedSubscriptionHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        platform: "Android",
        purchaseToken: TOKEN,
        productId: "premium_monthly",
        purchaseState: HarmonizedPurchaseState.ENTITLED,
      }),
    ).rejects.toThrow("Project not found");
    expect(db.rows("subscriptions")).toEqual([]);
    expect(db.rows("subscriptionStats")).toEqual([]);
  });

  it("creates a bindable subscription row from Google receipt verification", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });

    const subscriptionId = await recordVerifiedSubscriptionHandler(
      makeCtx(db),
      {
        projectId: PROJECT_ID as never,
        platform: "Android",
        purchaseToken: TOKEN,
        productId: "premium_monthly",
        purchaseState: HarmonizedPurchaseState.ENTITLED,
        subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
        expiresAt: 1_769_904_000_000,
        renewsAt: 1_769_904_000_000,
        currency: "USD",
        priceAmountMicros: 9_990_000,
      },
    );

    expect(subscriptionId).toBe("subscriptions_2");
    expect(db.rows("subscriptions")).toMatchObject([
      {
        _id: "subscriptions_2",
        projectId: PROJECT_ID,
        purchaseToken: TOKEN,
        productId: "premium_monthly",
        platform: "Android",
        state: "Active",
        willRenew: true,
        currency: "USD",
        priceAmountMicros: 9_990_000,
      },
    ]);
    expect(db.rows("subscriptionStats")).toMatchObject([
      {
        projectId: PROJECT_ID,
        currency: "USD",
        activeSubs: 1,
        inGracePeriod: 0,
        inBillingRetry: 0,
        mrrMicros: 9_990_000,
      },
    ]);
  });

  it("keeps a verified Google prepaid subscription non-renewing", async () => {
    const db = new MemDb();

    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      platform: "Android",
      purchaseToken: "prepaid-token",
      productId: "prepaid_monthly",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      expiresAt: 1_769_904_000_000,
      willRenew: false,
    });

    expect(db.rows("subscriptions")).toMatchObject([
      {
        purchaseToken: "prepaid-token",
        state: "Active",
        expiresAt: 1_769_904_000_000,
        willRenew: false,
        renewsAt: undefined,
      },
    ]);
  });

  it("marks a notification-less bootstrap row Unknown when an IOS verify turns UNKNOWN", async () => {
    const db = new MemDb();
    const input = {
      projectId: PROJECT_ID as never,
      platform: "IOS" as const,
      purchaseToken: "ios-unknown-reason-token",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      expiresAt: 1_769_904_000_000,
    };

    await recordVerifiedSubscriptionHandler(makeCtx(db), input);
    expect(db.rows("subscriptions")).toMatchObject([
      { purchaseToken: "ios-unknown-reason-token", state: "Active" },
    ]);

    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      purchaseState: HarmonizedPurchaseState.UNKNOWN,
    });
    expect(db.rows("subscriptions")).toMatchObject([
      { purchaseToken: "ios-unknown-reason-token", state: "Unknown" },
    ]);
  });

  it("ignores an older iOS renewal verified after a newer one", async () => {
    const db = new MemDb();
    const day = 86_400_000;
    const now = Date.now();
    const input = {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "IOS" as const,
      purchaseToken: "ios-original-transaction",
      productId: "pro_monthly",
    };

    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      expiresAt: now + 20 * day,
      verifiedPurchaseDate: now - 10 * day,
    });
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      purchaseState: HarmonizedPurchaseState.EXPIRED,
      expiresAt: now - 10 * day,
      verifiedPurchaseDate: now - 40 * day,
    });

    expect(db.rows("subscriptions")).toMatchObject([
      { state: "Active", expiresAt: now + 20 * day },
    ]);
  });

  it("applies a newer refunded plan and a refund of the stored transaction", async () => {
    const db = new MemDb();
    const day = 86_400_000;
    const now = Date.now();
    const input = {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "IOS" as const,
      purchaseToken: "ios-original-transaction",
    };
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      productId: "basic_yearly",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      expiresAt: now + 300 * day,
      verifiedPurchaseDate: now - 65 * day,
    });
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      productId: "pro_monthly",
      purchaseState: HarmonizedPurchaseState.EXPIRED,
      expiresAt: now - day,
      verifiedPurchaseDate: now - 31 * day,
    });
    expect(db.rows("subscriptions")).toMatchObject([
      { productId: "pro_monthly", state: "Expired" },
    ]);

    // Refunding a transaction keeps its purchase date.
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      productId: "pro_monthly",
      purchaseState: HarmonizedPurchaseState.CANCELED,
      expiresAt: now - day,
      verifiedPurchaseDate: now - 31 * day,
      revocationReasonIOS: 1,
    });
    expect(db.rows("subscriptions")).toMatchObject([
      {
        productId: "pro_monthly",
        state: "Revoked",
        cancellationReason: "Refunded",
        verifiedPurchaseDate: now - 31 * day,
      },
    ]);
  });

  it("keeps a refund when the pre-refund verify of the same transaction commits last", async () => {
    const db = new MemDb();
    const day = 86_400_000;
    const now = Date.now();
    const input = {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "IOS" as const,
      purchaseToken: "ios-original-transaction",
      productId: "pro_monthly",
      expiresAt: now + 20 * day,
      verifiedPurchaseDate: now - 10 * day,
    };
    // Stamped before signing dates were kept: the refund applies by purchase date alone.
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      purchaseState: HarmonizedPurchaseState.ENTITLED,
    });

    // Concurrent verifies fetched before and after the refund; the refund commits first.
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      purchaseState: HarmonizedPurchaseState.CANCELED,
      revocationReasonIOS: 1,
      verifiedSignedDate: now,
    });
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      verifiedSignedDate: now - 1_000,
    });
    // Nor can a same-transaction verify without a signing date.
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      purchaseState: HarmonizedPurchaseState.ENTITLED,
    });

    expect(db.rows("subscriptions")).toMatchObject([
      {
        state: "Revoked",
        cancellationReason: "Refunded",
        verifiedPurchaseDate: now - 10 * day,
        verifiedSignedDate: now,
      },
    ]);
  });

  it("applies the first verify to an iOS row stored without a purchase date and stamps it", async () => {
    const db = new MemDb();
    const day = 86_400_000;
    const now = Date.now();
    const input = {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "IOS" as const,
      purchaseToken: "ios-original-transaction",
    };
    // A row written before deploy carries no verifiedPurchaseDate.
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      productId: "pro_monthly",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      expiresAt: now + 30 * day,
    });

    // An old replay applies once, as before purchase dates were kept...
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      productId: "basic_yearly",
      purchaseState: HarmonizedPurchaseState.EXPIRED,
      expiresAt: now - 200 * day,
      verifiedPurchaseDate: now - 300 * day,
    });
    expect(db.rows("subscriptions")).toMatchObject([
      {
        productId: "basic_yearly",
        state: "Expired",
        verifiedPurchaseDate: now - 300 * day,
      },
    ]);

    // ...and the next newer verify corrects it.
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      productId: "pro_monthly",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      expiresAt: now + 30 * day,
      verifiedPurchaseDate: now,
    });
    expect(db.rows("subscriptions")).toMatchObject([
      { productId: "pro_monthly", state: "Active", verifiedPurchaseDate: now },
    ]);
  });

  it("rejects an older verify that commits after a concurrent one stamped the row", async () => {
    const db = new MemDb();
    const day = 86_400_000;
    const now = Date.now();
    const input = {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "IOS" as const,
      purchaseToken: "ios-original-transaction",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
    };
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      productId: "basic_yearly",
      expiresAt: now + 300 * day,
    });

    // Both requests read the row undated; the newer one commits first.
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      productId: "pro_monthly",
      expiresAt: now + 30 * day,
      verifiedPurchaseDate: now,
    });
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      productId: "plus_monthly",
      expiresAt: now + 20 * day,
      verifiedPurchaseDate: now - 10 * day,
    });

    expect(db.rows("subscriptions")).toMatchObject([
      { productId: "pro_monthly", verifiedPurchaseDate: now },
    ]);
  });

  it("applies an immediate iOS upgrade that ends sooner than the plan it replaced", async () => {
    const db = new MemDb();
    const day = 86_400_000;
    const now = Date.now();
    const input = {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "IOS" as const,
      purchaseToken: "ios-original-transaction",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
    };

    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      productId: "basic_yearly",
      expiresAt: now + 300 * day,
      verifiedPurchaseDate: now - 65 * day,
    });
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      productId: "pro_monthly",
      expiresAt: now + 30 * day,
      verifiedPurchaseDate: now,
    });

    expect(db.rows("subscriptions")).toMatchObject([
      { productId: "pro_monthly", expiresAt: now + 30 * day },
    ]);
  });

  it("clears a prior renewal date when verification becomes non-renewing", async () => {
    const db = new MemDb();
    const input = {
      projectId: PROJECT_ID as never,
      platform: "Android" as const,
      purchaseToken: "prepaid-transition-token",
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      expiresAt: 1_769_904_000_000,
    };

    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      renewsAt: 1_769_904_000_000,
      willRenew: true,
    });
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...input,
      willRenew: false,
    });

    expect(db.rows("subscriptions")).toMatchObject([
      {
        purchaseToken: "prepaid-transition-token",
        state: "Active",
        willRenew: false,
        renewsAt: undefined,
      },
    ]);
    expect(db.rows("subscriptions")).toHaveLength(1);
  });

  it("creates an active bindable row for pending-acknowledgment Google subscriptions", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });

    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      platform: "Android",
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT,
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      expiresAt: 1_769_904_000_000,
      currency: "USD",
      priceAmountMicros: 9_990_000,
    });

    expect(db.rows("subscriptions")).toMatchObject([
      {
        purchaseToken: TOKEN,
        productId: "premium_monthly",
        platform: "Android",
        state: "Active",
        willRenew: true,
      },
    ]);
    expect(db.rows("subscriptionStats")).toMatchObject([
      {
        activeSubs: 1,
        mrrMicros: 9_990_000,
      },
    ]);
  });

  it("keeps repeated verification idempotent for subscription stats", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    const args = {
      projectId: PROJECT_ID as never,
      platform: "Android" as const,
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      expiresAt: 1_769_904_000_000,
      currency: "USD",
      priceAmountMicros: 9_990_000,
    };

    await recordVerifiedSubscriptionHandler(makeCtx(db), args);
    await recordVerifiedSubscriptionHandler(makeCtx(db), args);

    expect(db.rows("subscriptions")).toHaveLength(1);
    expect(db.rows("subscriptionStats")).toMatchObject([
      {
        activeSubs: 1,
        mrrMicros: 9_990_000,
      },
    ]);
  });

  it("does not let an older verification overwrite webhook-governed state", async () => {
    const db = new MemDb();
    const startedId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "apple-monthly",
      occurredAt: 1_000,
      platform: "IOS",
      productId: "premium_monthly",
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: startedId as never,
    });
    const renewedId = await seedWebhookEvent(db, {
      type: "SubscriptionRenewed",
      notificationId: "apple-yearly",
      occurredAt: 2_000,
      platform: "IOS",
      productId: "premium_yearly",
    });
    await db.patch(renewedId, { expiresAt: 1_900_000_000_000 });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: renewedId as never,
    });

    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      platform: "IOS",
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      expiresAt: 1_700_000_000_000,
    });
    expect(db.rows("subscriptions")[0]).toMatchObject({
      productId: "premium_yearly",
      expiresAt: 1_900_000_000_000,
      lastEventSourceNotificationId: "apple-yearly",
    });
  });

  it("creates a bindable Apple subscription row from receipt verification", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "IOS",
      productId: "com.example.premium",
      billingPeriod: "P1M",
    });

    const subscriptionId = await recordVerifiedSubscriptionHandler(
      makeCtx(db),
      {
        projectId: PROJECT_ID as never,
        platform: "IOS",
        purchaseToken: "original_transaction_1",
        productId: "com.example.premium",
        purchaseState: HarmonizedPurchaseState.ENTITLED,
        expiresAt: 1_769_904_000_000,
        currency: "USD",
        priceAmountMicros: 9_990_000,
      },
    );

    expect(subscriptionId).toBe("subscriptions_2");
    expect(db.rows("subscriptions")).toMatchObject([
      {
        _id: "subscriptions_2",
        projectId: PROJECT_ID,
        purchaseToken: "original_transaction_1",
        productId: "com.example.premium",
        platform: "IOS",
        state: "Active",
        willRenew: undefined,
      },
    ]);
    expect(db.rows("subscriptionStats")).toMatchObject([
      {
        projectId: PROJECT_ID,
        currency: "USD",
        activeSubs: 1,
        mrrMicros: 9_990_000,
      },
    ]);
  });

  it("supports the verify -> bind flow for SDK clients", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });

    const subscriptionId = await recordVerifiedSubscriptionHandler(
      makeCtx(db),
      {
        projectId: PROJECT_ID as never,
        platform: "Android",
        purchaseToken: TOKEN,
        productId: "premium_monthly",
        purchaseState: HarmonizedPurchaseState.ENTITLED,
        subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
        expiresAt: 1_769_904_000_000,
        renewsAt: 1_769_904_000_000,
        currency: "USD",
        priceAmountMicros: 9_990_000,
      },
    );

    const boundId = await bindSubscriptionToUserHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      purchaseToken: TOKEN,
      userId: "user-1",
    });

    expect(boundId).toBe(subscriptionId);
    expect(db.rows("subscriptions")).toMatchObject([
      {
        _id: subscriptionId,
        projectId: PROJECT_ID,
        purchaseToken: TOKEN,
        productId: "premium_monthly",
        platform: "Android",
        state: "Active",
        userId: "user-1",
        willRenew: true,
        currency: "USD",
        priceAmountMicros: 9_990_000,
      },
    ]);

    const eventId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "message-after-bind",
      occurredAt: 2_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: eventId as never,
    });
    expect(db.rows("commerceEvents")).toMatchObject([
      { eventType: "subscription.started", userId: "user-1" },
      { eventType: "entitlement.granted", userId: "user-1" },
    ]);
  });

  it("rejects unbounded user ids at the Convex storage boundary", async () => {
    const db = new MemDb();

    for (const userId of ["   ", "u".repeat(257)]) {
      await expect(
        bindSubscriptionToUserHandler(makeCtx(db), {
          projectId: PROJECT_ID as never,
          purchaseToken: TOKEN,
          userId,
        }),
      ).rejects.toThrow("userId must be nonblank and at most 256 characters");
    }
    expect(db.rows("subscriptions")).toHaveLength(0);
    expect(db.rows("commerceEvents")).toHaveLength(0);
  });

  it("emits a correlated grant when the webhook arrives before binding", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    const eventId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "message-before-bind",
      occurredAt: 2_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: eventId as never,
    });

    await bindSubscriptionToUserHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      purchaseToken: TOKEN,
      userId: "user-1",
    });

    expect(db.rows("commerceEvents").at(-1)).toMatchObject({
      eventType: "entitlement.granted",
      userId: "user-1",
    });
  });

  it("does not replay an unbound grant that expired before binding", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    const started = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "unbound-started",
      occurredAt: 1_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: started as never,
    });
    const expired = await seedWebhookEvent(db, {
      type: "SubscriptionExpired",
      notificationId: "unbound-expired",
      occurredAt: 2_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: expired as never,
    });

    const beforeBind = db.rows("commerceEvents").map((row) => row.eventType);
    expect(beforeBind).toEqual([
      "subscription.started",
      "subscription.expired",
    ]);

    await bindSubscriptionToUserHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      purchaseToken: TOKEN,
      userId: "user-after-expiry",
    });

    expect(db.rows("commerceEvents").map((row) => row.eventType)).toEqual(
      beforeBind,
    );
    expect(db.rows("subscriptions")[0]).toMatchObject({
      state: "Expired",
      userId: "user-after-expiry",
    });
  });

  it("uses the compact source snapshot after the webhook row is pruned", async () => {
    const db = new MemDb();
    const eventId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "old-webhook",
      occurredAt: 2_000,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: eventId as never,
    });
    await db.delete(eventId);

    await bindSubscriptionToUserHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      purchaseToken: TOKEN,
      userId: "user-after-retention",
    });
    expect(db.rows("commerceEvents").at(-1)).toMatchObject({
      eventType: "entitlement.granted",
      productId: "premium_monthly",
      userId: "user-after-retention",
      sourceStoreNotificationId: "old-webhook",
    });
  });
});

describe("user binding authorization", () => {
  const seedBound = async (db: MemDb, userId?: string) => {
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    await db.insert("subscriptions", {
      projectId: PROJECT_ID,
      platform: "Android",
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      state: "Active",
      willRenew: true,
      updatedAt: 0,
      ...(userId ? { userId } : {}),
    });
  };

  // Token possession is not proof of ownership, and a distinct rejection would
  // tell any holder of the app-embedded publishable key that a token exists
  // and belongs to someone.
  it("reports an already-bound subscription the same as an unknown token", async () => {
    const owned = new MemDb();
    await seedBound(owned, "victim");
    const unknown = new MemDb();
    await seedBound(unknown, "victim");
    await unknown.delete(unknown.rows("subscriptions")[0]._id);

    const attacker = {
      projectId: PROJECT_ID as never,
      purchaseToken: TOKEN,
      userId: "attacker",
    };
    await expect(
      bindSubscriptionToUserHandler(makeCtx(owned), attacker),
    ).resolves.toBeNull();
    await expect(
      bindSubscriptionToUserHandler(makeCtx(unknown), attacker),
    ).resolves.toBeNull();
    expect(owned.rows("subscriptions")[0].userId).toBe("victim");
  });

  // Erasure unlinked the previous owner. Once the job is gone the record is
  // unowned, and an operator may associate it again exactly as a purchase can.
  it("rebinds a record whose erased owner has already been unlinked", async () => {
    const db = new MemDb();
    await seedBound(db, undefined);
    await db.patch(db.rows("subscriptions")[0]._id, { accountErased: true });
    expect(
      await rebindSubscriptionToUserHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        purchaseToken: TOKEN,
        userId: "real-owner",
      }),
    ).not.toBeNull();
    const row = db.rows("subscriptions")[0];
    expect(row.userId).toBe("real-owner");
    expect(row.accountErased).toBeUndefined();
  });

  it("still refuses to move a record away from its live owner", async () => {
    const db = new MemDb();
    await seedBound(db, "real-owner");
    expect(
      await bindSubscriptionToUserHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        purchaseToken: TOKEN,
        userId: "someone-else",
      }),
    ).toBeNull();
    expect(db.rows("subscriptions")[0].userId).toBe("real-owner");
  });

  it.each(["queued", "running", "completed"])(
    "refuses rebind into or out of an account with a %s erasure job",
    async (status) => {
      for (const erasedUser of ["source-user", "target-user"]) {
        const db = new MemDb();
        await seedBound(db, "source-user");
        const hashKey = "erasure-test-key";
        await db.patch(PROJECT_ID, { userErasureHashKey: hashKey });
        await db.insert("subscriptionUserErasureJobs", {
          projectId: PROJECT_ID,
          userIdHash: await hmacSha256Hex(hashKey, erasedUser),
          status,
        });
        const before = structuredClone(db.rows("subscriptions"));
        expect(
          await rebindSubscriptionToUserHandler(makeCtx(db), {
            projectId: PROJECT_ID as never,
            purchaseToken: TOKEN,
            userId: "target-user",
          }),
        ).toBeNull();
        expect(db.rows("subscriptions")).toEqual(before);
        expect(db.rows("commerceEvents")).toEqual([]);
      }
    },
  );

  // A consumer gating access on commerce events must be told the purchase
  // moved, or the wrong user keeps access and the real one never gets it.
  it("revokes the old user and grants the new one on a rebind", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    const priorId = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "rebind-source",
      occurredAt: 1_000,
    });
    await db.insert("subscriptions", {
      projectId: PROJECT_ID,
      platform: "Android",
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      state: "Active",
      willRenew: true,
      userId: "wrong-user",
      lastEventId: priorId,
      lastEventOccurredAt: 1_000,
      lastEventSourceNotificationId: "rebind-source",
      lastEventSource: {
        type: "SubscriptionStarted",
        environment: "Production",
        productId: "premium_monthly",
      },
      expiresAt: Date.now() + 86_400_000,
      updatedAt: 0,
    });

    await rebindSubscriptionToUserHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      purchaseToken: TOKEN,
      userId: "real-owner",
    });

    const emitted = db
      .rows("commerceEvents")
      .map((r) => [r.eventType, r.userId]);
    expect(emitted).toEqual([
      ["entitlement.revoked", "wrong-user"],
      ["entitlement.granted", "real-owner"],
    ]);
  });

  // A rebind that cannot attribute events leaves the developer backend
  // believing the old user still owns the purchase. Say so rather than
  // reporting plain success.
  it("reports a rebind it could not notify about", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    await db.insert("subscriptions", {
      projectId: PROJECT_ID,
      platform: "Android",
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      state: "Active",
      willRenew: true,
      userId: "wrong-user",
      expiresAt: Date.now() + 86_400_000,
      updatedAt: 0,
    });

    const outcome = await rebindSubscriptionToUserHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      purchaseToken: TOKEN,
      userId: "real-owner",
    });
    expect(outcome?.notified).toBe(false);
    expect(db.rows("subscriptions")[0].userId).toBe("real-owner");
    expect(db.rows("commerceEvents")).toEqual([]);
  });

  it("lets an operator move a wrong binding", async () => {
    const db = new MemDb();
    await seedBound(db, "wrong-user");
    await expect(
      rebindSubscriptionToUserHandler(makeCtx(db), {
        projectId: PROJECT_ID as never,
        purchaseToken: TOKEN,
        userId: "real-owner",
      }),
    ).resolves.not.toBeNull();
    expect(db.rows("subscriptions")[0].userId).toBe("real-owner");
  });
});

describe("subscription environment", () => {
  async function apply(db: MemDb, eventId: string) {
    return applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: eventId as never,
    });
  }

  it("keeps a known environment when Play sends none", async () => {
    const db = new MemDb();
    const started = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "tester-start",
      occurredAt: 1_000,
      environment: "Sandbox",
    });
    await apply(db, started);
    // An expiry recorded without a service account.
    const expired = await seedWebhookEvent(db, {
      type: "SubscriptionExpired",
      notificationId: "tester-expiry",
      occurredAt: 2_000,
    });
    await db.patch(expired, { environmentDefaulted: true });
    await apply(db, expired);

    expect(db.rows("subscriptions")[0]).toMatchObject({
      state: "Expired",
      environment: "Sandbox",
    });
  });

  it("keeps a legacy row's environment from its last store event", async () => {
    const db = new MemDb();
    await db.insert("subscriptions", {
      projectId: PROJECT_ID,
      purchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_monthly",
      platform: "Android",
      state: "Active",
      startedAt: 500,
      updatedAt: 500,
      lastEventSource: { environment: "Sandbox" },
    });
    const expired = await seedWebhookEvent(db, {
      type: "SubscriptionExpired",
      notificationId: "legacy-expiry",
      occurredAt: 2_000,
    });
    await db.patch(expired, { environmentDefaulted: true });
    await apply(db, expired);

    expect(db.rows("subscriptions")[0]).toMatchObject({
      state: "Expired",
      environment: "Sandbox",
    });
  });
});

describe("subscription analytics facts", () => {
  async function apply(db: MemDb, eventId: string) {
    return applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      eventId: eventId as never,
    });
  }

  function eventRow(db: MemDb, id: string): Row | undefined {
    return db.rows("webhookEvents").find((row) => row._id === id);
  }

  it("reconciles the first paid marker when a late Google link merges a trial", async () => {
    const db = new MemDb();
    const trial = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "linked-trial",
      occurredAt: 1000,
    });
    await db.patch(trial, { freeTrial: true });
    await apply(db, trial);
    const paid = await seedWebhookEvent(db, {
      type: "SubscriptionRenewed",
      notificationId: "successor-paid",
      occurredAt: 5000,
    });
    await db.patch(paid, { purchaseToken: "successor-token" });
    await apply(db, paid);
    expect(eventRow(db, paid)?.paidStart).toBeUndefined();

    const linked = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "late-link",
      occurredAt: 3000,
    });
    await db.patch(linked, {
      purchaseToken: "successor-token",
      linkedPurchaseToken: TOKEN,
      replacementCharged: false,
    });
    await apply(db, linked);

    expect(db.rows("subscriptions")).toHaveLength(1);
    expect(db.rows("subscriptions")[0].analytics).toMatchObject({
      trialStartedAt: 1000,
      firstPaidAt: 5000,
      firstPaidEventId: paid,
    });
    expect(eventRow(db, paid)?.paidStart).toBe("trial_conversion");
    await apply(db, linked);
    expect(eventRow(db, paid)?.paidStart).toBe("trial_conversion");
  });

  it("clears a removed row's paid-start marker when a late Google link merges rows", async () => {
    const db = new MemDb();
    const start = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "predecessor-paid",
      occurredAt: 1000,
    });
    await apply(db, start);
    const successor = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "successor-paid-start",
      occurredAt: 5000,
    });
    await db.patch(successor, { purchaseToken: "successor-token" });
    await apply(db, successor);
    expect(eventRow(db, successor)?.paidStart).toBe("direct");
    const linked = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "late-paid-link",
      occurredAt: 3000,
    });
    await db.patch(linked, {
      purchaseToken: "successor-token",
      linkedPurchaseToken: TOKEN,
      replacementCharged: false,
    });
    await apply(db, linked);
    expect(eventRow(db, start)?.paidStart).toBe("direct");
    expect(eventRow(db, successor)?.paidStart).toBeUndefined();
  });

  it("marks a trial's first paid charge and never counts a replay twice", async () => {
    const db = new MemDb();
    const trial = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "trial-start",
      occurredAt: 1_000,
    });
    await db.patch(trial, { freeTrial: true });
    const paid = await seedWebhookEvent(db, {
      type: "SubscriptionRenewed",
      notificationId: "first-charge",
      occurredAt: 2_000,
    });

    await apply(db, trial);
    await apply(db, paid);
    await apply(db, paid);

    expect(db.rows("subscriptions")[0].analytics).toMatchObject({
      trialStartedAt: 1_000,
      firstPaidAt: 2_000,
      firstPaidEventId: paid,
      firstPaidEventType: "SubscriptionRenewed",
      currency: "USD",
      paidMicros: 9_990_000,
      refundedMicros: 0,
    });
    expect(eventRow(db, paid)?.paidStart).toBe("trial_conversion");
    expect(eventRow(db, trial)?.paidStart).toBeUndefined();
  });

  it("converges when the trial and charges arrive out of order", async () => {
    const db = new MemDb();
    const trial = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "trial-start",
      occurredAt: 1_000,
    });
    await db.patch(trial, { freeTrial: true });
    const firstCharge = await seedWebhookEvent(db, {
      type: "SubscriptionRenewed",
      notificationId: "first-charge",
      occurredAt: 2_000,
    });
    const secondCharge = await seedWebhookEvent(db, {
      type: "SubscriptionRenewed",
      notificationId: "second-charge",
      occurredAt: 3_000,
    });

    await apply(db, secondCharge);
    expect(eventRow(db, secondCharge)?.paidStart).toBeUndefined();
    await apply(db, firstCharge);
    await apply(db, trial);

    expect(db.rows("subscriptions")[0].analytics).toMatchObject({
      trialStartedAt: 1_000,
      firstPaidAt: 2_000,
      firstPaidEventId: firstCharge,
      paidMicros: 2 * 9_990_000,
    });
    expect(eventRow(db, firstCharge)?.paidStart).toBe("trial_conversion");
    expect(eventRow(db, secondCharge)?.paidStart).toBeUndefined();
    // State still follows the newest store event.
    expect(db.rows("subscriptions")[0].lastEventId).toBe(secondCharge);
  });

  it("marks a paid start without a trial as direct and moves the marker to an earlier charge", async () => {
    const db = new MemDb();
    const renewal = await seedWebhookEvent(db, {
      type: "SubscriptionRenewed",
      notificationId: "renewal",
      occurredAt: 5_000,
    });
    const start = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "start",
      occurredAt: 1_000,
    });

    await apply(db, renewal);
    await apply(db, start);

    expect(eventRow(db, start)?.paidStart).toBe("direct");
    expect(eventRow(db, renewal)?.paidStart).toBeUndefined();
  });

  it("marks a resubscribe a paid start only after a trial IAPKit saw lapse", async () => {
    async function seedResubscribe(db: MemDb): Promise<string> {
      const id = await seedWebhookEvent(db, {
        type: "SubscriptionStarted",
        notificationId: "resubscribe",
        occurredAt: 5_000,
        platform: "IOS",
      });
      await db.patch(id, { resubscribe: true });
      return id;
    }

    // Paid before IAPKit saw it: a reactivation with no known start, and the
    // same lifecycle transition as a first purchase.
    const returning = new MemDb();
    const resubscribe = await seedResubscribe(returning);
    await expect(apply(returning, resubscribe)).resolves.toMatchObject({
      transition: "Started",
      active: true,
    });
    expect(returning.rows("subscriptions")[0].analytics).toMatchObject({
      firstPaidAt: 5_000,
      firstPaidResubscribe: true,
    });
    expect(eventRow(returning, resubscribe)?.paidStart).toBeUndefined();

    // A trial that lapsed before it, arriving late: the resubscribe is the
    // subscription's first paid charge.
    const db = new MemDb();
    const paid = await seedResubscribe(db);
    const trial = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "trial-start",
      occurredAt: 1_000,
      platform: "IOS",
    });
    await db.patch(trial, { freeTrial: true });
    await apply(db, paid);
    await apply(db, trial);
    expect(eventRow(db, paid)?.paidStart).toBe("direct");
  });

  it("records the environment and keeps sandbox rows out of live stats", async () => {
    const db = new MemDb();
    db.seedProduct({
      projectId: PROJECT_ID,
      platform: "Android",
      productId: "premium_monthly",
      billingPeriod: "P1M",
    });
    const sandbox = await seedWebhookEvent(db, {
      type: "SubscriptionStarted",
      notificationId: "sandbox-start",
      occurredAt: 1_000,
      environment: "Sandbox",
    });
    await apply(db, sandbox);
    expect(db.rows("subscriptions")[0].environment).toBe("Sandbox");
    expect(db.rows("subscriptionStats")).toMatchObject([
      { activeSubs: 0, inGracePeriod: 0, inBillingRetry: 0, mrrMicros: 0 },
    ]);

    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      projectId: PROJECT_ID as never,
      platform: "Android",
      purchaseToken: "verified_sandbox_token",
      productId: "premium_monthly",
      purchaseState: "ENTITLED",
      subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
      currency: "USD",
      priceAmountMicros: 9_990_000,
      environment: "Sandbox",
    });
    expect(
      db
        .rows("subscriptions")
        .find((row) => row.purchaseToken === "verified_sandbox_token")
        ?.environment,
    ).toBe("Sandbox");
    expect(db.rows("subscriptionStats")).toMatchObject([
      { activeSubs: 0, inGracePeriod: 0, inBillingRetry: 0, mrrMicros: 0 },
    ]);
  });

  it("never lets an analytics failure block the lifecycle transition", async () => {
    const db = new MemDb();
    const patch = db.patch.bind(db);
    db.patch = async (id, fields) => {
      if ("analytics" in fields) throw new Error("analytics write failed");
      await patch(id, fields);
    };
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const start = await seedWebhookEvent(db, {
        type: "SubscriptionStarted",
        notificationId: "start",
        occurredAt: 1_000,
      });

      await expect(apply(db, start)).resolves.toMatchObject({
        transition: "Started",
        active: true,
      });
      expect(db.rows("subscriptions")).toMatchObject([
        { state: "Active", lastEventId: start },
      ]);
      expect(db.rows("subscriptions")[0].analytics).toBeUndefined();
      expect(errors).toHaveBeenCalledWith("[analyticsFacts] skipped", "Error");
    } finally {
      errors.mockRestore();
    }
  });
});

describe("observed subscription access history", () => {
  const at = (iso: string): number => Date.parse(iso);
  const janEnd = at("2026-01-31T23:59:59.999Z");
  const febEnd = at("2026-02-28T23:59:59.999Z");
  const asOf = at("2026-03-15T12:00:00Z");
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => vi.useRealTimers());
  function current(db: MemDb): Doc<"subscriptions"> {
    return db.rows("subscriptions")[0] as Doc<"subscriptions">;
  }
  async function apply(
    db: MemDb,
    fields: Partial<Doc<"webhookEvents">> &
      Pick<Doc<"webhookEvents">, "type" | "occurredAt">,
  ): Promise<void> {
    const id = await db.insert("webhookEvents", {
      projectId: PROJECT_ID,
      purchaseToken: TOKEN,
      productKind: "subscription",
      productId: "premium_monthly",
      platform: "IOS",
      store: "apple",
      source: "AppleAppStoreServerNotificationsV2",
      environment: "Production",
      sourceNotificationId: `history-${db.rows("webhookEvents").length}`,
      currency: "USD",
      priceAmountMicros: 9_990_000,
      receivedAt: Date.now(),
      ...fields,
    });
    await applySubscriptionEventHandler(makeCtx(db), {
      projectId: PROJECT_ID as Id<"projects">,
      eventId: id as Id<"webhookEvents">,
    });
  }
  function january(db: MemDb): CohortBucket | undefined {
    const buckets = new Map<string, CohortBucket>();
    addSubscriptionToCohorts(buckets, current(db), asOf);
    return buckets.get("Production|2026-01|USD");
  }
  it.each([false, true])(
    "keeps the February lapse after resubscribing (late expiry: %s)",
    async (late) => {
      const db = new MemDb();
      const start = {
        type: "SubscriptionStarted",
        occurredAt: at("2026-01-01"),
        purchaseDate: at("2026-01-01"),
        expiresAt: at("2026-02-01"),
      } as const;
      const expiry = {
        type: "SubscriptionExpired",
        occurredAt: at("2026-02-01"),
        expiresAt: at("2026-02-01"),
      } as const;
      const returned = {
        type: "SubscriptionStarted",
        resubscribe: true,
        occurredAt: at("2026-03-01"),
        purchaseDate: at("2026-03-01"),
        expiresAt: at("2026-04-01"),
      } as const;
      vi.setSystemTime(late ? asOf : start.occurredAt);
      await apply(db, start);
      if (!late) {
        vi.setSystemTime(expiry.occurredAt);
        await apply(db, expiry);
      }
      vi.setSystemTime(asOf);
      await apply(db, returned);
      if (late) await apply(db, expiry);
      expect(january(db)).toMatchObject({
        members: 1,
        retained: [1, 0, 1],
        retentionObserved: [1, 1, 1],
      });
      expect(current(db).state).toBe("Active");
    },
  );
  it("keeps the refund gap through cancellation and reversal", async () => {
    const db = new MemDb();
    vi.setSystemTime(at("2026-01-01"));
    await apply(db, {
      type: "SubscriptionStarted",
      occurredAt: Date.now(),
      purchaseDate: Date.now(),
      expiresAt: at("2026-06-01"),
    });
    vi.setSystemTime(at("2026-02-01"));
    await apply(db, {
      type: "PurchaseRefunded",
      occurredAt: Date.now(),
      revocationDate: Date.now(),
      expiresAt: at("2026-06-01"),
      cancellationReason: "Refunded",
    });
    vi.setSystemTime(at("2026-02-15"));
    await apply(db, {
      type: "SubscriptionCanceled",
      occurredAt: Date.now(),
      purchaseDate: at("2026-01-01"),
      expiresAt: at("2026-06-01"),
      willRenew: false,
    });
    vi.setSystemTime(at("2026-03-01"));
    await apply(db, {
      type: "SubscriptionStarted",
      occurredAt: Date.now(),
      purchaseDate: at("2026-01-01"),
      expiresAt: at("2026-06-01"),
      refundReversal: true,
    });
    expect(january(db)).toMatchObject({
      retained: [1, 0, 1],
      retentionObserved: [1, 1, 1],
    });
    expect(current(db).analytics).toMatchObject({
      paidMicros: 9_990_000,
      refundedMicros: 0,
    });
  });
  it("uses Apple purchaseDate without changing notification ordering", async () => {
    const db = new MemDb();
    vi.setSystemTime(at("2026-02-01T01:00:00Z"));
    const normalized = normalizeAppleAsn({
      payload: {
        notificationType: "SUBSCRIBED",
        subtype: "INITIAL_BUY",
        notificationUUID: "late-january",
        signedDate: Date.now(),
        data: { environment: "Production" },
      },
      transaction: {
        originalTransactionId: TOKEN,
        transactionId: "charge",
        type: "Auto-Renewable Subscription",
        productId: "premium_monthly",
        purchaseDate: at("2026-01-31T12:00:00Z"),
        expiresDate: at("2026-03-01"),
        currency: "USD",
        price: 9990,
      },
    });
    await apply(db, normalized);
    expect(current(db).lastEventOccurredAt).toBe(Date.now());
    expect(current(db).analytics?.firstPaidAt).toBe(at("2026-01-31T12:00:00Z"));
    expect(january(db)).toMatchObject({ members: 1, retained: [1, 1, 0] });
  });
  it("keeps successor authority across two links and a late predecessor expiry", async () => {
    const db = new MemDb();
    const google = {
      platform: "Android",
      store: "google",
      source: "GooglePlayRealTimeDeveloperNotifications",
    } as const;
    vi.setSystemTime(at("2026-01-01"));
    await apply(db, {
      ...google,
      type: "SubscriptionStarted",
      occurredAt: Date.now(),
      expiresAt: at("2026-05-01"),
    });
    vi.setSystemTime(at("2026-03-01"));
    await apply(db, {
      ...google,
      type: "SubscriptionStarted",
      purchaseToken: "second",
      linkedPurchaseToken: TOKEN,
      occurredAt: Date.now(),
      expiresAt: at("2026-06-01"),
    });
    vi.setSystemTime(at("2026-04-01"));
    await apply(db, {
      ...google,
      type: "SubscriptionStarted",
      purchaseToken: "third",
      linkedPurchaseToken: "second",
      occurredAt: Date.now(),
      expiresAt: at("2026-07-01"),
    });
    vi.setSystemTime(at("2026-06-01"));
    await apply(db, {
      ...google,
      type: "SubscriptionExpired",
      purchaseToken: TOKEN,
      occurredAt: at("2026-05-01"),
      expiresAt: at("2026-05-01"),
    });
    const history = current(db).analytics?.accessHistory;
    expect(accessAt(history, janEnd)).toBe(true);
    expect(accessAt(history, febEnd)).toBe(true);
    expect(accessAt(history, at("2026-05-31T23:59:59.999Z"))).toBe(true);
    expect(accessAt(history, Date.now())).toBe(true);
    expect(current(db).purchaseToken).toBe("third");
  });
  it("observes accepted verification without inventing old history or a new charge", async () => {
    const db = new MemDb();
    vi.setSystemTime(asOf);
    const args = {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "Android" as const,
      purchaseToken: TOKEN,
      existing: null,
      next: {
        state: "Active" as const,
        productId: "premium_monthly",
        expiresAt: at("2026-06-01"),
      },
      now: Date.now(),
      verifiedEvidenceAt: asOf - 1000,
    };
    await persistSubscriptionSnapshot(makeCtx(db), args);
    const first = current(db);
    expect(accessAt(first.analytics?.accessHistory, febEnd)).toBeNull();
    expect(accessAt(first.analytics?.accessHistory, asOf)).toBe(true);
    expect(first.analytics).toMatchObject({ paidMicros: 0, refundedMicros: 0 });
    expect(first.analytics?.firstPaidAt).toBeUndefined();
    vi.setSystemTime(asOf + 86_400_000);
    await persistSubscriptionSnapshot(makeCtx(db), {
      ...args,
      existing: first,
      now: Date.now(),
    });
    expect(current(db).analytics?.accessHistory?.latest?.effectiveAt).toBe(
      asOf - 1000,
    );
  });
  it("orders delayed Play commits by the store fetch time", async () => {
    const db = new MemDb();
    vi.setSystemTime(at("2026-01-03"));
    const args = {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "Android" as const,
      purchaseToken: TOKEN,
      existing: null,
      next: {
        state: "Active" as const,
        productId: "premium_monthly",
        expiresAt: at("2026-06-01"),
      },
      now: Date.now(),
      verifiedEvidenceAt: at("2026-01-01"),
    };
    await persistSubscriptionSnapshot(makeCtx(db), args);
    vi.setSystemTime(at("2026-01-04"));
    await persistSubscriptionSnapshot(makeCtx(db), {
      ...args,
      existing: current(db),
      next: { ...args.next, state: "Expired" },
      now: Date.now(),
      verifiedEvidenceAt: at("2026-01-02"),
    });
    expect(current(db).state).toBe("Expired");
    expect(accessAt(current(db).analytics?.accessHistory, Date.now())).toBe(
      false,
    );
  });
  it("does not turn an old Apple receipt replay into a new grant", async () => {
    const db = new MemDb();
    vi.setSystemTime(at("2026-01-20"));
    await persistSubscriptionSnapshot(makeCtx(db), {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "IOS",
      purchaseToken: TOKEN,
      existing: null,
      next: {
        state: "Active",
        productId: "premium_monthly",
        expiresAt: at("2026-06-01"),
      },
      now: Date.now(),
      verifiedEvidenceAt: at("2026-01-01"),
      verifiedPurchaseDate: at("2026-01-01"),
      verifiedSignedDate: at("2026-01-01"),
    });
    vi.setSystemTime(at("2026-01-21"));
    await apply(db, {
      type: "PurchaseRefunded",
      occurredAt: at("2026-01-15"),
      revocationDate: at("2026-01-15"),
      cancellationReason: "Refunded",
    });
    expect(current(db).state).toBe("Refunded");
    expect(accessAt(current(db).analytics?.accessHistory, janEnd)).toBe(false);
    expect(
      accessAt(
        current(db).analytics?.accessHistory,
        at("2026-01-14T23:59:59.999Z"),
      ),
    ).toBe(true);
  });
  it("keeps a renewed period when Apple refunds an earlier one", async () => {
    const db = new MemDb();
    vi.setSystemTime(at("2026-01-01"));
    await apply(db, {
      type: "SubscriptionStarted",
      occurredAt: Date.now(),
      purchaseDate: at("2026-01-01"),
      expiresAt: at("2026-02-01"),
      transactionId: "january",
    });
    await db.patch(current(db)._id, { userId: "user_1" });
    vi.setSystemTime(at("2026-02-01"));
    await apply(db, {
      type: "SubscriptionRenewed",
      occurredAt: Date.now(),
      purchaseDate: at("2026-02-01"),
      expiresAt: at("2026-03-01"),
      transactionId: "february",
      willRenew: true,
    });
    vi.setSystemTime(at("2026-02-10"));
    const refund = {
      type: "PurchaseRefunded",
      occurredAt: Date.now(),
      purchaseDate: at("2026-01-01"),
      expiresAt: at("2026-02-01"),
      revocationDate: Date.now(),
      cancellationReason: "Refunded",
      transactionId: "january",
    } as const;
    await apply(db, refund);

    expect(current(db)).toMatchObject({
      state: "Active",
      expiresAt: at("2026-03-01"),
      willRenew: true,
      analytics: { refundedMicros: 9_990_000 },
    });
    expect(
      accessAt(current(db).analytics?.accessHistory, at("2026-02-11")),
    ).toBe(true);
    const reported = db.rows("commerceEvents").slice(-1)[0];
    expect(reported).toMatchObject({
      eventType: "subscription.refunded",
      transactionId: "january",
      entitlementActive: true,
      userId: "user_1",
    });
    expect(reported).not.toHaveProperty("subscription");

    const eventCount = db.rows("commerceEvents").length;
    vi.setSystemTime(at("2026-02-12"));
    await apply(db, {
      type: "SubscriptionStarted",
      occurredAt: Date.now(),
      purchaseDate: at("2026-01-01"),
      expiresAt: at("2026-02-01"),
      transactionId: "january",
      refundReversal: true,
    });
    expect(current(db)).toMatchObject({
      state: "Active",
      expiresAt: at("2026-03-01"),
      analytics: { refundedMicros: 0 },
    });
    expect(
      accessAt(current(db).analytics?.accessHistory, at("2026-02-13")),
    ).toBe(true);
    // Neither event is about the period in use, so neither shows a snapshot.
    expect(db.rows("commerceEvents")).toHaveLength(eventCount + 1);
    expect(db.rows("commerceEvents").slice(-1)[0]).toMatchObject({
      eventType: "subscription.recovered",
      transactionId: "january",
      entitlementActive: true,
      userId: "user_1",
    });
    expect(db.rows("commerceEvents").slice(-1)[0]).not.toHaveProperty(
      "subscription",
    );
    expect(
      db
        .rows("commerceEvents")
        .filter((event) => event.eventType === "entitlement.revoked"),
    ).toEqual([]);

    // Refunding the period in use still ends access.
    await apply(db, {
      ...refund,
      occurredAt: Date.now(),
      purchaseDate: at("2026-02-01"),
      expiresAt: at("2026-03-01"),
      transactionId: "february",
    });
    expect(current(db).state).toBe("Refunded");
  });
  it.each([
    ["SubscriptionInGracePeriod", "InGracePeriod", at("2026-03-10")],
    // Apple can report grace without its deadline.
    ["SubscriptionInGracePeriod", "InGracePeriod", undefined],
    ["SubscriptionInBillingRetry", "InBillingRetry", at("2026-03-01")],
  ] as const)(
    "keeps %s when a refund for an earlier period is reversed",
    async (type, state, expiresAt) => {
      const db = new MemDb();
      vi.setSystemTime(at("2026-02-01"));
      await apply(db, {
        type: "SubscriptionStarted",
        occurredAt: Date.now(),
        purchaseDate: at("2026-02-01"),
        expiresAt: at("2026-03-01"),
        transactionId: "february",
      });
      await db.patch(current(db)._id, { userId: "user_1" });
      vi.setSystemTime(at("2026-03-02"));
      await apply(db, {
        type,
        occurredAt: Date.now(),
        purchaseDate: at("2026-02-01"),
        expiresAt,
        transactionId: "february",
      });
      const { analytics: _, ...before } = structuredClone(current(db));
      const eventCount = db.rows("commerceEvents").length;
      vi.setSystemTime(at("2026-03-03"));
      await apply(db, {
        type: "SubscriptionStarted",
        occurredAt: Date.now(),
        purchaseDate: at("2026-01-01"),
        expiresAt: at("2026-02-01"),
        transactionId: "january",
        refundReversal: true,
      });
      expect(before.state).toBe(state);
      expect(current(db)).toMatchObject(before);
      const reported = db.rows("commerceEvents").slice(eventCount);
      expect(reported).toMatchObject([
        {
          eventType: "subscription.recovered",
          transactionId: "january",
          entitlementActive: state === "InGracePeriod",
        },
      ]);
      expect(reported[0]).not.toHaveProperty("subscription");
    },
  );
  it("applies a delayed refund of the current period after an earlier period's", async () => {
    const db = new MemDb();
    const refund = (
      month: string,
      start: string,
      end: string,
      signed: string,
    ) =>
      apply(db, {
        type: "PurchaseRefunded",
        occurredAt: at(signed),
        purchaseDate: at(start),
        expiresAt: at(end),
        revocationDate: at(signed),
        cancellationReason: "Refunded",
        transactionId: month,
      });
    vi.setSystemTime(at("2026-02-01"));
    await apply(db, {
      type: "SubscriptionStarted",
      occurredAt: Date.now(),
      purchaseDate: at("2026-02-01"),
      expiresAt: at("2026-03-01"),
      transactionId: "february",
    });
    vi.setSystemTime(at("2026-02-12"));
    await refund("january", "2026-01-01", "2026-02-01", "2026-02-11");
    expect(current(db).state).toBe("Active");
    // Signed first, delivered second.
    await refund("february", "2026-02-01", "2026-03-01", "2026-02-10");
    expect(current(db).state).toBe("Refunded");
  });
  it.each([
    ["SubscriptionInGracePeriod", at("2026-03-10")],
    ["SubscriptionInGracePeriod", undefined],
    ["SubscriptionInBillingRetry", at("2026-03-10")],
  ] as const)(
    "restores access when a later period's reversal follows only %s (%s)",
    async (type, deadline) => {
      const db = new MemDb();
      vi.setSystemTime(at("2026-03-01"));
      await apply(db, {
        type,
        occurredAt: Date.now(),
        purchaseDate: at("2026-02-01"),
        expiresAt: deadline,
        transactionId: "february",
      });
      await db.patch(current(db)._id, { userId: "user_1" });
      // The renewal and its refund were never delivered.
      vi.setSystemTime(at("2026-03-20"));
      await apply(db, {
        type: "SubscriptionStarted",
        occurredAt: Date.now(),
        purchaseDate: at("2026-03-05"),
        expiresAt: at("2026-04-05"),
        transactionId: "march",
        refundReversal: true,
      });
      expect(current(db)).toMatchObject({
        state: "Active",
        expiresAt: at("2026-04-05"),
      });
      expect(
        db
          .rows("commerceEvents")
          .find((event) => event.eventType === "subscription.recovered"),
      ).toMatchObject({
        transactionId: "march",
        entitlementActive: true,
        subscription: { state: "Active", expiresAt: at("2026-04-05") },
      });
      const history = current(db).analytics?.accessHistory;
      expect(accessAt(history, at("2026-03-21"))).toBe(true);
      expect(accessAt(history, at("2026-04-06"))).toBe(false);
    },
  );
  it("revokes the current product, not the one refunded earlier", async () => {
    const db = new MemDb();
    vi.setSystemTime(at("2026-02-01"));
    await apply(db, {
      type: "SubscriptionStarted",
      occurredAt: Date.now(),
      productId: "premium",
      purchaseDate: at("2026-02-01"),
      expiresAt: at("2026-03-01"),
      transactionId: "february",
    });
    await db.patch(current(db)._id, { userId: "user_1" });
    // The paid period has ended, but its expiry has not been delivered yet.
    vi.setSystemTime(at("2026-03-02"));
    await apply(db, {
      type: "PurchaseRefunded",
      occurredAt: Date.now(),
      productId: "basic",
      purchaseDate: at("2026-01-01"),
      expiresAt: at("2026-02-01"),
      cancellationReason: "Refunded",
      transactionId: "january",
    });
    const revoked = () =>
      db
        .rows("commerceEvents")
        .filter((event) => event.eventType === "entitlement.revoked");
    expect(revoked()).toEqual([]);
    await apply(db, {
      type: "SubscriptionExpired",
      occurredAt: Date.now() + 1,
      productId: "premium",
      expiresAt: at("2026-03-01"),
      transactionId: "february",
    });
    expect(revoked()).toMatchObject([{ productId: "premium" }]);
  });
  it("corrects access history before the renewal when a refund arrives late", async () => {
    const db = new MemDb();
    const day = (date: string) => at(date) - 1;
    vi.setSystemTime(at("2026-01-10"));
    await apply(db, {
      type: "SubscriptionStarted",
      occurredAt: Date.now(),
      purchaseDate: at("2026-01-10"),
      expiresAt: at("2026-02-10"),
      transactionId: "first",
    });
    // The renewal can start before the refunded period would have ended.
    vi.setSystemTime(at("2026-02-09"));
    await apply(db, {
      type: "SubscriptionRenewed",
      occurredAt: Date.now(),
      purchaseDate: at("2026-02-09"),
      expiresAt: at("2026-03-10"),
      transactionId: "second",
    });
    vi.setSystemTime(at("2026-02-12"));
    await apply(db, {
      type: "PurchaseRefunded",
      occurredAt: Date.now(),
      purchaseDate: at("2026-01-10"),
      expiresAt: at("2026-02-10"),
      revocationDate: at("2026-01-20"),
      cancellationReason: "Refunded",
      transactionId: "first",
    });

    const history = current(db).analytics?.accessHistory;
    expect(accessAt(history, day("2026-01-19"))).toBe(true);
    expect(accessAt(history, day("2026-01-25"))).toBe(false);
    expect(accessAt(history, day("2026-02-09"))).toBe(false);
    expect(accessAt(history, day("2026-02-10"))).toBe(true);
    expect(accessAt(history, at("2026-02-12"))).toBe(true);
  });
  it("keeps an upgrade active when Apple refunds the plan it replaced", async () => {
    const db = new MemDb();
    vi.setSystemTime(at("2026-01-01"));
    await apply(db, {
      type: "SubscriptionStarted",
      occurredAt: Date.now(),
      purchaseDate: at("2026-01-01"),
      expiresAt: at("2026-02-01"),
      transactionId: "basic",
    });
    vi.setSystemTime(at("2026-01-15"));
    await apply(db, {
      type: "SubscriptionProductChanged",
      subscriptionState: "Active",
      effectiveImmediately: true,
      occurredAt: Date.now(),
      purchaseDate: at("2026-01-15"),
      expiresAt: at("2026-02-15"),
      transactionId: "premium",
    });
    vi.setSystemTime(at("2026-01-20"));
    await apply(db, {
      type: "PurchaseRefunded",
      occurredAt: Date.now(),
      purchaseDate: at("2026-01-01"),
      expiresAt: at("2026-02-01"),
      revocationDate: at("2026-01-16"),
      cancellationReason: "Refunded",
      transactionId: "basic",
    });

    const history = current(db).analytics?.accessHistory;
    expect(accessAt(history, at("2026-01-15") - 1)).toBe(true);
    expect(accessAt(history, at("2026-01-18") - 1)).toBe(true);
    expect(accessAt(history, at("2026-01-20"))).toBe(true);
  });
  it("keeps billing retry when Apple reports a renewal preference change", async () => {
    const db = new MemDb();
    vi.setSystemTime(at("2026-02-01"));
    await apply(db, {
      type: "SubscriptionInBillingRetry",
      occurredAt: Date.now(),
      expiresAt: at("2026-02-01"),
    });
    vi.setSystemTime(at("2026-02-05"));
    await apply(db, {
      type: "SubscriptionProductChanged",
      subscriptionState: "Active",
      occurredAt: Date.now(),
      expiresAt: at("2026-02-01"),
    });
    expect(current(db).state).toBe("InBillingRetry");
  });
  it("keeps unknown verified state unverified, not confirmed inactive", async () => {
    const db = new MemDb();
    vi.setSystemTime(asOf);
    await persistSubscriptionSnapshot(makeCtx(db), {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "Android",
      purchaseToken: TOKEN,
      existing: null,
      next: { state: "Unknown", productId: "premium_monthly" },
      now: Date.now(),
      verifiedEvidenceAt: Date.now(),
    });
    expect(accessAt(current(db).analytics?.accessHistory, asOf)).toBeNull();
  });
  it("records Apple's immediate upgrade without applying a scheduled preference", async () => {
    for (const immediate of [false, true]) {
      const db = new MemDb();
      vi.setSystemTime(at("2026-01-01"));
      await apply(db, {
        type: "SubscriptionStarted",
        occurredAt: Date.now(),
        purchaseDate: Date.now(),
        expiresAt: at("2026-02-01"),
      });
      vi.setSystemTime(at("2026-01-15"));
      await apply(db, {
        type: "SubscriptionProductChanged",
        productId: "premium_yearly",
        occurredAt: Date.now(),
        purchaseDate: Date.now(),
        expiresAt: at("2027-01-15"),
        effectiveImmediately: immediate,
      });
      expect(accessAt(current(db).analytics?.accessHistory, febEnd)).toBe(
        immediate,
      );
    }
  });
  it("does not backdate the current Play status into an old notification", async () => {
    const db = new MemDb();
    vi.setSystemTime(asOf);
    await apply(db, {
      type: "SubscriptionStarted",
      platform: "Android",
      store: "google",
      source: "GooglePlayRealTimeDeveloperNotifications",
      occurredAt: at("2026-01-01"),
      snapshotObservedAt: asOf,
      subscriptionState: "Active",
      expiresAt: at("2026-04-01"),
    });
    expect(january(db)).toMatchObject({
      members: 1,
      retained: [0, 0, 1],
      retentionObserved: [0, 0, 1],
    });
  });
  it("keeps the paid period of an Apple receipt first verified after expiry", async () => {
    const db = new MemDb();
    const purchaseDate = at("2026-09-01");
    const expiresAt = at("2026-10-01");
    vi.setSystemTime(at("2026-10-05"));
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "IOS",
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.EXPIRED,
      expiresAt,
      verifiedPurchaseDate: purchaseDate,
      verifiedSignedDate: Date.now(),
      evidenceAt: purchaseDate,
    });
    const row = current(db);
    const history = row.analytics?.accessHistory;
    expect(row.state).toBe("Expired");
    expect(accessAt(history, at("2026-08-31T23:59:59.999Z"))).toBeNull();
    expect(accessAt(history, at("2026-09-30T23:59:59.999Z"))).toBe(true);
    expect(accessAt(history, expiresAt)).toBe(false);
    expect(accessAt(history, Date.now())).toBe(false);
    expect(row.analytics).toMatchObject({ paidMicros: 0, refundedMicros: 0 });
    expect(row.analytics?.firstPaidAt).toBeUndefined();
  });
  it("keeps natural Apple expiry dated at expiry when a receipt is reverified", async () => {
    const db = new MemDb();
    const purchaseDate = at("2026-09-01");
    const args = {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "IOS" as const,
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      expiresAt: at("2026-10-01"),
      verifiedPurchaseDate: purchaseDate,
      evidenceAt: purchaseDate,
    };
    vi.setSystemTime(at("2026-09-10"));
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...args,
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      verifiedSignedDate: Date.now(),
    });
    vi.setSystemTime(at("2026-10-05"));
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...args,
      purchaseState: HarmonizedPurchaseState.EXPIRED,
      verifiedSignedDate: Date.now(),
    });
    const history = current(db).analytics?.accessHistory;
    expect(current(db).state).toBe("Expired");
    expect(accessAt(history, at("2026-09-30T23:59:59.999Z"))).toBe(true);
    expect(accessAt(history, at("2026-10-04T23:59:59.999Z"))).toBe(false);
    expect(accessAt(history, Date.now())).toBe(false);
    expect(history?.latest?.effectiveAt).toBe(purchaseDate);
  });
  it("keeps a lapse before a later Apple period first verified after expiry", async () => {
    const db = new MemDb();
    const args = {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "IOS" as const,
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.EXPIRED,
    };
    vi.setSystemTime(at("2026-03-05"));
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...args,
      expiresAt: at("2026-02-01"),
      verifiedPurchaseDate: at("2026-01-01"),
      verifiedSignedDate: Date.now(),
      evidenceAt: at("2026-01-01"),
    });
    vi.setSystemTime(at("2026-04-05"));
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...args,
      expiresAt: at("2026-04-01"),
      verifiedPurchaseDate: at("2026-03-01"),
      verifiedSignedDate: Date.now(),
      evidenceAt: at("2026-03-01"),
    });
    const history = current(db).analytics?.accessHistory;
    expect(accessAt(history, janEnd)).toBe(true);
    expect(accessAt(history, febEnd)).toBe(false);
    expect(accessAt(history, at("2026-03-31T23:59:59.999Z"))).toBe(true);
    expect(accessAt(history, Date.now())).toBe(false);
    expect(current(db).analytics?.paidMicros).toBe(0);
  });
  it("keeps a re-signed change to the same Apple period's expiry undated", async () => {
    const db = new MemDb();
    const purchaseDate = at("2026-01-01");
    const args = {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "IOS" as const,
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      verifiedPurchaseDate: purchaseDate,
      evidenceAt: purchaseDate,
    };
    vi.setSystemTime(at("2026-01-10"));
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...args,
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      expiresAt: at("2026-06-01"),
      verifiedSignedDate: Date.now(),
    });
    vi.setSystemTime(at("2026-01-20"));
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...args,
      purchaseState: HarmonizedPurchaseState.EXPIRED,
      expiresAt: at("2026-01-15"),
      verifiedSignedDate: Date.now(),
    });
    expect(
      accessAt(current(db).analytics?.accessHistory, Date.now()),
    ).toBeNull();
    vi.setSystemTime(at("2026-01-21"));
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...args,
      purchaseState: HarmonizedPurchaseState.EXPIRED,
      expiresAt: at("2026-01-15"),
      verifiedSignedDate: Date.now(),
    });
    expect(
      accessAt(current(db).analytics?.accessHistory, Date.now()),
    ).toBeNull();
    expect(
      accessAt(
        current(db).analytics?.accessHistory,
        at("2026-01-14T23:59:59.999Z"),
      ),
    ).toBe(true);
  });
  it.each([HarmonizedPurchaseState.ENTITLED, HarmonizedPurchaseState.EXPIRED])(
    "keeps undated Apple %s history unknown",
    async (purchaseState) => {
      const db = new MemDb();
      vi.setSystemTime(at("2026-10-05"));
      await recordVerifiedSubscriptionHandler(makeCtx(db), {
        projectId: PROJECT_ID as Id<"projects">,
        platform: "IOS",
        purchaseToken: TOKEN,
        productId: "premium_monthly",
        purchaseState,
        expiresAt: at("2026-10-01"),
        verifiedSignedDate: Date.now(),
      });
      const history = current(db).analytics?.accessHistory;
      expect(accessAt(history, at("2026-09-30T23:59:59.999Z"))).toBeNull();
      expect(accessAt(history, Date.now())).toBeNull();
    },
  );
  it("keeps an undated receipt-only refund reversal unknown at signing time", async () => {
    const db = new MemDb();
    vi.setSystemTime(at("2026-01-16"));
    const args = {
      projectId: PROJECT_ID as Id<"projects">,
      platform: "IOS" as const,
      purchaseToken: TOKEN,
      productId: "premium_monthly",
      purchaseState: HarmonizedPurchaseState.CANCELED,
      expiresAt: at("2026-06-01"),
      verifiedPurchaseDate: at("2026-01-01"),
      verifiedSignedDate: at("2026-01-16"),
      evidenceAt: at("2026-01-15"),
    };
    await recordVerifiedSubscriptionHandler(makeCtx(db), args);
    expect(current(db).state).toBe("Revoked");
    expect(accessAt(current(db).analytics?.accessHistory, Date.now())).toBe(
      false,
    );
    vi.setSystemTime(at("2026-01-20"));
    await recordVerifiedSubscriptionHandler(makeCtx(db), {
      ...args,
      purchaseState: HarmonizedPurchaseState.ENTITLED,
      verifiedSignedDate: Date.now(),
      evidenceAt: at("2026-01-01"),
    });
    expect(current(db).state).toBe("Active");
    expect(
      accessAt(current(db).analytics?.accessHistory, Date.now()),
    ).toBeNull();
    expect(
      accessAt(
        current(db).analytics?.accessHistory,
        at("2026-01-16T23:59:59.999Z"),
      ),
    ).toBe(false);
    expect(current(db).analytics?.paidMicros).toBe(0);
  });
});
