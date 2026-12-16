import { v } from "convex/values";

import { query } from "../_generated/server";
import { assertCliScope } from "../cli/scope";
import { resolveOperatorProject } from "../projects/helpers";
import { grantActive, MAX_ENTITLEMENT_GROUPS } from "./logic";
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
    // Every grant giving access now; the same on every page.
    active: v.array(grantShape),
    // Full history, newest first, one page at a time.
    grants: v.array(grantShape),
    hasMore: v.boolean(),
    nextCursor: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await resolveOperatorProject(ctx, args, "read");
    assertValidUserId(args.userId);
    const now = Date.now();
    const [active, page] = await Promise.all([
      activeGrants(ctx, project._id, args.userId, now),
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
    return {
      userId: args.userId,
      active: active
        .filter((grant) => grantActive(grant, now))
        .map((grant) => shapeGrant(grant, now)),
      grants: page.page.map((grant) => shapeGrant(grant, now)),
      hasMore: !page.isDone,
      nextCursor: page.isDone ? null : page.continueCursor,
    };
  },
});
