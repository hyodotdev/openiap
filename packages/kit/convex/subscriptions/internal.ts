import { foldAccessHistory } from "./accessHistory";
import {
  internalMutation,
  internalQuery,
  type MutationCtx,
  type QueryCtx,
} from "../_generated/server";
import { ConvexError, v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";

import { HarmonizedPurchaseState } from "../purchases/purchaseState";
import type { ReceiptEnvironment } from "../purchases/shared";
import {
  bindAmazonPurchaseOwner,
  subscriptionPurchaseRemoteId,
} from "../purchases/binding";
import {
  applySubscriptionTransition,
  entitlementActive,
  refundsEarlierPeriod,
  type CurrentSubscription,
  type SubscriptionEventInput,
} from "./stateMachine";
import { applyStatsTransition, statsContributionFor } from "./stats";
import { assertProjectWritable } from "../projects/writable";
import { isValidSubscriptionUserId } from "./limits";
import { isUserErasureRequested } from "./erasure";
import { emitCommerceEvent, storeOf } from "../commerce/internal";
import {
  mergeAnalyticsFacts,
  reconcilePaidStart,
  recordSubscriptionAnalyticsFacts,
} from "./analyticsFacts";
import {
  receiptEnvironmentValidator,
  type bindReasonValidator,
} from "../utils/validation";

export const USER_ERASURE_BATCH_SIZE = 100;
export const USER_ERASURE_JOB_RETENTION_MS = 7 * 24 * 60 * 60 * 1_000;
const USER_ERASURE_STALE_MS = 10 * 60 * 1_000;
const USER_ERASURE_PRUNER_BATCH_SIZE = 100;

const subscriptionPlatformValidator = v.union(
  v.literal("IOS"),
  v.literal("Android"),
);

type RawEventInput = Pick<
  Doc<"webhookEvents">,
  | "type"
  | "productId"
  | "subscriptionState"
  | "expiresAt"
  | "renewsAt"
  | "willRenew"
  | "cancellationReason"
  | "currency"
  | "priceAmountMicros"
  | "platform"
  | "effectiveImmediately"
  | "refundReversal"
  | "occurredAt"
> & { purchaseToken: string };
type SubscriptionState = Doc<"subscriptions">["state"];
type SubscriptionCancellationReason = NonNullable<
  Doc<"subscriptions">["cancellationReason"]
>;
type SubscriptionPlatform = Doc<"subscriptions">["platform"];

export type VerifiedSubscriptionInput = {
  platform: SubscriptionPlatform;
  productId: string;
  purchaseState: HarmonizedPurchaseState;
  subscriptionState?: string;
  expiresAt?: number;
  renewsAt?: number;
  willRenew?: boolean;
  currency?: string;
  priceAmountMicros?: number;
  revocationReasonIOS?: number;
};

export type VerifiedSubscriptionSnapshot = {
  productId: string;
  state: SubscriptionState;
  expiresAt?: number;
  renewsAt?: number;
  willRenew?: boolean;
  cancellationReason?: SubscriptionCancellationReason;
  clearCancellationReason?: boolean;
  currency?: string;
  priceAmountMicros?: number;
};

type ExistingSubscriptionSnapshotFields = Pick<
  Doc<"subscriptions">,
  | "expiresAt"
  | "renewsAt"
  | "willRenew"
  | "cancellationReason"
  | "currency"
  | "priceAmountMicros"
>;

type RecordVerifiedSubscriptionArgs = {
  projectId: Id<"projects">;
  platform: SubscriptionPlatform;
  purchaseToken: string;
  productId: string;
  purchaseState: string;
  subscriptionState?: string;
  expiresAt?: number;
  renewsAt?: number;
  willRenew?: boolean;
  currency?: string;
  priceAmountMicros?: number;
  revocationReasonIOS?: number;
  verifiedPurchaseDate?: number;
  verifiedSignedDate?: number;
  evidenceAt?: number;
  environment?: ReceiptEnvironment;
};

type BindSubscriptionToUserArgs = {
  projectId: Id<"projects">;
  purchaseToken: string;
  userId: string;
};

export interface PersistSubscriptionSnapshotArgs {
  projectId: Id<"projects">;
  platform: SubscriptionPlatform;
  purchaseToken: string;
  existing: Doc<"subscriptions"> | null;
  store?: Doc<"subscriptions">["store"];
  next: NonNullable<CurrentSubscription>;
  now: number;
  verifiedPurchaseDate?: number;
  verifiedSignedDate?: number;
  environment?: ReceiptEnvironment;
  resyncedAt?: number;
  verifiedEvidenceAt?: number;
  lastEvent?: Pick<
    Doc<"webhookEvents">,
    | "_id"
    | "_creationTime"
    | "store"
    | "type"
    | "occurredAt"
    | "sourceNotificationId"
    | "environment"
    | "environmentDefaulted"
    | "productId"
    | "applicationId"
    | "transactionId"
    | "originalTransactionId"
    | "currency"
    | "priceAmountMicros"
  >;
}

interface ApplySubscriptionEventArgs {
  projectId: Id<"projects">;
  eventId: Id<"webhookEvents">;
}

interface ApplySubscriptionEventResult {
  transition: string | null;
  active: boolean;
  subscriptionId?: Id<"subscriptions">;
}

// Applies a webhook event to `subscriptions`. The event's appliedAt marker
// commits in the same transaction as the subscription and stats writes, so a
// crash before this mutation can be repaired and a processed event is never
// replayed after a newer lastEventId.
export const applySubscriptionEvent = internalMutation({
  args: {
    projectId: v.id("projects"),
    eventId: v.id("webhookEvents"),
  },
  returns: v.object({
    transition: v.union(v.string(), v.null()),
    active: v.boolean(),
    subscriptionId: v.optional(v.id("subscriptions")),
  }),
  handler: async (ctx, args) => applySubscriptionEventHandler(ctx, args),
});

// Analytics facts follow the lifecycle transition and only on the event's
// first application, so a redelivery never counts its money twice.
export async function applySubscriptionEventHandler(
  ctx: MutationCtx,
  args: ApplySubscriptionEventArgs,
): Promise<ApplySubscriptionEventResult> {
  const event = await ctx.db.get(args.eventId);
  const firstApplication = event !== null && event.appliedAt === undefined;
  const { analyticsBefore, ...result } = await applyLifecycleEvent(ctx, args);
  if (firstApplication && result.subscriptionId) {
    await recordSubscriptionAnalyticsFacts(
      ctx,
      result.subscriptionId,
      event,
      analyticsBefore,
    );
  }
  return result;
}

async function applyLifecycleEvent(
  ctx: MutationCtx,
  args: ApplySubscriptionEventArgs,
): Promise<ApplySubscriptionEventResult & { analyticsBefore?: number | null }> {
  await assertProjectWritable(ctx, args.projectId);
  const storedEvent = await ctx.db.get(args.eventId);
  if (!storedEvent || storedEvent.projectId !== args.projectId) {
    throw new Error("Webhook event not found for project");
  }

  const now = Date.now();
  if (storedEvent.productKind === "one_time") {
    if (storedEvent.appliedAt === undefined) {
      await ctx.db.patch(storedEvent._id, { appliedAt: now });
    }
    return { transition: null, active: false };
  }
  if (!storedEvent.purchaseToken) {
    if (storedEvent.appliedAt === undefined) {
      await ctx.db.patch(storedEvent._id, { appliedAt: now });
    }
    return { transition: null, active: false };
  }

  const supersedingResolution = await findSupersedingSubscription(
    ctx,
    args.projectId,
    storedEvent.purchaseToken,
  );
  const existingByCurrentToken = supersedingResolution.aliased
    ? null
    : await findSubscriptionByToken(
        ctx,
        args.projectId,
        storedEvent.purchaseToken,
      );
  if (supersedingResolution.aliased) {
    const supersedingSubscription = supersedingResolution.subscription;
    const aliasedTransition =
      storedEvent.type === "PurchaseRefunded"
        ? ("Refunded" as const)
        : storedEvent.type === "SubscriptionRevoked"
          ? ("Revoked" as const)
          : null;
    const active = supersedingSubscription
      ? isActive(supersedingSubscription, now)
      : false;
    const firstApplication = storedEvent.appliedAt === undefined;
    if (firstApplication) {
      if (supersedingSubscription && aliasedTransition) {
        const predecessorProductId =
          storedEvent.productId ?? supersedingResolution.productId;
        await emitCommerceEvent(ctx, {
          projectId: args.projectId,
          transition: aliasedTransition,
          active: false,
          previouslyActive: false,
          sourceEvent: {
            ...storedEvent,
            productId: predecessorProductId,
          },
          ...(predecessorProductId
            ? {
                subscription: {
                  state: aliasedTransition,
                  productId: predecessorProductId,
                  ...(supersedingSubscription.userId
                    ? { userId: supersedingSubscription.userId }
                    : {}),
                },
              }
            : {}),
        });
      }
      await ctx.db.patch(storedEvent._id, { appliedAt: now });
    }
    return {
      analyticsBefore: supersedingResolution.analyticsReplacementAt ?? null,
      transition: firstApplication ? aliasedTransition : null,
      active,
      ...(supersedingSubscription
        ? { subscriptionId: supersedingSubscription._id }
        : {}),
    };
  }
  const linkedResolution = storedEvent.linkedPurchaseToken
    ? await findSupersedingSubscription(
        ctx,
        args.projectId,
        storedEvent.linkedPurchaseToken,
      )
    : ({ aliased: false } as const);
  const linkedExact =
    storedEvent.linkedPurchaseToken && !linkedResolution.aliased
      ? await findSubscriptionByToken(
          ctx,
          args.projectId,
          storedEvent.linkedPurchaseToken,
        )
      : null;
  if (linkedResolution.aliased && !linkedResolution.subscription) {
    if (storedEvent.appliedAt === undefined) {
      await ctx.db.patch(storedEvent._id, { appliedAt: now });
    }
    return { transition: null, active: false };
  }
  const linkedExisting =
    linkedExact ??
    (linkedResolution.aliased ? linkedResolution.subscription : null);
  let existing = preferredReplacementSnapshot(
    existingByCurrentToken,
    linkedExisting,
  );
  const priorStoreSnapshot = existingByCurrentToken?.lastEventId
    ? existingByCurrentToken
    : linkedExisting?.lastEventId
      ? linkedExisting
      : null;
  if (storedEvent.appliedAt !== undefined) {
    return {
      transition: null,
      active: existing ? isActive(existing, now) : false,
      ...(existing ? { subscriptionId: existing._id } : {}),
    };
  }

  // A linked-token event can arrive after both tokens already have rows. Keep
  // current-token state, merge predecessor identity/history, and remove the
  // duplicate contribution before applying same-token ordering.
  if (
    existingByCurrentToken &&
    linkedExisting &&
    existingByCurrentToken._id !== linkedExisting._id
  ) {
    // Two accounts on one subscription is a conflict whether or not either row
    // carries an erasure marker; a marker never decides which of them wins.
    if (
      existingByCurrentToken.userId &&
      linkedExisting.userId &&
      existingByCurrentToken.userId !== linkedExisting.userId
    ) {
      throw new ConvexError({
        code: "SUBSCRIPTION_USER_CONFLICT",
        message: "Linked Google purchase tokens belong to different users.",
      });
    }
    // The marker records that the row's own owner was erased. A live binding on
    // either row is a later, valid association, so it survives the merge and
    // the marker does not carry.
    const boundUserId =
      existingByCurrentToken.userId ?? linkedExisting.userId ?? undefined;
    const accountErased =
      !boundUserId &&
      (existingByCurrentToken.accountErased === true ||
        linkedExisting.accountErased === true);
    const survivor = preferredReplacementSnapshot(
      existingByCurrentToken,
      linkedExisting,
    )!;
    const removed =
      survivor._id === existingByCurrentToken._id
        ? linkedExisting
        : existingByCurrentToken;
    const removedPeriod = await fetchBillingPeriod(
      ctx,
      args.projectId,
      removed.platform,
      removed.productId,
    );
    await ctx.db.delete(removed._id);
    await applyStatsTransition(
      ctx,
      args.projectId,
      statsContributionFor(removed, removedPeriod, now),
      null,
      removed,
    );
    const previousAnalytics = [survivor.analytics, removed.analytics];
    existing = {
      ...survivor,
      purchaseToken: storedEvent.purchaseToken,
      accountErased: accountErased || undefined,
      userId: boundUserId,
      startedAt: Math.min(survivor.startedAt, removed.startedAt),
      analytics: mergeAnalyticsFacts(survivor.analytics, removed.analytics, {
        at:
          storedEvent.type === "SubscriptionStarted"
            ? storedEvent.occurredAt
            : undefined,
        now,
      }),
    };
    await ctx.db.patch(survivor._id, {
      purchaseToken: existing.purchaseToken,
      accountErased: existing.accountErased,
      userId: existing.userId,
      startedAt: existing.startedAt,
      analytics: existing.analytics,
      updatedAt: now,
    });
    await reconcilePaidStart(ctx, previousAnalytics, existing.analytics);
    await recordSubscriptionTokenAlias(ctx, {
      projectId: args.projectId,
      purchaseToken: removed.purchaseToken,
      successorPurchaseToken: existing.purchaseToken,
      predecessorProductId: removed.productId,
      analyticsReplacementAt:
        storedEvent.type === "SubscriptionStarted"
          ? storedEvent.occurredAt
          : undefined,
      now,
    });
  }

  if (
    existing &&
    !existingByCurrentToken &&
    existing.purchaseToken !== storedEvent.purchaseToken
  ) {
    existing = {
      ...existing,
      analytics: mergeAnalyticsFacts(undefined, existing.analytics, {
        at:
          storedEvent.type === "SubscriptionStarted"
            ? storedEvent.occurredAt
            : undefined,
        now,
      }),
    };
  }

  const previouslyActive =
    reportedEntitlement(existingByCurrentToken) ??
    reportedEntitlement(linkedExisting) ??
    false;
  const noOpResult = (): ApplySubscriptionEventResult => ({
    transition: null,
    active: existing ? isActive(existing, now) : false,
    ...(existing ? { subscriptionId: existing._id } : {}),
  });

  // Store timestamps only order events for the same purchase token. A linked
  // predecessor can expire after its replacement became active.
  const orderingExisting = existingByCurrentToken;

  // For events from before appliedAt existed: the current last event counts as
  // applied, and an older one is marked handled without rolling state back.
  // Millisecond store timestamps can tie, so ingestion order breaks ties. An
  // unapplied newest event falls through and repairs the action/mutation gap.
  if (
    orderingExisting?.lastEventSourceNotificationId ===
    storedEvent.sourceNotificationId
  ) {
    await ctx.db.patch(storedEvent._id, { appliedAt: now });
    return noOpResult();
  }
  if (orderingExisting?.lastEventOccurredAt !== undefined) {
    const stale =
      orderingExisting.lastEventOccurredAt > storedEvent.occurredAt ||
      (orderingExisting.lastEventOccurredAt === storedEvent.occurredAt &&
        (orderingExisting.lastEventCreationTime ?? 0) >
          storedEvent._creationTime);
    if (stale) {
      await ctx.db.patch(storedEvent._id, { appliedAt: now });
      return noOpResult();
    }
  } else if (orderingExisting?.lastEventId) {
    if (orderingExisting.lastEventId === args.eventId) {
      await ctx.db.patch(storedEvent._id, { appliedAt: now });
      return noOpResult();
    }
    const lastEvent = await ctx.db.get(orderingExisting.lastEventId);
    if (
      lastEvent?.projectId === args.projectId &&
      lastEvent.purchaseToken === storedEvent.purchaseToken &&
      lastEvent.platform === storedEvent.platform &&
      (lastEvent.occurredAt > storedEvent.occurredAt ||
        (lastEvent.occurredAt === storedEvent.occurredAt &&
          lastEvent._creationTime > storedEvent._creationTime))
    ) {
      await ctx.db.patch(storedEvent._id, { appliedAt: now });
      return noOpResult();
    }
  }

  // Google subscription bundles can report ITEMS_CHANGED without identifying
  // which line item changed. Keep the raw event for operations, but never
  // overwrite the singular canonical product with an arbitrary bundle item.
  // Linked replacements still move the canonical row after the ordering guard.
  if (
    storedEvent.type === "SubscriptionProductChanged" &&
    !storedEvent.productId
  ) {
    if (existing) {
      const verifiedReplacementProductChanged =
        existingByCurrentToken?.lastEventId === undefined &&
        priorStoreSnapshot !== null &&
        priorStoreSnapshot.productId !== existing.productId;
      const subscriptionId = await persistSubscriptionSnapshot(ctx, {
        projectId: args.projectId,
        platform: existing.platform,
        purchaseToken: storedEvent.purchaseToken,
        existing,
        next: {
          state: existing.state,
          productId: existing.productId,
          expiresAt: existing.expiresAt,
          renewsAt: existing.renewsAt,
          willRenew: existing.willRenew,
          cancellationReason: existing.cancellationReason,
          currency: existing.currency,
          priceAmountMicros: existing.priceAmountMicros,
        },
        now,
        lastEvent: storedEvent,
      });
      await recordSubscriptionTokenAlias(ctx, {
        projectId: args.projectId,
        purchaseToken: existing.purchaseToken,
        successorPurchaseToken: storedEvent.purchaseToken,
        predecessorProductId: existing.productId,
        now,
      });
      await recordSubscriptionTokenAlias(ctx, {
        projectId: args.projectId,
        purchaseToken: storedEvent.linkedPurchaseToken,
        successorPurchaseToken: storedEvent.purchaseToken,
        predecessorProductId:
          priorStoreSnapshot?.productId ?? existing.productId,
        now,
      });
      await ctx.db.patch(storedEvent._id, { appliedAt: now });
      const active = isActive(existing, now);
      if (verifiedReplacementProductChanged) {
        await emitCommerceEvent(ctx, {
          projectId: args.projectId,
          transition: "ProductChanged",
          active,
          previouslyActive: active,
          sourceEvent: storedEvent,
          subscriptionId,
          previousProductId: priorStoreSnapshot.productId,
          subscription: {
            state: existing.state,
            productId: existing.productId,
            ...(existing.expiresAt !== undefined
              ? { expiresAt: existing.expiresAt }
              : {}),
            ...(existing.renewsAt !== undefined
              ? { renewsAt: existing.renewsAt }
              : {}),
            ...(existing.willRenew !== undefined
              ? { willRenew: existing.willRenew }
              : {}),
            ...(existing.cancellationReason
              ? { cancellationReason: existing.cancellationReason }
              : {}),
            ...(existing.userId ? { userId: existing.userId } : {}),
          },
        });
      }
      return {
        transition: verifiedReplacementProductChanged ? "ProductChanged" : null,
        active,
        subscriptionId,
      };
    }
    await ctx.db.patch(storedEvent._id, { appliedAt: now });
    return noOpResult();
  }

  const current: CurrentSubscription = existing
    ? {
        state: existing.state,
        productId: existing.productId,
        expiresAt: existing.expiresAt,
        renewsAt: existing.renewsAt,
        willRenew: existing.willRenew,
        cancellationReason: existing.cancellationReason,
        currency: existing.currency,
        priceAmountMicros: existing.priceAmountMicros,
      }
    : null;
  const event: RawEventInput = {
    type: storedEvent.type,
    productId: storedEvent.productId,
    subscriptionState: storedEvent.subscriptionState,
    expiresAt: storedEvent.expiresAt,
    renewsAt: storedEvent.renewsAt,
    willRenew: storedEvent.willRenew,
    cancellationReason: storedEvent.cancellationReason,
    currency: storedEvent.currency,
    priceAmountMicros: storedEvent.priceAmountMicros,
    platform: storedEvent.platform,
    effectiveImmediately: storedEvent.effectiveImmediately,
    refundReversal: storedEvent.refundReversal,
    occurredAt: storedEvent.occurredAt,
    purchaseToken: storedEvent.purchaseToken,
  };
  const transition = applySubscriptionTransition(
    current,
    coerceEventInput(event),
  );
  // A refund or reversal for an earlier period is reported for its own
  // transaction and never touches the row. Stamping it as the last event would
  // drop a delayed, earlier-signed refund of the current period as stale.
  if (existing && refundsEarlierPeriod(existing, storedEvent)) {
    await ctx.db.patch(storedEvent._id, { appliedAt: now });
    const active = entitlementActive(existing, now);
    await emitCommerceEvent(ctx, {
      projectId: args.projectId,
      transition: transition.transition,
      active,
      previouslyActive: active,
      sourceEvent: storedEvent,
      subscriptionId: existing._id,
      ...(existing.userId ? { userId: existing.userId } : {}),
    });
    return {
      transition: transition.transition,
      active,
      subscriptionId: existing._id,
    };
  }
  const linkedStartedOnActivePredecessor =
    storedEvent.type === "SubscriptionStarted" &&
    storedEvent.linkedPurchaseToken !== undefined &&
    priorStoreSnapshot !== null &&
    isActive(priorStoreSnapshot, priorStoreSnapshot.updatedAt);
  const effectiveTransition = linkedStartedOnActivePredecessor
    ? transition.next?.productId !== priorStoreSnapshot.productId
      ? "ProductChanged"
      : priorStoreSnapshot.willRenew === false &&
          transition.next?.willRenew === true
        ? "Uncanceled"
        : transition.next?.expiresAt !== undefined &&
            priorStoreSnapshot.expiresAt !== undefined &&
            transition.next.expiresAt > priorStoreSnapshot.expiresAt
          ? "Renewed"
          : null
    : transition.transition;
  const firstStoreEventAfterVerification =
    storedEvent.type === "SubscriptionStarted" &&
    existing !== null &&
    existing.lastEventId === undefined &&
    priorStoreSnapshot === null;
  // Computed before persistSubscriptionSnapshot stamps lastEvent*: a row
  // bootstrapped by receipt verification has no store history, so a price
  // change or deferral as its first store event has no baseline. The mapping
  // vectors pin these to no event.
  const priceOrDeferralWithoutBaseline =
    existing !== null &&
    existing.lastEventId === undefined &&
    priorStoreSnapshot === null &&
    (effectiveTransition === "PriceChanged" ||
      effectiveTransition === "Deferred");
  const previousProductId =
    priorStoreSnapshot?.productId ?? existing?.productId;

  if (!transition.next) {
    await ctx.db.patch(storedEvent._id, { appliedAt: now });
    return {
      transition: transition.transition ?? null,
      active: false,
      ...(existing ? { subscriptionId: existing._id } : {}),
    };
  }
  // A re-sync already read the store at or after this event, so its state
  // stands. The event is reported only when it names that state (SPEC 9.1).
  const next =
    current &&
    orderingExisting?.resyncedAt !== undefined &&
    storedEvent.occurredAt <= orderingExisting.resyncedAt
      ? current
      : transition.next;

  const subscriptionId = await persistSubscriptionSnapshot(ctx, {
    projectId: args.projectId,
    platform: event.platform,
    purchaseToken: event.purchaseToken,
    existing,
    next,
    now,
    lastEvent: storedEvent,
  });
  await recordSubscriptionTokenAlias(ctx, {
    projectId: args.projectId,
    purchaseToken: existing?.purchaseToken,
    successorPurchaseToken: storedEvent.purchaseToken,
    predecessorProductId: existing?.productId,
    analyticsReplacementAt:
      storedEvent.type === "SubscriptionStarted"
        ? storedEvent.occurredAt
        : undefined,
    now,
  });
  await recordSubscriptionTokenAlias(ctx, {
    projectId: args.projectId,
    purchaseToken: storedEvent.linkedPurchaseToken,
    successorPurchaseToken: storedEvent.purchaseToken,
    predecessorProductId: priorStoreSnapshot?.productId ?? existing?.productId,
    analyticsReplacementAt:
      storedEvent.type === "SubscriptionStarted"
        ? storedEvent.occurredAt
        : undefined,
    now,
  });
  await ctx.db.patch(storedEvent._id, { appliedAt: now });
  const active = entitlementActive(next, now);
  const commerceTransition =
    next.state !== transition.next.state
      ? null
      : linkedStartedOnActivePredecessor
        ? effectiveTransition
        : firstStoreEventAfterVerification
          ? "Started"
          : priceOrDeferralWithoutBaseline
            ? null
            : effectiveTransition;
  await emitCommerceEvent(ctx, {
    projectId: args.projectId,
    transition: commerceTransition ?? null,
    active,
    previouslyActive,
    sourceEvent: storedEvent,
    subscriptionId,
    ...(previousProductId && previousProductId !== next.productId
      ? { previousProductId }
      : {}),
    subscription: {
      state: next.state,
      productId: next.productId,
      ...(next.expiresAt !== undefined ? { expiresAt: next.expiresAt } : {}),
      ...(next.renewsAt !== undefined ? { renewsAt: next.renewsAt } : {}),
      ...(next.willRenew !== undefined ? { willRenew: next.willRenew } : {}),
      ...(next.cancellationReason
        ? { cancellationReason: next.cancellationReason }
        : {}),
      ...(existing?.userId ? { userId: existing.userId } : {}),
    },
  });

  return {
    transition: effectiveTransition ?? null,
    active,
    subscriptionId,
  };
}

export function buildVerifiedSubscriptionSnapshot(
  input: VerifiedSubscriptionInput,
): VerifiedSubscriptionSnapshot | null {
  if (input.productId.length === 0 || input.productId === "unknown") {
    return null;
  }
  if (input.purchaseState === HarmonizedPurchaseState.INAUTHENTIC) return null;

  const base: Pick<
    VerifiedSubscriptionSnapshot,
    | "productId"
    | "expiresAt"
    | "renewsAt"
    | "willRenew"
    | "currency"
    | "priceAmountMicros"
  > = {
    productId: input.productId,
    expiresAt: input.expiresAt,
    renewsAt: input.renewsAt,
    willRenew: input.willRenew,
    currency: input.currency,
    priceAmountMicros: input.priceAmountMicros,
  };

  if (input.platform === "IOS") {
    switch (input.purchaseState) {
      case HarmonizedPurchaseState.ENTITLED:
        return {
          ...base,
          state: "Active",
          cancellationReason: undefined,
          clearCancellationReason: true,
        };
      case HarmonizedPurchaseState.EXPIRED:
        return {
          ...base,
          state: "Expired",
          willRenew: false,
        };
      case HarmonizedPurchaseState.CANCELED:
        return {
          ...base,
          state: "Revoked",
          willRenew: false,
          // Apple's revocationReason field covers a transaction "refunded
          // ... or revoked from family sharing": value 1 is unambiguously a
          // refund, while 0 also covers Family Sharing loss. Mirroring the
          // webhook REVOKE policy, only the unambiguous value asserts money
          // moved back; webhook REFUND notifications carry the rest.
          ...(input.revocationReasonIOS === 1
            ? { cancellationReason: "Refunded" as const }
            : {}),
        };
      case HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT:
      case HarmonizedPurchaseState.PENDING:
      case HarmonizedPurchaseState.UNKNOWN:
        return {
          ...base,
          state: "Unknown",
        };
      case HarmonizedPurchaseState.READY_TO_CONSUME:
      case HarmonizedPurchaseState.CONSUMED:
        return null;
    }
  }

  switch (input.purchaseState) {
    case HarmonizedPurchaseState.UNKNOWN:
      return {
        ...base,
        state: "Unknown",
      };
    case HarmonizedPurchaseState.EXPIRED:
      return {
        ...base,
        state: "Expired",
        willRenew: false,
      };
    case HarmonizedPurchaseState.READY_TO_CONSUME:
    case HarmonizedPurchaseState.CONSUMED:
      return null;
    case HarmonizedPurchaseState.ENTITLED:
    case HarmonizedPurchaseState.CANCELED:
      break;
  }

  switch (input.subscriptionState?.toUpperCase()) {
    case "SUBSCRIPTION_STATE_ACTIVE":
      return {
        ...base,
        state: "Active",
        willRenew: input.willRenew ?? true,
        cancellationReason: undefined,
        clearCancellationReason: true,
      };
    case "SUBSCRIPTION_STATE_CANCELED":
      return {
        ...base,
        state: "Active",
        willRenew: false,
      };
    case "SUBSCRIPTION_STATE_IN_GRACE_PERIOD":
      return {
        ...base,
        state: "InGracePeriod",
        willRenew: input.willRenew ?? true,
        cancellationReason: undefined,
        clearCancellationReason: true,
      };
    case "SUBSCRIPTION_STATE_ON_HOLD":
      return {
        ...base,
        state: "InBillingRetry",
        cancellationReason: "BillingError",
      };
    case "SUBSCRIPTION_STATE_PAUSED":
      return {
        ...base,
        state: "Paused",
        willRenew: false,
      };
    case "SUBSCRIPTION_STATE_EXPIRED":
      return {
        ...base,
        state: "Expired",
        willRenew: false,
      };
    case "SUBSCRIPTION_STATE_PENDING":
      return {
        ...base,
        state: "Unknown",
      };
  }

  return {
    ...base,
    state:
      input.purchaseState === HarmonizedPurchaseState.ENTITLED ||
      input.purchaseState === HarmonizedPurchaseState.PENDING_ACKNOWLEDGMENT
        ? "Active"
        : "Unknown",
  };
}

export function mergeVerifiedSubscriptionSnapshot(
  existing: ExistingSubscriptionSnapshotFields | null,
  snapshot: VerifiedSubscriptionSnapshot,
): VerifiedSubscriptionSnapshot {
  if (!existing) return snapshot;

  return {
    ...snapshot,
    expiresAt: snapshot.expiresAt ?? existing.expiresAt,
    renewsAt:
      snapshot.willRenew === false
        ? undefined
        : (snapshot.renewsAt ?? existing.renewsAt),
    willRenew: snapshot.willRenew ?? existing.willRenew,
    cancellationReason:
      snapshot.cancellationReason !== undefined ||
      snapshot.clearCancellationReason
        ? snapshot.cancellationReason
        : existing.cancellationReason,
    currency: snapshot.currency ?? existing.currency,
    priceAmountMicros: snapshot.priceAmountMicros ?? existing.priceAmountMicros,
  };
}

// Receipt verification is the synchronous bootstrap path for
// subscriptions. Webhooks keep lifecycle state fresh later, but a
// successful verify must be enough for SDK clients to bind the just-
// purchased token to their app user.
export const recordVerifiedSubscription = internalMutation({
  args: {
    projectId: v.id("projects"),
    platform: subscriptionPlatformValidator,
    purchaseToken: v.string(),
    productId: v.string(),
    purchaseState: v.string(),
    subscriptionState: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    renewsAt: v.optional(v.number()),
    willRenew: v.optional(v.boolean()),
    currency: v.optional(v.string()),
    priceAmountMicros: v.optional(v.number()),
    revocationReasonIOS: v.optional(v.number()),
    verifiedPurchaseDate: v.optional(v.number()),
    verifiedSignedDate: v.optional(v.number()),
    // The newest fact the evidence reports; see predatesResync.
    evidenceAt: v.optional(v.number()),
    environment: v.optional(receiptEnvironmentValidator),
  },
  returns: v.union(v.id("subscriptions"), v.null()),
  handler: async (ctx, args) => recordVerifiedSubscriptionHandler(ctx, args),
});

export async function recordVerifiedSubscriptionHandler(
  ctx: MutationCtx,
  args: RecordVerifiedSubscriptionArgs,
): Promise<Id<"subscriptions"> | null> {
  await assertProjectWritable(ctx, args.projectId);
  const snapshot = buildVerifiedSubscriptionSnapshot({
    platform: args.platform,
    productId: args.productId,
    purchaseState: normalizeHarmonizedPurchaseState(args.purchaseState),
    subscriptionState: args.subscriptionState,
    expiresAt: args.expiresAt,
    renewsAt: args.renewsAt,
    willRenew: args.willRenew,
    currency: args.currency,
    priceAmountMicros: args.priceAmountMicros,
    revocationReasonIOS: args.revocationReasonIOS,
  });
  if (!snapshot) return null;

  const supersedingResolution = await findSupersedingSubscription(
    ctx,
    args.projectId,
    args.purchaseToken,
  );
  if (supersedingResolution.aliased) {
    return supersedingResolution.subscription?._id ?? null;
  }
  const existing = await findSubscriptionByToken(
    ctx,
    args.projectId,
    args.purchaseToken,
  );
  // Verification bootstraps a token before server notifications arrive. Once
  // a store event governs the row, a client can replay an older but still-valid
  // transaction; without comparable ordering metadata that snapshot must not
  // roll canonical product, state, or expiry backward.
  if (existing?.lastEventId) return existing._id;
  const now = Date.now();
  if (existing && isOlderVerifiedSnapshot(existing, args)) return existing._id;

  const next = mergeVerifiedSubscriptionSnapshot(existing, snapshot);
  if (existing && predatesResync(existing, args)) {
    // Evidence the re-sync may already cover, yet it disagrees: an Apple
    // refund reversal keeps its purchase date. Ask the store, never guess.
    if (disputesResync(existing, next.state, now)) {
      await ctx.db.patch(existing._id, { resyncDisputedAt: now });
      await ctx.scheduler.runAfter(
        0,
        internal.subscriptions.action.resyncDisputedSubscription,
        { projectId: args.projectId, subscriptionId: existing._id },
      );
    }
    return existing._id;
  }
  return persistSubscriptionSnapshot(ctx, {
    projectId: args.projectId,
    platform: args.platform,
    purchaseToken: args.purchaseToken,
    existing,
    next,
    now,
    verifiedPurchaseDate: args.verifiedPurchaseDate,
    verifiedSignedDate: args.verifiedSignedDate,
    verifiedEvidenceAt: args.evidenceAt,
    environment: args.environment,
  });
}

// Google snapshots follow store-read time; Apple transactions follow purchase
// and signing dates because an upgrade may end sooner and a refund keeps its date.
function isOlderVerifiedSnapshot(
  stored: Pick<
    Doc<"subscriptions">,
    "verifiedPurchaseDate" | "verifiedSignedDate" | "verifiedEvidenceAt"
  >,
  incoming: Pick<
    RecordVerifiedSubscriptionArgs,
    "verifiedPurchaseDate" | "verifiedSignedDate" | "platform" | "evidenceAt"
  >,
): boolean {
  if (incoming.platform === "Android") {
    return (
      stored.verifiedEvidenceAt !== undefined &&
      incoming.evidenceAt !== undefined &&
      incoming.evidenceAt < stored.verifiedEvidenceAt
    );
  }
  if (
    stored.verifiedPurchaseDate === undefined ||
    incoming.verifiedPurchaseDate === undefined
  ) {
    return false;
  }
  if (incoming.verifiedPurchaseDate !== stored.verifiedPurchaseDate) {
    return incoming.verifiedPurchaseDate < stored.verifiedPurchaseDate;
  }
  if (stored.verifiedSignedDate === undefined) return false;
  // A same-transaction verify without a signing date cannot prove it is newer.
  return (
    incoming.verifiedSignedDate === undefined ||
    incoming.verifiedSignedDate < stored.verifiedSignedDate
  );
}

// A re-sync read the store's current state at `resyncedAt`, so a verify only
// replaces it with evidence of something later: Apple's transaction purchase
// or revocation date (a replay is re-signed, so its signing date proves
// nothing), or for Google, which reports current state, when Play was read.
function predatesResync(
  stored: Pick<Doc<"subscriptions">, "resyncedAt">,
  incoming: Pick<RecordVerifiedSubscriptionArgs, "evidenceAt">,
): boolean {
  return (
    stored.resyncedAt !== undefined &&
    (incoming.evidenceAt === undefined ||
      incoming.evidenceAt <= stored.resyncedAt)
  );
}

export const RESYNC_DISPUTE_COOLDOWN_MS = 60 * 60 * 1_000;

// A transaction cannot show billing retry or grace: there its period simply
// ended, so Expired evidence agrees with both. An Apple refund verifies as
// Revoked, which the re-sync stores as Refunded. A real dispute re-reads the
// store at most once per cooldown, however often the app verifies.
function disputesResync(
  stored: Pick<Doc<"subscriptions">, "state" | "resyncDisputedAt">,
  verifiedState: SubscriptionState,
  now: number,
): boolean {
  if (verifiedState === stored.state) return false;
  if (
    verifiedState === "Expired" &&
    (stored.state === "InBillingRetry" || stored.state === "InGracePeriod")
  ) {
    return false;
  }
  if (verifiedState === "Revoked" && stored.state === "Refunded") return false;
  return (stored.resyncDisputedAt ?? 0) + RESYNC_DISPUTE_COOLDOWN_MS <= now;
}

/**
 * The entitlement gate a row's owner was last told, or undefined when nothing
 * was. A store event reports the row's state (a late bind repeats its grant),
 * read at the row's own `updatedAt` since today's clock may already have
 * closed it. Without one, only a re-sync that reached the owner told anything,
 * and a verify since then may have moved the row silently.
 */
export function reportedEntitlement(
  row: Doc<"subscriptions"> | null,
): boolean | undefined {
  if (!row) return undefined;
  if (row.lastEventId === undefined) return row.resyncReportedActive;
  return isActive(row, row.updatedAt);
}

export async function persistSubscriptionSnapshot(
  ctx: MutationCtx,
  args: PersistSubscriptionSnapshotArgs,
): Promise<Id<"subscriptions">> {
  // Stats deltas must compare the old row against the old catalog entry
  // and the new row against the new one; otherwise product/platform changes
  // subtract the wrong MRR bucket.
  const afterBillingPeriod =
    args.store === "amazon"
      ? undefined
      : await fetchBillingPeriod(
          ctx,
          args.projectId,
          args.platform,
          args.next.productId,
        );
  const beforeBillingPeriod =
    args.existing &&
    args.existing.store !== "amazon" &&
    (args.existing.productId !== args.next.productId ||
      args.existing.platform !== args.platform)
      ? await fetchBillingPeriod(
          ctx,
          args.projectId,
          args.existing.platform,
          args.existing.productId,
        )
      : afterBillingPeriod;
  const beforeContribution = args.existing
    ? statsContributionFor(args.existing, beforeBillingPeriod, args.now)
    : null;
  // An event Play sent without an environment keeps the row's known one.
  const environment = args.lastEvent?.environmentDefaulted
    ? (args.existing?.environment ??
      args.existing?.lastEventSource?.environment)
    : (args.lastEvent?.environment ?? args.environment);

  const resyncAdvanced =
    args.resyncedAt !== undefined &&
    args.resyncedAt > (args.existing?.resyncedAt ?? -Infinity);
  const evidenceAdvanced =
    args.verifiedEvidenceAt !== undefined &&
    args.verifiedEvidenceAt > (args.existing?.verifiedEvidenceAt ?? -Infinity);
  // An expired Apple receipt still proves its dated purchase-to-expiry period.
  const expiredApplePeriod =
    !resyncAdvanced &&
    args.platform === "IOS" &&
    args.next.state === "Expired" &&
    args.verifiedPurchaseDate !== undefined &&
    args.verifiedEvidenceAt === args.verifiedPurchaseDate &&
    args.next.expiresAt !== undefined;
  // A newer signed receipt can show a reversal without dating its access change.
  const undatedAppleChange =
    !resyncAdvanced &&
    !evidenceAdvanced &&
    args.platform === "IOS" &&
    args.existing !== null &&
    args.verifiedSignedDate !== undefined &&
    args.verifiedSignedDate > (args.existing.verifiedSignedDate ?? -Infinity) &&
    !(
      expiredApplePeriod &&
      args.existing.state === "Active" &&
      args.existing.verifiedPurchaseDate === args.verifiedPurchaseDate &&
      args.existing.expiresAt === args.next.expiresAt
    ) &&
    (args.next.state !== args.existing.state ||
      args.next.expiresAt !== args.existing.expiresAt);
  const observed = resyncAdvanced || evidenceAdvanced || undatedAppleChange;
  // A delayed commit or receipt replay is not new store evidence.
  const observedAt = undatedAppleChange
    ? args.verifiedSignedDate!
    : Math.max(
        args.resyncedAt ?? -Infinity,
        args.verifiedEvidenceAt ?? -Infinity,
      );
  const analytics = observed
    ? {
        ...(args.existing?.analytics ?? { paidMicros: 0, refundedMicros: 0 }),
        accessHistory: foldAccessHistory(
          args.existing?.analytics?.accessHistory,
          [
            {
              effectiveAt: observedAt,
              sourceAt:
                args.resyncedAt ?? args.verifiedSignedDate ?? observedAt,
              sourceCreatedAt: args.now,
              ...(!undatedAppleChange && args.next.state !== "Unknown"
                ? {
                    active:
                      args.next.state === "Active" ||
                      args.next.state === "InGracePeriod" ||
                      expiredApplePeriod,
                  }
                : {}),
              ...(args.next.expiresAt !== undefined
                ? { expiresAt: args.next.expiresAt }
                : {}),
            },
          ],
          args.now,
        ),
      }
    : args.existing?.analytics;

  const row = {
    ...(analytics ? { analytics } : {}),
    purchaseToken: args.purchaseToken,
    productKind: "subscription" as const,
    ...(args.existing?.userId ? { userId: args.existing.userId } : {}),
    productId: args.next.productId,
    platform: args.platform,
    ...(args.store ? { store: args.store } : {}),
    state: args.next.state,
    expiresAt: args.next.expiresAt,
    renewsAt: args.next.renewsAt,
    willRenew: args.next.willRenew,
    cancellationReason: args.next.cancellationReason,
    currency: args.next.currency,
    priceAmountMicros: args.next.priceAmountMicros,
    ...(environment ? { environment } : {}),
    updatedAt: args.now,
    ...(args.resyncedAt !== undefined ? { resyncedAt: args.resyncedAt } : {}),
    ...(args.verifiedEvidenceAt !== undefined
      ? { verifiedEvidenceAt: args.verifiedEvidenceAt }
      : {}),
    // The pair is written together so a signing date never outlives its purchase date.
    ...(args.verifiedPurchaseDate !== undefined
      ? {
          verifiedPurchaseDate: args.verifiedPurchaseDate,
          verifiedSignedDate: args.verifiedSignedDate,
        }
      : {}),
    ...(args.lastEvent
      ? {
          lastEventId: args.lastEvent._id,
          lastEventOccurredAt: args.lastEvent.occurredAt,
          lastEventCreationTime: args.lastEvent._creationTime,
          lastEventSourceNotificationId: args.lastEvent.sourceNotificationId,
          lastEventSource: {
            type: args.lastEvent.type,
            store: args.lastEvent.store,
            environment: args.lastEvent.environment,
            productId: args.lastEvent.productId,
            applicationId: args.lastEvent.applicationId,
            transactionId: args.lastEvent.transactionId,
            originalTransactionId: args.lastEvent.originalTransactionId,
            currency: args.lastEvent.currency,
            priceAmountMicros: args.lastEvent.priceAmountMicros,
          },
        }
      : {}),
  };

  const subscriptionId = args.existing
    ? args.existing._id
    : await ctx.db.insert("subscriptions", {
        projectId: args.projectId,
        startedAt: args.now,
        ...row,
      });

  if (args.existing) {
    await ctx.db.patch(args.existing._id, row);
  }

  const updatedRow = (await ctx.db.get(subscriptionId))!;
  const afterContribution = statsContributionFor(
    updatedRow,
    afterBillingPeriod,
    args.now,
  );
  await applyStatsTransition(
    ctx,
    args.projectId,
    beforeContribution,
    afterContribution,
    updatedRow,
  );

  return subscriptionId;
}

export function findSubscriptionByToken(
  ctx: Pick<QueryCtx, "db">,
  projectId: Id<"projects">,
  purchaseToken: string,
): Promise<Doc<"subscriptions"> | null> {
  return ctx.db
    .query("subscriptions")
    .withIndex("by_project_and_token", (q) =>
      q.eq("projectId", projectId).eq("purchaseToken", purchaseToken),
    )
    .unique();
}

const MAX_SUBSCRIPTION_TOKEN_ALIAS_HOPS = 64;

type SupersedingSubscriptionResolution =
  | { aliased: false }
  | {
      aliased: true;
      subscription: Doc<"subscriptions"> | null;
      productId?: string;
      analyticsReplacementAt?: number;
    };

// Follows a token Google replaced to the row that holds it now.
export async function findSupersedingSubscription(
  ctx: Pick<QueryCtx, "db">,
  projectId: Id<"projects">,
  purchaseToken: string,
): Promise<SupersedingSubscriptionResolution> {
  let token = purchaseToken;
  let productId: string | undefined;
  let analyticsReplacementAt: number | undefined;
  const seen = new Set<string>([token]);
  for (let hop = 0; hop <= MAX_SUBSCRIPTION_TOKEN_ALIAS_HOPS; hop += 1) {
    const alias = await ctx.db
      .query("subscriptionTokenAliases")
      .withIndex("by_project_and_token", (q) =>
        q.eq("projectId", projectId).eq("purchaseToken", token),
      )
      .unique();
    if (!alias) {
      return hop === 0
        ? { aliased: false }
        : {
            aliased: true,
            subscription: await findSubscriptionByToken(ctx, projectId, token),
            productId,
            analyticsReplacementAt,
          };
    }
    if (hop === 0) {
      productId = alias.predecessorProductId;
      analyticsReplacementAt = alias.analyticsReplacementAt;
    }
    if (hop === MAX_SUBSCRIPTION_TOKEN_ALIAS_HOPS) {
      return {
        aliased: true,
        subscription: null,
        productId,
        analyticsReplacementAt,
      };
    }
    if (seen.has(alias.successorPurchaseToken)) {
      return {
        aliased: true,
        subscription: null,
        productId,
        analyticsReplacementAt,
      };
    }
    token = alias.successorPurchaseToken;
    seen.add(token);
  }
  return {
    aliased: true,
    subscription: null,
    productId,
    analyticsReplacementAt,
  };
}

async function recordSubscriptionTokenAlias(
  ctx: MutationCtx,
  args: {
    projectId: Id<"projects">;
    purchaseToken?: string;
    successorPurchaseToken: string;
    predecessorProductId?: string;
    analyticsReplacementAt?: number;
    now: number;
  },
): Promise<void> {
  if (
    !args.purchaseToken ||
    args.purchaseToken === args.successorPurchaseToken
  ) {
    return;
  }
  const existing = await ctx.db
    .query("subscriptionTokenAliases")
    .withIndex("by_project_and_token", (q) =>
      q
        .eq("projectId", args.projectId)
        .eq("purchaseToken", args.purchaseToken as string),
    )
    .unique();
  if (existing) {
    if (
      existing.successorPurchaseToken !== args.successorPurchaseToken ||
      (existing.analyticsReplacementAt === undefined &&
        args.analyticsReplacementAt !== undefined)
    ) {
      await ctx.db.patch(existing._id, {
        successorPurchaseToken: args.successorPurchaseToken,
        analyticsReplacementAt:
          existing.successorPurchaseToken === args.successorPurchaseToken
            ? (existing.analyticsReplacementAt ?? args.analyticsReplacementAt)
            : args.analyticsReplacementAt,
        predecessorProductId:
          existing.predecessorProductId ?? args.predecessorProductId,
        updatedAt: args.now,
      });
    }
    return;
  }
  await ctx.db.insert("subscriptionTokenAliases", {
    projectId: args.projectId,
    purchaseToken: args.purchaseToken,
    successorPurchaseToken: args.successorPurchaseToken,
    predecessorProductId: args.predecessorProductId,
    analyticsReplacementAt: args.analyticsReplacementAt,
    createdAt: args.now,
    updatedAt: args.now,
  });
}

function preferredReplacementSnapshot(
  current: Doc<"subscriptions"> | null,
  linked: Doc<"subscriptions"> | null,
): Doc<"subscriptions"> | null {
  if (!current) return linked;
  // Store timestamps from predecessor and replacement tokens are not a total
  // order: the predecessor can expire after the replacement becomes active.
  // Current-token state therefore wins even when it came from verification;
  // user identity and start history are merged separately during reconciliation.
  return current;
}

export const getSourceProductIdByToken = internalQuery({
  args: {
    projectId: v.id("projects"),
    purchaseToken: v.string(),
  },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => getSourceProductIdByTokenHandler(ctx, args),
});

export async function getSourceProductIdByTokenHandler(
  ctx: Pick<QueryCtx, "db">,
  args: { projectId: Id<"projects">; purchaseToken: string },
): Promise<string | null> {
  const resolution = await findSupersedingSubscription(
    ctx,
    args.projectId,
    args.purchaseToken,
  );
  if (resolution.aliased) return resolution.productId ?? null;
  const subscription = await findSubscriptionByToken(
    ctx,
    args.projectId,
    args.purchaseToken,
  );
  return subscription?.productId ?? null;
}

export const getCurrentProductIdByToken = internalQuery({
  args: {
    projectId: v.id("projects"),
    purchaseToken: v.string(),
  },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => getCurrentProductIdByTokenHandler(ctx, args),
});

export async function getCurrentProductIdByTokenHandler(
  ctx: Pick<QueryCtx, "db">,
  args: { projectId: Id<"projects">; purchaseToken: string },
): Promise<string | null> {
  const resolution = await findSupersedingSubscription(
    ctx,
    args.projectId,
    args.purchaseToken,
  );
  if (resolution.aliased) return resolution.subscription?.productId ?? null;
  const subscription = await findSubscriptionByToken(
    ctx,
    args.projectId,
    args.purchaseToken,
  );
  return subscription?.productId ?? null;
}

// Billing period for the exact (platform, productId): one SKU can have a
// different period per store. Undefined when untracked or unset;
// monthlyMicrosForSub then assumes P1M.
async function fetchBillingPeriod(
  ctx: MutationCtx,
  projectId: Id<"projects">,
  platform: SubscriptionPlatform,
  productId: string,
): Promise<string | undefined> {
  const product = await ctx.db
    .query("products")
    .withIndex("by_project_and_platform_and_product", (q) =>
      q
        .eq("projectId", projectId)
        .eq("platform", platform)
        .eq("productId", productId),
    )
    .unique();
  return product?.billingPeriod ?? undefined;
}

function coerceEventInput(raw: RawEventInput): SubscriptionEventInput {
  const appleRenewalPreference =
    raw.platform === "IOS" &&
    raw.type === "SubscriptionProductChanged" &&
    raw.effectiveImmediately !== true;
  return {
    type: raw.type,
    // Apple's renewal preference is the product for the next billing period;
    // the current transaction remains active until then. Keep the target on
    // the source event, but do not replace the canonical subscription early.
    productId: appleRenewalPreference ? undefined : raw.productId,
    // Changing the next product during billing retry does not restore access.
    subscriptionState:
      appleRenewalPreference && (raw.expiresAt ?? 0) <= raw.occurredAt
        ? undefined
        : raw.subscriptionState,
    refundReversal: raw.refundReversal,
    expiresAt: raw.expiresAt,
    renewsAt: raw.renewsAt,
    willRenew: raw.willRenew,
    cancellationReason: raw.cancellationReason,
    currency: appleRenewalPreference ? undefined : raw.currency,
    priceAmountMicros: appleRenewalPreference
      ? undefined
      : raw.priceAmountMicros,
  };
}

function isActive(
  sub: Doc<"subscriptions">,
  now: number = Date.now(),
): boolean {
  return entitlementActive(sub, now);
}

function normalizeHarmonizedPurchaseState(
  state: string,
): HarmonizedPurchaseState {
  const normalized = state.trim().toUpperCase().replace(/-/g, "_");
  if (normalized in HarmonizedPurchaseState) {
    return HarmonizedPurchaseState[
      normalized as keyof typeof HarmonizedPurchaseState
    ];
  }
  return HarmonizedPurchaseState.UNKNOWN;
}

// Bind a subscription to a userId. Called by the SDK after a successful
// receipt validation when the host app knows which user owns the receipt.
export const bindSubscriptionToUser = internalMutation({
  args: {
    projectId: v.id("projects"),
    purchaseToken: v.string(),
    userId: v.string(),
  },
  returns: v.union(v.id("subscriptions"), v.null()),
  handler: async (ctx, args) => bindSubscriptionToUserHandler(ctx, args),
});

/**
 * The retained source a re-emitted entitlement event is attributed to. The
 * stored row is preferred; a pruned one is reconstructed from the snapshot the
 * subscription keeps. Price is stripped: a webhook already reported it, and
 * repeating it would put the same money on another event.
 */
async function retainedSourceEventFor(
  ctx: MutationCtx,
  projectId: Id<"projects">,
  sub: Doc<"subscriptions">,
) {
  if (!sub.lastEventId) return null;
  const retained = await ctx.db.get(sub.lastEventId);
  const source =
    retained?.projectId === projectId
      ? retained
      : sub.lastEventSource &&
          sub.lastEventOccurredAt !== undefined &&
          sub.lastEventSourceNotificationId
        ? {
            _id: sub.lastEventId,
            type: sub.lastEventSource.type,
            platform: sub.platform,
            store: sub.lastEventSource.store ?? sub.store,
            environment: sub.lastEventSource.environment,
            productId: sub.lastEventSource.productId,
            applicationId: sub.lastEventSource.applicationId,
            transactionId: sub.lastEventSource.transactionId,
            originalTransactionId: sub.lastEventSource.originalTransactionId,
            sourceNotificationId: sub.lastEventSourceNotificationId,
            occurredAt: sub.lastEventOccurredAt,
          }
        : null;
  if (!source) return null;
  return {
    ...source,
    currency: undefined,
    priceAmountMicros: undefined,
    amountProvenance: undefined,
  };
}

/**
 * Moves an existing binding. `bindSubscriptionToUserHandler` refuses this on
 * purpose — a caller holding a purchase token has not proved it owns the
 * purchase — so correcting a wrong binding needs an operator-authorized path.
 * Callers must gate this on a secret key.
 */
export async function rebindSubscriptionToUserHandler(
  ctx: MutationCtx,
  args: BindSubscriptionToUserArgs,
): Promise<{ subscriptionId: Id<"subscriptions">; notified: boolean } | null> {
  if (!isValidSubscriptionUserId(args.userId)) {
    throw new ConvexError("userId must be nonblank and at most 256 characters");
  }
  const project = await assertProjectWritable(ctx, args.projectId);
  if (await isUserErasureRequested(ctx, project, args.userId)) return null;
  // Resolve exactly as `bind` does. An operator correcting a wrong binding
  // usually has the token the customer reported, which on Play may be the one
  // a replacement superseded.
  const supersedingResolution = await findSupersedingSubscription(
    ctx,
    args.projectId,
    args.purchaseToken,
  );
  const sub = supersedingResolution.aliased
    ? supersedingResolution.subscription
    : await findSubscriptionByToken(ctx, args.projectId, args.purchaseToken);
  if (!sub) return null;
  if (
    sub.userId &&
    sub.userId !== args.userId &&
    (await isUserErasureRequested(ctx, project, sub.userId))
  )
    return null;
  if (
    (await bindAmazonPurchaseOwner(ctx, project, sub, args.userId, true)) !==
    "linked"
  )
    return null;
  if (sub.userId === args.userId) {
    return { subscriptionId: sub._id, notified: true };
  }
  const previousUserId = sub.userId;
  const now = Date.now();

  // A consumer that gates access on commerce events has no other way to learn
  // the purchase moved: without these it keeps the wrong user entitled and
  // never entitles the real one. Decide before writing, so the caller is never
  // told a rebind succeeded when the notification half of it could not.
  // The old owner loses what it was told, which a silent verify may have
  // already changed; the new owner gains what the row grants now.
  const entitled = isActive({ ...sub, userId: args.userId }, now);
  const revokeFromPrevious =
    previousUserId !== undefined && reportedEntitlement(sub) === true;
  const sourceEvent =
    entitled || revokeFromPrevious
      ? await retainedSourceEventFor(ctx, args.projectId, sub)
      : null;
  await ctx.db.patch(sub._id, {
    userId: args.userId,
    accountErased: undefined,
    resyncReportedActive: undefined,
    updatedAt: now,
  });
  if (!entitled && !revokeFromPrevious) {
    return { subscriptionId: sub._id, notified: true };
  }
  if (!sourceEvent) {
    // Every retained trace of the originating notification is gone, so no
    // event can be attributed. The binding moved; the operator must reconcile
    // the developer backend by hand.
    console.warn(
      "[subscriptions/rebind] moved a binding without emitting entitlement events",
      { projectId: args.projectId, subscriptionId: sub._id },
    );
    return { subscriptionId: sub._id, notified: false };
  }
  const snapshot = {
    state: sub.state,
    productId: sub.productId,
    ...(sub.expiresAt !== undefined ? { expiresAt: sub.expiresAt } : {}),
    ...(sub.renewsAt !== undefined ? { renewsAt: sub.renewsAt } : {}),
    ...(sub.willRenew !== undefined ? { willRenew: sub.willRenew } : {}),
    ...(sub.cancellationReason
      ? { cancellationReason: sub.cancellationReason }
      : {}),
  };
  for (const [userId, active, previouslyActive] of [
    ...(revokeFromPrevious && previousUserId
      ? ([[previousUserId, false, true]] as const)
      : ([] as const)),
    ...(entitled ? ([[args.userId, true, false]] as const) : ([] as const)),
  ]) {
    await emitCommerceEvent(ctx, {
      projectId: args.projectId,
      transition: null,
      active,
      previouslyActive,
      sourceEvent,
      subscriptionId: sub._id,
      subscription: { ...snapshot, userId },
    });
  }
  return { subscriptionId: sub._id, notified: true };
}

export async function bindSubscriptionToUserHandler(
  ctx: MutationCtx,
  args: BindSubscriptionToUserArgs,
): Promise<Id<"subscriptions"> | null> {
  return (
    (await bindSubscriptionToUserOutcome(ctx, args)).subscriptionId ?? null
  );
}

/** Why a bind did or did not link; see bindReasonValidator. */
export type BindOutcome = {
  reason: Infer<typeof bindReasonValidator>;
  subscriptionId?: Id<"subscriptions">;
  // The purchase the bind resolved to, for the issue log.
  store?: Doc<"purchases">["store"];
  productId?: string;
  remoteId?: string;
  limitReached?: boolean;
};

export async function bindSubscriptionToUserOutcome(
  ctx: MutationCtx,
  args: BindSubscriptionToUserArgs,
): Promise<BindOutcome> {
  if (!isValidSubscriptionUserId(args.userId)) {
    throw new ConvexError("userId must be nonblank and at most 256 characters");
  }
  const project = await assertProjectWritable(ctx, args.projectId);
  if (await isUserErasureRequested(ctx, project, args.userId))
    return { reason: "not_bindable" };
  const supersedingResolution = await findSupersedingSubscription(
    ctx,
    args.projectId,
    args.purchaseToken,
  );
  const sub = supersedingResolution.aliased
    ? supersedingResolution.subscription
    : await findSubscriptionByToken(ctx, args.projectId, args.purchaseToken);
  if (!sub) return { reason: "not_found" };
  const target: Pick<BindOutcome, "store" | "productId" | "remoteId"> = {
    store: storeOf(sub),
    productId: sub.productId,
    remoteId: subscriptionPurchaseRemoteId(sub),
  };
  if (sub.userId && sub.userId !== args.userId) {
    // Publishable callers get the same answer as for an unknown token: a
    // distinct one would tell any holder of the app-embedded key whether a
    // token exists and whether someone owns it.
    console.warn(
      "[subscriptions/bind] rejected a bind for an already-bound subscription",
      { projectId: args.projectId, subscriptionId: sub._id },
    );
    return { reason: "bound_to_other_user", ...target };
  }
  const amazonOwner = await bindAmazonPurchaseOwner(
    ctx,
    project,
    sub,
    args.userId,
  );
  if (amazonOwner !== "linked")
    return {
      reason: "not_bindable",
      ...(amazonOwner === "limit" ? { limitReached: true } : {}),
      ...target,
    };
  if (sub.userId === args.userId)
    return { reason: "already_bound", subscriptionId: sub._id, ...target };
  const now = Date.now();
  // Erasure only unlinked the previous owner; this is a new association, and
  // the pending-erasure gate above still refuses a user who is being erased.
  await ctx.db.patch(sub._id, {
    userId: args.userId,
    accountErased: undefined,
    updatedAt: now,
  });

  // If the store webhook won the race against verify/bind, its initial event
  // had no account identity. Emit one correlated entitlement grant after the
  // binding so a developer backend never has to recover a purchase token from
  // the public payload. The normal verify -> bind -> webhook path has no
  // lastEventId yet and emits its grant when that first webhook arrives.
  if (sub.lastEventId && isActive(sub, now)) {
    const retainedSource = await ctx.db.get(sub.lastEventId);
    const sourceEvent =
      retainedSource?.projectId === args.projectId
        ? retainedSource
        : sub.lastEventSource &&
            sub.lastEventOccurredAt !== undefined &&
            sub.lastEventSourceNotificationId
          ? {
              _id: sub.lastEventId,
              type: sub.lastEventSource.type,
              platform: sub.platform,
              store: sub.lastEventSource.store ?? sub.store,
              environment: sub.lastEventSource.environment,
              productId: sub.lastEventSource.productId,
              applicationId: sub.lastEventSource.applicationId,
              transactionId: sub.lastEventSource.transactionId,
              originalTransactionId: sub.lastEventSource.originalTransactionId,
              currency: sub.lastEventSource.currency,
              priceAmountMicros: sub.lastEventSource.priceAmountMicros,
              sourceNotificationId: sub.lastEventSourceNotificationId,
              occurredAt: sub.lastEventOccurredAt,
            }
          : null;
    if (sourceEvent) {
      // This only fires after a webhook already emitted the notification's
      // amount, so repeating it would put the same money on a second event.
      const entitlementSource = {
        ...sourceEvent,
        currency: undefined,
        priceAmountMicros: undefined,
        amountProvenance: undefined,
      };
      await emitCommerceEvent(ctx, {
        projectId: args.projectId,
        transition: null,
        active: true,
        previouslyActive: false,
        sourceEvent: entitlementSource,
        subscriptionId: sub._id,
        subscription: {
          state: sub.state,
          productId: sub.productId,
          ...(sub.expiresAt !== undefined ? { expiresAt: sub.expiresAt } : {}),
          ...(sub.renewsAt !== undefined ? { renewsAt: sub.renewsAt } : {}),
          ...(sub.willRenew !== undefined ? { willRenew: sub.willRenew } : {}),
          ...(sub.cancellationReason
            ? { cancellationReason: sub.cancellationReason }
            : {}),
          userId: args.userId,
        },
      });
    }
  }
  return { reason: "bound", subscriptionId: sub._id, ...target };
}

export async function drainSubscriptionUserErasurePage(
  ctx: MutationCtx,
  jobId: Id<"subscriptionUserErasureJobs">,
): Promise<{
  done: boolean;
  subscriptionsErased: number;
  commerceEventsErased: number;
}> {
  const job = await ctx.db.get(jobId);
  if (!job || job.status === "completed" || !job.userId) {
    return {
      done: true,
      subscriptionsErased: job?.subscriptionsErased ?? 0,
      commerceEventsErased: job?.commerceEventsErased ?? 0,
    };
  }

  const erasedUserId = job.userId;
  const now = Date.now();
  await ctx.db.patch(jobId, { status: "running", updatedAt: now });
  const [
    subscriptions,
    commerceEvents,
    purchases,
    issues,
    externalCheckouts,
    externalTokens,
    grants,
  ] = await Promise.all([
    ctx.db
      .query("subscriptions")
      .withIndex("by_project_and_user", (q) =>
        q.eq("projectId", job.projectId).eq("userId", job.userId),
      )
      .take(USER_ERASURE_BATCH_SIZE),
    ctx.db
      .query("commerceEvents")
      .withIndex("by_project_and_user", (q) =>
        q.eq("projectId", job.projectId).eq("userId", job.userId),
      )
      .take(USER_ERASURE_BATCH_SIZE),
    ctx.db
      .query("purchases")
      .withIndex("by_project_and_app_user", (q) =>
        q.eq("projectId", job.projectId).eq("appUserId", job.userId),
      )
      .take(USER_ERASURE_BATCH_SIZE),
    ctx.db
      .query("purchaseIssues")
      .withIndex("by_project_and_appUserId_and_lastSeenAt", (q) =>
        q.eq("projectId", job.projectId).eq("appUserId", job.userId),
      )
      .take(USER_ERASURE_BATCH_SIZE),
    ctx.db
      .query("externalCheckouts")
      .withIndex("by_project_user", (q) =>
        q.eq("projectId", job.projectId).eq("userId", job.userId),
      )
      .take(USER_ERASURE_BATCH_SIZE),
    ctx.db
      .query("externalPurchaseTokens")
      .withIndex("by_project_user", (q) =>
        q.eq("projectId", job.projectId).eq("userId", job.userId),
      )
      .take(USER_ERASURE_BATCH_SIZE),
    ctx.db
      .query("promotionalGrants")
      .withIndex("by_project_and_user", (q) =>
        q.eq("projectId", job.projectId).eq("userId", erasedUserId),
      )
      .take(USER_ERASURE_BATCH_SIZE),
  ]);
  for (const grant of grants) await ctx.db.delete(grant._id);
  for (const checkout of externalCheckouts) {
    await ctx.db.patch(checkout._id, { userId: undefined, active: false });
  }
  for (const token of externalTokens) {
    await ctx.db.patch(token._id, { userId: undefined, accountErased: true });
  }

  for (const subscription of subscriptions) {
    await ctx.db.patch(subscription._id, {
      userId: undefined,
      accountErased: true,
      resyncReportedActive: undefined,
    });
  }
  for (const purchase of purchases) {
    await ctx.db.patch(purchase._id, {
      appUserId: undefined,
      accountErased: true,
    });
  }
  for (const issue of issues) {
    await ctx.db.patch(issue._id, { appUserId: undefined });
  }
  let commerceEventsErasedThisPage = 0;
  let waitingForClaimedDelivery = false;
  for (const event of commerceEvents) {
    const deliveries = await ctx.db
      .query("outboundDeliveries")
      .withIndex("by_event", (q) => q.eq("eventId", event._id))
      .collect();
    if (deliveries.some((delivery) => delivery.status === "delivering")) {
      waitingForClaimedDelivery = true;
      continue;
    }
    if (event.eventType.startsWith("entitlement.")) {
      for (const delivery of deliveries) await ctx.db.delete(delivery._id);
      await ctx.db.delete(event._id);
    } else {
      await ctx.db.patch(event._id, { userId: undefined });
    }
    commerceEventsErasedThisPage += 1;
  }

  const subscriptionsErased = job.subscriptionsErased + subscriptions.length;
  const commerceEventsErased =
    job.commerceEventsErased + commerceEventsErasedThisPage;
  const done =
    !waitingForClaimedDelivery &&
    subscriptions.length < USER_ERASURE_BATCH_SIZE &&
    purchases.length < USER_ERASURE_BATCH_SIZE &&
    issues.length < USER_ERASURE_BATCH_SIZE &&
    externalCheckouts.length < USER_ERASURE_BATCH_SIZE &&
    externalTokens.length < USER_ERASURE_BATCH_SIZE &&
    grants.length < USER_ERASURE_BATCH_SIZE &&
    commerceEvents.length < USER_ERASURE_BATCH_SIZE;

  if (done) {
    await ctx.db.patch(jobId, {
      userId: undefined,
      status: "completed",
      subscriptionsErased,
      commerceEventsErased,
      updatedAt: now,
      completedAt: now,
    });
  } else {
    await ctx.db.patch(jobId, {
      subscriptionsErased,
      commerceEventsErased,
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(
      waitingForClaimedDelivery ? 1_000 : 0,
      internal.subscriptions.internal.drainSubscriptionUserErasureJob,
      { jobId },
    );
  }

  return { done, subscriptionsErased, commerceEventsErased };
}

export const drainSubscriptionUserErasureJob = internalMutation({
  args: { jobId: v.id("subscriptionUserErasureJobs") },
  handler: async (ctx, args) =>
    drainSubscriptionUserErasurePage(ctx, args.jobId),
});

export const resumeSubscriptionUserErasureJobs = internalMutation({
  args: {},
  returns: v.object({ scheduled: v.number() }),
  handler: async (ctx) => {
    const staleBefore = Date.now() - USER_ERASURE_STALE_MS;
    const [queued, stale] = await Promise.all([
      ctx.db
        .query("subscriptionUserErasureJobs")
        .withIndex("by_status_and_updated", (q) => q.eq("status", "queued"))
        .take(10),
      ctx.db
        .query("subscriptionUserErasureJobs")
        .withIndex("by_status_and_updated", (q) =>
          q.eq("status", "running").lt("updatedAt", staleBefore),
        )
        .take(10),
    ]);
    const jobs = [...queued, ...stale].slice(0, 10);
    for (const job of jobs) {
      await ctx.scheduler.runAfter(
        0,
        internal.subscriptions.internal.drainSubscriptionUserErasureJob,
        { jobId: job._id },
      );
    }
    return { scheduled: jobs.length };
  },
});

export async function pruneCompletedSubscriptionUserErasureJobsHandler(
  ctx: MutationCtx,
): Promise<{ pruned: number }> {
  const completedBefore = Date.now() - USER_ERASURE_JOB_RETENTION_MS;
  const completed = await ctx.db
    .query("subscriptionUserErasureJobs")
    .withIndex("by_status_and_updated", (q) =>
      q.eq("status", "completed").lt("updatedAt", completedBefore),
    )
    .take(USER_ERASURE_PRUNER_BATCH_SIZE);

  for (const job of completed) {
    await ctx.db.delete(job._id);
  }
  if (completed.length === USER_ERASURE_PRUNER_BATCH_SIZE) {
    await ctx.scheduler.runAfter(
      0,
      internal.subscriptions.internal.pruneCompletedSubscriptionUserErasureJobs,
      {},
    );
  }
  return { pruned: completed.length };
}

export const pruneCompletedSubscriptionUserErasureJobs = internalMutation({
  args: {},
  returns: v.object({ pruned: v.number() }),
  handler: async (ctx) => pruneCompletedSubscriptionUserErasureJobsHandler(ctx),
});
