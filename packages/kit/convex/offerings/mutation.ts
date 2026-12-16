import { v } from "convex/values";

import { mutation } from "../_generated/server";
import { assertCliScope } from "../cli/scope";
import {
  invalidInput,
  isValidEntitlementIdentifier,
  MAX_PRODUCT_ID_LENGTH,
} from "../entitlements/logic";
import { resolveOperatorProject } from "../projects/helpers";
import {
  MAX_OFFERINGS,
  MAX_PACKAGES,
  offeringShape,
  packageValidator,
  shapeOffering,
} from "./shared";

const MAX_DESCRIPTION_LENGTH = 500;

function validProductId(id: string | undefined): boolean {
  return (
    id === undefined || (id.trim() !== "" && id.length <= MAX_PRODUCT_ID_LENGTH)
  );
}

export const setOffering = mutation({
  args: {
    projectId: v.optional(v.id("projects")),
    apiKey: v.optional(v.string()),
    identifier: v.string(),
    packages: v.array(packageValidator),
    description: v.optional(v.string()),
    // Make this the offering apps show by default.
    current: v.optional(v.boolean()),
  },
  returns: offeringShape,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const project = await resolveOperatorProject(ctx, args, "write");
    if (!isValidEntitlementIdentifier(args.identifier)) {
      invalidInput(
        "identifier must be 1 to 64 letters, digits, dots, dashes or underscores",
      );
    }
    if (args.packages.length === 0 || args.packages.length > MAX_PACKAGES) {
      invalidInput(`An offering holds 1 to ${MAX_PACKAGES} packages`);
    }
    const names = new Set<string>();
    for (const pkg of args.packages) {
      if (
        !isValidEntitlementIdentifier(pkg.identifier) ||
        names.has(pkg.identifier)
      ) {
        invalidInput(
          "Each package needs a unique identifier such as monthly or annual",
        );
      }
      names.add(pkg.identifier);
      if (
        (pkg.ios === undefined && pkg.android === undefined) ||
        !validProductId(pkg.ios) ||
        !validProductId(pkg.android)
      ) {
        invalidInput(
          `Package ${pkg.identifier} needs an ios or android product id of at most ${MAX_PRODUCT_ID_LENGTH} characters`,
        );
      }
    }
    if (
      args.description !== undefined &&
      args.description.length > MAX_DESCRIPTION_LENGTH
    ) {
      invalidInput(
        `description must be at most ${MAX_DESCRIPTION_LENGTH} characters`,
      );
    }

    const rows = await ctx.db
      .query("offerings")
      .withIndex("by_project", (q) => q.eq("projectId", project._id))
      .take(MAX_OFFERINGS);
    const existing = rows.find((row) => row.identifier === args.identifier);
    if (!existing && rows.length >= MAX_OFFERINGS) {
      invalidInput(`A project can define at most ${MAX_OFFERINGS} offerings`);
    }
    // The first offering is current; current only moves, so apps always
    // have one to show while any offering exists.
    const current = args.current ?? existing?.current ?? rows.length === 0;
    if (
      !current &&
      !rows.some((row) => row.current && row.identifier !== args.identifier)
    ) {
      invalidInput(
        "Make another offering current instead of clearing this one",
      );
    }
    if (current) {
      for (const row of rows) {
        if (row.current && row.identifier !== args.identifier) {
          await ctx.db.patch(row._id, { current: false });
        }
      }
    }
    const row = {
      description: args.description,
      packages: args.packages,
      current,
      updatedAt: Date.now(),
    };
    if (existing) await ctx.db.patch(existing._id, row);
    else
      await ctx.db.insert("offerings", {
        projectId: project._id,
        identifier: args.identifier,
        ...row,
      });
    return shapeOffering({ identifier: args.identifier, ...row });
  },
});

export const removeOffering = mutation({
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
      .query("offerings")
      .withIndex("by_project_and_identifier", (q) =>
        q.eq("projectId", project._id).eq("identifier", args.identifier),
      )
      .unique();
    if (existing?.current) {
      const others = await ctx.db
        .query("offerings")
        .withIndex("by_project", (q) => q.eq("projectId", project._id))
        .take(2);
      if (others.length > 1) {
        invalidInput("Make another offering current before removing this one");
      }
    }
    if (existing) await ctx.db.delete(existing._id);
    return { removed: existing !== null };
  },
});
