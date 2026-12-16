import { v } from "convex/values";

import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import {
  invalidApiKeyError,
  resolveOperatorProject,
  resolveProjectByApiKeyFromDb,
} from "../projects/helpers";

export const MAX_OFFERINGS = 50;
export const MAX_PACKAGES = 20;

export const packageValidator = v.object({
  identifier: v.string(),
  ios: v.optional(v.string()),
  android: v.optional(v.string()),
});

export const offeringShape = v.object({
  identifier: v.string(),
  description: v.optional(v.string()),
  packages: v.array(packageValidator),
  updatedAt: v.number(),
});

export const offeringsShape = v.object({
  current: v.union(v.string(), v.null()),
  offerings: v.array(offeringShape),
});

export function shapeOffering(
  offering: Pick<
    Doc<"offerings">,
    "identifier" | "description" | "packages" | "updatedAt"
  >,
) {
  return {
    identifier: offering.identifier,
    ...(offering.description === undefined
      ? {}
      : { description: offering.description }),
    packages: offering.packages,
    updatedAt: offering.updatedAt,
  };
}

/**
 * The project for an offerings read: any key the app may ship (publishable)
 * or a secret one, or a dashboard or CLI session by project id.
 */
export async function offeringsReadProject(
  ctx: QueryCtx,
  args: { apiKey?: string; projectId?: Doc<"projects">["_id"] },
) {
  if (args.apiKey !== undefined && args.projectId === undefined) {
    const resolved = await resolveProjectByApiKeyFromDb(ctx, args.apiKey);
    if (!resolved) throw invalidApiKeyError();
    return resolved.project;
  }
  return await resolveOperatorProject(ctx, args, "read");
}
