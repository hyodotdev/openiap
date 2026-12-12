import { latestUsdRates, usdRatesValidator } from "../fx/rates";
import { grantShape, userEntitlements } from "../entitlements/shared";
import { assertCliScope } from "../cli/scope";
import { SUBSCRIPTION_SCAN_BYTES } from "./accessHistory";
import { REVENUE_COUNTERS } from "./revenueCounters";
import { query, type QueryCtx } from "../_generated/server";
import { ConvexError, v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";

import {
  canReadRawStoreEvidence,
  resolveOperatorProject,
  resolveProjectByApiKeyFromDb,
  resolveProjectByIdForCurrentUserFromDb,
} from "../projects/helpers";
import {
  isValidSubscriptionUserId,
  MAX_SUBSCRIPTION_USER_ID_LENGTH,
  SUBSCRIPTION_ENVIRONMENT_SCOPES,
  type SubscriptionEnvironmentScope,
} from "./limits";
import {
  loadStatsPeriods,
  statsAreCurrent,
  statsContributionFor,
} from "./stats";
import { subscriptionEnvironment } from "./analyticsFacts";
import { ROLLUP_DEFINITIONS_VERSION } from "./revenueMetrics";
import { entitlementActive, isMisrecordedApplePass } from "./stateMachine";
import { selectMostRecentlyUpdatedSubscription } from "./selectLatest";
import {
  DEFAULT_REPORTING_CURRENCY,
  normalizeReportingCurrencyOrDefault,
} from "../utils/currency";
import { storeOf } from "../commerce/internal";
import { notifyingStoreValidator, purchaseStoreValidator } from "../schema";
import {
  purchaseIssueCauseValidator,
  receiptEnvironmentValidator,
  subscriptionStateValidator,
} from "../utils/validation";

const subscriptionFields = {
  id: v.id("subscriptions"),
  productId: v.string(),
  platform: v.union(v.literal("IOS"), v.literal("Android")),
  state: subscriptionStateValidator,
  expiresAt: v.optional(v.number()),
  renewsAt: v.optional(v.number()),
  willRenew: v.optional(v.boolean()),
  cancellationReason: v.optional(v.string()),
  currency: v.optional(v.string()),
  priceAmountMicros: v.optional(v.number()),
  startedAt: v.number(),
  updatedAt: v.number(),
  // Legacy server responses preserve this required MAUI field; v2 omits it.
  purchaseToken: v.string(),
  originalTransactionId: v.optional(v.string()),
  userId: v.optional(v.string()),
};
const subscriptionShape = v.object(subscriptionFields);
const subscriptionV2Shape = v.object({
  id: v.id("subscriptions"),
  productId: v.string(),
  platform: v.union(v.literal("IOS"), v.literal("Android")),
  store: v.optional(notifyingStoreValidator),
  state: subscriptionStateValidator,
  expiresAt: v.optional(v.number()),
  renewsAt: v.optional(v.number()),
  willRenew: v.optional(v.boolean()),
  cancellationReason: v.optional(v.string()),
  currency: v.optional(v.string()),
  priceAmountMicros: v.optional(v.number()),
  startedAt: v.number(),
  updatedAt: v.number(),
  userId: v.optional(v.string()),
});
const subscriptionEvaluationRowShape = v.object({
  ...subscriptionFields,
  createdAt: v.number(),
  // Sandbox rows still entitle (App Review buys in Sandbox); servers can
  // exclude them by this. Omitted when the store never reported it.
  environment: v.optional(receiptEnvironmentValidator),
});
type SubscriptionRow = Infer<typeof subscriptionShape>;
type SubscriptionV2Row = Infer<typeof subscriptionV2Shape>;
type SubscriptionEvaluationRow = Infer<typeof subscriptionEvaluationRowShape>;
export const MAX_USER_SUBSCRIPTION_ROWS = 200;

const environmentScopeValidator = v.union(
  ...SUBSCRIPTION_ENVIRONMENT_SCOPES.map((scope) => v.literal(scope)),
);

// Xcode counts as Sandbox, as for receipts.
function reportedEnvironment(
  sub: Doc<"subscriptions">,
): "Sandbox" | "Production" | undefined {
  const environment = sub.environment ?? sub.lastEventSource?.environment;
  if (environment === undefined) return undefined;
  return environment === "Production" ? "Production" : "Sandbox";
}

function subscriptionInEnvironment(
  sub: Doc<"subscriptions">,
  scope: SubscriptionEnvironmentScope | undefined,
): boolean {
  if (scope === undefined) return true;
  const environment = reportedEnvironment(sub);
  if (environment === undefined) return false;
  return (
    scope === "all" ||
    (scope === "production"
      ? environment === "Production"
      : environment === "Sandbox")
  );
}

function isActive(sub: Doc<"subscriptions">, now: number): boolean {
  return entitlementActive(sub, now);
}

function isEntitledState(sub: Doc<"subscriptions">): boolean {
  return sub.state === "Active" || sub.state === "InGracePeriod";
}

export function assertUserSubscriptionRowLimit(
  rows: Array<Doc<"subscriptions">>,
): void {
  if (rows.length <= MAX_USER_SUBSCRIPTION_ROWS) return;
  throw new ConvexError({
    code: "ENTITLEMENT_SNAPSHOT_TOO_LARGE",
    message:
      "This user has more than 200 subscription rows. Contact IAPKit support before retrying.",
  });
}

async function userSubscriptionRows(
  ctx: QueryCtx,
  projectId: Id<"projects">,
  userId: string,
): Promise<Array<Doc<"subscriptions">>> {
  const rows = await ctx.db
    .query("subscriptions")
    .withIndex("by_project_and_user_and_updated", (q) =>
      q.eq("projectId", projectId).eq("userId", userId),
    )
    .order("desc")
    .take(MAX_USER_SUBSCRIPTION_ROWS + 1);
  assertUserSubscriptionRowLimit(rows);
  return rows;
}

export function shapeSubscriptionEvaluationSnapshot(
  rows: Array<Doc<"subscriptions">>,
): {
  candidates: SubscriptionEvaluationRow[];
  fallback: SubscriptionEvaluationRow | null;
} {
  const fallback = selectMostRecentlyUpdatedSubscription(rows);
  return {
    // The snapshot omits lastEventId, so the legacy-pass guard runs here.
    candidates: rows
      .filter((row) => isEntitledState(row) && !isMisrecordedApplePass(row))
      .map(shapeSubscriptionEvaluationRow),
    fallback: fallback ? shapeSubscriptionEvaluationRow(fallback) : null,
  };
}

function shapeSubscriptionEvaluationRow(
  sub: Doc<"subscriptions">,
): SubscriptionEvaluationRow {
  const environment = reportedEnvironment(sub);
  return {
    ...shapeSubscriptionRow(sub),
    createdAt: sub._creationTime,
    ...(environment ? { environment } : {}),
  };
}

export function shapeSubscriptionRow(
  sub: Doc<"subscriptions">,
): SubscriptionRow {
  const row: SubscriptionRow = {
    id: sub._id,
    productId: sub.productId,
    platform: sub.platform,
    state: sub.state,
    expiresAt: sub.expiresAt,
    renewsAt: sub.renewsAt,
    willRenew: sub.willRenew,
    cancellationReason: sub.cancellationReason,
    currency: sub.currency,
    priceAmountMicros: sub.priceAmountMicros,
    startedAt: sub.startedAt,
    updatedAt: sub.updatedAt,
    purchaseToken: sub.purchaseToken,
    userId: sub.userId,
  };

  if (sub.platform === "IOS") {
    return {
      ...row,
      originalTransactionId: sub.purchaseToken,
    };
  }

  return row;
}

export function shapeSubscriptionV2Row(
  sub: Doc<"subscriptions">,
): SubscriptionV2Row {
  return {
    id: sub._id,
    productId: sub.productId,
    platform: sub.platform,
    ...(sub.store ? { store: sub.store } : {}),
    state: sub.state,
    expiresAt: sub.expiresAt,
    renewsAt: sub.renewsAt,
    willRenew: sub.willRenew,
    cancellationReason: sub.cancellationReason,
    currency: sub.currency,
    priceAmountMicros: sub.priceAmountMicros,
    startedAt: sub.startedAt,
    updatedAt: sub.updatedAt,
    userId: sub.userId,
  };
}

async function projectByApiKey(
  ctx: QueryCtx,
  apiKey: string | undefined,
  requiredAccess: "client" | "admin" = "client",
): Promise<Doc<"projects"> | null> {
  if (!apiKey) return null;
  const resolved = await resolveProjectByApiKeyFromDb(
    ctx,
    apiKey,
    requiredAccess,
  );
  return resolved?.project ?? null;
}

async function requireAdminProjectByApiKey(
  ctx: QueryCtx,
  apiKey: string,
): Promise<Doc<"projects">> {
  const project = await projectByApiKey(ctx, apiKey, "admin");
  if (!project) {
    throw new ConvexError({
      code: "INVALID_API_KEY",
      message: "API key is invalid or inactive",
    });
  }
  return project;
}

async function projectByIdForCurrentUser(
  ctx: QueryCtx,
  projectId: Id<"projects"> | undefined,
): Promise<Doc<"projects"> | null> {
  if (!projectId) return null;
  const resolved = await resolveProjectByIdForCurrentUserFromDb(ctx, projectId);
  return resolved?.project ?? null;
}

async function projectForReadArgs(
  ctx: QueryCtx,
  args: {
    apiKey?: string;
    projectId?: Id<"projects">;
  },
  apiKeyAccess: "client" | "admin" = "client",
): Promise<Doc<"projects"> | null> {
  if (args.projectId) {
    return projectByIdForCurrentUser(ctx, args.projectId);
  }

  if (args.apiKey !== undefined) {
    return projectByApiKey(ctx, args.apiKey, apiKeyAccess);
  }

  throw new Error("apiKey or projectId is required.");
}

// A dashboard member reads the list without store tokens; secret API keys
// keep them for reconciliation.
async function listReadAccess(
  ctx: QueryCtx,
  args: { apiKey?: string; projectId?: Id<"projects"> },
): Promise<{ project: Doc<"projects">; storeTokens: boolean } | null> {
  if (args.projectId) {
    const access = await resolveProjectByIdForCurrentUserFromDb(
      ctx,
      args.projectId,
    );
    return access
      ? {
          project: access.project,
          storeTokens: canReadRawStoreEvidence(access.role),
        }
      : null;
  }
  const project = await projectForReadArgs(ctx, args, "admin");
  return project ? { project, storeTokens: true } : null;
}

// purchaseToken stays present but empty: the field is required (see above).
function withoutStoreToken(row: SubscriptionRow): SubscriptionRow {
  const { originalTransactionId: _originalTransactionId, ...rest } = row;
  return { ...rest, purchaseToken: "" };
}

export interface MrrCurrencyEntry {
  currency: string;
  mrrMicros: number;
}

/**
 * Selects the headline MRR entry for a project's reporting currency.
 *
 * `reportingCurrency` is normalized via `normalizeReportingCurrencyOrDefault`,
 * so unknown or invalid input falls back to `DEFAULT_REPORTING_CURRENCY`.
 * If no entry matches the normalized currency, returned `mrrMicros` is `0`.
 * Returned `excludedMrrByCurrency` contains every non-reporting-currency entry.
 *
 * @param entries Per-currency MRR rows already summed for the project.
 * @param reportingCurrency Project-configured reporting currency, raw or normalized.
 * @returns The normalized `currency`, selected `mrrMicros`, and excluded rows.
 */
export function selectReportingMrr(
  entries: MrrCurrencyEntry[],
  reportingCurrency: string | null | undefined,
): {
  currency: string;
  mrrMicros: number;
  excludedMrrByCurrency: MrrCurrencyEntry[];
} {
  const normalizedReportingCurrency =
    normalizeReportingCurrencyOrDefault(reportingCurrency);
  const reportingEntry = entries.find(
    (entry) => entry.currency === normalizedReportingCurrency,
  );

  return {
    currency: normalizedReportingCurrency,
    mrrMicros: reportingEntry?.mrrMicros ?? 0,
    excludedMrrByCurrency: entries.filter(
      (entry) => entry.currency !== normalizedReportingCurrency,
    ),
  };
}

// Clock-free snapshot for the Fly HTTP layer, so Convex can cache it and
// invalidate it on row changes. Of the historical rows only the latest is kept,
// as the status fallback; Fly drops candidates whose expiresAt has passed using
// its own clock.
export const subscriptionEvaluationSnapshot = query({
  args: {
    apiKey: v.string(),
    userId: v.string(),
  },
  returns: v.object({
    projectId: v.union(v.id("projects"), v.null()),
    candidates: v.array(subscriptionEvaluationRowShape),
    fallback: v.union(subscriptionEvaluationRowShape, v.null()),
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await requireAdminProjectByApiKey(ctx, args.apiKey);

    const rows = await userSubscriptionRows(ctx, project._id, args.userId);
    return {
      projectId: project._id,
      ...shapeSubscriptionEvaluationSnapshot(rows),
    };
  },
});

// `/v2` account reads are server-to-server. Convex repeats the admin check and
// shapes the response without store credentials before it crosses the HTTP
// boundary.
export const subscriptionStatusV2 = query({
  args: {
    apiKey: v.string(),
    userId: v.string(),
    now: v.number(),
    environment: v.optional(environmentScopeValidator),
  },
  returns: v.object({
    active: v.boolean(),
    subscription: v.union(subscriptionV2Shape, v.null()),
    environmentScope: v.optional(environmentScopeValidator),
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await requireAdminProjectByApiKey(ctx, args.apiKey);

    const subs = (
      await userSubscriptionRows(ctx, project._id, args.userId)
    ).filter((sub) => subscriptionInEnvironment(sub, args.environment));
    const activeSubs = subs.filter((candidate) =>
      isActive(candidate, args.now),
    );
    const selected = selectMostRecentlyUpdatedSubscription(
      activeSubs.length > 0 ? activeSubs : subs,
    );

    return {
      active: activeSubs.length > 0,
      subscription: selected ? shapeSubscriptionV2Row(selected) : null,
      ...(args.environment === undefined
        ? {}
        : { environmentScope: args.environment }),
    };
  },
});

export const entitlementsV2 = query({
  args: {
    apiKey: v.string(),
    userId: v.string(),
    now: v.number(),
    environment: v.optional(environmentScopeValidator),
  },
  returns: v.object({
    userId: v.string(),
    productIds: v.array(v.string()),
    subscriptions: v.array(subscriptionV2Shape),
    entitlements: v.array(v.string()),
    grants: v.array(grantShape),
    environmentScope: v.optional(environmentScopeValidator),
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await requireAdminProjectByApiKey(ctx, args.apiKey);

    const all = await userSubscriptionRows(ctx, project._id, args.userId);
    const active = all.filter(
      (sub) =>
        subscriptionInEnvironment(sub, args.environment) &&
        isActive(sub, args.now),
    );
    const productIds = Array.from(new Set(active.map((sub) => sub.productId)));
    return {
      userId: args.userId,
      productIds,
      subscriptions: active.map(shapeSubscriptionV2Row),
      ...(await userEntitlements(
        ctx,
        project._id,
        args.userId,
        new Set(productIds),
        args.now,
      )),
      ...(args.environment === undefined
        ? {}
        : { environmentScope: args.environment }),
    };
  },
});

// Authoritative server-credential gate with no side effect and no data. The
// commerce bindPurchase handler calls this before it parses store evidence, so
// an unknown or under-scoped key is rejected (UNAUTHORIZED / FORBIDDEN) before
// it can learn which stores bind or which evidence a store requires.
export const assertServerAccess = query({
  args: { apiKey: v.string() },
  returns: v.object({ ok: v.boolean() }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    await requireAdminProjectByApiKey(ctx, args.apiKey);
    return { ok: true };
  },
});

export const userErasureStatusV2 = query({
  args: {
    apiKey: v.string(),
    // The id arrives from a URL path; a malformed one must read as "no such
    // job" (404), not fail argument validation into a 500.
    jobId: v.string(),
  },
  returns: v.union(
    v.null(),
    v.object({
      jobId: v.id("subscriptionUserErasureJobs"),
      status: v.union(
        v.literal("queued"),
        v.literal("running"),
        v.literal("completed"),
      ),
      subscriptionsErased: v.number(),
      commerceEventsErased: v.number(),
      createdAt: v.number(),
      updatedAt: v.number(),
      completedAt: v.optional(v.number()),
    }),
  ),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await requireAdminProjectByApiKey(ctx, args.apiKey);
    const jobId = ctx.db.normalizeId("subscriptionUserErasureJobs", args.jobId);
    if (!jobId) return null;
    const job = await ctx.db.get(jobId);
    if (!job || job.projectId !== project._id) return null;
    return {
      jobId: job._id,
      status: job.status,
      subscriptionsErased: job.subscriptionsErased,
      commerceEventsErased: job.commerceEventsErased,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      completedAt: job.completedAt,
    };
  },
});

// Match onesub's `/onesub/status?userId=` — returns the most-recently-
// updated active subscription when the user is entitled, otherwise the
// most-recently-updated subscription overall, plus one `active` boolean
// for simple gating.
export const subscriptionStatus = query({
  args: { apiKey: v.string(), userId: v.string() },
  returns: v.object({
    active: v.boolean(),
    subscription: v.union(subscriptionShape, v.null()),
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await requireAdminProjectByApiKey(ctx, args.apiKey);

    const subs = await userSubscriptionRows(ctx, project._id, args.userId);

    const now = Date.now();
    const activeSubs = subs.filter((candidate) => isActive(candidate, now));
    const sub = selectMostRecentlyUpdatedSubscription(
      activeSubs.length > 0 ? activeSubs : subs,
    );
    if (!sub) return { active: false, subscription: null };

    return {
      active: activeSubs.length > 0,
      subscription: shapeSubscriptionRow(sub),
    };
  },
});

// Match onesub's entitlement evaluation — every productId the user
// currently has rights to. Aggregates across all subscription rows so
// a user with multiple offers (resub, family share, cross-grade) sees
// the union.
export const entitlements = query({
  args: { apiKey: v.string(), userId: v.string() },
  returns: v.object({
    userId: v.string(),
    productIds: v.array(v.string()),
    subscriptions: v.array(subscriptionShape),
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await requireAdminProjectByApiKey(ctx, args.apiKey);

    const all = await userSubscriptionRows(ctx, project._id, args.userId);

    const now = Date.now();
    const active = all.filter((sub) => isActive(sub, now));
    return {
      userId: args.userId,
      productIds: Array.from(new Set(active.map((sub) => sub.productId))),
      subscriptions: active.map(shapeSubscriptionRow),
    };
  },
});

// Filtered list for the dashboard's subscriptions page. Mirrors
// onesub's `SubscriptionStore.listFiltered` API.
export const listSubscriptions = query({
  args: {
    apiKey: v.optional(v.string()),
    projectId: v.optional(v.id("projects")),
    state: v.optional(subscriptionStateValidator),
    productId: v.optional(v.string()),
    userId: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  returns: v.object({
    items: v.array(subscriptionShape),
    total: v.number(),
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const access = await listReadAccess(ctx, args);
    if (!access) return { items: [], total: 0 };
    const { project } = access;
    const shape = access.storeTokens
      ? shapeSubscriptionRow
      : (sub: Doc<"subscriptions">) =>
          withoutStoreToken(shapeSubscriptionRow(sub));

    const limit = Math.min(Math.max(args.limit ?? 50, 1), 200);

    // A user has few subscriptions, so load them all and filter by state and
    // productId in memory.
    if (args.userId) {
      const userRows = await ctx.db
        .query("subscriptions")
        .withIndex("by_project_and_user", (q) =>
          q.eq("projectId", project._id).eq("userId", args.userId),
        )
        .order("desc")
        .collect();
      const filtered = userRows.filter((sub) => {
        if (args.state && sub.state !== args.state) return false;
        if (args.productId && sub.productId !== args.productId) return false;
        return true;
      });
      return {
        items: filtered.slice(0, limit).map(shape),
        total: filtered.length,
      };
    }

    // Every filter combination has an index (state + productId is a composite),
    // so take() never cuts off rows a post-filter would need.
    let rows: Array<Doc<"subscriptions">>;
    if (args.state && args.productId) {
      rows = await ctx.db
        .query("subscriptions")
        .withIndex("by_project_and_state_and_product", (q) =>
          q
            .eq("projectId", project._id)
            .eq("state", args.state!)
            .eq("productId", args.productId!),
        )
        .order("desc")
        .take(limit);
    } else if (args.state) {
      rows = await ctx.db
        .query("subscriptions")
        .withIndex("by_project_and_state", (q) =>
          q.eq("projectId", project._id).eq("state", args.state!),
        )
        .order("desc")
        .take(limit);
    } else if (args.productId) {
      rows = await ctx.db
        .query("subscriptions")
        .withIndex("by_project_and_product", (q) =>
          q.eq("projectId", project._id).eq("productId", args.productId!),
        )
        .order("desc")
        .take(limit);
    } else {
      rows = await ctx.db
        .query("subscriptions")
        .withIndex("by_project_and_updated", (q) =>
          q.eq("projectId", project._id),
        )
        .order("desc")
        .take(limit);
    }

    // `total` counts the rows loaded, not every match; a true count would need
    // an unbounded scan.
    return {
      items: rows.slice(0, limit).map(shape),
      total: rows.length,
    };
  },
});

// Admin reads fail on an unknown key rather than answer with an empty project.
async function projectForAdminRead(
  ctx: QueryCtx,
  args: { apiKey?: string; projectId?: Id<"projects"> },
): Promise<Doc<"projects"> | null> {
  if (!args.projectId && args.apiKey !== undefined) {
    return requireAdminProjectByApiKey(ctx, args.apiKey);
  }
  return projectForReadArgs(ctx, args, "admin");
}

// Current caches avoid a subscription scan. Legacy or expired caches use a
// bounded fallback; an incomplete result is explicit, never a current total.
export const metricsSummary = query({
  args: {
    apiKey: v.optional(v.string()),
    projectId: v.optional(v.id("projects")),
    refreshAt: v.optional(v.number()),
  },
  returns: v.object({
    environment: v.literal("Production"),
    stats: v.object({
      state: v.union(
        v.literal("current"),
        v.literal("rebuilding"),
        v.literal("incomplete"),
      ),
      asOf: v.number(),
      validUntil: v.union(v.number(), v.null()),
    }),
    recentCountsTruncated: v.boolean(),
    activeSubs: v.number(),
    inGracePeriod: v.number(),
    inBillingRetry: v.number(),
    refunded30d: v.number(),
    canceled30d: v.number(),
    // Monthly MRR in the reporting currency only; the name predates
    // per-currency MRR and is kept for dashboard and MCP consumers.
    mrrMicros: v.number(),
    currency: v.optional(v.string()),
    reportingCurrency: v.string(),
    // Per-currency MRR, each normalized to monthly by the product's
    // billingPeriod.
    mrrByCurrency: v.array(
      v.object({ currency: v.string(), mrrMicros: v.number() }),
    ),
    excludedMrrByCurrency: v.array(
      v.object({ currency: v.string(), mrrMicros: v.number() }),
    ),
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await projectForAdminRead(ctx, args);
    if (!project) {
      return {
        environment: "Production" as const,
        stats: {
          state: "incomplete" as const,
          asOf: Date.now(),
          validUntil: null,
        },
        recentCountsTruncated: false,
        activeSubs: 0,
        inGracePeriod: 0,
        inBillingRetry: 0,
        refunded30d: 0,
        canceled30d: 0,
        mrrMicros: 0,
        currency: DEFAULT_REPORTING_CURRENCY,
        reportingCurrency: DEFAULT_REPORTING_CURRENCY,
        mrrByCurrency: [],
        excludedMrrByCurrency: [],
      };
    }
    const now = Date.now();
    const cutoff = now - 30 * 24 * 60 * 60 * 1000;

    // Live state counters + MRR — read out of the incrementally
    // maintained `subscriptionStats` table.
    const statsRows = await ctx.db
      .query("subscriptionStats")
      .withIndex("by_project", (q) => q.eq("projectId", project._id))
      .collect();

    const status = await ctx.db
      .query("revenueMetricsRunStatus")
      .withIndex("by_project", (q) => q.eq("projectId", project._id))
      .unique();
    const cacheCurrent = statsRows.length > 0 && statsAreCurrent(status, now);
    // Reactive pagination retains a journal, so its indexed range stays fixed.
    const result = await ctx.db
      .query("subscriptions")
      .withIndex("by_project_and_updated", (q) =>
        q.eq("projectId", project._id),
      )
      .order("desc")
      .paginate({
        cursor: null,
        numItems: 10_000,
        maximumRowsRead: 10_000,
        maximumBytesRead: SUBSCRIPTION_SCAN_BYTES,
      });
    const pageComplete = result.isDone && result.pageStatus !== "SplitRequired";
    const recentlyChanged = result.page.filter(
      (sub) => sub.updatedAt >= cutoff,
    );
    const recentCountsTruncated =
      result.pageStatus === "SplitRequired" ||
      (!result.isDone && (result.page.at(-1)?.updatedAt ?? now) >= cutoff);
    let validUntil: number | null = cacheCurrent
      ? (status?.statsValidUntil ?? null)
      : null;
    let statsState: "current" | "rebuilding" | "incomplete" = "current";
    let activeSubs = 0;
    let inGracePeriod = 0;
    let inBillingRetry = 0;
    const mrrAccumulators = new Map<string, number>();

    if (cacheCurrent) {
      for (const row of statsRows) {
        activeSubs += row.activeSubs;
        inGracePeriod += row.inGracePeriod;
        inBillingRetry += row.inBillingRetry;
        if (row.currency && row.mrrMicros > 0) {
          mrrAccumulators.set(
            row.currency,
            (mrrAccumulators.get(row.currency) ?? 0) + row.mrrMicros,
          );
        }
      }
    } else {
      const periods = await loadStatsPeriods(ctx, project._id, result.page);
      if (!pageComplete || periods === null) {
        const rebuilding = await ctx.db
          .query("subscriptionStatsRebuilds")
          .withIndex("by_project", (q) => q.eq("projectId", project._id))
          .unique();
        statsState = rebuilding ? "rebuilding" : "incomplete";
      }
      for (const sub of result.page) {
        const contribution = statsContributionFor(
          sub,
          periods?.get(`${sub.platform}:${sub.productId}`),
          now,
        );
        if (contribution?.expiresAt !== undefined)
          validUntil =
            validUntil === null
              ? contribution.expiresAt
              : Math.min(validUntil, contribution.expiresAt);
        if (contribution?.state === "Active") {
          activeSubs += 1;
          if (contribution.mrrMicros > 0) {
            mrrAccumulators.set(
              contribution.currency,
              (mrrAccumulators.get(contribution.currency) ?? 0) +
                contribution.mrrMicros,
            );
          }
        } else if (contribution?.state === "InGracePeriod") {
          inGracePeriod += 1;
        } else if (contribution?.state === "InBillingRetry") {
          inBillingRetry += 1;
        }
      }
    }

    let refunded30d = 0;
    let canceled30d = 0;
    const CANCELED_STATES = new Set([
      "Active",
      "InGracePeriod",
      "InBillingRetry",
      "Expired",
    ]);
    for (const sub of recentlyChanged) {
      if (subscriptionEnvironment(sub) !== "Production") continue;
      if (sub.state === "Refunded") {
        refunded30d += 1;
      }
      if (
        sub.willRenew === false &&
        sub.cancellationReason === "UserCanceled" &&
        CANCELED_STATES.has(sub.state)
      ) {
        canceled30d += 1;
      }
    }

    // Sorted for stable rendering. Only the reporting currency feeds the
    // headline; the others stay in `excludedMrrByCurrency` instead of being
    // summed.
    const sorted = Array.from(mrrAccumulators.entries()).sort(
      ([a, av], [b, bv]) => (bv !== av ? bv - av : a.localeCompare(b)),
    );
    const mrrByCurrency = sorted.map(([currency, mrrMicros]) => ({
      currency,
      mrrMicros,
    }));
    const reportingMrr = selectReportingMrr(
      mrrByCurrency,
      project.reportingCurrency,
    );

    return {
      environment: "Production" as const,
      stats: {
        state: statsState,
        asOf: cacheCurrent ? status!.statsUpdatedAt! : now,
        validUntil,
      },
      recentCountsTruncated,
      activeSubs,
      inGracePeriod,
      inBillingRetry,
      refunded30d,
      canceled30d,
      mrrMicros: reportingMrr.mrrMicros,
      currency: reportingMrr.currency,
      reportingCurrency: reportingMrr.currency,
      mrrByCurrency,
      excludedMrrByCurrency: reportingMrr.excludedMrrByCurrency,
    };
  },
});

// Daily metrics for the Analytics dashboard from the `revenueMetricsDaily`
// rollups, so a render never scans `webhookEvents`. `fromDay` and `toDay` are
// inclusive UTC YYYY-MM-DD, compared as strings on the index. Returns one entry
// per (day, currency, productId, platform) of one environment, production by
// default; rows in different currencies need an FX rate to add. Definitions
// are in `revenueMetrics.ts`; the optional counters are absent on rows written
// before `definitionsFromDay`, and the trial split before `trialSplitFromDay`.
const platformValidator = v.union(v.literal("IOS"), v.literal("Android"));

// not_collected: no store notification has reached the environment.
// processing: notifications exist but the window is not rolled up yet.
// zero: the window was rolled up and nothing happened.
// ready: the window has rows.
const analyticsDataStateValidator = v.union(
  v.literal("not_collected"),
  v.literal("processing"),
  v.literal("zero"),
  v.literal("ready"),
);

const revenueCohortShape = v.object({
  month: v.string(),
  currency: v.string(),
  members: v.number(),
  revenueMicros: v.number(),
  refundedMicros: v.number(),
  // Gross revenue per member observed through `observedThrough`; never projected.
  realizedLtvMicros: v.number(),
  retained: v.array(v.number()),
  retentionObserved: v.optional(v.array(v.number())),
  trialStarts: v.number(),
  trialConversions: v.number(),
  trialsPending: v.number(),
  trialsUnobserved: v.optional(v.number()),
  observedThrough: v.string(),
});

const revenueMetricsResponse = v.object({
  days: v.array(
    v.object({
      day: v.string(),
      currency: v.string(),
      productId: v.string(),
      platform: platformValidator,
      activeSubs: v.number(),
      activeHistoryComplete: v.optional(v.boolean()),
      activeTrials: v.optional(v.number()),
      newSubs: v.number(),
      trialStarts: v.optional(v.number()),
      trialConversions: v.optional(v.number()),
      directPaidStarts: v.optional(v.number()),
      renewals: v.number(),
      cancellations: v.number(),
      expirations: v.optional(v.number()),
      refunds: v.number(),
      revenueMicros: v.number(),
      refundedMicros: v.optional(v.number()),
    }),
  ),
  // Every value in the window, for the dashboard's filter dropdowns.
  currencies: v.array(v.string()),
  productIds: v.array(v.string()),
  platforms: v.array(platformValidator),
  // The scan hit REVENUE_SCAN_CAP; the dashboard shows a banner.
  truncated: v.boolean(),
  environment: receiptEnvironmentValidator,
  dataState: analyticsDataStateValidator,
  lastRunAt: v.optional(v.number()),
  // Days from here on follow the current definitions; earlier rows mix
  // sandbox into production and have no trial split.
  definitionsFromDay: v.optional(v.string()),
  // Days from here on separate free trials, trial conversions, unpaid trial
  // expirations, refund reversals and Apple resubscribes. Earlier days omit
  // the counters that need them; unset when every day has them.
  trialSplitFromDay: v.optional(v.string()),
  // Notifications that arrived after their day's rollup and are waiting for
  // a catch-up recompute.
  pendingLateEvents: v.number(),
  oldestPendingLateDay: v.optional(v.string()),
  cohorts: v.optional(v.array(revenueCohortShape)),
  cohortsComputedAt: v.optional(v.number()),
  // Latest reference rates, so a caller can sum currencies in USD.
  usdRates: v.optional(usdRatesValidator),
});

// `days` returns every row, and a Convex array holds at most 8,192 items: about
// 92 days of 30 SKUs × 3 currencies on one platform. Hitting it sets
// `truncated`.
const REVENUE_SCAN_CAP = 8_192;

export const getRevenueMetrics = query({
  args: {
    apiKey: v.optional(v.string()),
    projectId: v.optional(v.id("projects")),
    fromDay: v.string(),
    toDay: v.string(),
    // No product, currency or platform args: the dashboard filters client-side
    // and fills its dropdowns from the unfiltered rows. Add a separate query if
    // another caller needs narrowing.
    environment: v.optional(receiptEnvironmentValidator),
    includeCohorts: v.optional(v.boolean()),
    // Opt in to `usdRates`; /v1 responses change shape only on request.
    includeUsdRates: v.optional(v.boolean()),
  },
  returns: revenueMetricsResponse,
  handler: async (ctx, args): Promise<Infer<typeof revenueMetricsResponse>> => {
    const metrics = await readRevenueMetrics(ctx, args);
    if (!args.includeUsdRates) return metrics;
    const usdRates = await latestUsdRates(ctx);
    return usdRates ? { ...metrics, usdRates } : metrics;
  },
});

async function readRevenueMetrics(
  ctx: QueryCtx,
  args: {
    apiKey?: string;
    projectId?: Id<"projects">;
    fromDay: string;
    toDay: string;
    environment?: Infer<typeof receiptEnvironmentValidator>;
    includeCohorts?: boolean;
  },
): Promise<Infer<typeof revenueMetricsResponse>> {
  await assertCliScope(ctx, "read");
  const project = await projectForAdminRead(ctx, args);
  const environment = args.environment ?? "Production";
  if (!project) {
    return {
      days: [],
      currencies: [],
      productIds: [],
      platforms: [],
      truncated: false,
      environment,
      dataState: "not_collected" as const,
      pendingLateEvents: 0,
    };
  }

  // Cap at the dashboard's longest preset plus the day before it (`RANGES`
  // in analytics.tsx; change both together) so a client cannot load every
  // rollup row.
  const MAX_RANGE_DAYS = 92;
  if (args.fromDay > args.toDay) {
    throw new Error(
      `getRevenueMetrics: fromDay (${args.fromDay}) is after toDay (${args.toDay}).`,
    );
  }
  const fromMs = Date.parse(`${args.fromDay}T00:00:00.000Z`);
  const toMs = Date.parse(`${args.toDay}T00:00:00.000Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) {
    throw new Error(
      `getRevenueMetrics: invalid ISO date(s) fromDay=${args.fromDay} toDay=${args.toDay}.`,
    );
  }
  const spanDays = Math.round((toMs - fromMs) / 86_400_000) + 1;
  if (spanDays > MAX_RANGE_DAYS) {
    throw new Error(
      `getRevenueMetrics: span of ${spanDays} days exceeds MAX_RANGE_DAYS=${MAX_RANGE_DAYS}.`,
    );
  }

  // Rows from before the environment split have none and count as
  // production.
  const environmentKeys =
    environment === "Production"
      ? (["Production", undefined] as const)
      : (["Sandbox"] as const);
  // Newest first, so a full window drops its oldest days, and legacy rows,
  // the oldest of all, go before any current one.
  const rows: Doc<"revenueMetricsDaily">[] = [];
  for (const key of environmentKeys) {
    rows.push(
      ...(await ctx.db
        .query("revenueMetricsDaily")
        .withIndex("by_project_and_environment_and_day", (q) =>
          q
            .eq("projectId", project._id)
            .eq("environment", key)
            .gte("day", args.fromDay)
            .lte("day", args.toDay),
        )
        .order("desc")
        .take(REVENUE_SCAN_CAP + 1 - rows.length)),
    );
  }
  const truncated = rows.length > REVENUE_SCAN_CAP;
  if (truncated) {
    // The day the cap cut into is partial, which would skew its totals and
    // churn base, so it goes whole unless it is the only day left.
    const cutDay = rows[REVENUE_SCAN_CAP].day;
    const keep = rows.findIndex((row) => row.day <= cutDay);
    rows.splice(keep > 0 ? keep : REVENUE_SCAN_CAP);
  }
  // Return main's day order.
  rows.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      a.currency.localeCompare(b.currency) ||
      a._creationTime - b._creationTime,
  );
  if (truncated) {
    console.warn(
      `[getRevenueMetrics] revenueMetricsDaily scan hit REVENUE_SCAN_CAP=${REVENUE_SCAN_CAP} for project=${project._id} environment=${environment} range=${args.fromDay}..${args.toDay}; the oldest days are missing.`,
    );
  }

  const currencies = new Set<string>();
  const productIds = new Set<string>();
  const platforms = new Set<"IOS" | "Android">();
  for (const row of rows) {
    if (row.currency) currencies.add(row.currency);
    productIds.add(row.productId);
    platforms.add(row.platform);
  }

  const status = await ctx.db
    .query("revenueMetricsRunStatus")
    .withIndex("by_project", (q) => q.eq("projectId", project._id))
    .unique();
  const dataState = await revenueDataState(ctx, {
    projectId: project._id,
    environment,
    hasRows: rows.some(
      (row) =>
        row.activeHistoryUnknown !== 0 ||
        REVENUE_COUNTERS.some((key) => (row[key] ?? 0) !== 0),
    ),
    toDay: args.toDay,
    status,
  });
  const cohorts = args.includeCohorts
    ? await revenueCohorts(ctx, project._id, environment)
    : undefined;
  const trialSplitFromDay = status?.trialSplitFromDay;

  return {
    days: rows.map((row) => ({
      day: row.day,
      currency: row.currency,
      productId: row.productId,
      platform: row.platform,
      activeSubs: row.activeSubs,
      activeHistoryComplete: row.activeHistoryUnknown === 0,
      newSubs: row.newSubs,
      renewals: row.renewals,
      cancellations: row.cancellations,
      refunds: row.refunds,
      revenueMicros: row.revenueMicros,
      refundedMicros: row.refundedMicros,
      // These need the free-trial flags notifications carry from
      // `trialSplitFromDay` on, so earlier days omit them.
      ...(trialSplitFromDay === undefined || row.day >= trialSplitFromDay
        ? {
            activeTrials: row.activeTrials,
            trialStarts: row.trialStarts,
            trialConversions: row.trialConversions,
            directPaidStarts: row.directPaidStarts,
            expirations: row.expirations,
          }
        : {}),
    })),
    currencies: Array.from(currencies).sort(),
    productIds: Array.from(productIds).sort(),
    platforms: Array.from(platforms).sort(),
    truncated,
    environment,
    dataState,
    lastRunAt: status?.lastRunAt,
    definitionsFromDay: status?.definitionsFromDay,
    trialSplitFromDay,
    pendingLateEvents: status?.pendingLateEvents ?? 0,
    oldestPendingLateDay: status?.oldestPendingLateDay,
    ...(cohorts
      ? { cohorts, cohortsComputedAt: status?.cohortsComputedAt }
      : {}),
  };
}

// Rows alone never mean collected: a project that only calls verify still gets
// activeSubs rows, but its event counters would read as real zeros.
async function revenueDataState(
  ctx: QueryCtx,
  args: {
    projectId: Id<"projects">;
    environment: Infer<typeof receiptEnvironmentValidator>;
    hasRows: boolean;
    toDay: string;
    status: Doc<"revenueMetricsRunStatus"> | null;
  },
): Promise<Infer<typeof analyticsDataStateValidator>> {
  const status = args.status;
  if (
    status?.lastRunAt === undefined ||
    status.definitionsVersion !== ROLLUP_DEFINITIONS_VERSION
  ) {
    // No finished run has looked for store notifications yet. Oldest rows
    // only, so new notifications never invalidate this query.
    const anyEvent = await ctx.db
      .query("webhookEvents")
      .withIndex("by_project", (q) => q.eq("projectId", args.projectId))
      .first();
    return anyEvent ? "processing" : "not_collected";
  }
  if (status.lastNotificationAt?.[args.environment] === undefined) {
    return "not_collected";
  }
  if (args.hasRows) return "ready";
  if (args.toDay > new Date(status.lastRunAt).toISOString().slice(0, 10)) {
    return "processing";
  }
  return "zero";
}

async function revenueCohorts(
  ctx: QueryCtx,
  projectId: Id<"projects">,
  environment: Infer<typeof receiptEnvironmentValidator>,
): Promise<Array<Infer<typeof revenueCohortShape>>> {
  // Rebuilt as a whole each day: at most COHORT_MONTHS × 2 × currencies rows.
  const rows = await ctx.db
    .query("revenueCohortsMonthly")
    .withIndex("by_project", (q) => q.eq("projectId", projectId))
    .collect();
  return rows
    .filter((row) => row.environment === environment)
    .sort((a, b) =>
      a.month !== b.month
        ? a.month.localeCompare(b.month)
        : a.currency.localeCompare(b.currency),
    )
    .map((row) => ({
      month: row.month,
      currency: row.currency,
      members: row.members,
      revenueMicros: row.revenueMicros,
      refundedMicros: row.refundedMicros,
      realizedLtvMicros:
        row.members > 0 ? Math.round(row.revenueMicros / row.members) : 0,
      retained: row.retained,
      retentionObserved: row.retentionObserved,
      trialStarts: row.trialStarts,
      trialConversions: row.trialConversions,
      trialsPending: row.trialsPending,
      trialsUnobserved: row.trialsUnobserved,
      observedThrough: row.observedThrough,
    }));
}

const TIMELINE_ROWS_PER_KIND = 50;

const timelineItemValidator = v.union(
  v.object({
    kind: v.literal("purchase"),
    id: v.id("purchases"),
    at: v.number(),
    store: purchaseStoreValidator,
    productId: v.optional(v.string()),
    state: v.string(),
    isValid: v.boolean(),
  }),
  v.object({
    kind: v.literal("subscription"),
    id: v.id("subscriptions"),
    at: v.number(),
    store: notifyingStoreValidator,
    productId: v.string(),
    state: subscriptionStateValidator,
    expiresAt: v.optional(v.number()),
    willRenew: v.optional(v.boolean()),
  }),
  v.object({
    kind: v.literal("event"),
    id: v.id("commerceEvents"),
    at: v.number(),
    store: notifyingStoreValidator,
    eventType: v.string(),
    productId: v.optional(v.string()),
  }),
  v.object({
    kind: v.literal("issue"),
    id: v.id("purchaseIssues"),
    at: v.number(),
    store: purchaseStoreValidator,
    cause: purchaseIssueCauseValidator,
    productId: v.optional(v.string()),
    count: v.number(),
  }),
);
export type TimelineItem = Infer<typeof timelineItemValidator>;

/**
 * One app user's purchases, subscriptions, commerce events and purchase
 * issues, newest first. Each kind is capped at 50 rows; `truncated` says a cap
 * was reached.
 */
export const userTimeline = query({
  args: {
    projectId: v.optional(v.id("projects")),
    apiKey: v.optional(v.string()),
    appUserId: v.string(),
  },
  returns: v.object({
    appUserId: v.string(),
    items: v.array(timelineItemValidator),
    truncated: v.boolean(),
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await resolveOperatorProject(ctx, args, "read");
    if (!isValidSubscriptionUserId(args.appUserId)) {
      throw new ConvexError({
        code: "INVALID_INPUT",
        message: `appUserId must be 1 to ${MAX_SUBSCRIPTION_USER_ID_LENGTH} characters`,
      });
    }
    const take = TIMELINE_ROWS_PER_KIND + 1;
    const [updatedPurchases, legacyPurchases, subscriptions, events, issues] =
      await Promise.all([
        ctx.db
          .query("purchases")
          .withIndex("by_project_and_app_user_and_updated", (q) =>
            q
              .eq("projectId", project._id)
              .eq("appUserId", args.appUserId)
              .gt("updatedAt", undefined),
          )
          .order("desc")
          .take(take),
        ctx.db
          .query("purchases")
          .withIndex("by_project_and_app_user_and_updated", (q) =>
            q
              .eq("projectId", project._id)
              .eq("appUserId", args.appUserId)
              .eq("updatedAt", undefined),
          )
          .order("desc")
          .take(take),
        ctx.db
          .query("subscriptions")
          .withIndex("by_project_and_user_and_updated", (q) =>
            q.eq("projectId", project._id).eq("userId", args.appUserId),
          )
          .order("desc")
          .take(take),
        ctx.db
          .query("commerceEvents")
          .withIndex("by_project_and_user_and_occurred", (q) =>
            q.eq("projectId", project._id).eq("userId", args.appUserId),
          )
          .order("desc")
          .take(take),
        ctx.db
          .query("purchaseIssues")
          .withIndex("by_project_and_appUserId_and_lastSeenAt", (q) =>
            q.eq("projectId", project._id).eq("appUserId", args.appUserId),
          )
          .order("desc")
          .take(take),
      ]);
    const purchases = [...updatedPurchases, ...legacyPurchases]
      .sort(
        (a, b) =>
          (b.updatedAt ?? b._creationTime) - (a.updatedAt ?? a._creationTime),
      )
      .slice(0, take);
    const items: TimelineItem[] = [
      ...purchases.slice(0, TIMELINE_ROWS_PER_KIND).map(
        (purchase): TimelineItem => ({
          kind: "purchase",
          id: purchase._id,
          at: purchase.updatedAt ?? purchase._creationTime,
          store: purchase.store,
          ...(purchase.productId ? { productId: purchase.productId } : {}),
          state: purchase.state,
          isValid: purchase.isValid ?? false,
        }),
      ),
      ...subscriptions.slice(0, TIMELINE_ROWS_PER_KIND).map(
        (subscription): TimelineItem => ({
          kind: "subscription",
          id: subscription._id,
          at: subscription.updatedAt,
          store: storeOf(subscription),
          productId: subscription.productId,
          state: subscription.state,
          ...(subscription.expiresAt !== undefined
            ? { expiresAt: subscription.expiresAt }
            : {}),
          ...(subscription.willRenew !== undefined
            ? { willRenew: subscription.willRenew }
            : {}),
        }),
      ),
      ...events.slice(0, TIMELINE_ROWS_PER_KIND).map(
        (event): TimelineItem => ({
          kind: "event",
          id: event._id,
          at: event.occurredAt,
          store: event.store,
          eventType: event.eventType,
          ...(event.productId ? { productId: event.productId } : {}),
        }),
      ),
      ...issues.slice(0, TIMELINE_ROWS_PER_KIND).map(
        (issue): TimelineItem => ({
          kind: "issue",
          id: issue._id,
          at: issue.lastSeenAt,
          store: issue.store,
          cause: issue.cause,
          ...(issue.productId ? { productId: issue.productId } : {}),
          count: issue.count,
        }),
      ),
    ].sort((a, b) => b.at - a.at);
    return {
      appUserId: args.appUserId,
      items,
      truncated: [purchases, subscriptions, events, issues].some(
        (rows) => rows.length > TIMELINE_ROWS_PER_KIND,
      ),
    };
  },
});
