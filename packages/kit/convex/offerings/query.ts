import { v } from "convex/values";

import { query } from "../_generated/server";
import { assertCliScope } from "../cli/scope";
import {
  MAX_OFFERINGS,
  offeringsReadProject,
  offeringsShape,
  shapeOffering,
} from "./shared";

export const listOfferings = query({
  args: {
    projectId: v.optional(v.id("projects")),
    apiKey: v.optional(v.string()),
  },
  returns: offeringsShape,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "read");
    const project = await offeringsReadProject(ctx, args);
    const rows = await ctx.db
      .query("offerings")
      .withIndex("by_project", (q) => q.eq("projectId", project._id))
      .take(MAX_OFFERINGS);
    rows.sort((a, b) => a.identifier.localeCompare(b.identifier));
    return {
      current: rows.find((row) => row.current)?.identifier ?? null,
      offerings: rows.map(shapeOffering),
    };
  },
});
