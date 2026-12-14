import { assertCliScope } from "../cli/scope";
import { invalidateSubscriptionStats } from "../subscriptions/stats";
import { mutation, type MutationCtx } from "../_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { createError, ErrorCode } from "../utils/errors";

import {
  clientPayloadDraftWriteResultValidator,
  clientPayloadError,
  clientPayloadFormatValidator,
  clientPayloadWriteResultValidator,
  discardClientPayloadDraft,
  publishClientPayload,
  publishClientPayloadDraft,
  removeClientPayload,
  rollbackClientPayload,
  saveClientPayloadDraft,
  type ClientPayloadAuthor,
  type ClientPayloadKey,
} from "./clientPayloads";
import {
  BASE_LISTING_LOCALE,
  normalizeBaseLocale,
  normalizeProductLocalizations,
  productLocalizationsValidator,
} from "./localizations";
import { normalizeProductRegions, productRegionsValidator } from "./regions";
import {
  billingPeriodValidator,
  catalogPlanValidator,
  catalogProductValidator,
  MAX_CATALOG_PROJECT_ROWS,
  planCatalog,
  productPlatformValidator as platformValidator,
  productTypeValidator as typeValidator,
  type CatalogPlan,
  type CatalogRowArgs,
} from "./catalog";
import {
  findAppleP8KeyFile,
  getGooglePlayFileByProjectFromDb,
} from "../files/internal";
import {
  callerError,
  projectNotFoundError,
  calledWithApiKey,
  resolveProjectByApiKeyFromDb,
  resolveProjectByIdForCurrentUserFromDb,
} from "../projects/helpers";
import { canEditProjects } from "../organizations/roles";

const stateValidator = v.union(
  v.literal("Draft"),
  v.literal("Ready"),
  v.literal("Active"),
  v.literal("Removed"),
);
type ProductState = "Draft" | "Ready" | "Active" | "Removed";

export function nextStateForKitProductUpsert(
  requestedState?: ProductState,
): ProductState {
  return requestedState ?? "Draft";
}

async function resolveProjectForMutationArgs(
  ctx: MutationCtx,
  args: { apiKey?: string; projectId?: Id<"projects"> },
): Promise<Doc<"projects"> | null> {
  if (args.projectId) {
    const resolved = await resolveProjectByIdForCurrentUserFromDb(
      ctx,
      args.projectId,
    );
    if (resolved && !canEditProjects(resolved.role)) {
      throw createError(
        ErrorCode.INSUFFICIENT_PERMISSIONS,
        "Viewers cannot change products",
      );
    }
    return resolved?.project ?? null;
  }

  if (args.apiKey !== undefined) {
    const resolved = await resolveProjectByApiKeyFromDb(
      ctx,
      args.apiKey,
      "admin",
    );
    return resolved?.project ?? null;
  }

  throw createError(ErrorCode.INVALID_INPUT, "apiKey or projectId is required");
}

type ClientPayloadWriter = {
  key: ClientPayloadKey;
  author: ClientPayloadAuthor;
};

// Every member but a viewer may change payloads, as they may change products.
async function resolveDashboardClientPayloadWriter(
  ctx: MutationCtx,
  args: {
    projectId: Id<"projects">;
    platform: "IOS" | "Android";
    productId: string;
  },
): Promise<ClientPayloadWriter> {
  const resolved = await resolveProjectByIdForCurrentUserFromDb(
    ctx,
    args.projectId,
  );
  if (!resolved) {
    throw clientPayloadError(
      "PROJECT_ACCESS_DENIED",
      "Project not found or access denied",
    );
  }
  if (!canEditProjects(resolved.role)) {
    throw clientPayloadError(
      "PROJECT_ACCESS_DENIED",
      "Viewers cannot change client payloads",
    );
  }
  return {
    key: {
      projectId: resolved.project._id,
      platform: args.platform,
      productId: args.productId,
    },
    author: { userId: resolved.userId },
  };
}

async function resolveApiKeyClientPayloadWriter(
  ctx: MutationCtx,
  args: { apiKey: string; platform: "IOS" | "Android"; productId: string },
): Promise<ClientPayloadWriter> {
  const resolved = await resolveProjectByApiKeyFromDb(
    ctx,
    args.apiKey,
    "admin",
  );
  if (!resolved) {
    throw clientPayloadError(
      "PROJECT_ACCESS_DENIED",
      "Project not found or access denied",
    );
  }
  return {
    key: {
      projectId: resolved.project._id,
      platform: args.platform,
      productId: args.productId,
    },
    author: resolved.keyId
      ? { apiKeyId: resolved.keyId }
      : resolved.grantUserId
        ? { userId: resolved.grantUserId }
        : {},
  };
}

const dashboardKeyArgs = {
  projectId: v.id("projects"),
  platform: platformValidator,
  productId: v.string(),
};
const apiKeyKeyArgs = {
  apiKey: v.string(),
  platform: platformValidator,
  productId: v.string(),
};
const draftArgs = {
  format: clientPayloadFormatValidator,
  body: v.string(),
  expectedDraftRevision: v.optional(v.number()),
  // Rebases the draft onto this version, which must be the current one.
  expectedVersion: v.optional(v.number()),
};
const publishArgs = {
  expectedVersion: v.optional(v.number()),
  expectedDraftRevision: v.optional(v.number()),
  note: v.optional(v.string()),
};
const rollbackArgs = {
  toVersion: v.number(),
  expectedVersion: v.optional(v.number()),
  note: v.optional(v.string()),
};

/** Direct publish for automation: a draft save and publish in one step. */
export const upsertProductClientPayloadWithApiKey = mutation({
  args: {
    ...apiKeyKeyArgs,
    format: clientPayloadFormatValidator,
    body: v.string(),
    expectedVersion: v.optional(v.number()),
  },
  returns: clientPayloadWriteResultValidator,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { key, author } = await resolveApiKeyClientPayloadWriter(ctx, args);
    return await publishClientPayload(ctx, key, {
      format: args.format,
      body: args.body,
      expectedVersion: args.expectedVersion,
      author,
    });
  },
});

// Convex deploys before Fly, so an open pre-draft dashboard still publishes
// through this. Remove once no Fly release that serves that dashboard remains.
export const upsertProductClientPayload = mutation({
  args: {
    ...dashboardKeyArgs,
    format: clientPayloadFormatValidator,
    body: v.string(),
    expectedVersion: v.number(),
  },
  returns: clientPayloadWriteResultValidator,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { key, author } = await resolveDashboardClientPayloadWriter(
      ctx,
      args,
    );
    return await publishClientPayload(ctx, key, {
      format: args.format,
      body: args.body,
      expectedVersion: args.expectedVersion,
      author,
    });
  },
});

export const removeProductClientPayload = mutation({
  args: { ...dashboardKeyArgs, expectedVersion: v.number() },
  returns: v.object({ ok: v.boolean() }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { key, author } = await resolveDashboardClientPayloadWriter(
      ctx,
      args,
    );
    return await removeClientPayload(ctx, key, {
      expectedVersion: args.expectedVersion,
      author,
    });
  },
});

export const removeProductClientPayloadWithApiKey = mutation({
  args: { ...apiKeyKeyArgs, expectedVersion: v.optional(v.number()) },
  returns: v.object({ ok: v.boolean() }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { key, author } = await resolveApiKeyClientPayloadWriter(ctx, args);
    return await removeClientPayload(ctx, key, {
      expectedVersion: args.expectedVersion,
      author,
    });
  },
});

export const saveProductClientPayloadDraft = mutation({
  args: { ...dashboardKeyArgs, ...draftArgs },
  returns: clientPayloadDraftWriteResultValidator,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { key, author } = await resolveDashboardClientPayloadWriter(
      ctx,
      args,
    );
    return await saveClientPayloadDraft(ctx, key, {
      format: args.format,
      body: args.body,
      expectedDraftRevision: args.expectedDraftRevision,
      expectedVersion: args.expectedVersion,
      userId: author.userId,
    });
  },
});

export const saveProductClientPayloadDraftWithApiKey = mutation({
  args: { ...apiKeyKeyArgs, ...draftArgs },
  returns: clientPayloadDraftWriteResultValidator,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { key } = await resolveApiKeyClientPayloadWriter(ctx, args);
    return await saveClientPayloadDraft(ctx, key, {
      format: args.format,
      body: args.body,
      expectedDraftRevision: args.expectedDraftRevision,
      expectedVersion: args.expectedVersion,
    });
  },
});

export const discardProductClientPayloadDraft = mutation({
  args: { ...dashboardKeyArgs, expectedDraftRevision: v.number() },
  returns: v.object({ ok: v.boolean() }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { key } = await resolveDashboardClientPayloadWriter(ctx, args);
    return await discardClientPayloadDraft(ctx, key, args);
  },
});

export const discardProductClientPayloadDraftWithApiKey = mutation({
  args: { ...apiKeyKeyArgs, expectedDraftRevision: v.optional(v.number()) },
  returns: v.object({ ok: v.boolean() }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { key } = await resolveApiKeyClientPayloadWriter(ctx, args);
    return await discardClientPayloadDraft(ctx, key, args);
  },
});

export const publishProductClientPayloadDraft = mutation({
  args: { ...dashboardKeyArgs, ...publishArgs },
  returns: clientPayloadWriteResultValidator,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { key, author } = await resolveDashboardClientPayloadWriter(
      ctx,
      args,
    );
    return await publishClientPayloadDraft(ctx, key, { ...args, author });
  },
});

export const publishProductClientPayloadDraftWithApiKey = mutation({
  args: { ...apiKeyKeyArgs, ...publishArgs },
  returns: clientPayloadWriteResultValidator,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { key, author } = await resolveApiKeyClientPayloadWriter(ctx, args);
    return await publishClientPayloadDraft(ctx, key, { ...args, author });
  },
});

export const rollbackProductClientPayload = mutation({
  args: { ...dashboardKeyArgs, ...rollbackArgs },
  returns: clientPayloadWriteResultValidator,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { key, author } = await resolveDashboardClientPayloadWriter(
      ctx,
      args,
    );
    return await rollbackClientPayload(ctx, key, { ...args, author });
  },
});

export const rollbackProductClientPayloadWithApiKey = mutation({
  args: { ...apiKeyKeyArgs, ...rollbackArgs },
  returns: clientPayloadWriteResultValidator,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { key, author } = await resolveApiKeyClientPayloadWriter(ctx, args);
    return await rollbackClientPayload(ctx, key, { ...args, author });
  },
});

// Upserts a product in kit's catalog: a cache of App Store Connect / Play
// Console state that the dashboard, MCP server, and SDKs share.
export const upsertProduct = mutation({
  args: {
    apiKey: v.optional(v.string()),
    projectId: v.optional(v.id("projects")),
    productId: v.string(),
    platform: platformValidator,
    type: typeValidator,
    title: v.string(),
    description: v.optional(v.string()),
    localizations: v.optional(productLocalizationsValidator),
    regions: v.optional(productRegionsValidator),
    priceAmountMicros: v.optional(v.number()),
    currency: v.optional(v.string()),
    billingPeriod: v.optional(billingPeriodValidator),
    subscriptionGroupName: v.optional(v.string()),
    reviewNote: v.optional(v.string()),
    state: v.optional(stateValidator),
    // Ignored, kept so older callers still validate: only store sync links a
    // row to a store resource, which push-sync then edits or deletes.
    storeRef: v.optional(v.string()),
  },
  returns: v.object({
    id: v.id("products"),
    created: v.boolean(),
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const project = await resolveProjectForMutationArgs(ctx, args);
    if (!project) throw projectNotFoundError(args);

    return upsertProductRow(ctx, project, args);
  },
});

type UpsertProductRowArgs = CatalogRowArgs & {
  state?: ProductState;
};

/** The one write path for a product row, shared by upserts and catalogs. */
async function upsertProductRow(
  ctx: MutationCtx,
  project: Doc<"projects">,
  args: UpsertProductRowArgs,
): Promise<{ id: Id<"products">; created: boolean }> {
  // Push-sync carries prices as JS numbers, so a value past the safe-integer
  // range could be rounded before it reaches the store.
  if (
    args.priceAmountMicros !== undefined &&
    (!Number.isSafeInteger(args.priceAmountMicros) ||
      args.priceAmountMicros < 0)
  ) {
    throw createError(
      ErrorCode.INVALID_INPUT,
      "priceAmountMicros must be a non-negative safe integer",
    );
  }

  const existing: Doc<"products"> | null = await ctx.db
    .query("products")
    .withIndex("by_project_and_platform_and_product", (q) =>
      q
        .eq("projectId", project._id)
        .eq("platform", args.platform)
        .eq("productId", args.productId),
    )
    .unique();

  // Only a catalog sets the base locale, and only before the store has the
  // product: the store keeps its main language, IAPKit only labels the text.
  const baseLocale =
    args.baseLocale === undefined
      ? undefined
      : normalizeBaseLocale(args.baseLocale, args.platform);
  const baseLocaleChanges =
    existing !== null &&
    baseLocale !== undefined &&
    baseLocale !== (existing.baseLocale ?? BASE_LISTING_LOCALE);
  if (baseLocaleChanges && existing?.storeRef) {
    throw createError(
      ErrorCode.INVALID_INPUT,
      "baseLocale cannot change after the product exists in the store",
    );
  }

  // Validate now instead of failing with an opaque store 400 on the next
  // push. Reserve the row's actual base locale, which may not be en-US.
  const localizationsForValidation =
    args.localizations === undefined &&
    existing !== null &&
    (existing.type !== args.type || baseLocaleChanges)
      ? (existing.localizations ?? undefined)
      : args.localizations;
  const localizations = normalizeProductLocalizations(
    localizationsForValidation,
    args.platform,
    args.type,
    baseLocale ?? existing?.baseLocale,
  );
  const regions = normalizeProductRegions(args.regions);

  // Related iOS subscription tiers must share a group for StoreKit 2
  // upgrade/downgrade. Without a name, asc.ts falls back to the productId,
  // giving each subscription its own group, so reject the upsert instead.
  if (
    args.platform === "IOS" &&
    args.type === "Subscription" &&
    (!args.subscriptionGroupName || !args.subscriptionGroupName.trim())
  ) {
    throw createError(
      ErrorCode.INVALID_INPUT,
      "subscriptionGroupName is required for iOS Subscription products. Reuse the same group name for related subscription tiers so StoreKit 2 can upgrade or downgrade between them.",
    );
  }

  // Only the Android one-time push applies regions. ASC territories use a
  // resource this workflow does not touch, and Play's subscription update
  // masks `listings` only, so regions stored there would never apply.
  const supportsRegions =
    args.platform === "Android" && args.type !== "Subscription";
  // "all" is a declared footprint too, so it is refused on the same surfaces.
  const declaresFootprint =
    regions === "all" || Boolean(Array.isArray(regions) && regions.length);
  if (declaresFootprint && !supportsRegions) {
    throw clientPayloadError(
      "CLIENT_PAYLOAD_INVALID",
      args.platform === "IOS"
        ? "Sales regions are currently Android-only. Set App Store availability in App Store Connect."
        : "Sales regions cannot be set on a subscription. Play fixes a base plan's regional configs when it is created; change them in Play Console.",
    );
  }

  const now = Date.now();
  if (existing) {
    // Every supplied field is authoritative (a blank title is not "keep");
    // state-only changes use `setProductState`.
    await ctx.db.patch(existing._id, {
      type: args.type,
      title: args.title,
      description: args.description ?? existing.description,
      baseLocale: baseLocale ?? existing.baseLocale,
      // An explicit `[]` clears them. Convex needs `null` for that: an
      // `undefined` patch is a no-op and the old locales would republish.
      localizations:
        args.localizations === undefined
          ? existing.localizations
          : (localizations ?? null),
      // Clear regions where they cannot apply (a product retyped as a
      // subscription, an old iOS row); an omitted field keeps them elsewhere.
      regions: !supportsRegions
        ? null
        : args.regions === undefined
          ? existing.regions
          : (regions ?? null),
      priceAmountMicros: args.priceAmountMicros ?? existing.priceAmountMicros,
      currency: args.currency ?? existing.currency,
      billingPeriod: args.billingPeriod ?? existing.billingPeriod,
      subscriptionGroupName:
        args.subscriptionGroupName ?? existing.subscriptionGroupName,
      reviewNote: args.reviewNote ?? existing.reviewNote,
      // An edit needs another push even if the row was Ready or Active, so
      // it returns to Draft (the `listDraft*Products` queue) unless the
      // caller set a state.
      state: nextStateForKitProductUpsert(args.state),
      updatedAt: now,
      // An edit claims the row for kit so push-sync picks it up; a row left
      // `origin: "store"` is skipped by `listDraft*Products`. Pull-sync
      // (`upsertFromStore`) only sets `origin` when it is undefined.
      origin: "kit" as const,
    });
    if (
      args.billingPeriod !== undefined &&
      args.billingPeriod !== existing.billingPeriod
    )
      await invalidateSubscriptionStats(ctx, project._id);
    return { id: existing._id, created: false };
  }

  const id = await ctx.db.insert("products", {
    projectId: project._id,
    productId: args.productId,
    platform: args.platform,
    type: args.type,
    title: args.title,
    description: args.description,
    baseLocale,
    localizations,
    regions: supportsRegions ? regions : undefined,
    priceAmountMicros: args.priceAmountMicros,
    currency: args.currency,
    billingPeriod: args.billingPeriod,
    subscriptionGroupName: args.subscriptionGroupName,
    reviewNote: args.reviewNote,
    state: args.state ?? "Draft",
    updatedAt: now,
    origin: "kit",
  });
  if (args.billingPeriod !== undefined)
    await invalidateSubscriptionStats(ctx, project._id);
  return { id, created: true };
}

// State-only change for `manage_product` (MCP) and the dashboard's
// enable/disable. Separate from `upsertProduct`, which would also overwrite
// fields such as `type`.
export const setProductState = mutation({
  args: {
    apiKey: v.optional(v.string()),
    projectId: v.optional(v.id("projects")),
    productId: v.string(),
    platform: platformValidator,
    state: stateValidator,
  },
  returns: v.object({
    id: v.id("products"),
    state: stateValidator,
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const project = await resolveProjectForMutationArgs(ctx, args);
    if (!project) throw projectNotFoundError(args);

    const existing = await ctx.db
      .query("products")
      .withIndex("by_project_and_platform_and_product", (q) =>
        q
          .eq("projectId", project._id)
          .eq("platform", args.platform)
          .eq("productId", args.productId),
      )
      .unique();
    if (!existing)
      throw callerError(
        calledWithApiKey(args),
        ErrorCode.PRODUCT_NOT_FOUND,
        "Product not found",
      );

    await ctx.db.patch(existing._id, {
      state: args.state,
      // Operator intent: a pulled row marked Removed becomes a kit deletion
      // request, so pull-sync cannot restore it before push-sync deletes it.
      origin: "kit" as const,
      updatedAt: Date.now(),
    });
    return { id: existing._id, state: args.state };
  },
});

export const removeProduct = mutation({
  args: {
    apiKey: v.optional(v.string()),
    projectId: v.optional(v.id("projects")),
    productId: v.string(),
    platform: platformValidator,
  },
  returns: v.object({ ok: v.boolean() }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const project = await resolveProjectForMutationArgs(ctx, args);
    if (!project) return { ok: false };

    const existing = await ctx.db
      .query("products")
      .withIndex("by_project_and_platform_and_product", (q) =>
        q
          .eq("projectId", project._id)
          .eq("platform", args.platform)
          .eq("productId", args.productId),
      )
      .unique();
    if (!existing) return { ok: false };

    // Soft-remove via state flag — keeps audit history for the
    // dashboard and preserves any webhook events that reference this productId.
    await ctx.db.patch(existing._id, {
      state: "Removed",
      origin: "kit" as const,
      updatedAt: Date.now(),
    });
    return { ok: true };
  },
});

// Saves a catalog file into IAPKit. A dry run (the default) only returns the
// plan; pushing to the stores stays a separate sync job.
export const applyCatalog = mutation({
  args: {
    apiKey: v.optional(v.string()),
    projectId: v.optional(v.id("projects")),
    products: v.array(catalogProductValidator),
    dryRun: v.optional(v.boolean()),
  },
  returns: catalogPlanValidator,
  handler: async (ctx, args): Promise<CatalogPlan> => {
    await assertCliScope(ctx, "write");
    const project = await resolveProjectForMutationArgs(ctx, args);
    if (!project) throw projectNotFoundError(args);

    const existingRows = await ctx.db
      .query("products")
      .withIndex("by_project_and_platform_and_product", (q) =>
        q.eq("projectId", project._id),
      )
      .take(MAX_CATALOG_PROJECT_ROWS + 1);
    if (existingRows.length > MAX_CATALOG_PROJECT_ROWS)
      throw callerError(
        calledWithApiKey(args),
        ErrorCode.INVALID_INPUT,
        `This project has more than ${MAX_CATALOG_PROJECT_ROWS} products; manage them one at a time.`,
      );

    const screenshot = await currentAppleReviewScreenshot(ctx, project._id);
    const { rows, errors, notInCatalog, alsoPushed } = planCatalog(
      args.products,
      existingRows,
      screenshot?._id,
    );
    const applied = args.dryRun === false && errors.length === 0;
    if (applied) {
      for (const row of rows) {
        if (row.change.action !== "unchanged")
          await upsertProductRow(ctx, project, row.args);
      }
    }
    // Stores the file lists, and stores only --push-pending would push.
    const platforms = new Set([
      ...args.products.flatMap((p) => p.platforms),
      ...alsoPushed.map((row) => row.platform),
    ]);
    return {
      applied,
      changes: rows.map((row) => row.change),
      errors,
      notInCatalog,
      alsoPushed,
      storeSetupMissing: {
        IOS: platforms.has("IOS")
          ? await missingAppStoreSetup(ctx, project)
          : [],
        Android: platforms.has("Android")
          ? await missingPlaySetup(ctx, project)
          : [],
      },
      appleReviewScreenshot:
        platforms.has("IOS") && screenshot
          ? await screenshotSummary(ctx, screenshot)
          : null,
    };
  },
});

// What push sync needs before it calls the store; see resolveAscCredentials.
async function missingAppStoreSetup(
  ctx: MutationCtx,
  project: Doc<"projects">,
): Promise<string[]> {
  const missing: string[] = [];
  if (!project.iosBundleId) missing.push("iosBundleId");
  if (!project.iosAppAppleId) missing.push("iosAppAppleId");
  // Same key choice as resolveAscCredentials, and the same file lookup.
  const keyId = project.iosAscKeyId ?? project.iosAppStoreKeyId;
  if (!keyId) missing.push("iosAscKeyId");
  else if (
    !(await findAppleP8KeyFile(
      ctx,
      project._id,
      "apple_p8_asc_api_key",
      keyId,
    )) &&
    !(await findAppleP8KeyFile(ctx, project._id, "apple_p8_key", keyId))
  )
    missing.push("appStoreConnectApiKey");
  return missing;
}

async function missingPlaySetup(
  ctx: MutationCtx,
  project: Doc<"projects">,
): Promise<string[]> {
  const missing: string[] = [];
  if (!project.androidPackageName) missing.push("androidPackageName");
  if (!(await getGooglePlayFileByProjectFromDb(ctx, project)))
    missing.push("googleServiceAccount");
  return missing;
}

// Push-sync forwards the newest one, so that is the one to compare.
function currentAppleReviewScreenshot(
  ctx: MutationCtx,
  projectId: Id<"projects">,
): Promise<Doc<"files"> | null> {
  return ctx.db
    .query("files")
    .withIndex("by_project_and_purpose", (q) =>
      q.eq("projectId", projectId).eq("purpose", "apple_iap_review_screenshot"),
    )
    .order("desc")
    .first();
}

async function screenshotSummary(
  ctx: MutationCtx,
  file: Doc<"files">,
): Promise<CatalogPlan["appleReviewScreenshot"]> {
  const stored = await ctx.db.system.get(file.storageId);
  return stored ? { fileName: file.fileName, sha256: stored.sha256 } : null;
}
