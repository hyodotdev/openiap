import { ConvexHttpClient } from "convex/browser";
import { ConvexError } from "convex/values";
import * as v from "valibot";
import { api } from "@/convex";
import { APP_ERROR_SCOPE } from "../convex/utils/errors";
import { createApiKeyUseRecorder } from "./apiKeyUse";

export function resolveServerConvexUrl(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string {
  const convexUrl = [
    env.VITE_KIT_CONVEX_URL,
    env.CONVEX_URL,
    env.VITE_CONVEX_URL,
  ].find(
    (value): value is string =>
      typeof value === "string" && value.trim().length > 0,
  );

  if (convexUrl) return convexUrl.trim();

  throw new Error(
    "Set VITE_KIT_CONVEX_URL or CONVEX_URL, or run `convex dev` to generate VITE_CONVEX_URL.",
  );
}

// Production uses the dedicated build/runtime names. A fresh `convex dev`
// checkout writes VITE_CONVEX_URL, so keep that standard CLI value as the
// final local-development fallback.
const convexUrl = resolveServerConvexUrl();
const convex = new ConvexHttpClient(convexUrl);

const noteApiKeyUse = createApiKeyUseRecorder((apiKey) =>
  convex.mutation(
    api.apiKeys.mutation.markUsed,
    { apiKey },
    { skipQueue: true },
  ),
);

/**
 * Adapts a Convex HTTP client to a server shared by every request:
 *
 * - Mutations skip the client's queue. It runs one mutation at a time, so one
 *   slow write would hold up every other request on this machine.
 * - A call that succeeds with an `apiKey` argument notes the key's use. Every
 *   key-authenticated route passes its key to Convex that way, which makes the
 *   client the one place that sees them all.
 */
export function sharedServerClient<Client extends object>(
  target: Client,
  note: (apiKey: unknown) => void,
): Client {
  return new Proxy(target, {
    get(_, property) {
      const member: unknown = Reflect.get(target, property);
      if (typeof member !== "function") return member;
      const call = member as (...args: unknown[]) => unknown;
      if (!["query", "mutation", "action"].includes(String(property)))
        return call.bind(target);
      return async (...args: unknown[]) => {
        if (property === "mutation") args[2] ??= { skipQueue: true };
        const result = await call.apply(target, args);
        note((args[1] as { apiKey?: unknown } | undefined)?.apiKey);
        return result;
      };
    },
  });
}

export const client = sharedServerClient(convex, noteApiKeyUse);

interface ApiError {
  code: string;
  message: string;
  actualVersion?: number | null;
  expectedVersion?: number;
  actualDraftRevision?: number | null;
  expectedDraftRevision?: number;
  byteLength?: number;
  maxBytes?: number;
  retryAfterSec?: number;
}

export function handleConvexError(error: unknown): ApiError | null {
  if (error instanceof ConvexError === false) {
    return null;
  }

  // `/v1` is a published contract shipped SDKs decode, so dashboard-scoped
  // payloads keep the generic fallback. See packages/kit/CONVENTION.md.
  const data: unknown = error.data;
  if (
    typeof data === "object" &&
    data !== null &&
    (data as { scope?: unknown }).scope === APP_ERROR_SCOPE
  ) {
    return null;
  }

  return getConvexError(error);
}

function getConvexError(error: ConvexError<string>): ApiError | null {
  // Structured object-shaped error — the mutation/action threw
  // `new ConvexError({ code, message })`. Convex preserves the object
  // shape across the wire (data isn't always a string).
  if (typeof error.data === "object" && error.data !== null) {
    const objectResult = v.safeParse(
      v.object({
        code: v.string(),
        message: v.string(),
        actualVersion: v.optional(v.nullable(v.number())),
        expectedVersion: v.optional(v.number()),
        actualDraftRevision: v.optional(v.nullable(v.number())),
        expectedDraftRevision: v.optional(v.number()),
        byteLength: v.optional(v.number()),
        maxBytes: v.optional(v.number()),
        retryAfterSec: v.optional(v.number()),
      }),
      error.data,
    );
    // The schema is the allow-list: valibot drops every other key.
    if (objectResult.success) return objectResult.output;
    // Fall through to legacy `{ error, message }` shape for backward
    // compat with any callers that didn't migrate to `{ code, message }`.
    const legacyResult = v.safeParse(
      v.object({
        error: v.string(),
        message: v.string(),
      }),
      error.data,
    );
    if (legacyResult.success) {
      return {
        code: legacyResult.output.error,
        message: legacyResult.output.message,
      };
    }
    return null;
  }

  if (typeof error.data !== "string") {
    return null;
  }

  // Legacy structured error — `new ConvexError(JSON.stringify({ error, message }))`.
  // Receipt verification adds `retryAfterSec` when the store was unreachable.
  try {
    const data = JSON.parse(error.data);

    const result = v.safeParse(
      v.object({
        error: v.string(),
        message: v.string(),
        retryAfterSec: v.optional(v.number()),
      }),
      data,
    );

    if (result.success) {
      return {
        code: result.output.error,
        message: result.output.message,
        ...(result.output.retryAfterSec !== undefined
          ? { retryAfterSec: result.output.retryAfterSec }
          : {}),
      };
    }
  } catch {
    // Fall through to the plain-string fallback below.
  }

  // Unstructured error — the mutation/action threw
  // `new ConvexError("some message")`. Treat it as internal so public
  // route layers use their generic 500 fallback instead of exposing
  // arbitrary backend details as client-safe text.
  return null;
}
