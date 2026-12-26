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

// Stripe, Paddle and Microsoft Store keys come from the deployment's secret IAPKIT_DIRECT_STORES_CONFIG, not a member upload.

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
      // The key says whether it is a test or a live one.
      apiKey: v.pipe(v.string(), v.regex(/^(sk|rk|rkcs)_(test|live)_/)),
      /** A local stub for tests; defaults to https://api.stripe.com. */
      apiBase: v.optional(url),
    }),
  ),
  paddle: v.optional(
    v.object({
      environment: v.picklist(["sandbox", "production"]),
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
  const project = configuredProjects(raw).find(
    (candidate) => candidate.projectId === projectId,
  );
  const credentials = project?.[store];
  if (!credentials) throw new DirectStoreNotConfiguredError(store);
  return credentials;
}

/** The well-formed entries. A malformed one is skipped, and the log says where, never what: it holds keys. */
function configuredProjects(raw: string | undefined): DirectStoreProject[] {
  if (!raw) return [];
  const projects = projectList(raw);
  if (!projects) {
    console.error(
      "IAPKIT_DIRECT_STORES_CONFIG is not JSON with a projects list, so no direct store is configured",
    );
    return [];
  }
  return projects.flatMap((entry, index) => {
    const project = v.safeParse(projectSchema, entry);
    if (project.success) return [project.output];
    const fields = project.issues.map((issue) => v.getDotPath(issue) ?? "it");
    console.error(
      `IAPKIT_DIRECT_STORES_CONFIG: projects[${index}] is skipped; check ${fields.join(", ")}`,
    );
    return [];
  });
}

function projectList(raw: string): unknown[] | null {
  try {
    const { projects } = JSON.parse(raw) as { projects?: unknown };
    return Array.isArray(projects) ? projects : null;
  } catch {
    return null;
  }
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
  return new DirectStoreVerificationError(
    store,
    failureDetail(error),
    shouldRetryProviderError(error) ? STORE_OUTAGE_RETRY_AFTER_SEC : undefined,
    extractHttpStatus(error),
  );
}

/** Only our own message is safe to show; another error's may carry the request. */
function failureDetail(error: unknown): string {
  if (error instanceof ProviderHttpError) return error.message;
  return error instanceof Error ? error.name : typeof error;
}

/** The newest bill that took money, back to the one that started the period: a downgrade's zero bill must not hide a refund. */
export function periodPayment<T>(
  newestFirst: T[],
  tookMoney: (bill: T) => boolean,
  startsPeriod: (bill: T) => boolean,
): T | undefined {
  const start = newestFirst.findIndex(startsPeriod);
  const period = start < 0 ? newestFirst : newestFirst.slice(0, start + 1);
  return period.find(tookMoney);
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
