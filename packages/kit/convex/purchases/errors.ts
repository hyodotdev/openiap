import { ConvexError } from "convex/values";

import { extractHttpStatus, isTransientHttpError } from "./retry";

// Suggested wait after a store outage; `/v1` answers these with 503.
export const STORE_OUTAGE_RETRY_AFTER_SEC = 5;

export function isStoreOutage(error: unknown): boolean {
  return isTransientHttpError(error) || extractHttpStatus(error) === 429;
}

export abstract class ReceiptVerificationError extends ConvexError<string> {
  public readonly errorCode: string;
  public readonly errorMessage: string;
  public readonly errorDetails?: Record<string, unknown>;
  /** Set when the store could not answer: a retry may succeed. */
  public readonly retryAfterSec?: number;

  constructor(
    errorCode: string,
    message: string,
    details?: Record<string, unknown>,
    retryAfterSec?: number,
  ) {
    const errorData = JSON.stringify({
      error: errorCode,
      message,
      details,
      ...(retryAfterSec !== undefined ? { retryAfterSec } : {}),
    });
    super(errorData);

    this.errorCode = errorCode;
    this.errorMessage = message;
    this.errorDetails = details;
    this.retryAfterSec = retryAfterSec;
  }
}

export class InvalidApiKeyError extends ReceiptVerificationError {
  constructor() {
    super("INVALID_API_KEY", "Invalid API key");
  }
}

export class ProjectMetaHorizonNotEnabledError extends ReceiptVerificationError {
  constructor() {
    super(
      "META_HORIZON_NOT_ENABLED",
      "Meta Horizon is not enabled for this project. Toggle the Horizon section in project settings before calling /v1/purchase/verify with store=horizon.",
    );
  }
}

export class ProjectMetaHorizonAppIdNotConfiguredError extends ReceiptVerificationError {
  constructor() {
    super(
      "META_HORIZON_APP_ID_NOT_CONFIGURED",
      "Meta Horizon App ID is not set for this project.",
    );
  }
}

export class ProjectMetaHorizonAppSecretNotConfiguredError extends ReceiptVerificationError {
  constructor() {
    super(
      "META_HORIZON_APP_SECRET_NOT_CONFIGURED",
      "Meta Horizon App Secret is not set for this project. The server combines App ID + App Secret into the access token sent to Meta's verify_entitlement endpoint.",
    );
  }
}

export class MetaHorizonVerificationError extends ReceiptVerificationError {
  // `status` is Meta's HTTP status, when Meta answered.
  constructor(detail: string, retryAfterSec?: number, status?: number) {
    super(
      "META_HORIZON_VERIFICATION_ERROR",
      `Meta Horizon verification failed: ${detail}`,
      { originalError: detail, ...(status !== undefined ? { status } : {}) },
      retryAfterSec,
    );
  }
}

const DIRECT_STORE_LABEL = {
  stripe: "Stripe",
  paddle: "Paddle",
  microsoft: "Microsoft Store",
} as const;
export type DirectStore = keyof typeof DIRECT_STORE_LABEL;
const DIRECT_STORE_CODE = {
  stripe: "STRIPE",
  paddle: "PADDLE",
  microsoft: "MICROSOFT_STORE",
} as const;

export class DirectStoreNotConfiguredError extends ReceiptVerificationError {
  constructor(store: DirectStore) {
    super(
      `${DIRECT_STORE_CODE[store]}_NOT_CONFIGURED`,
      `${DIRECT_STORE_LABEL[store]} credentials are not configured for this project. Add them to the deployment's IAPKIT_DIRECT_STORES_CONFIG.`,
    );
  }
}

export class DirectStorePurchaseNotFoundError extends ReceiptVerificationError {
  constructor(store: DirectStore) {
    super(
      `${DIRECT_STORE_CODE[store]}_PURCHASE_NOT_FOUND`,
      store === "microsoft"
        ? "The Microsoft Store lists no such add-on for this user."
        : `${DIRECT_STORE_LABEL[store]} has no such checkout for the project's account.`,
    );
  }
}

export class StripeEnvironmentMismatchError extends ReceiptVerificationError {
  constructor() {
    super(
      "STRIPE_ENVIRONMENT_MISMATCH",
      "The Checkout Session's mode (test or live) does not match the project's Stripe key.",
    );
  }
}

export class MicrosoftStoreKeyRejectedError extends ReceiptVerificationError {
  constructor(detail: string) {
    super(
      "MICROSOFT_STORE_KEY_REJECTED",
      `The Microsoft Store rejected the Store ID key: ${detail}. Make a new key on the device with a fresh service ticket.`,
      { originalError: detail },
    );
  }
}

export class DirectStoreVerificationError extends ReceiptVerificationError {
  // `status` is the provider's HTTP status, when it answered.
  constructor(
    store: DirectStore,
    detail: string,
    retryAfterSec?: number,
    status?: number,
  ) {
    super(
      `${DIRECT_STORE_CODE[store]}_VERIFICATION_ERROR`,
      `${DIRECT_STORE_LABEL[store]} verification failed: ${detail}`,
      { originalError: detail, ...(status !== undefined ? { status } : {}) },
      retryAfterSec,
    );
  }
}

export class AmazonSharedSecretNotConfiguredError extends ReceiptVerificationError {
  constructor() {
    super(
      "AMAZON_SHARED_SECRET_NOT_CONFIGURED",
      "Amazon RVS shared secret is not set for this project. Configure it in project settings before verifying production Amazon receipts.",
    );
  }
}

export class AmazonSandboxNotEnabledError extends ReceiptVerificationError {
  constructor() {
    super(
      "AMAZON_SANDBOX_NOT_ENABLED",
      "Amazon RVS Cloud Sandbox is not enabled for this project. Enable the explicit App Tester sandbox opt-in in project settings before sending sandbox receipts.",
    );
  }
}

export class AmazonReceiptInvalidError extends ReceiptVerificationError {
  constructor(status: number, detail: string) {
    super(
      "AMAZON_RECEIPT_INVALID",
      `Amazon RVS rejected the receipt: ${detail}`,
      { status },
    );
  }
}

export class AmazonReceiptVerificationError extends ReceiptVerificationError {
  constructor(detail: string, details?: Record<string, unknown>) {
    super(
      "AMAZON_RECEIPT_VERIFICATION_ERROR",
      `Amazon RVS verification failed: ${detail}`,
      { originalError: detail, ...details },
    );
  }
}

export class PlayStoreServiceAccountNotFoundError extends ReceiptVerificationError {
  constructor() {
    super(
      "PLAY_STORE_SERVICE_ACCOUNT_NOT_FOUND",
      "Android service account file not found for this project",
    );
  }
}

export class PlayStoreFileContentNotReadableError extends ReceiptVerificationError {
  constructor() {
    super(
      "PLAY_STORE_FILE_CONTENT_NOT_READABLE",
      "Could not read service account file content",
    );
  }
}

export class FileNotFoundError extends ReceiptVerificationError {
  constructor() {
    super("FILE_NOT_FOUND", "File not found");
  }
}

export class FileContentNotFoundInStorageError extends ReceiptVerificationError {
  constructor() {
    super(
      "FILE_CONTENT_NOT_FOUND_IN_STORAGE",
      "File content not found in storage",
    );
  }
}

export class InvalidServiceAccountKeyFormatError extends ReceiptVerificationError {
  constructor() {
    super(
      "INVALID_SERVICE_ACCOUNT_KEY_FORMAT",
      "Invalid service account key format",
    );
  }
}

export class InvalidServiceAccountTypeError extends ReceiptVerificationError {
  constructor(type: string) {
    super(
      "INVALID_SERVICE_ACCOUNT_TYPE",
      `Invalid service account type: ${type}`,
      { receivedType: type },
    );
  }
}

export class ServiceAccountPrivateKeyMissingError extends ReceiptVerificationError {
  constructor() {
    super(
      "SERVICE_ACCOUNT_PRIVATE_KEY_MISSING",
      "Service account private key is missing",
    );
  }
}

export class ServiceAccountClientEmailMissingError extends ReceiptVerificationError {
  constructor() {
    super(
      "SERVICE_ACCOUNT_CLIENT_EMAIL_MISSING",
      "Service account client email is missing",
    );
  }
}

export class ServiceAccountProjectIdMissingError extends ReceiptVerificationError {
  constructor() {
    super(
      "SERVICE_ACCOUNT_PROJECT_ID_MISSING",
      "Service account project_id is missing",
    );
  }
}

export class PlayStoreAuthenticationFailedError extends ReceiptVerificationError {
  constructor() {
    super(
      "PLAY_STORE_AUTHENTICATION_FAILED",
      "Service account authentication failed. The JSON key file may be corrupted or invalid. Please re-download the service account key from Google Cloud Console and upload it again.",
    );
  }
}

export class PlayStoreInvalidCredentialsError extends ReceiptVerificationError {
  constructor() {
    super(
      "PLAY_STORE_INVALID_CREDENTIALS",
      "Authentication failed. Please check that the service account JSON file is valid and for the correct Google Cloud project.",
    );
  }
}

export class PlayStoreInsufficientPermissionsError extends ReceiptVerificationError {
  constructor() {
    super(
      "PLAY_STORE_INSUFFICIENT_PERMISSIONS",
      "Service account lacks permissions. Please ensure the service account has 'Financial Data Viewer' role in Google Play Console for this app.",
    );
  }
}

export class PlayStorePurchaseNotFoundError extends ReceiptVerificationError {
  constructor() {
    super(
      "PLAY_STORE_PURCHASE_NOT_FOUND",
      "Purchase not found. Please check that the productId and purchaseToken are correct.",
    );
  }
}

// Google's own wording stays in details; the message is safe to return.
export class PlayStorePurchaseVerificationFailedError extends ReceiptVerificationError {
  constructor(originalError: string, status?: number, retryAfterSec?: number) {
    super(
      "PLAY_STORE_PURCHASE_VERIFICATION_FAILED",
      status === undefined
        ? "Purchase verification failed"
        : `Purchase verification failed (HTTP ${status})`,
      { originalError, ...(status !== undefined ? { status } : {}) },
      retryAfterSec,
    );
  }
}

export function isPlayStoreTokenNoLongerValidError(
  error: PlayStorePurchaseVerificationFailedError,
): boolean {
  const detail = error.errorDetails?.originalError;
  const original = typeof detail === "string" ? detail.toLowerCase() : "";
  const fallback = error.errorMessage.toLowerCase();
  return (
    original.includes("purchase token is no longer valid") ||
    fallback.includes("purchase token is no longer valid")
  );
}

export function isPlayStorePackageNameMismatchError(
  error: PlayStorePurchaseVerificationFailedError,
): boolean {
  const detail = error.errorDetails?.originalError;
  const original = typeof detail === "string" ? detail.toLowerCase() : "";
  const fallback = error.errorMessage.toLowerCase();
  return (
    original.includes("purchase token does not match the package name") ||
    fallback.includes("purchase token does not match the package name")
  );
}

// Convex retries its own internal errors; the one transient failure it surfaces
// is a write conflict retried out (docs.convex.dev/error, "Write conflict").
// Other plain errors (a bad private key, a validator mismatch) are permanent.
function isConvexWriteConflict(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes("changed while this mutation was being run")
  );
}

// Only curated messages reach `/v1`. Store outages and Convex write conflicts
// are temporary; anything else stays permanent.
export class PlayStoreVerificationError extends ReceiptVerificationError {
  /** The classified store error this wraps, when there is one. */
  public readonly inner?: ReceiptVerificationError;
  /** IAPKit's own write conflict, retryable but not a store outage. */
  public readonly writeConflict: boolean;

  constructor(originalError: unknown) {
    const inner =
      originalError instanceof ReceiptVerificationError
        ? originalError
        : undefined;
    const writeConflict = !inner && isConvexWriteConflict(originalError);
    super(
      "PLAY_STORE_VERIFICATION_ERROR",
      `Failed to verify Google Play purchase: ${inner?.errorMessage ?? "Google Play verification did not complete"}`,
      {
        originalError:
          originalError instanceof Error
            ? originalError.message
            : String(originalError),
      },
      inner
        ? inner.retryAfterSec
        : isStoreOutage(originalError) || writeConflict
          ? STORE_OUTAGE_RETRY_AFTER_SEC
          : undefined,
    );
    this.inner = inner;
    this.writeConflict = writeConflict;
  }
}

export type AppStoreServerCredentialField = "issuerId" | "keyId" | "privateKey";

export class AppStoreServerCredentialsMissingError extends ReceiptVerificationError {
  constructor(missing: AppStoreServerCredentialField[]) {
    super(
      "APP_STORE_SERVER_CREDENTIALS_MISSING",
      "App Store Server API credentials are incomplete. Please provide Issuer ID, Key ID, and upload the .p8 private key.",
      { missing },
    );
  }
}

export class ProjectAndroidPackageNameNotConfiguredError extends ReceiptVerificationError {
  constructor() {
    super(
      "PROJECT_ANDROID_PACKAGE_NAME_NOT_CONFIGURED",
      "Android package name is not configured for this project. Please set it in project settings.",
    );
  }
}

export class ProjectAppStoreBundleIdNotConfiguredError extends ReceiptVerificationError {
  constructor() {
    super(
      "PROJECT_APP_STORE_BUNDLE_ID_NOT_CONFIGURED",
      "App Store bundle ID is not configured for this project. Please set it in project settings.",
    );
  }
}

export class ProjectAppStoreAppleIdNotConfiguredError extends ReceiptVerificationError {
  constructor() {
    super(
      "PROJECT_APP_STORE_APPLE_ID_NOT_CONFIGURED",
      "App Apple ID is required for production verifications. Please set it in project settings.",
    );
  }
}

export class AppStoreBundleIdMismatchError extends ReceiptVerificationError {
  constructor(expected: string, received: string) {
    super(
      "APP_STORE_BUNDLE_ID_MISMATCH",
      `Configured bundle ID (${expected}) does not match the receipt bundle ID (${received}).`,
      { expected, received },
    );
  }
}

export class AppStoreInvalidJWSFormatError extends ReceiptVerificationError {
  constructor() {
    super("APP_STORE_INVALID_JWS_FORMAT", "Invalid JWS format");
  }
}

export class AppStoreTransactionVerificationFailedError extends ReceiptVerificationError {
  constructor(
    message: string = "Unknown verification error",
    retryAfterSec?: number,
    // App Store Server API HTTP status, when the API answered.
    status?: number,
  ) {
    super(
      "APP_STORE_TRANSACTION_VERIFICATION_FAILED",
      `App Store transaction verification failed: ${message}`,
      status === undefined ? undefined : { status },
      retryAfterSec,
    );
  }
}

export function createPlayStoreError(error: unknown): ReceiptVerificationError {
  const errorMessage = error instanceof Error ? error.message : String(error);

  if (
    errorMessage.includes("invalid_grant") ||
    errorMessage.includes("Invalid JWT")
  ) {
    return new PlayStoreAuthenticationFailedError();
  }

  if (errorMessage.includes("insufficient permissions")) {
    return new PlayStoreInsufficientPermissionsError();
  }

  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;
  if (code === 404 || errorMessage.includes("not found")) {
    return new PlayStorePurchaseNotFoundError();
  }

  if (code === 401) {
    return new PlayStoreInvalidCredentialsError();
  }

  return new PlayStorePurchaseVerificationFailedError(
    errorMessage,
    extractHttpStatus(error),
    isStoreOutage(error) ? STORE_OUTAGE_RETRY_AFTER_SEC : undefined,
  );
}
