import { v } from "convex/values";

import { query } from "../_generated/server";
import { assertCliScope } from "../cli/scope";
import { resolveOperatorProject } from "../projects/helpers";
import { MAX_ENTITLEMENT_GROUPS } from "./logic";
import {
  activeGrants,
  assertValidUserId,
  entitlementGroupShape,
  grantShape,
  shapeGrant,
  shapeGroup,
} from "./shared";

export const listEntitlementGroups = query({
  args: {
    projectId: v.optional(v.id("projects")),
    apiKey: v.optional(v.string()),
  },
  returns: v.object({ entitlements: v.array(entitlementGroupShape) }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await resolveOperatorProject(ctx, args, "read");
    const groups = await ctx.db
      .query("entitlementGroups")
      .withIndex("by_project", (q) => q.eq("projectId", project._id))
      .take(MAX_ENTITLEMENT_GROUPS);
    return {
      entitlements: groups
        .map(shapeGroup)
        .sort((a, b) => a.identifier.localeCompare(b.identifier)),
    };
  },
});

const GRANT_HISTORY_PAGE = 200;

export const listPromotionalGrants = query({
  args: {
    projectId: v.optional(v.id("projects")),
    apiKey: v.optional(v.string()),
    userId: v.string(),
    // nextCursor from the previous page of history.
    cursor: v.optional(v.string()),
  },
  returns: v.object({
    userId: v.string(),
    grants: v.array(grantShape),
    hasMore: v.boolean(),
    nextCursor: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await resolveOperatorProject(ctx, args, "read");
    assertValidUserId(args.userId);
    const now = Date.now();
    // The first page leads with every active grant, so one that still gives
    // access is never behind a cursor; history follows newest first.
    const [active, page] = await Promise.all([
      args.cursor === undefined
        ? activeGrants(ctx, project._id, args.userId, now)
        : [],
      ctx.db
        .query("promotionalGrants")
        .withIndex("by_project_and_user", (q) =>
          q.eq("projectId", project._id).eq("userId", args.userId),
        )
        .order("desc")
        .paginate({
          numItems: GRANT_HISTORY_PAGE,
          cursor: args.cursor ?? null,
        }),
    ]);
    const seen = new Set(active.map((grant) => grant._id));
    const grants = [
      ...active,
      ...page.page.filter((grant) => !seen.has(grant._id)),
    ];
    return {
      userId: args.userId,
      grants: grants.map((grant) => shapeGrant(grant, now)),
      hasMore: !page.isDone,
      nextCursor: page.isDone ? null : page.continueCursor,
    };
  },
});
