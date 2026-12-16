import * as v from "valibot";

export const apiErrorResponseSchema = v.object({
  errors: v.array(
    v.object({
      code: v.string(),
      message: v.string(),
      path: v.optional(v.string()),
      // Present on 429 and on a 503 store outage; mirrors `Retry-After`.
      retryAfterSec: v.optional(v.number()),
    }),
  ),
});

const unifiedPurchaseStates = [
  {
    name: "ENTITLED",
    description: "Purchase is complete and active.",
  },
  {
    name: "PENDING_ACKNOWLEDGMENT",
    description: "Receipt is valid but still needs server acknowledgment.",
  },
  {
    name: "PENDING",
    description: "Purchase is in progress or awaiting confirmation.",
  },
  {
    name: "CANCELED",
    description: "Purchase was cancelled or refunded.",
  },
  {
    name: "EXPIRED",
    description: "Subscription or entitlement has expired.",
  },
  {
    name: "READY_TO_CONSUME",
    description:
      "Consumable purchase is ready to be fulfilled. Reported for App Store and Amazon consumables, and for Google Play purchases the project catalog identifies as consumable. Reflects the state at verification time, not later consumption.",
  },
  {
    name: "CONSUMED",
    description:
      "Consumable item has been fulfilled/consumed. Note: This state is only applicable to Google Play.",
  },
  {
    name: "UNKNOWN",
    description: "Purchase state could not be determined.",
  },
  {
    name: "INAUTHENTIC",
    description: "Purchase not found in the upstream store.",
  },
] as const;

export const unifiedPurchaseStateSchema = v.union(
  unifiedPurchaseStates.map(({ name, description }) =>
    v.pipe(v.literal(name), v.description(description)),
  ),
);

// Degraded state for a value outside the published enum. `isValid` is never
// rewritten — metadata drift must not revoke a real entitlement.
export const FALLBACK_PURCHASE_STATE = "UNKNOWN";

const verifyStoreSchema = v.union([
  v.literal("apple"),
  v.literal("google"),
  v.literal("horizon"),
  v.literal("amazon"),
  v.literal("stripe"),
  v.literal("paddle"),
  v.literal("microsoft"),
]);

export const microsoftServiceTicketsResponseSchema = v.object({
  collectionsTicket: v.pipe(
    v.string(),
    v.description(
      "Pass to StoreContext.GetCustomerCollectionsIdAsync to make the collections Store ID key.",
    ),
  ),
  purchaseTicket: v.pipe(
    v.string(),
    v.description(
      "Pass to StoreContext.GetCustomerPurchaseIdAsync to make the purchase Store ID key a subscription needs.",
    ),
  ),
  expiresAt: v.optional(
    v.pipe(
      v.number(),
      v.description("When the tickets expire, in Unix milliseconds."),
    ),
  ),
});

export const clientPayloadSchema = v.object({
  format: v.union([v.literal("toml"), v.literal("json"), v.literal("text")]),
  body: v.string(),
  version: v.number(),
  updatedAt: v.number(),
});

export const productIdSchema = v.pipe(
  v.string(),
  v.description(
    "Product id verified by the upstream store. For Meta Horizon this is the SKU IAPKit checked.",
  ),
);

export const environmentSchema = v.pipe(
  v.string(),
  v.description(
    "Store environment selected by IAPKit; for Meta Horizon it is the app's own `sandbox` label, not a store verdict. Forward this value opaquely; stores may add new values.",
  ),
);

// The fields below are returned only with `includeTransactionDetails: true`.
export const transactionIdSchema = v.pipe(
  v.string(),
  v.description(
    "Store transaction identity for this verification: the Apple transactionId, the Google Play order id, the Microsoft Store collection item's transaction id (or the recurrence id for a subscription), the Stripe Checkout Session or PaymentIntent id, or the Paddle transaction id. Same value commerce events carry as transactionId.",
  ),
);

export const originalTransactionIdSchema = v.pipe(
  v.string(),
  v.description(
    "Apple originalTransactionId: the first transaction of this purchase or subscription chain. Stripe and Paddle: the subscription id, for a subscription only. Microsoft Store: the collection item id of a durable, or the recurrence id of a subscription; a consumable has none. Same value commerce events carry.",
  ),
);

export const expiresAtSchema = v.pipe(
  v.number(),
  v.description(
    "Epoch milliseconds when the verified subscription transaction's paid period ends: Apple expiresDate, the Google line item's expiryTime, the end of the Stripe or Paddle subscription's current period, or the Microsoft Store recurrence's expirationTime (or an add-on's own end date, when it is a real one). Same unit as subscription.expiresAt on commerce events; during an Apple grace period an event can report the later grace deadline.",
  ),
);

export const appAccountTokenSchema = v.pipe(
  v.string(),
  v.description(
    "The account id the app tied to this purchase, as the store holds it. Apple: the appAccountToken from the verified transaction. Stripe: the Checkout Session's metadata.accountId, else its client_reference_id. Paddle: custom_data.accountId on the transaction, else its subscription; the buyer can edit custom_data in Paddle.js, so a match proves nothing and only a mismatch rules the purchase out; keep your own record of which account started the transaction. Microsoft Store: the publisherUserId the app passed when it made the collections Store ID key, read from the key the Store just accepted. Absent when the purchase carries none. Compare it with the account your server expects before granting, and grant once per transactionId: a Stripe session id or a Store ID key in the wrong hands verifies just the same.",
  ),
);

export const obfuscatedAccountIdSchema = v.pipe(
  v.string(),
  v.description(
    "Google Play only: the obfuscatedAccountId the app set when it started this purchase, as Google Play returns it. Absent when the purchase carries none. Compare it with the account your server expects before granting.",
  ),
);

export const commerceEnvironmentSchema = v.pipe(
  v.string(),
  v.description(
    "`environment` in the commerce event vocabulary: `production` or `sandbox`. The `environment` field keeps its `Production` / `Sandbox` spelling.",
  ),
);

export const correlationIdSchema = v.pipe(
  v.string(),
  v.description(
    "This request's X-Correlation-Id. Quote it to support with the purchase issue it matches.",
  ),
);

export const finalVerdictSchema = v.pipe(
  v.boolean(),
  v.description(
    "Present only when isValid is false. True when the rejection is settled and a retry of the same evidence returns the same answer: EXPIRED, CANCELED, INAUTHENTIC (including an expectedProductId mismatch), CONSUMED, or a Google token reported revoked. False when it may still change, such as a transient UNKNOWN or PENDING; a Google subscription on hold, paused or in grace, which returns on the same token when the user fixes payment or resumes; a Stripe or Paddle subscription that has not ended, a Paddle chargeback, which Paddle can reverse, and a Microsoft Store add-on, which the user can buy again; and every Horizon rejection: Meta checks current ownership, so the user can buy right after. Apple can still reverse a refund: the same transaction then verifies as valid, and a subscription also gets a commerce event.",
  ),
);

const baseReceiptResponseSchema = v.object({
  store: verifyStoreSchema,
  isValid: v.boolean(),
  state: unifiedPurchaseStateSchema,
  productId: v.optional(productIdSchema),
  environment: v.optional(environmentSchema),
  clientPayload: v.optional(
    v.pipe(
      clientPayloadSchema,
      v.description(
        "Project-managed client metadata. Returned only when explicitly requested and available for a verified Apple or Google product.",
      ),
    ),
  ),
  transactionId: v.optional(transactionIdSchema),
  originalTransactionId: v.optional(originalTransactionIdSchema),
  expiresAt: v.optional(expiresAtSchema),
  appAccountToken: v.optional(appAccountTokenSchema),
  obfuscatedAccountId: v.optional(obfuscatedAccountIdSchema),
  commerceEnvironment: v.optional(commerceEnvironmentSchema),
  correlationId: v.optional(correlationIdSchema),
  finalVerdict: v.optional(finalVerdictSchema),
});

export const verifyPurchaseSuccessResponseSchema = v.pipe(
  baseReceiptResponseSchema,
  v.title("Unified purchase verification result"),
);
