import { ConvexError, v, type Infer } from "convex/values";

import type { Doc } from "../_generated/dataModel";
import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import {
  isValidSubscriptionUserId,
  MAX_SUBSCRIPTION_USER_ID_LENGTH,
} from "../subscriptions/limits";
import {
  grantActive,
  heldEntitlements,
  MAX_ACTIVE_GRANTS_PER_USER,
  MAX_ENTITLEMENT_GROUPS,
} from "./logic";

export const entitlementGroupShape = v.object({
  identifier: v.string(),
  productIds: v.array(v.string()),
  description: v.optional(v.string()),
  updatedAt: v.number(),
});

export const grantShape = v.object({
  id: v.string(),
  entitlement: v.string(),
  expiresAt: v.number(),
  reason: v.optional(v.string()),
  createdAt: v.number(),
  revokedAt: v.optional(v.number()),
  active: v.boolean(),
});

export function shapeGroup(
  group: Pick<
    Doc<"entitlementGroups">,
    "identifier" | "productIds" | "description" | "updatedAt"
  >,
): Infer<typeof entitlementGroupShape> {
  return {
    identifier: group.identifier,
    productIds: group.productIds,
    ...(group.description === undefined
      ? {}
      : { description: group.description }),
    updatedAt: group.updatedAt,
  };
}

export function shapeGrant(
  grant: Doc<"promotionalGrants">,
  now: number,
): Infer<typeof grantShape> {
  return {
    id: grant._id,
    entitlement: grant.entitlement,
    expiresAt: grant.expiresAt,
    ...(grant.reason === undefined ? {} : { reason: grant.reason }),
    createdAt: grant.createdAt,
    ...(grant.revokedAt === undefined ? {} : { revokedAt: grant.revokedAt }),
    active: grantActive(grant, now),
  };
}

export function assertValidUserId(userId: string): void {
  if (!isValidSubscriptionUserId(userId)) {
    throw new ConvexError({
      code: "INVALID_INPUT",
      message: `userId must be 1 to ${MAX_SUBSCRIPTION_USER_ID_LENGTH} characters`,
    });
  }
}

/**
 * A user's unexpired grants. Revoking sets expiresAt to the revocation time,
 * so this range holds exactly the active ones, oldest expiry last.
 */
export async function activeGrants(
  ctx: QueryCtx,
  projectId: Id<"projects">,
  userId: string,
  now: number,
): Promise<Array<Doc<"promotionalGrants">>> {
  return await ctx.db
    .query("promotionalGrants")
    .withIndex("by_project_and_user_and_expires", (q) =>
      q.eq("projectId", projectId).eq("userId", userId).gt("expiresAt", now),
    )
    .take(MAX_ACTIVE_GRANTS_PER_USER + 1);
}

/** The entitlement identifiers and active grants `/v2` entitlement reads add. */
export async function userEntitlements(
  ctx: QueryCtx,
  projectId: Id<"projects">,
  userId: string,
  activeProductIds: ReadonlySet<string>,
  now: number,
): Promise<{
  entitlements: string[];
  grants: Array<Infer<typeof grantShape>>;
}> {
  const [groups, grants] = await Promise.all([
    ctx.db
      .query("entitlementGroups")
      .withIndex("by_project", (q) => q.eq("projectId", projectId))
      .order("asc")
      .take(MAX_ENTITLEMENT_GROUPS),
    activeGrants(ctx, projectId, userId, now),
  ]);
  return {
    entitlements: heldEntitlements(groups, activeProductIds, grants, now),
    grants: grants
      .filter((grant) => grantActive(grant, now))
      .map((grant) => shapeGrant(grant, now)),
  };
}
