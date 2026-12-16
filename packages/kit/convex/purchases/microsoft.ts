"use node";

import { v, type Infer } from "convex/values";
import * as valibot from "valibot";

import { internal } from "../_generated/api";
import { action, type ActionCtx } from "../_generated/server";
import { assertCliScope } from "../cli/scope";
import { verifyRecordingIssues } from "../purchaseIssues/shared";
import {
  directStoreCredentials,
  parseProvider,
  providerFailure,
  ProviderHttpError,
  requestProviderJson,
  type DirectStoreCredentials,
} from "./directStores";
import {
  verifyDirectStorePurchase,
  type DirectStoreVerdict,
} from "./directStoreVerdict";
import {
  DirectStorePurchaseNotFoundError,
  DirectStoreVerificationError,
  MicrosoftStoreKeyRejectedError,
  ReceiptVerificationError,
} from "./errors";
import { HarmonizedPurchaseState } from "./purchaseState";
import {
  assertVerificationAdmission,
  getProjectByApiKey,
  receiptResponseValidator,
  type ReceiptResponse,
  type RecheckOptions,
} from "./shared";
import {
  assertVerificationSource,
  verificationSourceValidator,
} from "./verificationSource";

// The Microsoft Store's service-to-service APIs. The app makes Store ID keys on
// the device with service tickets IAPKit issues, and IAPKit reads the user's
// add-ons with them.
// https://learn.microsoft.com/windows/uwp/monetize/view-and-grant-products-from-a-service
const LOGIN_BASE = "https://login.microsoftonline.com";
const COLLECTIONS_BASE = "https://collections.mp.microsoft.com";
const PURCHASE_BASE = "https://purchase.mp.microsoft.com";
const AUDIENCE = {
  api: "https://onestore.microsoft.com",
  collectionsTicket:
    "https://onestore.microsoft.com/b2b/keys/create/collections",
  purchaseTicket: "https://onestore.microsoft.com/b2b/keys/create/purchase",
} as const;
const MAX_PAGES = 10;
// A cached Entra token is reused until this long before it expires.
const TOKEN_REUSE_MARGIN_MS = 5 * 60_000;

type Credentials = DirectStoreCredentials<"microsoft">;

const str = valibot.string();
const tokenSchema = valibot.object({
  access_token: str,
  expires_on: valibot.optional(valibot.union([str, valibot.number()])),
});
export const collectionItemSchema = valibot.object({
  itemId: str,
  productId: valibot.nullish(str),
  productType: valibot.nullish(str),
  inAppOfferToken: valibot.nullish(str),
  status: str,
  modifiedDate: valibot.nullish(str),
  endDate: valibot.nullish(str),
  orderId: valibot.nullish(str),
  transactionId: valibot.nullish(str),
});
export const recurrenceSchema = valibot.object({
  id: str,
  productId: str,
  recurrenceState: str,
  expirationTime: valibot.nullish(str),
  expirationTimeWithGrace: valibot.nullish(str),
  lastModified: valibot.nullish(str),
});
export type CollectionItem = valibot.InferOutput<typeof collectionItemSchema>;
export type Recurrence = valibot.InferOutput<typeof recurrenceSchema>;

// Per warm action instance; a token is only reused, never persisted.
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

/** Drops cached Entra tokens; for tests. */
export function clearMicrosoftTokenCache(): void {
  tokenCache.clear();
}

async function accessToken(
  credentials: Credentials,
  audience: string,
): Promise<{ token: string; expiresAt?: number }> {
  const key = JSON.stringify([
    credentials.loginBase ?? LOGIN_BASE,
    credentials.tenantId,
    credentials.clientId,
    audience,
  ]);
  const cached = tokenCache.get(key);
  if (cached && cached.expiresAt - TOKEN_REUSE_MARGIN_MS > Date.now())
    return cached;
  const body = await requestProviderJson(
    `${credentials.loginBase ?? LOGIN_BASE}/${encodeURIComponent(credentials.tenantId)}/oauth2/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
        resource: audience,
      }).toString(),
    },
  );
  const token = parseProvider("microsoft", tokenSchema, body);
  const expiresOn = Number(token.expires_on);
  if (!Number.isFinite(expiresOn)) return { token: token.access_token };
  const fresh = { token: token.access_token, expiresAt: expiresOn * 1000 };
  tokenCache.set(key, fresh);
  return fresh;
}

const time = (value: string | null | undefined) =>
  value ? Date.parse(value) : Number.NaN;
const latest = <T>(items: T[], at: (item: T) => number): T | undefined =>
  items.reduce<T | undefined>(
    (best, item) =>
      best === undefined || (at(item) || 0) > (at(best) || 0) ? item : best,
    undefined,
  );

/**
 * The add-on's entry in the user's collection as an IAPKit verdict; undefined
 * when absent. Matched on the Store ID, unique across the Store, and reports
 * the add-on's product id as the Store has it.
 */
export function collectionVerdict(
  items: CollectionItem[],
  storeProductId: string,
  now = Date.now(),
): DirectStoreVerdict | undefined {
  const matching = items.filter((item) => item.productId === storeProductId);
  const active = matching.filter((item) => item.status === "Active");
  const item =
    latest(active, (entry) => time(entry.modifiedDate)) ??
    latest(matching, (entry) => time(entry.modifiedDate));
  if (!item) return undefined;
  const consumable = item.productType === "UnmanagedConsumable";
  const endsAt = time(item.endDate);
  const state =
    item.status === "Active"
      ? Number.isFinite(endsAt) && endsAt <= now
        ? HarmonizedPurchaseState.EXPIRED
        : consumable
          ? HarmonizedPurchaseState.READY_TO_CONSUME
          : HarmonizedPurchaseState.ENTITLED
      : item.status === "Expired"
        ? HarmonizedPurchaseState.EXPIRED
        : item.status === "Revoked"
          ? HarmonizedPurchaseState.CANCELED
          : HarmonizedPurchaseState.INAUTHENTIC;
  return {
    state,
    ...(item.inAppOfferToken ? { productId: item.inAppOfferToken } : {}),
    // The Store has no sandbox: every license is a real one.
    environment: "Production",
    transactionId: item.transactionId ?? item.orderId ?? item.itemId,
    // A durable keeps one license; each consumable purchase is its own row.
    ...(consumable ? {} : { originalTransactionId: item.itemId }),
    // Durables report a far-future end date; only a real expiry is kept.
    ...(Number.isFinite(endsAt) && endsAt < Date.UTC(9000, 0)
      ? { expiresAt: endsAt }
      : {}),
  };
}

/**
 * The add-on's subscription as an IAPKit verdict, without a product id: a
 * recurrence names only the Store ID. Undefined when the user has none.
 */
export function recurrenceVerdict(
  recurrences: Recurrence[],
  storeProductId: string,
  now = Date.now(),
): DirectStoreVerdict | undefined {
  const matching = recurrences.filter(
    (entry) => entry.productId === storeProductId,
  );
  const live = matching.filter((entry) =>
    ["Active", "InDunning", "None"].includes(entry.recurrenceState),
  );
  const entry =
    latest(live, (item) => time(item.lastModified)) ??
    latest(matching, (item) => time(item.lastModified));
  if (!entry) return undefined;
  const expiresAt = time(entry.expirationTime);
  const graceEndsAt = time(entry.expirationTimeWithGrace);
  const inTime = (at: number) => !Number.isFinite(at) || at > now;
  const state =
    entry.recurrenceState === "Active" || entry.recurrenceState === "None"
      ? inTime(Number.isFinite(graceEndsAt) ? graceEndsAt : expiresAt)
        ? HarmonizedPurchaseState.ENTITLED
        : HarmonizedPurchaseState.EXPIRED
      : entry.recurrenceState === "InDunning"
        ? inTime(graceEndsAt)
          ? HarmonizedPurchaseState.ENTITLED
          : HarmonizedPurchaseState.PENDING
        : entry.recurrenceState === "Canceled"
          ? HarmonizedPurchaseState.CANCELED
          : HarmonizedPurchaseState.EXPIRED;
  // Once the period is over, only the grace window still entitles; access ends with it.
  const endsAt =
    state === HarmonizedPurchaseState.ENTITLED && !inTime(expiresAt)
      ? graceEndsAt
      : expiresAt;
  return {
    state,
    environment: "Production",
    transactionId: entry.id,
    originalTransactionId: entry.id,
    ...(Number.isFinite(endsAt) ? { expiresAt: endsAt } : {}),
  };
}

/**
 * The subscription's recurrence when there is one, else the collection entry.
 * The product id only ever comes from the collection, which binds it to the
 * Store ID.
 */
export function microsoftVerdict(
  items: CollectionItem[],
  recurrences: Recurrence[] | undefined,
  storeProductId: string,
  now = Date.now(),
): DirectStoreVerdict | undefined {
  const collection = collectionVerdict(items, storeProductId, now);
  const recurrence =
    recurrences && recurrenceVerdict(recurrences, storeProductId, now);
  if (!recurrence) return collection;
  return {
    ...recurrence,
    ...(collection?.productId ? { productId: collection.productId } : {}),
  };
}

async function storeQuery(
  url: string,
  token: string,
  body: Record<string, unknown>,
): Promise<unknown> {
  try {
    return await requestProviderJson(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    // The Store answers 401 for an expired, revoked or foreign Store ID key.
    if (error instanceof ProviderHttpError && error.code === 401)
      throw new MicrosoftStoreKeyRejectedError(error.message);
    throw error;
  }
}

// Filtering by add-on (productSkuIds) needs its SKU id, which IAPKit is not
// sent, so the collection is paged and matched on the Store ID here.
async function collectionItems(
  credentials: Credentials,
  token: string,
  collectionsKey: string,
  storeProductId: string,
): Promise<CollectionItem[]> {
  const items: CollectionItem[] = [];
  let continuationToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await storeQuery(
      `${credentials.collectionsBase ?? COLLECTIONS_BASE}/v6.0/collections/query`,
      token,
      {
        beneficiaries: [
          {
            identityType: "b2b",
            identityValue: collectionsKey,
            localTicketReference: "",
          },
        ],
        productTypes: ["Durable", "UnmanagedConsumable"],
        validityType: "All",
        maxPageSize: 100,
        ...(continuationToken ? { continuationToken } : {}),
      },
    );
    const parsed = parseProvider(
      "microsoft",
      valibot.object({
        items: valibot.optional(valibot.array(collectionItemSchema)),
        continuationToken: valibot.nullish(str),
      }),
      body,
    );
    items.push(...(parsed.items ?? []));
    if (!parsed.continuationToken) return items;
    continuationToken = parsed.continuationToken;
  }
  // A cut-off collection must not report the add-on as never bought.
  if (!items.some((item) => item.productId === storeProductId))
    throw new DirectStoreVerificationError(
      "microsoft",
      "the user's collection is larger than IAPKit reads",
    );
  return items;
}

async function recurrences(
  credentials: Credentials,
  token: string,
  purchaseKey: string,
  storeProductId: string,
): Promise<Recurrence[]> {
  const items: Recurrence[] = [];
  let continuationToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await storeQuery(
      `${credentials.purchaseBase ?? PURCHASE_BASE}/v8.0/b2b/recurrences/query`,
      token,
      {
        b2bKey: purchaseKey,
        ...(continuationToken ? { continuationToken } : {}),
      },
    );
    const parsed = parseProvider(
      "microsoft",
      valibot.object({
        items: valibot.optional(valibot.array(recurrenceSchema)),
        continuationToken: valibot.nullish(str),
      }),
      body,
    );
    items.push(...(parsed.items ?? []));
    if (!parsed.continuationToken) return items;
    continuationToken = parsed.continuationToken;
  }
  // A cut-off list must not report the subscription as never bought.
  if (!items.some((item) => item.productId === storeProductId))
    throw new DirectStoreVerificationError(
      "microsoft",
      "the user has more subscriptions than IAPKit reads",
    );
  return items;
}

const USER_ID_CLAIM =
  "http://schemas.microsoft.com/marketplace/2015/08/claims/key/userId";
const storeKeyClaims = valibot.object({
  [USER_ID_CLAIM]: valibot.optional(str),
});

/**
 * The publisherUserId the app passed when it made a Store ID key, read from
 * the key's claims; undefined when absent or unreadable. Not verified here:
 * only trust it from a key the Store has just accepted.
 */
export function storeKeyUserId(key: string): string | undefined {
  const payload = key.split(".")[1];
  if (!payload) return undefined;
  try {
    const result = valibot.safeParse(
      storeKeyClaims,
      JSON.parse(Buffer.from(payload, "base64url").toString("utf8")),
    );
    return (result.success && result.output[USER_ID_CLAIM]) || undefined;
  } catch {
    return undefined;
  }
}

const microsoftVerificationArgs = v.object({
  apiKey: v.string(),
  productId: v.string(),
  storeProductId: v.string(),
  collectionsKey: v.string(),
  purchaseKey: v.optional(v.string()),
  requestIp: v.optional(v.string()),
  correlationId: v.optional(v.string()),
});

export const verifyMicrosoftReceiptInternalV1 = action({
  args: {
    ...microsoftVerificationArgs.fields,
    sourceAuth: verificationSourceValidator,
  },
  returns: receiptResponseValidator,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { sourceAuth, ...request } = args;
    assertVerificationSource("microsoft", request, sourceAuth);
    return verifyRecordingIssues(
      ctx,
      {
        apiKey: request.apiKey,
        evidence: {
          store: "microsoft",
          productId: request.productId,
          storeProductId: request.storeProductId,
        },
        expectedProductId: request.productId,
        correlationId: request.correlationId,
      },
      () => verifyMicrosoftReceipt(ctx, request),
    );
  },
});

export async function verifyMicrosoftReceipt(
  ctx: ActionCtx,
  args: Infer<typeof microsoftVerificationArgs>,
  options: RecheckOptions = {},
): Promise<ReceiptResponse> {
  const verificationStart = Date.now();
  const project = await getProjectByApiKey(ctx, args.apiKey);
  const credentials = directStoreCredentials(project._id, "microsoft");
  if (!options.recheck) await assertVerificationAdmission(ctx, project._id);

  const read = async (): Promise<DirectStoreVerdict> => {
    const { token } = await accessToken(credentials, AUDIENCE.api);
    const items = await collectionItems(
      credentials,
      token,
      args.collectionsKey,
      args.storeProductId,
    );
    let subscriptions: Recurrence[] | undefined;
    let recurrenceError: Error | undefined;
    if (args.purchaseKey) {
      try {
        subscriptions = await recurrences(
          credentials,
          token,
          args.purchaseKey,
          args.storeProductId,
        );
      } catch (error) {
        // A durable or consumable has no recurrence; the collection answers.
        recurrenceError =
          error instanceof Error ? error : new Error(String(error));
      }
    }
    const verdict = microsoftVerdict(items, subscriptions, args.storeProductId);
    if (!verdict)
      throw (
        recurrenceError ?? new DirectStorePurchaseNotFoundError("microsoft")
      );
    // The Store just accepted the collections key; a purchase key naming another user voids the account.
    const account = storeKeyUserId(args.collectionsKey);
    const isSubscription = subscriptions?.some(
      (entry) => entry.productId === args.storeProductId,
    );
    return {
      ...verdict,
      // The user can buy or renew the same add-on again under the same keys.
      recoverable: true,
      // A subscription is listed only in recurrences, which name just the Store ID it is matched on.
      matchedById: isSubscription && verdict.productId === undefined,
      ...(account &&
      (!args.purchaseKey || storeKeyUserId(args.purchaseKey) === account)
        ? { appAccountToken: account }
        : {}),
    };
  };

  return verifyDirectStorePurchase(ctx, {
    projectId: project._id,
    applicationId: credentials.clientId,
    requestData: {
      store: "microsoft",
      productId: args.productId,
      storeProductId: args.storeProductId,
    },
    read,
    expectedProductId: args.productId,
    requestIp: args.requestIp,
    correlationId: args.correlationId,
    verificationStart,
    options,
  });
}

const serviceTicketsResponse = v.object({
  collectionsTicket: v.string(),
  purchaseTicket: v.string(),
  expiresAt: v.optional(v.number()),
});

/**
 * Service tickets the app passes to StoreContext.GetCustomerCollectionsIdAsync
 * and GetCustomerPurchaseIdAsync. Each only lets the device create Store ID
 * keys for this publisher; it reads nothing.
 */
export const issueMicrosoftServiceTicketsInternalV1 = action({
  args: { apiKey: v.string(), sourceAuth: verificationSourceValidator },
  returns: serviceTicketsResponse,
  handler: async (ctx, args): Promise<Infer<typeof serviceTicketsResponse>> => {
    await assertCliScope(ctx, "write");
    const { sourceAuth, ...request } = args;
    assertVerificationSource("microsoft", request, sourceAuth);
    const project = await getProjectByApiKey(ctx, request.apiKey);
    const credentials = directStoreCredentials(project._id, "microsoft");
    // Its own bucket: ticket requests must not spend the project's verification admission.
    await ctx.runMutation(internal.purchases.verificationAdmission.consume, {
      projectId: project._id,
      bucket: "microsoftServiceTickets",
    });
    try {
      const [collections, purchase] = await Promise.all([
        accessToken(credentials, AUDIENCE.collectionsTicket),
        accessToken(credentials, AUDIENCE.purchaseTicket),
      ]);
      const expiresAt = Math.min(
        collections.expiresAt ?? Infinity,
        purchase.expiresAt ?? Infinity,
      );
      return {
        collectionsTicket: collections.token,
        purchaseTicket: purchase.token,
        ...(Number.isFinite(expiresAt) ? { expiresAt } : {}),
      };
    } catch (error) {
      if (error instanceof ReceiptVerificationError) throw error;
      throw providerFailure("microsoft", error);
    }
  },
});
