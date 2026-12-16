import * as v from "valibot";

import {
  DirectStoreNotConfiguredError,
  DirectStoreVerificationError,
  STORE_OUTAGE_RETRY_AFTER_SEC,
  type DirectStore,
} from "./errors";
import {
  extractHttpStatus,
  isTransientHttpError,
  retryOnTransient,
} from "./retry";

// Stores IAPKit verifies with a key the deployment holds, not one a member
// uploads: hosted checkout (Stripe, Paddle) and the Microsoft Store. Set
// IAPKIT_DIRECT_STORES_CONFIG in the Convex deployment's secret environment.

const environment = v.picklist(["sandbox", "production"]);
// The requests carry the credentials, so plain http is only for a stub on this machine.
const url = v.pipe(
  v.string(),
  v.url(),
  v.regex(
    /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$))/i,
  ),
);

const projectSchema = v.object({
  projectId: v.string(),
  stripe: v.optional(
    v.object({
      environment,
      apiKey: v.pipe(v.string(), v.regex(/^(sk|rk|rkcs)_(test|live)_/)),
      /** A local stub for tests; defaults to https://api.stripe.com. */
      apiBase: v.optional(url),
    }),
  ),
  paddle: v.optional(
    v.object({
      environment,
      apiKey: v.pipe(v.string(), v.nonEmpty()),
      apiBase: v.optional(url),
    }),
  ),
  microsoft: v.optional(
    v.object({
      tenantId: v.pipe(v.string(), v.nonEmpty()),
      clientId: v.pipe(v.string(), v.nonEmpty()),
      clientSecret: v.pipe(v.string(), v.nonEmpty()),
      loginBase: v.optional(url),
      collectionsBase: v.optional(url),
      purchaseBase: v.optional(url),
    }),
  ),
});
const configSchema = v.object({ projects: v.array(projectSchema) });

export type DirectStoreProject = v.InferOutput<typeof projectSchema>;
export type DirectStoreCredentials<S extends DirectStore> = NonNullable<
  DirectStoreProject[S]
>;

/** The project's credentials for one store; throws when the deployment has none. */
export function directStoreCredentials<S extends DirectStore>(
  projectId: string,
  store: S,
  raw = process.env.IAPKIT_DIRECT_STORES_CONFIG,
): DirectStoreCredentials<S> {
  let parsed: v.InferOutput<typeof configSchema> | undefined;
  if (raw) {
    try {
      const result = v.safeParse(configSchema, JSON.parse(raw));
      if (result.success) parsed = result.output;
    } catch {
      parsed = undefined;
    }
  }
  // A malformed config reads as missing: the message never echoes its values.
  const credentials = parsed?.projects.find(
    (project) => project.projectId === projectId,
  )?.[store];
  if (!credentials) throw new DirectStoreNotConfiguredError(store);
  return credentials;
}

const REQUEST_TIMEOUT_MS = 10_000;

/** An HTTP error from a provider; carries the status only, never the body. */
export class ProviderHttpError extends Error {
  readonly code: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.name = "ProviderHttpError";
    this.code = status;
  }
}

function isAbortError(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

export function shouldRetryProviderError(error: unknown): boolean {
  if (extractHttpStatus(error) === 429) return true;
  return (
    isAbortError(error) ||
    isTransientHttpError(error) ||
    error instanceof TypeError
  );
}

/** JSON from a provider, retrying 429, 5xx and network failures a few times. */
export async function requestProviderJson(
  input: string,
  init: RequestInit,
): Promise<unknown> {
  return retryOnTransient(
    async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetch(input, {
          ...init,
          // Every request carries a credential; never replay one to a redirect's host.
          redirect: "error",
          signal: controller.signal,
        });
        if (!response.ok) {
          try {
            await response.body?.cancel();
          } catch {
            // The status decides what happens next.
          }
          throw new ProviderHttpError(response.status);
        }
        return (await response.json()) as unknown;
      } finally {
        clearTimeout(timeout);
      }
    },
    { shouldRetry: shouldRetryProviderError },
  );
}

/** A provider failure as the verification error the route answers with. */
export function providerFailure(
  store: DirectStore,
  error: unknown,
): DirectStoreVerificationError {
  const status = extractHttpStatus(error);
  const detail =
    error instanceof ProviderHttpError
      ? error.message
      : error instanceof Error
        ? error.name
        : typeof error;
  return new DirectStoreVerificationError(
    store,
    detail,
    shouldRetryProviderError(error) ? STORE_OUTAGE_RETRY_AFTER_SEC : undefined,
    status,
  );
}

/** Parses a provider body or fails with a non-retryable verification error. */
export function parseProvider<T extends v.GenericSchema>(
  store: DirectStore,
  schema: T,
  body: unknown,
): v.InferOutput<T> {
  const result = v.safeParse(schema, body);
  if (!result.success)
    throw new DirectStoreVerificationError(
      store,
      "the response did not have the expected shape",
    );
  return result.output;
}
