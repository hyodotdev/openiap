import { assertCliScope } from "../cli/scope";
import { ConvexError, v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

import {
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "../_generated/server";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import {
  callerError,
  calledWithApiKey,
  invalidApiKeyError,
  isApiKey,
  resolveProjectByApiKeyFromDb,
  resolveProjectByIdForCurrentUserFromDb,
} from "../projects/helpers";
import { ErrorCode, createError } from "../utils/errors";
import { isSessionProjectKey } from "../utils/helpers";
import { getWritableProject } from "../projects/writable";
import {
  PRODUCT_SYNC_JOB_DEADLINE_MS,
  PRODUCT_SYNC_MANUAL_ACTIONS_CAP,
  PRODUCT_SYNC_PLANNED_WRITES_CAP,
  truncateManualActions,
  truncatePlannedWrites,
} from "./syncResult";
import { canEditProjects } from "../organizations/roles";
import type { PushScope } from "../utils/validation";
import { MAX_CATALOG_PROJECT_ROWS } from "./catalog";

export {
  PRODUCT_SYNC_JOB_DEADLINE_MS,
  PRODUCT_SYNC_MANUAL_ACTIONS_CAP,
  truncateManualActions,
  truncatePlannedWrites,
};

export const PRODUCT_SYNC_REAPER_GRACE_MS = 60 * 1_000;
export const PRODUCT_SYNC_SUCCEEDED_RETENTION_MS = 7 * 24 * 60 * 60 * 1_000;
export const PRODUCT_SYNC_FAILED_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;
export const PRODUCT_SYNC_FAILURES_CAP = 200;
// Reaper/pruner batch sizes: enough for one tick to clear a typical backlog,
// small enough to stay within Convex's per-mutation document budget.
export const PRODUCT_SYNC_REAPER_BATCH = 50;
export const PRODUCT_SYNC_PRUNER_BATCH = 100;

// Caps stored failures so a runaway sync (every product failing for one
// config reason) stays within Convex's document size budget. The dashboard
// shows a notice when `failuresTruncated` is set.
export function truncateFailures<
  T extends { productId: string; reason: string },
>(failures: T[]): { items: T[]; truncated: boolean } {
  if (failures.length <= PRODUCT_SYNC_FAILURES_CAP) {
    return { items: failures, truncated: false };
  }
  return {
    items: failures.slice(0, PRODUCT_SYNC_FAILURES_CAP),
    truncated: true,
  };
}

const platformValidator = v.union(v.literal("IOS"), v.literal("Android"));
const directionValidator = v.union(
  v.literal("pull"),
  v.literal("push"),
  v.literal("both"),
  v.literal("purge-local"),
);

// A valid secret `apiKey` is enough, as in `upsertProduct` and the
// `server/api/v1/products.ts` routes. The signed-in user, or the member who
// approved an OAuth connector, is recorded on `createdBy`; other key calls
// have none and must not be blocked.
async function resolveProjectByApiKey(
  ctx: QueryCtx | MutationCtx,
  apiKey: string,
  access: "read" | "write" = "write",
): Promise<{ project: Doc<"projects">; userId: Id<"users"> | null }> {
  const resolved = await resolveProjectByApiKeyFromDb(
    ctx,
    apiKey,
    access === "read" && isSessionProjectKey(apiKey) ? "client" : "admin",
  );
  const project = resolved?.project ?? null;
  if (!project)
    throw isApiKey(apiKey)
      ? invalidApiKeyError()
      : createError(ErrorCode.PROJECT_NOT_FOUND);
  let userId: Id<"users"> | null = resolved?.grantUserId ?? null;
  try {
    userId ??= await getAuthUserId(ctx);
  } catch {
    userId = null;
  }
  // A recorded user must belong to the key's organization. Without one, the
  // secret apiKey is the only credential (server, MCP tool, SDK).
  if (userId) {
    const membership = await ctx.db
      .query("organizationMembers")
      .withIndex("by_org_and_user", (q) =>
        q.eq("organizationId", project.organizationId).eq("userId", userId),
      )
      .first();
    if (!membership) {
      throw createError(ErrorCode.NOT_ORGANIZATION_MEMBER);
    }
  }
  return { project, userId };
}

async function resolveProjectForReadArgs(
  ctx: QueryCtx,
  args: { apiKey?: string; projectId?: Id<"projects"> },
): Promise<Doc<"projects">> {
  if (args.projectId) {
    const resolved = await resolveProjectByIdForCurrentUserFromDb(
      ctx,
      args.projectId,
    );
    if (!resolved) {
      throw createError(ErrorCode.PROJECT_NOT_FOUND);
    }
    return resolved.project;
  }

  if (args.apiKey !== undefined) {
    return (await resolveProjectByApiKey(ctx, args.apiKey)).project;
  }

  throw createError(ErrorCode.INVALID_INPUT, "apiKey or projectId is required");
}

async function resolveProjectForMutationArgs(
  ctx: MutationCtx,
  args: { apiKey?: string; projectId?: Id<"projects"> },
): Promise<{ project: Doc<"projects">; userId: Id<"users"> | null }> {
  if (args.projectId) {
    const resolved = await resolveProjectByIdForCurrentUserFromDb(
      ctx,
      args.projectId,
    );
    if (!resolved) {
      throw createError(ErrorCode.PROJECT_NOT_FOUND);
    }
    if (!canEditProjects(resolved.role)) {
      throw createError(
        ErrorCode.INSUFFICIENT_PERMISSIONS,
        "Viewers cannot sync products",
      );
    }
    return resolved;
  }

  if (args.apiKey !== undefined) {
    return resolveProjectByApiKey(ctx, args.apiKey);
  }

  throw createError(ErrorCode.INVALID_INPUT, "apiKey or projectId is required");
}

// `/v1` turns dashboard-scoped errors into 500s, so a public key gets a
// published code; CLI sessions and the dashboard keep theirs.
function syncJobNotFound(publicKey: boolean) {
  return publicKey
    ? new ConvexError({ code: "NOT_FOUND", message: "Sync job not found" })
    : createError(ErrorCode.INVALID_INPUT, "Sync job not found");
}

// A job can only be read through its own project.
async function resolveJobByApiKey(
  ctx: QueryCtx | MutationCtx,
  apiKey: string,
  rawJobId: string,
): Promise<{ job: Doc<"productSyncJobs">; project: Doc<"projects"> }> {
  const { project } = await resolveProjectByApiKey(ctx, apiKey, "read");
  // Ids arrive from URL paths; a malformed one must read as "not found"
  // rather than fail argument validation into a 500.
  const jobId = ctx.db.normalizeId("productSyncJobs", rawJobId);
  const job = jobId ? await ctx.db.get(jobId) : null;
  // Cross-project lookups read as not found, so job ids do not leak.
  if (!job || job.projectId !== project._id)
    throw syncJobNotFound(isApiKey(apiKey));
  return { job, project };
}

async function resolveJobForMutationArgs(
  ctx: MutationCtx,
  args: {
    apiKey?: string;
    projectId?: Id<"projects">;
    jobId: string;
  },
): Promise<{ job: Doc<"productSyncJobs">; project: Doc<"projects"> }> {
  const { project } = await resolveProjectForMutationArgs(ctx, args);
  const jobId = ctx.db.normalizeId("productSyncJobs", args.jobId);
  const job = jobId ? await ctx.db.get(jobId) : null;
  if (!job || job.projectId !== project._id)
    throw syncJobNotFound(calledWithApiKey(args));
  return { job, project };
}

// Sorted and de-duplicated, so the same request always dedupes to one job.
const MAX_SCOPE_ID_LENGTH = 256;
const MAX_SCOPE_CHARACTERS = 256 * 1024;

function pushScope(args: {
  productIds?: string[];
  removeProductIds?: string[];
}): PushScope | undefined {
  if (args.productIds === undefined && args.removeProductIds === undefined)
    return undefined;
  const ids = (list?: string[]) => [...new Set(list ?? [])].sort();
  return {
    productIds: ids(args.productIds),
    removeProductIds: ids(args.removeProductIds),
  };
}

// The scope is a worker detail; job reads keep their published shape.
function withoutScope(job: Doc<"productSyncJobs">) {
  const { scope: _scope, ...rest } = job;
  return rest;
}

// Latest job (any status) for a project+platform — drives the
// dashboard's button state, progress, and last-result toast.
export const getActiveSyncJob = query({
  args: {
    apiKey: v.optional(v.string()),
    projectId: v.optional(v.id("projects")),
    platform: platformValidator,
  },
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await resolveProjectForReadArgs(ctx, args);
    const job = await ctx.db
      .query("productSyncJobs")
      .withIndex("by_project_platform_created", (q) =>
        q.eq("projectId", project._id).eq("platform", args.platform),
      )
      .order("desc")
      .first();
    return job && withoutScope(job);
  },
});

export const getSyncJobById = query({
  args: {
    apiKey: v.string(),
    jobId: v.string(),
  },
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const { job } = await resolveJobByApiKey(ctx, args.apiKey, args.jobId);
    return withoutScope(job);
  },
});

// Identical requests reuse the active job; a different intent waits for the slot.
export const enqueueProductSync = mutation({
  args: {
    apiKey: v.optional(v.string()),
    projectId: v.optional(v.id("projects")),
    platform: platformValidator,
    direction: v.optional(directionValidator),
    dryRun: v.optional(v.boolean()),
    // Either one scopes a push to those products: `productIds` it may create,
    // update or submit, `removeProductIds` it may delete. A catalog apply
    // sends only rows its plan showed this way.
    productIds: v.optional(v.array(v.string())),
    removeProductIds: v.optional(v.array(v.string())),
  },
  returns: v.object({
    jobId: v.id("productSyncJobs"),
    deduped: v.boolean(),
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { project, userId } = await resolveProjectForMutationArgs(ctx, args);
    const direction = args.direction ?? "both";
    const scope = pushScope(args);
    // The scope is stored on the job, so it stays the size of a catalog and
    // well under Convex's 1 MiB document limit.
    const scopeIds = scope
      ? [...scope.productIds, ...scope.removeProductIds]
      : [];
    if (
      scope &&
      (scope.productIds.length > MAX_CATALOG_PROJECT_ROWS ||
        scope.removeProductIds.length > MAX_CATALOG_PROJECT_ROWS ||
        scopeIds.some((id) => id.length > MAX_SCOPE_ID_LENGTH) ||
        scopeIds.reduce((total, id) => total + id.length, 0) >
          MAX_SCOPE_CHARACTERS)
    )
      throw callerError(
        calledWithApiKey(args),
        ErrorCode.INVALID_INPUT,
        `productIds and removeProductIds each take at most ${MAX_CATALOG_PROJECT_ROWS} ids of up to ${MAX_SCOPE_ID_LENGTH} characters, ${MAX_SCOPE_CHARACTERS} characters in all.`,
      );
    if (scope && direction !== "push")
      throw callerError(
        calledWithApiKey(args),
        ErrorCode.INVALID_INPUT,
        "productIds and removeProductIds limit a push; use direction push.",
      );
    const dryRun = args.dryRun ?? false;
    // Dedup through the project's `activeSyncJobIds` lock: concurrent
    // enqueues all read and patch the project doc, so OCC retries the losers,
    // which then see the lock. An index lookup alone would let both insert.
    const lockedJobId = project.activeSyncJobIds?.[args.platform];
    if (lockedJobId) {
      const lockedJob = await ctx.db.get(lockedJobId);
      if (
        lockedJob &&
        (lockedJob.status === "queued" || lockedJob.status === "running")
      ) {
        if (
          lockedJob.direction !== direction ||
          lockedJob.dryRun !== dryRun ||
          JSON.stringify(lockedJob.scope) !== JSON.stringify(scope)
        ) {
          const message = `A different sync is already running. Wait for or cancel job ${lockedJob._id} before changing direction, preview/apply mode or products.`;
          throw callerError(
            calledWithApiKey(args),
            ErrorCode.INVALID_INPUT,
            message,
          );
        }
        return { jobId: lockedJob._id, deduped: true };
      }
      // The lock points at a finished job, e.g. after a worker crash or a
      // reaper timeout; claim a fresh slot.
    }
    const now = Date.now();
    const jobId = await ctx.db.insert("productSyncJobs", {
      projectId: project._id,
      platform: args.platform,
      direction,
      dryRun,
      ...(scope ? { scope } : {}),
      status: "queued",
      progress: { phase: "queued" },
      // A worker that never starts must not hold the slot; the reaper fails it.
      expectedDeadline: now + PRODUCT_SYNC_JOB_DEADLINE_MS,
      ...(userId ? { createdBy: userId } : {}),
      createdAt: now,
    });
    await ctx.db.patch(project._id, {
      activeSyncJobIds: {
        ...(project.activeSyncJobIds ?? {}),
        [args.platform]: jobId,
      },
    });
    if (direction === "purge-local") {
      // Purge only deletes local rows, so it runs here in the V8 runtime
      // with no store credentials and no "use node" cost.
      await ctx.scheduler.runAfter(
        0,
        internal.products.jobs.runProductSyncPurgeLocal,
        { jobId },
      );
    } else if (args.platform === "IOS") {
      await ctx.scheduler.runAfter(0, internal.products.asc.runProductSyncIOS, {
        jobId,
      });
    } else {
      await ctx.scheduler.runAfter(
        0,
        internal.products.play.runProductSyncAndroid,
        { jobId },
      );
    }
    return { jobId, deduped: false };
  },
});

// Deletes kit's local products for the (project, platform) in pages without
// touching either store; the next sync pulls them back. The recovery path
// when kit's cache drifts. Cancellation is checked between pages.
export const runProductSyncPurgeLocal = internalAction({
  args: { jobId: v.id("productSyncJobs") },
  handler: async (ctx, args): Promise<void> => {
    const job = await ctx.runQuery(internal.products.jobs.getJobForWorker, {
      jobId: args.jobId,
    });
    if (!job) return;
    if (job.status !== "queued") return;
    await ctx.runMutation(internal.products.jobs.markJobRunning, {
      jobId: args.jobId,
    });
    try {
      if (job.dryRun) {
        const plannedWrites: Array<{ productId: string; step: string }> = [];
        let cursor: string | null = null;
        let truncated = false;
        for (let index = 0; index < 200; index++) {
          if (
            await ctx.runQuery(internal.products.jobs.isCancelRequested, {
              jobId: job._id,
            })
          ) {
            await ctx.runMutation(internal.products.jobs.markJobFailed, {
              jobId: job._id,
              error: "Cancelled by operator",
            });
            return;
          }
          const page: { productIds: string[]; cursor: string; done: boolean } =
            await ctx.runQuery(internal.products.sync.previewPlatformCatalog, {
              projectId: job.projectId,
              platform: job.platform,
              cursor,
            });
          for (const productId of page.productIds) {
            if (plannedWrites.length < PRODUCT_SYNC_PLANNED_WRITES_CAP)
              plannedWrites.push({ productId, step: "purge-local" });
            else truncated = true;
          }
          if (page.done || truncated) break;
          cursor = page.cursor;
          if (index === 199) truncated = true;
        }
        await ctx.runMutation(internal.products.jobs.markJobSucceeded, {
          jobId: job._id,
          pulled: 0,
          pushed: 0,
          deleted: 0,
          failures: [],
          plannedWrites,
          plannedWritesTruncated: truncated,
        });
        return;
      }
      const PAGE = 100;
      let total = 0;
      // 200 pages caps a runaway loop at 20k rows, far past any real catalog.
      for (let page = 0; page < 200; page += 1) {
        const cancelled = await ctx.runQuery(
          internal.products.jobs.isCancelRequested,
          { jobId: args.jobId },
        );
        if (cancelled) {
          await ctx.runMutation(internal.products.jobs.markJobFailed, {
            jobId: args.jobId,
            error: "Cancelled by operator",
          });
          return;
        }
        await ctx.runMutation(internal.products.jobs.updateJobProgress, {
          jobId: args.jobId,
          phase: "purge-local",
          current: total,
        });
        const { deleted, hasMore } = await ctx.runMutation(
          internal.products.sync.deletePlatformCatalog,
          {
            projectId: job.projectId,
            platform: job.platform,
            limit: PAGE,
          },
        );
        total += deleted;
        if (!hasMore) break;
      }
      await ctx.runMutation(internal.products.jobs.markJobSucceeded, {
        jobId: args.jobId,
        pulled: 0,
        pushed: 0,
        deleted: total,
        failures: [],
      });
    } catch (error) {
      await ctx.runMutation(internal.products.jobs.markJobFailed, {
        jobId: args.jobId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
});

// Operator-initiated cancel. Workers check the flag at phase/chunk boundaries;
// remote clients and review helpers also check before requests, multipart
// upload operations, and asset-delivery polls.
export const cancelProductSync = mutation({
  args: {
    apiKey: v.optional(v.string()),
    projectId: v.optional(v.id("projects")),
    jobId: v.string(),
  },
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { job } = await resolveJobForMutationArgs(ctx, args);
    if (job.status === "queued") {
      // No worker holds it yet, so end it here; a late worker sees "failed".
      await ctx.db.patch(job._id, {
        status: "failed",
        cancelRequested: true,
        completedAt: Date.now(),
        error: "Cancelled by operator",
        progress: { phase: "failed" },
      });
      await releaseSyncLock(ctx, job);
      return { ok: true as const };
    }
    if (job.status !== "running") {
      return { ok: false, reason: "not active" as const };
    }
    await ctx.db.patch(job._id, { cancelRequested: true });
    return { ok: true as const };
  },
});

// Hides a finished job's dashboard banner and toast via the "dismissed"
// phase; the pruner still owns deletion. Leaves `cancelRequested` alone,
// which means something else to the worker.
export const dismissCompletedJob = mutation({
  args: {
    apiKey: v.optional(v.string()),
    projectId: v.optional(v.id("projects")),
    jobId: v.id("productSyncJobs"),
  },
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { job } = await resolveJobForMutationArgs(ctx, args);
    if (job.status !== "succeeded" && job.status !== "failed") {
      return { ok: false as const };
    }
    await ctx.db.patch(job._id, {
      progress: { ...job.progress, phase: "dismissed" },
    });
    return { ok: true as const };
  },
});

// Worker-side helpers (internal — only the runner actions call these).

export const getJobForWorker = internalQuery({
  args: { jobId: v.id("productSyncJobs") },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job) return null;
    return (await getWritableProject(ctx, job.projectId)) ? job : null;
  },
});

export const isCancelRequested = internalQuery({
  args: { jobId: v.id("productSyncJobs") },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job) return true;
    if (!(await getWritableProject(ctx, job.projectId))) return true;
    return (
      job.cancelRequested === true ||
      (job.status !== "queued" && job.status !== "running")
    );
  },
});

export const markJobRunning = internalMutation({
  args: { jobId: v.id("productSyncJobs") },
  returns: v.union(v.number(), v.null()),
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job) return null;
    if (!(await getWritableProject(ctx, job.projectId))) return null;
    if (job.status !== "queued") return null;
    const now = Date.now();
    const expectedDeadline = now + PRODUCT_SYNC_JOB_DEADLINE_MS;
    await ctx.db.patch(args.jobId, {
      status: "running",
      startedAt: now,
      expectedDeadline,
      progress: { phase: "starting" },
    });
    return expectedDeadline;
  },
});

export const updateJobProgress = internalMutation({
  args: {
    jobId: v.id("productSyncJobs"),
    phase: v.string(),
    current: v.optional(v.number()),
    total: v.optional(v.number()),
    failuresCount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job || !(await getWritableProject(ctx, job.projectId))) return;
    await ctx.db.patch(args.jobId, {
      progress: {
        phase: args.phase,
        current: args.current,
        total: args.total,
        failuresCount: args.failuresCount,
      },
    });
  },
});

export const markJobSucceeded = internalMutation({
  args: {
    jobId: v.id("productSyncJobs"),
    pulled: v.number(),
    pushed: v.number(),
    deleted: v.optional(v.number()),
    failures: v.array(v.object({ productId: v.string(), reason: v.string() })),
    plannedWrites: v.optional(
      v.array(
        v.object({
          productId: v.string(),
          step: v.string(),
          detail: v.optional(v.string()),
        }),
      ),
    ),
    plannedWritesTruncated: v.optional(v.boolean()),
    manualActions: v.optional(
      v.array(
        v.object({
          productId: v.string(),
          code: v.string(),
          message: v.string(),
        }),
      ),
    ),
    manualActionsTruncated: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job || !(await getWritableProject(ctx, job.projectId))) return;
    const { items: failures, truncated } = truncateFailures(args.failures);
    const boundedManualActions = truncateManualActions(
      args.manualActions ?? [],
    );
    const boundedPlannedWrites = truncatePlannedWrites(
      args.plannedWrites ?? [],
    );
    await ctx.db.patch(args.jobId, {
      status: "succeeded",
      completedAt: Date.now(),
      progress: {
        phase: "completed",
        failuresCount: args.failures.length,
      },
      result: {
        pulled: args.pulled,
        pushed: args.pushed,
        ...(args.deleted !== undefined ? { deleted: args.deleted } : {}),
        failures,
        ...(truncated ? { failuresTruncated: true } : {}),
        ...(boundedPlannedWrites.items.length > 0
          ? { plannedWrites: boundedPlannedWrites.items }
          : {}),
        ...(args.plannedWritesTruncated || boundedPlannedWrites.truncated
          ? { plannedWritesTruncated: true }
          : {}),
        ...(boundedManualActions.items.length > 0
          ? { manualActions: boundedManualActions.items }
          : {}),
        ...(args.manualActionsTruncated || boundedManualActions.truncated
          ? { manualActionsTruncated: true }
          : {}),
      },
    });
    await releaseSyncLock(ctx, job);
  },
});

export const markJobFailed = internalMutation({
  args: {
    jobId: v.id("productSyncJobs"),
    error: v.string(),
    pulled: v.optional(v.number()),
    pushed: v.optional(v.number()),
    failures: v.optional(
      v.array(v.object({ productId: v.string(), reason: v.string() })),
    ),
  },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job || !(await getWritableProject(ctx, job.projectId))) return;
    const rawFailures = args.failures ?? [];
    const { items: failures, truncated } = truncateFailures(rawFailures);
    await ctx.db.patch(args.jobId, {
      status: "failed",
      completedAt: Date.now(),
      error: args.error,
      progress: {
        phase: "failed",
        // The untruncated count, as in `markJobSucceeded`.
        failuresCount: rawFailures.length,
      },
      result: {
        pulled: args.pulled ?? 0,
        pushed: args.pushed ?? 0,
        failures,
        ...(truncated ? { failuresTruncated: true } : {}),
      },
    });
    await releaseSyncLock(ctx, job);
  },
});

// Frees the project's slot only if it still points at this job.
async function releaseSyncLock(
  ctx: MutationCtx,
  job: Doc<"productSyncJobs">,
): Promise<void> {
  const project = await ctx.db.get(job.projectId);
  if (project?.activeSyncJobIds?.[job.platform] === job._id) {
    await ctx.db.patch(project._id, {
      activeSyncJobIds: {
        ...project.activeSyncJobIds,
        [job.platform]: undefined,
      },
    });
  }
}

// Cron: fail jobs past `expectedDeadline + grace`, whether the worker died
// mid-run or never started. Otherwise the job holds the project's slot forever.
export const reapStaleProductSyncJobs = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const cutoff = now - PRODUCT_SYNC_REAPER_GRACE_MS;
    let reaped = 0;
    for (const status of ["queued", "running"] as const) {
      const stale = await ctx.db
        .query("productSyncJobs")
        .withIndex("by_status_and_deadline", (q) =>
          q.eq("status", status).lt("expectedDeadline", cutoff),
        )
        .take(PRODUCT_SYNC_REAPER_BATCH);
      for (const job of stale) {
        // Jobs queued before deadlines existed sort first in this range; give
        // them the default deadline from creation.
        const deadline =
          job.expectedDeadline ?? job.createdAt + PRODUCT_SYNC_JOB_DEADLINE_MS;
        if (deadline >= cutoff) continue;
        reaped += 1;
        await ctx.db.patch(job._id, {
          status: "failed",
          completedAt: now,
          error:
            status === "queued"
              ? "Worker never started before the sync deadline"
              : "Worker timed out — sync exceeded the 9-minute ceiling",
          progress: { phase: "reaped" },
        });
        await releaseSyncLock(ctx, job);
      }
    }
    return { reaped };
  },
});

// Cron: drop succeeded jobs older than 7d, failed older than 30d.
export const pruneProductSyncJobs = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const succeededCutoff = now - PRODUCT_SYNC_SUCCEEDED_RETENTION_MS;
    const failedCutoff = now - PRODUCT_SYNC_FAILED_RETENTION_MS;
    const succeeded = await ctx.db
      .query("productSyncJobs")
      .withIndex("by_status_and_completed", (q) =>
        q.eq("status", "succeeded").lt("completedAt", succeededCutoff),
      )
      .take(PRODUCT_SYNC_PRUNER_BATCH);
    const failed = await ctx.db
      .query("productSyncJobs")
      .withIndex("by_status_and_completed", (q) =>
        q.eq("status", "failed").lt("completedAt", failedCutoff),
      )
      .take(PRODUCT_SYNC_PRUNER_BATCH);
    for (const row of [...succeeded, ...failed]) {
      await ctx.db.delete(row._id);
    }
    return { pruned: succeeded.length + failed.length };
  },
});
