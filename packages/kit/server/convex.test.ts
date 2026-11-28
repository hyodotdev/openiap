import { describe, expect, it, vi } from "vitest";
import { ConvexError } from "convex/values";
import { ErrorCode, createError } from "../convex/utils/errors";
import {
  PlayStoreVerificationError,
  createPlayStoreError,
} from "../convex/purchases/errors";

process.env.VITE_KIT_CONVEX_URL ??= "https://placeholder.convex.cloud";

const { handleConvexError, sharedServerClient, resolveServerConvexUrl } =
  await import("./convex");

describe("sharedServerClient", () => {
  function wrapped() {
    const note = vi.fn();
    const target = {
      url: "https://example.convex.cloud",
      query: vi.fn(async (_reference: string, args?: object) => args ?? null),
      mutation: vi.fn(async (..._args: unknown[]) => null),
      action: vi.fn(async () => {
        throw new Error("rejected");
      }),
      setAuth(this: unknown) {
        return this;
      },
    };
    return { client: sharedServerClient(target, note), note, target };
  }

  it("notes the key of a call that succeeds", async () => {
    const { client, note } = wrapped();

    await expect(client.query("fn", { apiKey: "key" })).resolves.toEqual({
      apiKey: "key",
    });

    expect(note).toHaveBeenCalledExactlyOnceWith("key");
  });

  it("notes nothing for a call that fails", async () => {
    const { client, note } = wrapped();

    await expect(client.action()).rejects.toThrow("rejected");

    expect(note).not.toHaveBeenCalled();
  });

  it("sends mutations past the client's queue unless the caller chose", async () => {
    const { client, target } = wrapped();

    await client.mutation("fn", { name: "a" });
    await client.mutation("fn");
    await client.mutation("fn", {}, { skipQueue: false });

    expect(target.mutation.mock.calls).toEqual([
      ["fn", { name: "a" }, { skipQueue: true }],
      ["fn", undefined, { skipQueue: true }],
      ["fn", {}, { skipQueue: false }],
    ]);
  });

  it("leaves other members bound to the client", () => {
    const { client, target } = wrapped();

    expect(client.url).toBe(target.url);
    expect(client.setAuth()).toBe(target);
  });
});

describe("resolveServerConvexUrl", () => {
  it("uses the Convex CLI variable for local development", () => {
    expect(
      resolveServerConvexUrl({
        VITE_CONVEX_URL: "http://127.0.0.1:3210",
      }),
    ).toBe("http://127.0.0.1:3210");
  });

  it("prefers explicit production server configuration", () => {
    expect(
      resolveServerConvexUrl({
        VITE_KIT_CONVEX_URL: "https://build.convex.cloud",
        CONVEX_URL: "https://runtime.convex.cloud",
        VITE_CONVEX_URL: "http://127.0.0.1:3210",
      }),
    ).toBe("https://build.convex.cloud");
  });

  it("rejects an unconfigured environment", () => {
    expect(() => resolveServerConvexUrl({})).toThrow(
      "run `convex dev` to generate VITE_CONVEX_URL",
    );
  });
});

describe("handleConvexError", () => {
  it("returns structured ConvexError payloads", () => {
    expect(
      handleConvexError(
        new ConvexError({
          code: "INVALID_API_KEY",
          message: "Invalid API key",
        }),
      ),
    ).toEqual({
      code: "INVALID_API_KEY",
      message: "Invalid API key",
    });
  });

  it("preserves a structured retry hint", () => {
    expect(
      handleConvexError(
        new ConvexError({
          code: "RATE_LIMITED",
          message: "Too many verification requests",
          retryAfterSec: 2,
        }),
      ),
    ).toEqual({
      code: "RATE_LIMITED",
      message: "Too many verification requests",
      retryAfterSec: 2,
    });
  });

  it("returns legacy JSON ConvexError payloads", () => {
    expect(
      handleConvexError(
        new ConvexError(
          JSON.stringify({
            error: "INVALID_API_KEY",
            message: "Invalid API key",
          }),
        ),
      ),
    ).toEqual({
      code: "INVALID_API_KEY",
      message: "Invalid API key",
    });
  });

  it("preserves safe client-payload conflict details", () => {
    expect(
      handleConvexError(
        new ConvexError({
          code: "CLIENT_PAYLOAD_VERSION_CONFLICT",
          message: "Client payload was changed by another request",
          expectedVersion: 0,
          actualVersion: 4,
        }),
      ),
    ).toEqual({
      code: "CLIENT_PAYLOAD_VERSION_CONFLICT",
      message: "Client payload was changed by another request",
      expectedVersion: 0,
      actualVersion: 4,
    });
  });

  it("names draft revisions in a draft conflict", () => {
    expect(
      handleConvexError(
        new ConvexError({
          code: "CLIENT_PAYLOAD_DRAFT_CONFLICT",
          message: "Client payload draft was changed by another request",
          expectedDraftRevision: 1,
          actualDraftRevision: 2,
          // Not on the allow-list, so it stays server-side.
          internalDetail: "drafts_1",
        }),
      ),
    ).toEqual({
      code: "CLIENT_PAYLOAD_DRAFT_CONFLICT",
      message: "Client payload draft was changed by another request",
      expectedDraftRevision: 1,
      actualDraftRevision: 2,
    });
  });

  it("never returns Play upstream or Convex internals, and marks only outages temporary", () => {
    const socketHangUp = Object.assign(
      new Error(
        "request to https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.acme/purchases/products/x/tokens/TOKEN123 failed, reason: socket hang up",
      ),
      { code: "ECONNRESET" },
    );
    const outage = handleConvexError(
      new PlayStoreVerificationError(createPlayStoreError(socketHangUp)),
    );
    const internal = handleConvexError(
      new PlayStoreVerificationError(
        new Error(
          'Documents read from or written to the "purchases" table changed while this mutation was being run and on every subsequent retry. A call to "purchases/internal:saveReceiptInternal" changed the document with ID "k57abc".',
        ),
      ),
    );
    const rejected = handleConvexError(
      new PlayStoreVerificationError(
        createPlayStoreError(
          Object.assign(new Error("Invalid Value"), { code: 400 }),
        ),
      ),
    );

    for (const error of [outage, internal, rejected]) {
      expect(error?.code).toBe("PLAY_STORE_VERIFICATION_ERROR");
      expect(error?.message).not.toMatch(/TOKEN123|googleapis|internal\.|OCC/);
    }
    expect(outage?.retryAfterSec).toBe(5);
    // A Convex write conflict retried out is temporary.
    expect(internal?.retryAfterSec).toBe(5);
    // Everything else stays permanent, or every verify would 503 forever.
    for (const permanent of [
      new ConvexError("Project not found"),
      new TypeError("x"),
      Object.assign(new Error("error:1E08010C:DECODER routines::unsupported"), {
        code: "ERR_OSSL_UNSUPPORTED",
      }),
      new Error(
        "ArgumentValidationError: Object is missing the required field `projectId`.",
      ),
    ]) {
      expect(
        handleConvexError(new PlayStoreVerificationError(permanent)),
      ).not.toHaveProperty("retryAfterSec");
    }
    expect(rejected).not.toHaveProperty("retryAfterSec");
    expect(rejected?.message).toContain("HTTP 400");
  });

  it("does not expose unstructured ConvexError strings", () => {
    expect(handleConvexError(new ConvexError("internal backend detail"))).toBe(
      null,
    );
  });

  // Every Convex function /v1 calls can throw AppError; none may reach the body.
  it("does not expose dashboard-scoped AppError payloads", () => {
    for (const code of [
      ErrorCode.PROJECT_NOT_FOUND,
      ErrorCode.PRODUCT_NOT_FOUND,
      ErrorCode.API_KEY_NOT_FOUND,
      ErrorCode.API_KEY_INVALID,
    ])
      expect(handleConvexError(createError(code))).toBe(null);
    expect(
      handleConvexError(
        createError(ErrorCode.INVALID_INPUT, "Sync job not found"),
      ),
    ).toBe(null);
  });
});
