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

export const listPromotionalGrants = query({
  args: {
    projectId: v.optional(v.id("projects")),
    apiKey: v.optional(v.string()),
    userId: v.string(),
  },
  returns: v.object({ userId: v.string(), grants: v.array(grantShape) }),
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await resolveOperatorProject(ctx, args, "read");
    assertValidUserId(args.userId);
    const now = Date.now();
    // Every active grant, then recent history, so a grant that still gives
    // access never falls off the list behind newer revoked ones.
    const [active, recent] = await Promise.all([
      activeGrants(ctx, project._id, args.userId, now),
      ctx.db
        .query("promotionalGrants")
        .withIndex("by_project_and_user", (q) =>
          q.eq("projectId", project._id).eq("userId", args.userId),
        )
        .order("desc")
        .take(200),
    ]);
    const seen = new Set(active.map((grant) => grant._id));
    const grants = [
      ...active,
      ...recent.filter((grant) => !seen.has(grant._id)),
    ];
    return {
      userId: args.userId,
      grants: grants.map((grant) => shapeGrant(grant, now)),
    };
  },
});
