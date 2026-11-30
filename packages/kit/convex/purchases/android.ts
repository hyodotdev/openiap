"use node";
import { assertCliScope } from "../cli/scope";

import { action, ActionCtx } from "../_generated/server";
import { google } from "googleapis";
import { androidpublisher_v3 } from "googleapis";
import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import { Id } from "../_generated/dataModel";
import { moneyToMicros } from "../products/play";
import {
  assertVerificationAdmission,
  getProjectByApiKey,
  mapToGooglePlayReceiptResponse,
  applyExpectedProductId,
  GooglePlayReceiptData,
  receiptResponseValidator,
  isValidState,
  googlePlayEnvironment,
  type ReceiptResponse,
  type TransactionDetails,
} from "./shared";
import { verifyRecordingIssues } from "../purchaseIssues/shared";
import {
  assertVerificationSource,
  verificationSourceValidator,
} from "./verificationSource";
import {
  PlayStoreServiceAccountNotFoundError,
  PlayStoreFileContentNotReadableError,
  InvalidServiceAccountKeyFormatError,
  InvalidServiceAccountTypeError,
  ServiceAccountPrivateKeyMissingError,
  ServiceAccountClientEmailMissingError,
  ServiceAccountProjectIdMissingError,
  createPlayStoreError,
  PlayStoreVerificationError,
  ProjectAndroidPackageNameNotConfiguredError,
  PlayStorePurchaseNotFoundError,
  PlayStorePurchaseVerificationFailedError,
  isPlayStoreTokenNoLongerValidError,
  isPlayStorePackageNameMismatchError,
} from "./errors";
import { ReceiptVerificationError } from "./errors";
import { HarmonizedPurchaseState } from "./purchaseState";
import { retryOnTransient } from "./retry";

function describeError(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

const googlePlayVerificationArgs = v.object({
  apiKey: v.string(),
  purchaseToken: v.string(),
  expectedProductId: v.optional(v.string()),
  requestIp: v.optional(v.string()),
  correlationId: v.optional(v.string()),
});

export const verifyGooglePlayReceiptInternalV1 = action({
  args: {
    ...googlePlayVerificationArgs.fields,
    sourceAuth: verificationSourceValidator,
  },
  returns: receiptResponseValidator,
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "write");
    const { sourceAuth, ...request } = args;
    assertVerificationSource("google", request, sourceAuth);
    return verifyRecordingIssues(
      ctx,
      {
        apiKey: request.apiKey,
        evidence: { store: "google", purchaseToken: request.purchaseToken },
        expectedProductId: request.expectedProductId,
        correlationId: request.correlationId,
      },
      () => verifyGooglePlayReceipt(ctx, request),
    );
  },
});

export async function verifyGooglePlayReceipt(
  ctx: ActionCtx,
  args: Infer<typeof googlePlayVerificationArgs>,
): Promise<ReceiptResponse> {
  const verificationStart = Date.now();
  const project = await getProjectByApiKey(ctx, args.apiKey);
  const packageName = project.androidPackageName;

  if (!packageName) {
    throw new ProjectAndroidPackageNameNotConfiguredError();
  }

  await assertVerificationAdmission(ctx, project._id);

  const androidpublisher = await playPublisher(ctx, project._id);
  if (androidpublisher === "no_key_file") {
    throw new PlayStoreServiceAccountNotFoundError();
  }
  if (androidpublisher === "unreadable_key_file") {
    throw new PlayStoreFileContentNotReadableError();
  }

  const requestData: {
    store: "google";
    purchaseToken: string;
    expectedProductId?: string;
  } = {
    store: "google" as const,
    purchaseToken: args.purchaseToken,
    ...(args.expectedProductId !== undefined
      ? { expectedProductId: args.expectedProductId }
      : {}),
  };

  try {
    const { receiptData, remoteResponse } = await verifyPurchaseWithGooglePlay(
      androidpublisher,
      {
        packageName,
        purchaseToken: args.purchaseToken,
        expectedProductId: args.expectedProductId,
      },
    );

    // The Play API cannot mark an inapp purchase as consumable, so consult
    // the project's synced catalog to map unconsumed consumables to
    // READY_TO_CONSUME instead of a PENDING_ACKNOWLEDGMENT the standard
    // verify-then-finish client flow can never clear.
    const catalogProductType =
      receiptData.type === "InApp"
        ? await ctx.runQuery(internal.products.sync.getExistingProductType, {
            projectId: project._id,
            platform: "Android",
            productId: receiptData.productId,
          })
        : null;

    // Persist the store-verified purchase state; `expectedProductId`
    // mismatch is caller-scoped and should not corrupt purchase logs.
    const storeReceiptResponse = mapToGooglePlayReceiptResponse(
      receiptData,
      catalogProductType,
    );
    const receiptResponse = applyExpectedProductId(
      storeReceiptResponse,
      args.expectedProductId,
    );

    await ctx.runMutation(internal.purchases.internal.saveReceiptInternal, {
      projectId: project._id,
      store: "google",
      applicationId: receiptData.packageName,
      remoteId: receiptData.purchaseToken,
      requestData,
      remoteResponse,
      state: storeReceiptResponse.state,
      isValid: isValidState(storeReceiptResponse.state),
      requestIp: args.requestIp,
      verificationDurationMs: Date.now() - verificationStart,
      correlationId: args.correlationId,
    });
    await recordGooglePlayVerifiedSubscription(ctx, {
      projectId: project._id,
      receiptData,
      purchaseState: storeReceiptResponse.state,
      readAt: verificationStart,
    });

    return {
      ...receiptResponse,
      transactionDetails: googlePlayTransactionDetails(receiptData),
    };
  } catch (error) {
    const verificationDurationMs = Date.now() - verificationStart;

    const buildFailedReceiptParams = (
      receiptError: ReceiptVerificationError,
    ) => ({
      projectId: project._id,
      packageName,
      purchaseToken: args.purchaseToken,
      remoteResponse: JSON.stringify(
        receiptError.errorDetails ?? {
          errorCode: receiptError.errorCode,
          message: receiptError.errorMessage,
          details: receiptError.errorDetails ?? null,
        },
      ),
      requestData,
      requestIp: args.requestIp,
      correlationId: args.correlationId,
      error: receiptError,
      verificationDurationMs,
    });

    if (
      error instanceof PlayStorePurchaseVerificationFailedError &&
      isPlayStorePackageNameMismatchError(error)
    ) {
      const harmonizedState = HarmonizedPurchaseState.INAUTHENTIC;

      await persistFailedGoogleReceipt(ctx, {
        ...buildFailedReceiptParams(error),
        state: harmonizedState,
      });

      return {
        isValid: false,
        state: harmonizedState,
      };
    }

    if (
      error instanceof PlayStorePurchaseVerificationFailedError &&
      // Google's 410 means both "not found" and "expired over 60 days ago";
      // the two cannot be told apart.
      isPlayStoreTokenNoLongerValidError(error)
    ) {
      const receiptResponse = mapGoogleTokenNoLongerValidResponse();

      await persistFailedGoogleReceipt(ctx, {
        ...buildFailedReceiptParams(error),
        state: receiptResponse.state,
      });

      return receiptResponse;
    }

    if (
      error instanceof ReceiptVerificationError &&
      shouldPersistFailedGoogleReceipt(error)
    ) {
      await persistFailedGoogleReceipt(ctx, {
        ...buildFailedReceiptParams(error),
      });
    }

    console.error("Error verifying Android purchase:", describeError(error));
    throw new PlayStoreVerificationError(error);
  }
}

// Events carry a Google order id as transactionId and never set
// originalTransactionId, so a purchase token is never mislabeled as either.
export function googlePlayTransactionDetails(
  receipt: GooglePlayReceiptData,
): TransactionDetails {
  return {
    ...(receipt.orderId ? { transactionId: receipt.orderId } : {}),
    ...(receipt.type === "Subscription" && receipt.expiryTime !== undefined
      ? { expiresAt: receipt.expiryTime }
      : {}),
    ...(receipt.obfuscatedAccountId
      ? { obfuscatedAccountId: receipt.obfuscatedAccountId }
      : {}),
  };
}

export function mapGoogleTokenNoLongerValidResponse() {
  return {
    isValid: false,
    state: HarmonizedPurchaseState.UNKNOWN,
    // UNKNOWN normally remains retryable because successfully fetched
    // future states also map there. Google's explicit 410 is different:
    // the token is revoked and replaying it cannot change the verdict.
    stableRejection: true,
  } as const;
}

export async function recordGooglePlayVerifiedSubscription(
  ctx: Pick<ActionCtx, "runMutation">,
  params: {
    projectId: Id<"projects">;
    receiptData: GooglePlayReceiptData;
    purchaseState: HarmonizedPurchaseState;
    // When Play was asked; its answer is current state as of then.
    readAt: number;
  },
): Promise<void> {
  if (params.receiptData.type !== "Subscription") return;

  await ctx.runMutation(
    internal.subscriptions.internal.recordVerifiedSubscription,
    {
      projectId: params.projectId,
      platform: "Android",
      purchaseToken: params.receiptData.purchaseToken,
      productId: params.receiptData.productId,
      purchaseState: params.purchaseState,
      subscriptionState: params.receiptData.subscriptionState,
      expiresAt: params.receiptData.expiryTime,
      renewsAt: params.receiptData.renewsAt,
      willRenew: params.receiptData.willRenew,
      currency: params.receiptData.currency,
      priceAmountMicros: params.receiptData.priceAmountMicros,
      evidenceAt: params.readAt,
      environment: params.receiptData.environment,
    },
  );
}

interface GoogleServiceAccountKey {
  type: "service_account";
  project_id: string;
  private_key_id: string;
  private_key: string;
  client_email: string;
  client_id: string;
  auth_uri: string;
  token_uri: string;
  auth_provider_x509_cert_url: string;
  client_x509_cert_url: string;
  universe_domain?: string;
}

export function parseAndValidateServiceAccountKey(
  content: string,
): GoogleServiceAccountKey {
  let keyData;

  try {
    keyData = JSON.parse(content);

    // Validate required fields
    if (!keyData.type || keyData.type !== "service_account") {
      throw new InvalidServiceAccountTypeError(keyData.type);
    }

    if (!keyData.private_key) {
      throw new ServiceAccountPrivateKeyMissingError();
    }

    if (!keyData.client_email) {
      throw new ServiceAccountClientEmailMissingError();
    }

    if (!keyData.project_id) {
      throw new ServiceAccountProjectIdMissingError();
    }

    // Check if private key is properly formatted
    if (
      !keyData.private_key.includes("BEGIN RSA PRIVATE KEY") &&
      !keyData.private_key.includes("BEGIN PRIVATE KEY")
    ) {
      console.error(
        "Private key format issue - may be corrupted or improperly escaped",
      );
    }

    // Always unescape `\n`: a key JSON-encoded twice can mix real and escaped
    // newlines.
    keyData.private_key = keyData.private_key.replaceAll("\\n", "\n");

    return keyData;
  } catch (parseError) {
    console.error(
      "Failed to parse service account key:",
      describeError(parseError),
    );
    throw new InvalidServiceAccountKeyFormatError();
  }
}

/**
 * The Play Developer API client for the project's stored service-account key,
 * or which part is missing. Each caller maps that to its own error.
 */
export async function playPublisher(
  ctx: Pick<ActionCtx, "runQuery" | "runAction">,
  projectId: Id<"projects">,
): Promise<
  androidpublisher_v3.Androidpublisher | "no_key_file" | "unreadable_key_file"
> {
  const file = await ctx.runQuery(
    internal.files.internal.getGooglePlayFileByProjectInternal,
    { projectId },
  );
  if (!file) return "no_key_file";
  const content = await ctx.runAction(internal.files.internal.readFileAsText, {
    fileId: file._id,
  });
  if (!content?.content) return "unreadable_key_file";
  const auth = new google.auth.GoogleAuth({
    credentials: parseAndValidateServiceAccountKey(content.content),
    scopes: ["https://www.googleapis.com/auth/androidpublisher"],
  });
  return google.androidpublisher({ version: "v3", auth });
}

type GooglePlayVerificationResult = {
  receiptData: GooglePlayReceiptData;
  remoteResponse: string;
};

export function parseTimeToMillis(time?: string | null): number | undefined {
  const value = time?.trim();
  if (!value) {
    return undefined;
  }

  if (/^\d+$/.test(value)) {
    const asNumber = Number(value);
    return Number.isSafeInteger(asNumber) ? asNumber : undefined;
  }

  if (isNumericLikeTimestamp(value)) {
    return undefined;
  }

  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function isNumericLikeTimestamp(value: string): boolean {
  return (
    /^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value) ||
    /^0x[0-9a-f]+$/i.test(value)
  );
}

export function mapSubscriptionResponseToReceiptData(args: {
  packageName: string;
  purchaseToken: string;
  subscriptionResponse: androidpublisher_v3.Schema$SubscriptionPurchaseV2;
  expectedProductId?: string;
}): GooglePlayReceiptData {
  const lineItem = selectSubscriptionLineItem(
    args.subscriptionResponse.lineItems ?? [],
    args.expectedProductId,
  );
  const purchaseDate =
    parseTimeToMillis(args.subscriptionResponse.startTime) ?? Date.now();
  const expiryTime = parseTimeToMillis(lineItem?.expiryTime);
  const productId = lineItem?.productId || "unknown";
  const recurringPrice = lineItem?.autoRenewingPlan?.recurringPrice;
  const willRenew = lineItem?.autoRenewingPlan
    ? lineItem.autoRenewingPlan.autoRenewEnabled === true
    : lineItem?.prepaidPlan
      ? false
      : undefined;

  return {
    transactionId: args.purchaseToken,
    packageName: args.packageName,
    productId,
    purchaseToken: args.purchaseToken,
    purchaseDate,
    quantity: 1,
    type: "Subscription" as const,
    environment: googlePlayEnvironment(args.subscriptionResponse.testPurchase),
    orderId:
      lineItem?.latestSuccessfulOrderId ||
      args.subscriptionResponse.latestOrderId ||
      undefined,
    subscriptionState: args.subscriptionResponse.subscriptionState || undefined,
    acknowledgementState:
      args.subscriptionResponse.acknowledgementState || undefined,
    expiryTime: expiryTime,
    renewsAt: willRenew === true ? expiryTime : undefined,
    willRenew,
    obfuscatedAccountId:
      args.subscriptionResponse.externalAccountIdentifiers
        ?.obfuscatedExternalAccountId || undefined,
    currency: recurringPrice?.currencyCode ?? undefined,
    priceAmountMicros: moneyToMicros(recurringPrice),
  };
}

function selectSubscriptionLineItem(
  lineItems: NonNullable<
    androidpublisher_v3.Schema$SubscriptionPurchaseV2["lineItems"]
  >,
  expectedProductId?: string,
): androidpublisher_v3.Schema$SubscriptionPurchaseLineItem | undefined {
  if (expectedProductId !== undefined) {
    const expected = lineItems.find(
      (lineItem) => lineItem.productId === expectedProductId,
    );
    if (expected) return expected;
  }

  return (
    lineItems.reduce<
      androidpublisher_v3.Schema$SubscriptionPurchaseLineItem | undefined
    >((selected, candidate) => {
      if (!candidate.expiryTime) return selected;
      const score = Date.parse(candidate.expiryTime);
      if (!Number.isFinite(score)) return selected;
      const selectedScore = selected?.expiryTime
        ? Date.parse(selected.expiryTime)
        : -Infinity;
      return score > selectedScore ? candidate : selected;
    }, undefined) ?? lineItems[0]
  );
}

export function mapProductResponseToReceiptData(args: {
  packageName: string;
  purchaseToken: string;
  productResponse: androidpublisher_v3.Schema$ProductPurchaseV2;
  expectedProductId?: string;
}): GooglePlayReceiptData {
  const lineItem = selectProductLineItem(
    args.productResponse.productLineItem,
    args.expectedProductId,
  );
  const purchaseDate =
    parseTimeToMillis(args.productResponse.purchaseCompletionTime) ??
    Date.now();
  const productId = lineItem?.productId || "unknown";

  return {
    transactionId: args.purchaseToken,
    packageName: args.packageName,
    productId,
    purchaseToken: args.purchaseToken,
    purchaseDate,
    quantity: lineItem?.productOfferDetails?.quantity ?? 1,
    type: "InApp" as const,
    environment: googlePlayEnvironment(
      args.productResponse.testPurchaseContext,
    ),
    orderId: args.productResponse.orderId || undefined,
    purchaseState:
      args.productResponse.purchaseStateContext?.purchaseState || undefined,
    acknowledgementState:
      args.productResponse.acknowledgementState || undefined,
    consumptionState:
      lineItem?.productOfferDetails?.consumptionState || undefined,
    obfuscatedAccountId:
      args.productResponse.obfuscatedExternalAccountId || undefined,
  };
}

/**
 * Picks the line item a verification is about: the expected product when the
 * caller names one, else the first. In Play's newer one-time-product model a
 * token can carry several items, in no guaranteed order.
 */
export function selectProductLineItem(
  lineItems: androidpublisher_v3.Schema$ProductLineItem[] | undefined | null,
  expectedProductId?: string,
): androidpublisher_v3.Schema$ProductLineItem | undefined {
  if (!lineItems?.length) return undefined;
  if (expectedProductId) {
    const match = lineItems.find(
      (item) => item.productId === expectedProductId,
    );
    if (match) return match;
  }
  return lineItems[0];
}

/**
 * True when Google does not know the token. Right after a purchase, productsv2
 * and subscriptionsv2 can 404 for a few hundred ms while clients already verify
 * (#289); a purchase rejected then is never acknowledged, and Google voids it
 * at ~301s.
 */
function isFreshTokenNotYetPropagated(error: unknown): boolean {
  return error instanceof PlayStorePurchaseNotFoundError;
}

export function isProductNotFoundError(error: unknown): boolean {
  if ((error as { code?: number } | null)?.code === 404) {
    return true;
  }
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  return message.toLowerCase().includes("not found");
}

export async function verifyPurchaseWithGooglePlay(
  androidpublisher: androidpublisher_v3.Androidpublisher,
  args: {
    packageName: string;
    purchaseToken: string;
    // Required key, optional value: forgetting to pass it is a type error, not
    // a silent "first item wins".
    expectedProductId: string | undefined;
  },
): Promise<GooglePlayVerificationResult> {
  // Unknown to both catalogs may just mean not yet propagated (#289), so retry
  // the pair. Auth, permission and package errors fail fast.
  return retryOnTransient(
    () => lookUpGooglePlayPurchase(androidpublisher, args),
    {
      shouldRetry: isFreshTokenNotYetPropagated,
      // Shallow on purpose: each attempt is two Play calls, and a bogus token
      // must stay cheap. Propagation is sub-second; 3 tries in ~750ms cover it.
      maxAttempts: 3,
      baseDelayMs: 250,
      maxDelayMs: 500,
    },
  );
}

async function lookUpGooglePlayPurchase(
  androidpublisher: androidpublisher_v3.Androidpublisher,
  args: {
    packageName: string;
    purchaseToken: string;
    expectedProductId: string | undefined;
  },
): Promise<GooglePlayVerificationResult> {
  let receiptData: GooglePlayReceiptData;
  let remoteResponse: string = "null";

  try {
    // Product first. retryOnTransient retries 5xx and network errors but not a
    // 404, which falls through to the subscription lookup.
    const productResponse = await retryOnTransient(() =>
      androidpublisher.purchases.productsv2.getproductpurchasev2({
        packageName: args.packageName,
        token: args.purchaseToken,
      }),
    );

    if (!productResponse.data) {
      throw new PlayStorePurchaseNotFoundError();
    }

    receiptData = mapProductResponseToReceiptData({
      packageName: args.packageName,
      purchaseToken: args.purchaseToken,
      productResponse: productResponse.data,
      expectedProductId: args.expectedProductId,
    });

    remoteResponse = JSON.stringify(productResponse.data ?? null);
  } catch (productError) {
    // Only a "not a product purchase" 404 tries the subscription API; other
    // errors surface as-is.
    if (!isProductNotFoundError(productError)) {
      throw createPlayStoreError(productError);
    }

    // Same retry policy for the subscription endpoint.
    try {
      const subResponse = await retryOnTransient(() =>
        androidpublisher.purchases.subscriptionsv2.get({
          packageName: args.packageName,
          token: args.purchaseToken,
        }),
      );

      if (!subResponse.data) {
        throw new PlayStorePurchaseNotFoundError();
      }

      receiptData = mapSubscriptionResponseToReceiptData({
        packageName: args.packageName,
        purchaseToken: args.purchaseToken,
        subscriptionResponse: subResponse.data,
        expectedProductId: args.expectedProductId,
      });

      remoteResponse = JSON.stringify(subResponse.data ?? null);
    } catch (subscriptionError: unknown) {
      console.error(
        "Subscription verification also failed:",
        describeError(subscriptionError),
      );

      // Throw appropriate error based on the error type
      throw createPlayStoreError(subscriptionError);
    }
  }

  return { receiptData, remoteResponse };
}

// Only Google's definite "no such purchase" is a verdict. Outages, quota, and
// unclassified errors keep the last confirmed row, as on Horizon and Amazon.
export function shouldPersistFailedGoogleReceipt(
  error: ReceiptVerificationError,
): boolean {
  return error instanceof PlayStorePurchaseNotFoundError;
}

async function persistFailedGoogleReceipt(
  ctx: ActionCtx,
  params: {
    projectId: Id<"projects">;
    packageName: string;
    purchaseToken: string;
    remoteResponse?: string;
    requestData: {
      store: "google";
      purchaseToken: string;
      expectedProductId?: string;
    };
    requestIp?: string;
    correlationId?: string;
    error: ReceiptVerificationError;
    verificationDurationMs?: number;
    state?: HarmonizedPurchaseState;
  },
) {
  await ctx.runMutation(internal.purchases.internal.saveReceiptInternal, {
    projectId: params.projectId,
    store: "google",
    applicationId: params.packageName,
    remoteId: params.purchaseToken,
    requestData: params.requestData,
    remoteResponse:
      params.remoteResponse ??
      JSON.stringify({
        errorCode: params.error.errorCode,
        message: params.error.errorMessage,
        details: params.error.errorDetails ?? null,
      }),
    state: params.state ?? HarmonizedPurchaseState.INAUTHENTIC,
    isValid: false,
    requestIp: params.requestIp,
    verificationDurationMs: params.verificationDurationMs,
    correlationId: params.correlationId,
  });
}
