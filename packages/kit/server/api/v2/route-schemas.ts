import * as v from "valibot";
import { SUBSCRIPTION_ENVIRONMENT_SCOPES } from "../../../convex/subscriptions/limits";

const environmentScopeSchema = v.optional(
  v.picklist(SUBSCRIPTION_ENVIRONMENT_SCOPES),
);

export const apiErrorResponseSchemaV2 = v.object({
  errors: v.array(
    v.object({
      code: v.string(),
      message: v.string(),
    }),
  ),
});

const subscriptionStateSchema = v.union([
  v.literal("Active"),
  v.literal("InGracePeriod"),
  v.literal("InBillingRetry"),
  v.literal("Expired"),
  v.literal("Revoked"),
  v.literal("Refunded"),
  v.literal("Paused"),
  v.literal("Unknown"),
]);

export const subscriptionV2Schema = v.object({
  id: v.string(),
  productId: v.string(),
  platform: v.union([v.literal("IOS"), v.literal("Android")]),
  store: v.optional(
    v.union([
      v.literal("apple"),
      v.literal("google"),
      v.literal("amazon"),
      v.literal("horizon"),
    ]),
  ),
  state: subscriptionStateSchema,
  expiresAt: v.optional(v.number()),
  renewsAt: v.optional(v.number()),
  willRenew: v.optional(v.boolean()),
  cancellationReason: v.optional(v.string()),
  currency: v.optional(v.string()),
  priceAmountMicros: v.optional(v.number()),
  startedAt: v.number(),
  updatedAt: v.number(),
  userId: v.optional(v.string()),
});

export const subscriptionStatusResponseSchemaV2 = v.object({
  active: v.boolean(),
  subscription: v.union([subscriptionV2Schema, v.null()]),
  environmentScope: environmentScopeSchema,
});

export const promotionalGrantSchemaV2 = v.object({
  id: v.string(),
  entitlement: v.string(),
  expiresAt: v.number(),
  reason: v.optional(v.string()),
  createdAt: v.number(),
  revokedAt: v.optional(v.number()),
  active: v.boolean(),
});

export const subscriptionEntitlementsResponseSchemaV2 = v.object({
  userId: v.string(),
  productIds: v.array(v.string()),
  subscriptions: v.array(subscriptionV2Schema),
  entitlements: v.array(v.string()),
  grants: v.array(promotionalGrantSchemaV2),
  environmentScope: environmentScopeSchema,
});

export const entitlementGroupSchemaV2 = v.object({
  identifier: v.string(),
  productIds: v.array(v.string()),
  description: v.optional(v.string()),
  updatedAt: v.number(),
});

export const entitlementGroupsResponseSchemaV2 = v.object({
  entitlements: v.array(entitlementGroupSchemaV2),
});

export const entitlementRemovedResponseSchemaV2 = v.object({
  removed: v.boolean(),
});

export const promotionalGrantsResponseSchemaV2 = v.object({
  userId: v.string(),
  active: v.array(promotionalGrantSchemaV2),
  grants: v.array(promotionalGrantSchemaV2),
  hasMore: v.boolean(),
  nextCursor: v.nullable(v.string()),
});

const userErasureStatusSchema = v.union([
  v.literal("queued"),
  v.literal("running"),
  v.literal("completed"),
]);

export const userErasureAcceptedResponseSchemaV2 = v.object({
  ok: v.boolean(),
  jobId: v.string(),
  status: userErasureStatusSchema,
});

export const userErasureStatusResponseSchemaV2 = v.object({
  jobId: v.string(),
  status: userErasureStatusSchema,
  subscriptionsErased: v.number(),
  commerceEventsErased: v.number(),
  createdAt: v.number(),
  updatedAt: v.number(),
  completedAt: v.optional(v.number()),
});

const offeringPackageSchema = v.object({
  identifier: v.string(),
  ios: v.optional(v.string()),
  android: v.optional(v.string()),
});

export const offeringSchema = v.object({
  identifier: v.string(),
  description: v.optional(v.string()),
  packages: v.array(offeringPackageSchema),
  updatedAt: v.number(),
});

export const offeringsResponseSchema = v.object({
  current: v.nullable(v.string()),
  offerings: v.array(offeringSchema),
});
