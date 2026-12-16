import { ConvexError, v } from "convex/values";

import { mutation } from "../_generated/server";
import { assertCliScope } from "../cli/scope";
import { resolveOperatorProject } from "../projects/helpers";
import { isUserErasureRequested } from "../subscriptions/erasure";
import {
  grantActive,
  invalidInput,
  isValidEntitlementIdentifier,
  MAX_ACTIVE_GRANTS_PER_USER,
  MAX_ENTITLEMENT_DESCRIPTION_LENGTH,
  MAX_ENTITLEMENT_GROUPS,
  MAX_ENTITLEMENT_PRODUCTS,
  MAX_GRANT_DURATION_MS,
  MAX_GRANT_REASON_LENGTH,
  MAX_PRODUCT_ID_LENGTH,
  MAX_REQUEST_ID_LENGTH,
} from "./logic";
import {
  assertValidUserId,
  entitlementGroupShape,
  activeGrants,
  grantShape,
  shapeGrant,
  shapeGroup,
} from "./shared";

function assertIdentifier(identifier: string): void {
  if (!isValidEntitlementIdentifier(identifier)) {
    invalidInput(
      "entitlement must be 1 to 64 letters, digits, dots, dashes or underscores, starting with a letter or digit",
    );
  }
  // /v2/entitlements/grants is the grants route, so no entitlement takes it.
  if (identifier === "grants") invalidInput("grants is a reserved name");
}

export const setEntitlementGroup = mutation({
  args: {
    projectId: v.optional(v.id("projects")),
    apiKey: v.optional(v.string()),
    identifier: v.string(),
    productIds: v.array(v.string()),
    description: v.optional(v.string()),
  },
  returns: entitlementGroupShape,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const project = await resolveOperatorProject(ctx, args, "write");
    assertIdentifier(args.identifier);
    const productIds = [...new Set(args.productIds.map((id) => id.trim()))];
    if (
      productIds.length === 0 ||
      productIds.length > MAX_ENTITLEMENT_PRODUCTS ||
      productIds.some((id) => !id || id.length > MAX_PRODUCT_ID_LENGTH)
    ) {
      invalidInput(
        `productIds must list 1 to ${MAX_ENTITLEMENT_PRODUCTS} product ids of at most ${MAX_PRODUCT_ID_LENGTH} characters`,
      );
    }
    if (
      args.description !== undefined &&
      args.description.length > MAX_ENTITLEMENT_DESCRIPTION_LENGTH
    ) {
      invalidInput(
        `description must be at most ${MAX_ENTITLEMENT_DESCRIPTION_LENGTH} characters`,
      );
    }
    const existing = await ctx.db
      .query("entitlementGroups")
      .withIndex("by_project_and_identifier", (q) =>
        q.eq("projectId", project._id).eq("identifier", args.identifier),
      )
      .unique();
    const row = {
      productIds,
      description: args.description,
      updatedAt: Date.now(),
    };
    if (existing) {
      await ctx.db.patch(existing._id, row);
    } else {
      const count = (
        await ctx.db
          .query("entitlementGroups")
          .withIndex("by_project", (q) => q.eq("projectId", project._id))
          .take(MAX_ENTITLEMENT_GROUPS)
      ).length;
      if (count >= MAX_ENTITLEMENT_GROUPS) {
        invalidInput(
          `A project can define at most ${MAX_ENTITLEMENT_GROUPS} entitlements`,
        );
      }
      await ctx.db.insert("entitlementGroups", {
        projectId: project._id,
        identifier: args.identifier,
        ...row,
      });
    }
    return shapeGroup({ identifier: args.identifier, ...row });
  },
});

export const removeEntitlementGroup = mutation({
  args: {
    projectId: v.optional(v.id("projects")),
    apiKey: v.optional(v.string()),
    identifier: v.string(),
  },
  returns: v.object({ removed: v.boolean() }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const project = await resolveOperatorProject(ctx, args, "write");
    const existing = await ctx.db
      .query("entitlementGroups")
      .withIndex("by_project_and_identifier", (q) =>
        q.eq("projectId", project._id).eq("identifier", args.identifier),
      )
      .unique();
    if (existing) await ctx.db.delete(existing._id);
    return { removed: existing !== null };
  },
});

export const grantEntitlement = mutation({
  args: {
    projectId: v.optional(v.id("projects")),
    apiKey: v.optional(v.string()),
    userId: v.string(),
    entitlement: v.string(),
    expiresAt: v.number(),
    reason: v.optional(v.string()),
    // Makes retries safe: a request id already used returns that grant, even
    // after it was revoked, instead of giving access again.
    requestId: v.optional(v.string()),
  },
  returns: grantShape,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const project = await resolveOperatorProject(ctx, args, "write");
    assertValidUserId(args.userId);
    assertIdentifier(args.entitlement);
    // An erased user must not come back through a grant.
    if (await isUserErasureRequested(ctx, project, args.userId)) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "This user was erased and cannot receive grants",
      });
    }
    const now = Date.now();
    if (
      !Number.isFinite(args.expiresAt) ||
      args.expiresAt <= now ||
      args.expiresAt > now + MAX_GRANT_DURATION_MS
    ) {
      invalidInput("expiresAt must be a future time within 100 years");
    }
    if (
      args.reason !== undefined &&
      args.reason.length > MAX_GRANT_REASON_LENGTH
    ) {
      invalidInput(
        `reason must be at most ${MAX_GRANT_REASON_LENGTH} characters`,
      );
    }
    // A grant names a defined entitlement, so a typo fails here, not in the app.
    const group = await ctx.db
      .query("entitlementGroups")
      .withIndex("by_project_and_identifier", (q) =>
        q.eq("projectId", project._id).eq("identifier", args.entitlement),
      )
      .unique();
    if (!group) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: `No entitlement named ${args.entitlement}. Define it first.`,
      });
    }
    if (args.requestId !== undefined) {
      if (!args.requestId || args.requestId.length > MAX_REQUEST_ID_LENGTH) {
        invalidInput(
          `requestId must be 1 to ${MAX_REQUEST_ID_LENGTH} characters`,
        );
      }
      const earlier = await ctx.db
        .query("promotionalGrants")
        .withIndex("by_project_and_request", (q) =>
          q.eq("projectId", project._id).eq("requestId", args.requestId),
        )
        .first();
      if (earlier) {
        if (
          earlier.userId !== args.userId ||
          earlier.entitlement !== args.entitlement
        ) {
          invalidInput("requestId was already used for a different grant");
        }
        return shapeGrant(earlier, now);
      }
    }
    const active = await activeGrants(ctx, project._id, args.userId, now);
    // Without a request id, a retry is the same entitlement and expiry; with
    // one, each id is its own grant so a later retry still finds it.
    const same =
      args.requestId === undefined &&
      active.find(
        (grant) =>
          grant.entitlement === args.entitlement &&
          grant.expiresAt === args.expiresAt,
      );
    if (same) return shapeGrant(same, now);
    if (active.length >= MAX_ACTIVE_GRANTS_PER_USER) {
      invalidInput(
        `A user can hold at most ${MAX_ACTIVE_GRANTS_PER_USER} active grants`,
      );
    }
    const id = await ctx.db.insert("promotionalGrants", {
      projectId: project._id,
      userId: args.userId,
      entitlement: args.entitlement,
      expiresAt: args.expiresAt,
      reason: args.reason,
      requestId: args.requestId,
      createdAt: now,
    });
    return shapeGrant((await ctx.db.get(id))!, now);
  },
});

export const revokePromotionalGrant = mutation({
  args: {
    projectId: v.optional(v.id("projects")),
    apiKey: v.optional(v.string()),
    // Arrives from a URL path; an unknown id reads as "no such grant".
    grantId: v.string(),
  },
  returns: v.union(grantShape, v.null()),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const project = await resolveOperatorProject(ctx, args, "write");
    const id = ctx.db.normalizeId("promotionalGrants", args.grantId);
    const grant = id ? await ctx.db.get(id) : null;
    if (!grant || grant.projectId !== project._id) return null;
    const now = Date.now();
    // Ending expiresAt too keeps the unexpired-grant range all active.
    if (grantActive(grant, now)) {
      await ctx.db.patch(grant._id, { revokedAt: now, expiresAt: now });
    }
    return shapeGrant((await ctx.db.get(grant._id))!, now);
  },
});
