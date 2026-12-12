import type { RequestVerifyPurchaseWithIapkitProps } from "@hyodotdev/openiap-client-protocol";

import {
  iapkitError,
  publishableKey,
  verifyPurchaseWithProvider,
} from "../../core/iapkit-verification.ts";
import { CommerceError } from "../../core/types.ts";
import type { ShellBridge } from "./shell-bridge.ts";

// Purchase verification with IAPKit from the app, as the framework examples' "Receipt verification" setting does.

/** Same values and order as the framework examples' picker, without the Apple-only "Local (Device)". */
export type VerificationMethod = "iapkit-localhost" | "iapkit" | "ignore";

export const METHOD_LABEL: Record<VerificationMethod, string> = {
  "iapkit-localhost": "Local (IAPKit)",
  iapkit: "IAPKit",
  ignore: "None (Skip)",
};

export interface IapkitConfig {
  /** A publishable `openiap-kit_pk_` key. */
  apiKey?: string;
  /** A local IAPKit origin, for Local (IAPKit). */
  baseUrl?: string;
}

/** The settings, and why they are missing when something refused them; null when nothing went wrong. */
export interface IapkitSetup {
  config: IapkitConfig;
  problem: string | null;
}

/** What a store adds to the IAPKit request for one purchase. */
export type IapkitEvidence = Pick<
  RequestVerifyPurchaseWithIapkitProps,
  "stripe" | "paddle" | "microsoft"
>;

/** Tauri's debug-build answer for a command a shell does not declare; both example shells declare iapkit_config. */
export function isMissingCommand(error: unknown): boolean {
  return (
    error instanceof CommerceError &&
    /\bcommand\b.*\bnot found\b/i.test(error.message)
  );
}

function describe(error: unknown): string {
  return error instanceof CommerceError
    ? `${error.code}: ${error.message}`
    : String(error);
}

/** The shell's environment first, then the sample server's `/iapkit.json`; neither with a key leaves verification off. */
export async function loadIapkitConfig(
  shell: ShellBridge | null,
): Promise<IapkitSetup> {
  const problems: string[] = [];
  const read = (config: IapkitConfig, source: string): IapkitConfig => {
    try {
      return clean(config);
    } catch (error) {
      problems.push(`${source}: ${describe(error)}`);
      return {};
    }
  };
  if (shell) {
    try {
      const config = read(
        await shell.invoke<IapkitConfig>("iapkit_config"),
        "the app's IAPKit settings",
      );
      if (config.apiKey) return { config, problem: null };
    } catch (error) {
      // A shell without the command falls back to the server; any other refusal is reported.
      if (!isMissingCommand(error))
        problems.push(`the app's IAPKit settings: ${describe(error)}`);
    }
  }
  let config: IapkitConfig = {};
  try {
    const response = await fetch("/iapkit.json");
    if (response.ok)
      config = read(
        (await response.json()) as IapkitConfig,
        "the server's /iapkit.json",
      );
  } catch {
    // A page without the sample server (the Store build) has no /iapkit.json.
  }
  return {
    config,
    problem: config.apiKey || !problems.length ? null : problems.join("; "),
  };
}

/** Trims both values and refuses a secret key. */
function clean(config: IapkitConfig): IapkitConfig {
  const apiKey = publishableKey(config.apiKey);
  return {
    ...(apiKey ? { apiKey } : {}),
    ...(config.baseUrl?.trim() ? { baseUrl: config.baseUrl.trim() } : {}),
  };
}

export function availableMethods(config: IapkitConfig): VerificationMethod[] {
  return [
    ...(config.apiKey && config.baseUrl ? (["iapkit-localhost"] as const) : []),
    ...(config.apiKey ? (["iapkit"] as const) : []),
    "ignore",
  ];
}

/** Local (IAPKit) with both values, hosted IAPKit with only the key, otherwise None. */
export function defaultMethod(config: IapkitConfig): VerificationMethod {
  return availableMethods(config)[0];
}

/** Service tickets IAPKit issues so the Microsoft Store client can make Store ID keys for it. */
export async function microsoftServiceTickets(
  method: VerificationMethod,
  config: IapkitConfig,
): Promise<{ collectionsTicket: string; purchaseTicket: string }> {
  const apiKey = publishableKey(config.apiKey);
  if (!apiKey)
    throw new CommerceError("developer-error", "no IAPKit API key is set");
  const response = await fetch(
    `${originOf(method, config)}/v1/microsoft/service-tickets`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}` },
    },
  ).catch((error: unknown) => {
    throw new CommerceError("network-error", String(error));
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const { code, message = `HTTP ${response.status}` } = iapkitError(body);
    throw new CommerceError(
      "purchase-verification-failed",
      `IAPKit issued no Microsoft Store service tickets: ${code ? `${code}: ${message}` : message}`,
    );
  }
  const tickets = (body ?? {}) as {
    collectionsTicket?: unknown;
    purchaseTicket?: unknown;
  };
  const collectionsTicket =
    typeof tickets.collectionsTicket === "string"
      ? tickets.collectionsTicket.trim()
      : "";
  const purchaseTicket =
    typeof tickets.purchaseTicket === "string"
      ? tickets.purchaseTicket.trim()
      : "";
  if (!collectionsTicket || !purchaseTicket) {
    throw new CommerceError(
      "purchase-verification-failed",
      "IAPKit answered without both Microsoft Store service tickets",
    );
  }
  return { collectionsTicket, purchaseTicket };
}

/**
 * Verifies one purchase with IAPKit and applies the shared grant rules: a
 * Microsoft Store consumable grants from ready-to-consume, anything else
 * from entitled. Throws unless the purchase may be granted and finished.
 */
export async function verifyWithIapkit(
  method: Exclude<VerificationMethod, "ignore">,
  config: IapkitConfig,
  evidence: IapkitEvidence,
  expected: { productId: string; isConsumable: boolean },
): Promise<string> {
  const store = evidence.microsoft
    ? "microsoft"
    : evidence.paddle
      ? "paddle"
      : "stripe";
  const { iapkit } = await verifyPurchaseWithProvider({
    provider: "iapkit",
    iapkit: {
      apiKey: config.apiKey,
      baseUrl: method === "iapkit-localhost" ? config.baseUrl : null,
      ...evidence,
    },
  });
  if (!iapkit) {
    throw new CommerceError(
      "purchase-verification-failed",
      "IAPKit returned no verification result",
    );
  }
  // A Microsoft subscription is listed only in recurrences, so IAPKit matches it on the Store ID sent here and names no product.
  const matchedOnStoreId = store === "microsoft" && iapkit.productId == null;
  if (!matchedOnStoreId && iapkit.productId !== expected.productId) {
    throw new CommerceError(
      "purchase-verification-failed",
      `IAPKit verified product ${iapkit.productId ?? "(none)"}, expected ${expected.productId}`,
    );
  }
  // IAPKit reports ready-to-consume for a developer-managed Store consumable; the shop skips Store-managed ones.
  const grantState =
    store === "microsoft" && expected.isConsumable
      ? "ready-to-consume"
      : "entitled";
  if (!iapkit.isValid || iapkit.state !== grantState) {
    throw new CommerceError(
      "purchase-verification-failed",
      `IAPKit state ${iapkit.state} cannot grant this ${store} purchase`,
    );
  }
  return iapkit.state;
}

function originOf(method: VerificationMethod, config: IapkitConfig): string {
  return method === "iapkit-localhost" && config.baseUrl
    ? config.baseUrl.replace(/\/+$/, "")
    : "https://kit.openiap.dev";
}
