import {
  Environment,
  NotificationTypeV2,
  SignedDataVerifier,
} from "@apple/app-store-server-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ingestAppleAsnIOS as registeredIngest,
  mapPreviewEnvironment,
} from "./apple";
import { withVerificationSource } from "../purchases/verificationSource";
import { testableFunction } from "../test.setup";

const ingestHandler = testableFunction(registeredIngest)._handler;
// Signs each call the way the Bun edge does.
const ingest = (
  ctx: unknown,
  args: { apiKey: string; signedPayload: string },
) => ingestHandler(ctx, withVerificationSource("webhook", args));

beforeEach(() => {
  vi.stubEnv("IAPKIT_VERIFICATION_SOURCE_SECRET", "a".repeat(64));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("ingestAppleAsnIOS source", () => {
  const args = { apiKey: "fixture_key", signedPayload: "e30.e30.fixture" };

  it("rejects an unsigned or altered direct call before any parsing", async () => {
    const runQuery = vi.fn();
    const verify = vi.spyOn(
      SignedDataVerifier.prototype,
      "verifyAndDecodeNotification",
    );
    await expect(ingestHandler({ runQuery }, args)).rejects.toThrow(
      "Webhook source authentication failed.",
    );
    await expect(
      ingestHandler(
        { runQuery },
        {
          ...withVerificationSource("webhook", args),
          signedPayload: "e30.e30.other",
        },
      ),
    ).rejects.toThrow("Webhook source authentication failed.");
    expect(runQuery).not.toHaveBeenCalled();
    expect(verify).not.toHaveBeenCalled();
  });

  it("fails closed when the source secret is unset", async () => {
    const signed = withVerificationSource("webhook", args);
    vi.stubEnv("IAPKIT_VERIFICATION_SOURCE_SECRET", undefined);
    const runQuery = vi.fn();
    await expect(ingestHandler({ runQuery }, signed)).rejects.toThrow(
      "Webhook source authentication failed.",
    );
    expect(runQuery).not.toHaveBeenCalled();
  });

  it("rejects an oversize signedPayload", async () => {
    const runQuery = vi.fn();
    await expect(
      ingest(
        { runQuery },
        { ...args, signedPayload: "x".repeat(256 * 1024 + 1) },
      ),
    ).rejects.toThrow("Webhook payload is too large");
    expect(runQuery).not.toHaveBeenCalled();
  });
});

// The environment is read from the notification before its signature is
// checked, so it decides whether the signature is checked at all: the Apple
// library returns the decoded JWT unverified under XCODE and LOCAL_TESTING.
// Anything a caller can put in the payload must still require a real signature.
describe("mapPreviewEnvironment", () => {
  it("maps the two environments Apple signs", () => {
    expect(mapPreviewEnvironment("Sandbox")).toBe(Environment.SANDBOX);
    expect(mapPreviewEnvironment("Production")).toBe(Environment.PRODUCTION);
  });

  it.each(["Xcode", "LocalTesting", "XCODE", undefined, "", "anything"])(
    "never selects an unverified environment for %s",
    (claimed) => {
      const resolved = mapPreviewEnvironment(claimed);
      expect(resolved).not.toBe(Environment.XCODE);
      expect(resolved).not.toBe(Environment.LOCAL_TESTING);
    },
  );
});

describe("Apple notification evidence dates", () => {
  it.each([NotificationTypeV2.DID_RENEW, NotificationTypeV2.REFUND])(
    "preserves transaction dates through %s ingestion",
    async (notificationType) => {
      const purchaseDate = Date.parse("2026-01-01T00:00:00Z");
      const revocationDate = Date.parse("2026-01-20T00:00:00Z");
      const signedDate = Date.parse("2026-01-21T00:00:00Z");
      const jws = (value: unknown) =>
        `e30.${Buffer.from(JSON.stringify(value)).toString("base64url")}.fixture`;
      const payload = {
        notificationType,
        notificationUUID: `fixture_${notificationType}`,
        signedDate,
        data: {
          environment: Environment.SANDBOX,
          bundleId: "dev.openiap.test",
          signedTransactionInfo: jws({
            originalTransactionId: "original_fixture",
            transactionId: "transaction_fixture",
            type: "Auto-Renewable Subscription",
            productId: "premium",
            purchaseDate,
            expiresDate: Date.parse("2026-02-01T00:00:00Z"),
            ...(notificationType === NotificationTypeV2.REFUND
              ? { revocationDate }
              : {}),
          }),
        },
      };
      vi.spyOn(
        SignedDataVerifier.prototype,
        "verifyAndDecodeNotification",
      ).mockResolvedValue(payload);
      const runMutation = vi
        .fn()
        .mockResolvedValueOnce({ eventId: "event_fixture", deduped: false })
        .mockResolvedValueOnce({ active: true });

      await ingest(
        {
          runQuery: vi.fn().mockResolvedValue({
            _id: "project_fixture",
            iosBundleId: "dev.openiap.test",
            iosAppAppleId: 123,
            iosAppStoreIssuerId: "fixture_issuer",
            iosAppStoreKeyId: "fixture_key",
          }),
          runMutation,
        },
        { apiKey: "fixture_key", signedPayload: jws(payload) },
      );

      expect(runMutation.mock.calls[0]?.[1]?.event).toMatchObject({
        purchaseDate,
        occurredAt: signedDate,
        ...(notificationType === NotificationTypeV2.REFUND
          ? { revocationDate }
          : {}),
      });
    },
  );
});

describe("Apple external purchase token notifications", () => {
  it("records the token's own dates and type for an unreported token", async () => {
    const tokenCreationDate = Date.parse("2026-01-01T00:00:00Z");
    const tokenExpirationDate = Date.parse("2026-01-31T00:00:00Z");
    const project = {
      _id: "project_fixture",
      iosBundleId: "dev.openiap.test",
      iosAppAppleId: 123,
      iosAppStoreIssuerId: "fixture_issuer",
      iosAppStoreKeyId: "fixture_key",
    };
    vi.stubEnv(
      "IAPKIT_EXTERNAL_CHECKOUTS_CONFIG",
      JSON.stringify({
        integrations: [
          { id: "stripe", projectId: project._id, environment: "sandbox" },
        ],
        profiles: [
          {
            id: "apple-jp",
            integrationId: "stripe",
            store: "apple",
            appId: project.iosBundleId,
            regions: ["JP"],
          },
        ],
      }),
    );
    const token = {
      externalPurchaseId: "SANDBOX_custom",
      tokenCreationDate,
      tokenExpirationDate,
      tokenType: "SERVICES",
      appAppleId: project.iosAppAppleId,
      bundleId: project.iosBundleId,
    };
    const payload = {
      notificationType: "EXTERNAL_PURCHASE_TOKEN",
      subtype: "UNREPORTED",
      notificationUUID: "fixture_token",
      signedDate: Date.parse("2026-02-01T00:00:00Z"),
      externalPurchaseToken: token,
    };
    vi.spyOn(
      SignedDataVerifier.prototype,
      "verifyAndDecodeNotification",
    ).mockResolvedValue(payload);
    const runMutation = vi.fn().mockResolvedValue({ deduped: false });
    const jws = `e30.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.fixture`;

    await expect(
      ingest(
        { runQuery: vi.fn().mockResolvedValue(project), runMutation },
        { apiKey: "fixture_key", signedPayload: jws },
      ),
    ).resolves.toEqual({ type: "EXTERNAL_PURCHASE_TOKEN", deduped: false });
    expect(runMutation).toHaveBeenCalledTimes(1);
    expect(runMutation.mock.calls[0][1]).toEqual({
      projectId: project._id,
      profileId: "apple-jp",
      externalId: token.externalPurchaseId,
      createdAt: tokenCreationDate,
      expiresAt: tokenExpirationDate,
      tokenType: "SERVICES",
    });
  });
});
