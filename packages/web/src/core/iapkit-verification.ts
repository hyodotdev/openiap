import type {
  IapkitProductClientPayload,
  IapkitPurchaseState,
  RequestVerifyPurchaseWithIapkitProps,
  RequestVerifyPurchaseWithIapkitResult,
  VerifyPurchaseWithProviderProps,
  VerifyPurchaseWithProviderResult,
} from "@hyodotdev/openiap-client-protocol";

import { bareOrigin } from "./hosted-checkout-client.ts";
import { PurchaseError } from "./types.ts";

const DEFAULT_IAPKIT_ORIGIN = "https://kit.openiap.dev";
/** IAPKit reads the store several times for one answer, up to 10 s each, and retries. */
const REQUEST_TIMEOUT_MS = 2 * 60_000;
const STATES = new Set<IapkitPurchaseState>([
  "entitled",
  "pending-acknowledgment",
  "pending",
  "canceled",
  "expired",
  "ready-to-consume",
  "consumed",
  "unknown",
  "inauthentic",
]);

type DirectStore = "stripe" | "paddle" | "microsoft";

/**
 * Verifies a hosted-checkout (Stripe, Paddle) or Microsoft Store purchase with
 * IAPKit from the app, as the native SDKs do for their stores. Pass a
 * publishable key: the store credentials stay in the IAPKit deployment.
 */
export async function verifyPurchaseWithProvider(
  props: VerifyPurchaseWithProviderProps,
  options: { fetch?: typeof fetch } = {},
): Promise<VerifyPurchaseWithProviderResult> {
  const iapkit = props.iapkit;
  if (props.provider !== "iapkit" || !iapkit) {
    throw new PurchaseError("developer-error", "iapkit options are required");
  }
  const [store, body] = requestBody(iapkit);
  const endpoint = `${iapkitOrigin(iapkit.baseUrl)}/v1/purchase/verify`;
  const apiKey = publishableKey(iapkit.apiKey);
  const { response, parsed } = await postToIapkit(
    endpoint,
    {
      headers: {
        "content-type": "application/json",
        ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify(body),
    },
    options.fetch,
  );
  if (!response.ok) {
    throw iapkitFailure(
      response.status,
      iapkitError(parsed).message ?? `HTTP ${response.status}`,
    );
  }
  return { provider: "iapkit", iapkit: readResult(parsed, store) };
}

/** An IAPKit refusal by cause: a missing or refused key is the developer's to fix, a rate limit or an outage can be retried, and anything else is IAPKit's answer about the purchase. */
export function iapkitFailure(status: number, message: string): PurchaseError {
  if (status === 401 || status === 403)
    return new PurchaseError("developer-error", message);
  if (status === 429 || status >= 500)
    return new PurchaseError("service-error", message);
  return new PurchaseError("purchase-verification-failed", message);
}

/** One request to IAPKit, its body included; `network-error` when it fails or does not end in time. A body that is not JSON is null. */
export async function postToIapkit(
  endpoint: string,
  init: RequestInit,
  send: typeof fetch = globalThis.fetch.bind(globalThis),
): Promise<{ response: Response; parsed: unknown }> {
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  try {
    const response = await send(endpoint, {
      ...init,
      method: "POST",
      // A redirect could carry the key and the evidence to another host.
      redirect: "error",
      signal,
    });
    const parsed: unknown = await response.json().catch((error: unknown) => {
      if (signal.aborted) throw error;
      return null;
    });
    return { response, parsed };
  } catch (error) {
    throw new PurchaseError("network-error", String(error));
  }
}

/** The trimmed key, or undefined; a secret `openiap-kit_sk_` key never leaves the developer's server. */
export function publishableKey(
  apiKey: string | null | undefined,
): string | undefined {
  const key = apiKey?.trim();
  if (key?.startsWith("openiap-kit_sk_")) {
    throw new PurchaseError(
      "developer-error",
      "an openiap-kit_sk_ secret key must not reach the app; use an openiap-kit_pk_ publishable key",
    );
  }
  return key || undefined;
}

function requestBody(
  iapkit: RequestVerifyPurchaseWithIapkitProps,
): [DirectStore, Record<string, unknown>] {
  const given = (["stripe", "paddle", "microsoft"] as const).filter(
    (store) => iapkit[store] != null,
  );
  if (
    given.length !== 1 ||
    iapkit.apple ||
    iapkit.google ||
    iapkit.amazon ||
    iapkit.horizon
  ) {
    throw new PurchaseError(
      "developer-error",
      "IAPKit verification here needs exactly one stripe, paddle, or microsoft payload",
    );
  }
  const store = given[0];
  const extra = iapkit.includeClientPayload
    ? { includeClientPayload: true }
    : {};
  const fields =
    store === "stripe"
      ? {
          checkoutSessionId: iapkit.stripe?.checkoutSessionId,
          expectedProductId: iapkit.stripe?.expectedProductId,
        }
      : store === "paddle"
        ? {
            transactionId: iapkit.paddle?.transactionId,
            expectedProductId: iapkit.paddle?.expectedProductId,
          }
        : {
            productId: iapkit.microsoft?.productId,
            storeProductId: iapkit.microsoft?.storeProductId,
            collectionsKey: iapkit.microsoft?.collectionsKey,
            purchaseKey: iapkit.microsoft?.purchaseKey,
          };
  // IAPKit's REST body leaves out a field rather than sending null.
  const present = Object.entries(fields).filter(([, value]) => value != null);
  return [store, { store, ...Object.fromEntries(present), ...extra }];
}

/** The IAPKit origin, hosted when unset; a base URL must be a bare HTTPS origin, or HTTP on a loopback host, since requests carry the key and the evidence. */
export function iapkitOrigin(baseUrl: string | null | undefined): string {
  const origin = bareOrigin(baseUrl?.trim() || DEFAULT_IAPKIT_ORIGIN);
  if (origin) return origin;
  throw new PurchaseError(
    "developer-error",
    "IAPKit baseUrl must be an HTTPS origin, or an HTTP one on a loopback host",
  );
}

function readResult(
  parsed: unknown,
  store: DirectStore,
): RequestVerifyPurchaseWithIapkitResult {
  const body = (parsed ?? {}) as Record<string, unknown>;
  if (Array.isArray(body.errors) && body.errors.length > 0) {
    throw new PurchaseError(
      "purchase-verification-failed",
      iapkitError(body).message ?? "IAPKit verification failed",
    );
  }
  if (
    typeof body.isValid !== "boolean" ||
    typeof body.state !== "string" ||
    body.store !== store ||
    (body.productId != null && typeof body.productId !== "string")
  ) {
    throw new PurchaseError(
      "purchase-verification-failed",
      "IAPKit returned a malformed verification response",
    );
  }
  const state = body.state.toLowerCase().replaceAll("_", "-");
  return {
    isValid: body.isValid,
    // A state this build does not know leaves isValid as IAPKit sent it, so a caller checks the state before it grants.
    state: STATES.has(state as IapkitPurchaseState)
      ? (state as IapkitPurchaseState)
      : "unknown",
    store,
    storeId: store,
    productId: (body.productId as string | undefined) ?? null,
    environment:
      typeof body.environment === "string" && body.environment
        ? body.environment
        : null,
    // Sent only when the request asked for it and the product has one.
    ...(isClientPayload(body.clientPayload)
      ? { clientPayload: body.clientPayload }
      : {}),
  };
}

function isClientPayload(value: unknown): value is IapkitProductClientPayload {
  if (typeof value !== "object" || value === null) return false;
  const { body, format, version, updatedAt } = value as Record<string, unknown>;
  return (
    typeof body === "string" &&
    typeof format === "string" &&
    typeof version === "number" &&
    typeof updatedAt === "number"
  );
}

/** IAPKit's error from `{ errors: [{ code, message }] }`, `{ code, message }` or `{ error }`; empty when it sent none. */
export function iapkitError(parsed: unknown): {
  code?: string;
  message?: string;
} {
  const body = (parsed ?? {}) as Record<string, unknown>;
  const first = Array.isArray(body.errors)
    ? (body.errors[0] as Record<string, unknown> | undefined)
    : undefined;
  const message = first?.message ?? body.message ?? body.error;
  const code = first?.code ?? body.code;
  return {
    ...(typeof code === "string" ? { code } : {}),
    ...(typeof message === "string" ? { message } : {}),
  };
}
