import type {
  IapkitPurchaseState,
  RequestVerifyPurchaseWithIapkitProps,
  RequestVerifyPurchaseWithIapkitResult,
  VerifyPurchaseWithProviderProps,
  VerifyPurchaseWithProviderResult,
} from "@hyodotdev/openiap-client-protocol";

import { isOpenableUrl } from "./hosted-checkout-client.ts";
import { PurchaseError } from "./types.ts";

const DEFAULT_IAPKIT_ORIGIN = "https://kit.openiap.dev";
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
  let response: Response;
  try {
    response = await (options.fetch ?? globalThis.fetch.bind(globalThis))(
      endpoint,
      {
        method: "POST",
        // A redirect could carry the key and the evidence to another host.
        redirect: "error",
        headers: {
          "content-type": "application/json",
          ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify(body),
      },
    );
  } catch (error) {
    throw new PurchaseError("network-error", String(error));
  }
  const parsed: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new PurchaseError(
      "purchase-verification-failed",
      iapkitError(parsed).message ?? `HTTP ${response.status}`,
    );
  }
  return { provider: "iapkit", iapkit: readResult(parsed, store) };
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
  // A loop, not /\/+$/: that regex backtracks polynomially on many slashes.
  let trimmed = baseUrl?.trim() ?? "";
  while (trimmed.endsWith("/")) trimmed = trimmed.slice(0, -1);
  const origin = trimmed || DEFAULT_IAPKIT_ORIGIN;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    url = new URL("invalid:");
  }
  if (
    !isOpenableUrl(url.href) ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    url.href.replace(/\/$/, "") !== origin
  ) {
    throw new PurchaseError(
      "developer-error",
      "IAPKit baseUrl must be an HTTPS origin, or an HTTP one on a loopback host",
    );
  }
  return origin;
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
  };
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
