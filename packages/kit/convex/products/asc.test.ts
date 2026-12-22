import { createHash } from "node:crypto";

import { getFunctionName } from "convex/server";
import { describe, expect, it, vi } from "vitest";

import type { Id } from "../_generated/dataModel";
import { testableFunction } from "../test.setup";
import {
  ProductSyncCancelledError,
  ascPriceStartAttributes,
  pushAscReviewLocalizations,
  syncAscReviewLocalization,
  ascCustomerPriceToMicros,
  createAscAppStoreRefCheck,
  createAscReviewEligibilityLoader,
  getAscReviewFinalizeDisposition,
  mapAscReviewProductType,
  mapAscOfferDurationToIso,
  mapAscOfferKind,
  mapBillingPeriodToAsc,
  parseIntroOffers,
  pickActivePriceRow,
  pickPricePointIdMatching,
  relativizeAscPath,
  runProductSyncIOS,
  shouldMarkAscReviewSubmissionOutcomePushed,
} from "./asc";
import type { AscReviewVersionItem } from "./ascReview";

vi.mock("./jwt", () => ({ mintAscJwt: () => "asc-token" }));

type EligibilityClient = Parameters<
  typeof createAscReviewEligibilityLoader
>[0]["client"];

function createEligibilityClient() {
  return {
    listInAppPurchases: vi
      .fn<EligibilityClient["listInAppPurchases"]>()
      .mockResolvedValue({ data: [] }),
    listInAppPurchaseVersions: vi
      .fn<EligibilityClient["listInAppPurchaseVersions"]>()
      .mockResolvedValue({ data: [] }),
    listSubscriptionGroups: vi
      .fn<EligibilityClient["listSubscriptionGroups"]>()
      .mockResolvedValue({ data: [] }),
    listSubscriptionsInGroup: vi
      .fn<EligibilityClient["listSubscriptionsInGroup"]>()
      .mockResolvedValue({ data: [] }),
    listSubscriptionGroupVersions: vi
      .fn<EligibilityClient["listSubscriptionGroupVersions"]>()
      .mockResolvedValue({ data: [] }),
    listSubscriptionVersions: vi
      .fn<EligibilityClient["listSubscriptionVersions"]>()
      .mockResolvedValue({ data: [] }),
  };
}

function reviewItem(
  productType: AscReviewVersionItem["productType"],
  overrides: Partial<AscReviewVersionItem> = {},
): AscReviewVersionItem {
  return {
    productId: `local-${productType}`,
    storeRef: `store-${productType}`,
    kind: productType === "Subscription" ? "subscription" : "iap",
    productType,
    versionId: `version-${productType}`,
    ...overrides,
  };
}

describe("createAscReviewEligibilityLoader", () => {
  it("checks only matching IAP histories for a Consumable candidate", async () => {
    const client = createEligibilityClient();
    client.listInAppPurchases.mockResolvedValue({
      data: [
        {
          id: "consumable-history",
          type: "inAppPurchases",
          attributes: {
            inAppPurchaseType: "CONSUMABLE",
            state: "READY_TO_SUBMIT",
          },
        },
        {
          id: "unrelated-non-consumable",
          type: "inAppPurchases",
          attributes: {
            inAppPurchaseType: "NON_CONSUMABLE",
            state: "READY_TO_SUBMIT",
          },
        },
      ],
    });
    client.listInAppPurchaseVersions.mockResolvedValue({
      data: [
        {
          id: "consumable-approved-version",
          attributes: { state: "APPROVED" },
        },
      ],
    });
    const loader = createAscReviewEligibilityLoader({
      client,
      appId: "app-1",
      checkCancelled: vi.fn(async () => undefined),
    });

    await expect(loader.getActions(reviewItem("Consumable"))).resolves.toEqual(
      [],
    );
    expect(client.listSubscriptionGroups).not.toHaveBeenCalled();
    expect(client.listSubscriptionsInGroup).not.toHaveBeenCalled();
    expect(client.listSubscriptionGroupVersions).not.toHaveBeenCalled();
    expect(client.listSubscriptionVersions).not.toHaveBeenCalled();
    expect(client.listInAppPurchaseVersions).toHaveBeenCalledTimes(1);
    expect(client.listInAppPurchaseVersions).toHaveBeenCalledWith(
      "consumable-history",
    );
    expect(client.listInAppPurchaseVersions).not.toHaveBeenCalledWith(
      "unrelated-non-consumable",
    );
  });

  it("uses an approved parent without loading any IAP version history", async () => {
    const client = createEligibilityClient();
    client.listInAppPurchases.mockResolvedValue({
      data: [
        {
          id: "approved-consumable",
          type: "inAppPurchases",
          attributes: {
            inAppPurchaseType: "CONSUMABLE",
            state: "APPROVED",
          },
        },
        {
          id: "draft-consumable",
          type: "inAppPurchases",
          attributes: {
            inAppPurchaseType: "CONSUMABLE",
            state: "READY_TO_SUBMIT",
          },
        },
      ],
    });
    const loader = createAscReviewEligibilityLoader({
      client,
      appId: "app-1",
      checkCancelled: vi.fn(async () => undefined),
    });

    await expect(loader.getActions(reviewItem("Consumable"))).resolves.toEqual(
      [],
    );
    expect(client.listInAppPurchaseVersions).not.toHaveBeenCalled();
  });

  it("stops scheduling later history candidates after a bounded concurrent match", async () => {
    const client = createEligibilityClient();
    client.listInAppPurchases.mockResolvedValue({
      data: Array.from({ length: 6 }, (_, index) => ({
        id: `consumable-${index + 1}`,
        type: "inAppPurchases" as const,
        attributes: {
          inAppPurchaseType: "CONSUMABLE",
          state: "READY_TO_SUBMIT",
        },
      })),
    });
    client.listInAppPurchaseVersions.mockImplementation(async (id) => ({
      data:
        id === "consumable-1"
          ? [{ id: "approved-history", attributes: { state: "APPROVED" } }]
          : [],
    }));
    const loader = createAscReviewEligibilityLoader({
      client,
      appId: "app-1",
      checkCancelled: vi.fn(async () => undefined),
    });

    await expect(loader.getActions(reviewItem("Consumable"))).resolves.toEqual(
      [],
    );
    expect(client.listInAppPurchaseVersions).toHaveBeenCalledTimes(3);
    expect(
      client.listInAppPurchaseVersions.mock.calls.map(([id]) => id),
    ).toEqual(["consumable-1", "consumable-2", "consumable-3"]);
  });

  it("reuses type, group, subscription, and history caches across repeated checks", async () => {
    const client = createEligibilityClient();
    client.listSubscriptionGroups.mockResolvedValue({
      data: [
        {
          id: "group-pro",
          type: "subscriptionGroups",
          attributes: { referenceName: "Pro" },
        },
      ],
    });
    client.listSubscriptionsInGroup.mockResolvedValue({
      data: [
        {
          id: "approved-subscription",
          type: "subscriptions",
          attributes: { state: "APPROVED" },
        },
      ],
    });
    client.listSubscriptionGroupVersions.mockResolvedValue({
      data: [
        {
          id: "approved-group-version",
          type: "subscriptionGroupVersions",
          attributes: { state: "APPROVED" },
        },
      ],
    });
    const loader = createAscReviewEligibilityLoader({
      client,
      appId: "app-1",
      checkCancelled: vi.fn(async () => undefined),
    });

    await expect(
      loader.getActions(
        reviewItem("Subscription", {
          productId: "local-sub-one",
          subscriptionGroupId: "group-pro",
        }),
      ),
    ).resolves.toEqual([]);
    await expect(
      loader.getActions(
        reviewItem("Subscription", {
          productId: "local-sub-two",
          subscriptionGroupId: "group-pro",
        }),
      ),
    ).resolves.toEqual([]);

    expect(client.listSubscriptionGroups).toHaveBeenCalledTimes(1);
    expect(client.listSubscriptionsInGroup).toHaveBeenCalledTimes(1);
    expect(client.listSubscriptionsInGroup).toHaveBeenCalledWith("group-pro");
    expect(client.listSubscriptionGroupVersions).toHaveBeenCalledTimes(1);
    expect(client.listSubscriptionGroupVersions).toHaveBeenCalledWith(
      "group-pro",
    );
    expect(client.listSubscriptionVersions).not.toHaveBeenCalled();
  });

  it("checks the target subscription group exactly without loading unrelated group versions", async () => {
    const client = createEligibilityClient();
    client.listSubscriptionGroups.mockResolvedValue({
      data: [
        {
          id: "group-approved-elsewhere",
          type: "subscriptionGroups",
          attributes: { referenceName: "Elsewhere" },
        },
        {
          id: "group-target",
          type: "subscriptionGroups",
          attributes: { referenceName: "Target" },
        },
      ],
    });
    client.listSubscriptionsInGroup.mockImplementation(async (groupId) => ({
      data:
        groupId === "group-approved-elsewhere"
          ? [
              {
                id: "approved-subscription",
                type: "subscriptions" as const,
                attributes: { state: "APPROVED" },
              },
            ]
          : [
              {
                id: "target-draft-subscription",
                type: "subscriptions" as const,
                attributes: { state: "READY_TO_SUBMIT" },
              },
            ],
    }));
    client.listSubscriptionGroupVersions.mockImplementation(
      async (groupId) => ({
        data:
          groupId === "group-approved-elsewhere"
            ? [
                {
                  id: "unrelated-approved-group-version",
                  type: "subscriptionGroupVersions" as const,
                  attributes: { state: "APPROVED" },
                },
              ]
            : [],
      }),
    );
    const loader = createAscReviewEligibilityLoader({
      client,
      appId: "app-1",
      checkCancelled: vi.fn(async () => undefined),
    });

    await expect(
      loader.getActions(
        reviewItem("Subscription", {
          subscriptionGroupId: "group-target",
        }),
      ),
    ).resolves.toMatchObject([
      {
        code: "subscription_group_required",
        productId: "local-Subscription",
      },
    ]);
    expect(client.listSubscriptionGroupVersions).toHaveBeenCalledTimes(1);
    expect(client.listSubscriptionGroupVersions).toHaveBeenCalledWith(
      "group-target",
    );
    expect(client.listSubscriptionGroupVersions).not.toHaveBeenCalledWith(
      "group-approved-elsewhere",
    );
  });
});

// Secur0 #4509: the ASC team key reaches every app on the team, so push-sync
// must not edit or delete a storeRef listed under another app.
describe("createAscAppStoreRefCheck", () => {
  function appClient() {
    const client = createEligibilityClient();
    client.listInAppPurchases.mockResolvedValue({
      data: [{ id: "iap-own", type: "inAppPurchases", attributes: {} }],
    });
    client.listSubscriptionGroups.mockResolvedValue({
      data: [{ id: "group-own", type: "subscriptionGroups", attributes: {} }],
    });
    client.listSubscriptionsInGroup.mockResolvedValue({
      data: [{ id: "sub-own", type: "subscriptions", attributes: {} }],
    });
    return client;
  }

  it("accepts resources listed under the project's app", async () => {
    const client = appClient();
    const owns = createAscAppStoreRefCheck({ client, appId: "app-1" });
    await expect(owns("iap", "iap-own")).resolves.toBe(true);
    await expect(owns("subscription", "sub-own")).resolves.toBe(true);
    expect(client.listInAppPurchases).toHaveBeenCalledWith("app-1");
    expect(client.listSubscriptionGroups).toHaveBeenCalledWith("app-1");
  });

  it("refuses another app's resource and a mismatched kind", async () => {
    const owns = createAscAppStoreRefCheck({
      client: appClient(),
      appId: "app-1",
    });
    await expect(owns("iap", "iap-other-app")).resolves.toBe(false);
    await expect(owns("subscription", "sub-other-app")).resolves.toBe(false);
    await expect(owns("subscription", "iap-own")).resolves.toBe(false);
  });

  it("lists each catalog once per sync", async () => {
    const client = appClient();
    const owns = createAscAppStoreRefCheck({ client, appId: "app-1" });
    await Promise.all([
      owns("iap", "iap-own"),
      owns("iap", "iap-other-app"),
      owns("subscription", "sub-own"),
      owns("subscription", "sub-other-app"),
    ]);
    expect(client.listInAppPurchases).toHaveBeenCalledTimes(1);
    expect(client.listSubscriptionGroups).toHaveBeenCalledTimes(1);
    expect(client.listSubscriptionsInGroup).toHaveBeenCalledTimes(1);
  });

  it("lists again after a failed lookup, so one ASC error fails one row", async () => {
    const client = appClient();
    client.listInAppPurchases.mockRejectedValueOnce(new Error("ASC 503"));
    const owns = createAscAppStoreRefCheck({ client, appId: "app-1" });
    await expect(owns("iap", "iap-own")).rejects.toThrow("ASC 503");
    await expect(owns("iap", "iap-own")).resolves.toBe(true);
    expect(client.listInAppPurchases).toHaveBeenCalledTimes(2);
  });
});

describe("iOS push-sync storeRef ownership", () => {
  type Row = Record<string, unknown> & { productId: string };

  async function runPushSync(options: {
    catalog: Record<string, unknown>;
    removals: Row[];
    drafts?: Row[];
    dryRun?: boolean;
    screenshot?: Record<string, unknown>;
  }) {
    const requests: Array<{ method: string; path: string; body: string }> = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const method = init?.method ?? "GET";
      const url = input instanceof Request ? input.url : input.toString();
      const path = url.replace("https://api.appstoreconnect.apple.com", "");
      const body = typeof init?.body === "string" ? init.body : "";
      requests.push({ method, path, body });
      const canned = options.catalog[`${method} ${path}`];
      if (canned instanceof Response) return canned;
      if (method === "DELETE") return new Response(null, { status: 204 });
      return Response.json(
        canned ??
          (method === "GET"
            ? { data: [] }
            : { data: { id: "created", attributes: {} } }),
      );
    });
    const writes: Array<{ name: string; args: Record<string, unknown> }> = [];
    const ctx = {
      storage: { get: async () => new Blob(["p8"]) },
      runQuery: async (ref: Parameters<typeof getFunctionName>[0]) => {
        switch (getFunctionName(ref)) {
          case "products/jobs:getJobForWorker":
            return {
              status: "queued",
              projectId: "project",
              direction: "push",
              dryRun: options.dryRun ?? false,
            };
          case "projects/internal:getProjectById":
            return {
              _id: "project",
              iosBundleId: "dev.test",
              iosAppAppleId: "app-1",
              iosAscKeyId: "key",
            };
          case "files/internal:getAppleP8KeyFile":
            return { storageId: "p8" };
          case "products/sync:listRemovedIosProducts":
            return options.removals;
          case "products/sync:listDraftIosProducts":
            return options.drafts ?? [];
          case "files/internal:getAppleReviewScreenshotByProjectInternal":
            return options.screenshot ?? null;
          case "products/jobs:isCancelRequested":
            return null;
          default:
            throw new Error(`Unexpected query: ${getFunctionName(ref)}`);
        }
      },
      runMutation: async (
        ref: Parameters<typeof getFunctionName>[0],
        args: Record<string, unknown>,
      ) => {
        const name = getFunctionName(ref);
        writes.push({ name, args });
        if (name === "products/jobs:markJobRunning")
          return Date.now() + 600_000;
        return name === "products/sync:deleteRemovedProductRow";
      },
    };

    try {
      await testableFunction(runProductSyncIOS)._handler(ctx, {
        jobId: "job" as Id<"productSyncJobs">,
      });
    } finally {
      vi.restoreAllMocks();
    }
    return {
      requests,
      deletedRows: writes
        .filter((w) => w.name === "products/sync:deleteRemovedProductRow")
        .map((w) => w.args.productId),
      failures: writes.find((w) => w.name === "products/jobs:markJobSucceeded")
        ?.args.failures,
      manualActions: writes.find(
        (w) => w.name === "products/jobs:markJobSucceeded",
      )?.args.manualActions,
      pushedRows: writes
        .filter((w) => w.name === "products/sync:markPushed")
        .map((w) => w.args),
      plannedWrites: writes.find(
        (w) => w.name === "products/jobs:markJobSucceeded",
      )?.args.plannedWrites,
    };
  }

  describe("a review step only a person can finish", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const screenshot = {
      fileId: "file",
      fileName: "shot.jpg",
      fileType: "image/jpeg",
      fileSize: jpeg.byteLength,
      storageUrl: "https://files.test/shot.jpg",
    };
    const withScreenshot = () => ({
      "GET https://files.test/shot.jpg": new Response(jpeg),
      "GET /v2/inAppPurchases/iap-own/appStoreReviewScreenshot": {
        data: {
          id: "shot",
          attributes: {
            sourceFileChecksum: createHash("md5").update(jpeg).digest("hex"),
            assetDeliveryState: { state: "COMPLETE" },
          },
        },
      },
    });

    it.each([
      {
        name: "another submission holds the version",
        versionState: "READY_FOR_REVIEW",
        code: "review_submission_conflict",
      },
      {
        name: "the first product needs an app version",
        versionState: "PREPARE_FOR_SUBMISSION",
        code: "app_version_required",
        screenshot,
        catalog: withScreenshot,
      },
      {
        name: "App Store Connect refuses the submission",
        versionState: "PREPARE_FOR_SUBMISSION",
        iapState: "APPROVED",
        code: "review_submission_conflict",
        screenshot,
        catalog: () => ({
          ...withScreenshot(),
          "POST /v1/reviewSubmissions": Response.json(
            {
              errors: [
                {
                  status: "409",
                  detail: "A review submission is already active",
                },
              ],
            },
            { status: 409 },
          ),
        }),
      },
    ])("keeps the row for the next push when $name", async (scenario) => {
      const iap = {
        id: "iap-own",
        attributes: {
          productId: "coins",
          inAppPurchaseType: "CONSUMABLE",
          state: scenario.iapState,
        },
      };
      const { failures, manualActions, pushedRows } = await runPushSync({
        screenshot: scenario.screenshot,
        catalog: {
          "GET /v1/apps/app-1/inAppPurchasesV2?limit=200": { data: [iap] },
          "GET /v2/inAppPurchases/iap-own": { data: iap },
          "GET /v2/inAppPurchases/iap-own/versions?limit=200": {
            data: [
              { id: "version", attributes: { state: scenario.versionState } },
            ],
          },
          "GET /v1/inAppPurchaseVersions/version/localizations?limit=200": {
            data: [
              {
                id: "en",
                attributes: {
                  locale: "en-US",
                  name: "Coins",
                  description: "Coins",
                },
              },
            ],
          },
          ...scenario.catalog?.(),
        },
        removals: [],
        drafts: [
          {
            productId: "coins",
            type: "Consumable",
            title: "Coins",
            state: "Draft",
            storeRef: "iap-own",
            updatedAt: 7,
          },
        ],
      });

      expect(failures).toEqual([]);
      expect(manualActions).toEqual([
        expect.objectContaining({ productId: "coins", code: scenario.code }),
      ]);
      expect(pushedRows).toEqual([
        {
          projectId: "project",
          productId: "coins",
          platform: "IOS",
          storeRef: "iap-own",
          pushedUpdatedAt: 7,
          needsManualReview: true,
        },
      ]);
    });
  });

  it("previews only the deletions the live sync would send", async () => {
    const { requests, deletedRows, plannedWrites } = await runPushSync({
      dryRun: true,
      catalog: {
        "GET /v1/apps/app-1/inAppPurchasesV2?limit=200": {
          data: [{ id: "iap-own-removed" }],
        },
      },
      removals: [
        {
          productId: "own.removed",
          type: "Consumable",
          storeRef: "iap-own-removed",
        },
        {
          productId: "taken.removed",
          type: "Consumable",
          storeRef: "iap-other-app",
        },
      ],
    });

    expect(requests.filter((r) => r.method !== "GET")).toEqual([]);
    expect(deletedRows).toEqual([]);
    expect(plannedWrites).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          productId: "own.removed",
          step: "delete in-app purchase",
        }),
        expect.objectContaining({
          productId: "taken.removed",
          step: "delete local product row",
        }),
      ]),
    );
  });

  it("never edits, prices or deletes another app's storeRef", async () => {
    const draft = { state: "Draft", priceAmountMicros: 990_000 } as const;
    const { requests, deletedRows, failures } = await runPushSync({
      catalog: {
        "GET /v1/apps/app-1/inAppPurchasesV2?limit=200": {
          data: [{ id: "iap-own" }, { id: "iap-own-removed" }],
        },
        "GET /v1/apps/app-1/subscriptionGroups?limit=200": {
          data: [{ id: "group-own" }],
        },
        "GET /v1/subscriptionGroups/group-own/subscriptions?limit=200": {
          data: [{ id: "sub-own" }, { id: "sub-own-removed" }],
        },
      },
      removals: [
        {
          productId: "own.removed",
          type: "Consumable",
          storeRef: "iap-own-removed",
        },
        {
          productId: "own.sub.removed",
          type: "Subscription",
          storeRef: "sub-own-removed",
        },
        {
          productId: "iap.removed",
          type: "Consumable",
          storeRef: "iap-other-app",
        },
        {
          productId: "sub.removed",
          type: "Subscription",
          storeRef: "sub-other-app",
        },
      ],
      drafts: [
        {
          ...draft,
          productId: "iap.own",
          type: "NonConsumable",
          title: "Own",
          storeRef: "iap-own",
        },
        {
          ...draft,
          productId: "iap.taken",
          type: "NonConsumable",
          title: "Taken",
          storeRef: "iap-other-app",
        },
        {
          ...draft,
          productId: "sub.own",
          type: "Subscription",
          title: "Own",
          storeRef: "sub-own",
          subscriptionGroupName: "Premium",
          billingPeriod: "P1M",
        },
        {
          ...draft,
          productId: "sub.taken",
          type: "Subscription",
          title: "Taken",
          storeRef: "sub-other-app",
          subscriptionGroupName: "Premium",
          billingPeriod: "P1M",
        },
      ],
    });

    expect(
      requests.filter((r) => `${r.path} ${r.body}`.includes("other-app")),
    ).toEqual([]);
    expect(requests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: "PATCH",
          path: "/v2/inAppPurchases/iap-own",
        }),
        expect.objectContaining({
          method: "PATCH",
          path: "/v1/subscriptions/sub-own",
        }),
        expect.objectContaining({
          method: "DELETE",
          path: "/v2/inAppPurchases/iap-own-removed",
        }),
        expect.objectContaining({
          method: "DELETE",
          path: "/v1/subscriptions/sub-own-removed",
        }),
      ]),
    );
    expect(deletedRows).toEqual([
      "own.removed",
      "own.sub.removed",
      "iap.removed",
      "sub.removed",
    ]);
    expect(failures).toEqual(
      expect.arrayContaining([
        {
          productId: "iap.taken",
          reason:
            "storeRef=iap-other-app is not an in-app purchase of App Store app app-1",
        },
        {
          productId: "sub.taken",
          reason:
            "storeRef=sub-other-app is not a subscription of App Store app app-1",
        },
      ]),
    );
    expect(failures).not.toContainEqual(
      expect.objectContaining({
        productId: expect.stringContaining("(delete)"),
      }),
    );
  });

  it("keeps the row when the ownership lookup fails, dropping it only on a DELETE 404", async () => {
    const notFound = () =>
      Response.json(
        { errors: [{ status: "404", detail: "not found" }] },
        { status: 404 },
      );
    const { requests, deletedRows, failures } = await runPushSync({
      catalog: {
        "GET /v1/apps/app-1/inAppPurchasesV2?limit=200": notFound(),
        "GET /v1/apps/app-1/subscriptionGroups?limit=200": {
          data: [{ id: "group-own" }],
        },
        "GET /v1/subscriptionGroups/group-own/subscriptions?limit=200": {
          data: [{ id: "sub-gone" }],
        },
        "DELETE /v1/subscriptions/sub-gone": notFound(),
      },
      removals: [
        { productId: "iap.removed", type: "Consumable", storeRef: "iap-own" },
        {
          productId: "sub.removed",
          type: "Subscription",
          storeRef: "sub-gone",
        },
      ],
    });

    expect(
      requests.filter((r) => r.method === "DELETE").map((r) => r.path),
    ).toEqual(["/v1/subscriptions/sub-gone"]);
    expect(deletedRows).toEqual(["sub.removed"]);
    expect(failures).toContainEqual(
      expect.objectContaining({ productId: "iap.removed (delete)" }),
    );
    expect(failures).not.toContainEqual(
      expect.objectContaining({ productId: "sub.removed (delete)" }),
    );
  });
});

describe("getAscReviewFinalizeDisposition", () => {
  it("never attaches a version that already belongs to another review submission", () => {
    expect(
      getAscReviewFinalizeDisposition({
        alreadySubmitted: false,
        attachedToSubmission: true,
        screenshotConfigured: false,
      }),
    ).toBe("attached");
  });

  it("does not create a second submission even when a screenshot is configured", () => {
    expect(
      getAscReviewFinalizeDisposition({
        alreadySubmitted: false,
        attachedToSubmission: true,
        screenshotConfigured: true,
      }),
    ).toBe("attached");
  });
});

describe("shouldMarkAscReviewSubmissionOutcomePushed", () => {
  it("keeps every manual and failed outcome retryable", () => {
    const item = reviewItem("Consumable");
    expect(
      shouldMarkAscReviewSubmissionOutcomePushed({
        item,
        status: "manual",
        action: {
          productId: item.productId,
          code: "app_version_required",
          message: "Submit with an app version",
        },
      }),
    ).toBe(false);
    expect(
      shouldMarkAscReviewSubmissionOutcomePushed({
        item,
        status: "manual",
        action: {
          productId: item.productId,
          code: "review_submission_status_unknown",
          message: "Inspect App Store Connect",
        },
      }),
    ).toBe(false);
    expect(
      shouldMarkAscReviewSubmissionOutcomePushed({
        item,
        status: "failed",
        reason: "ASC unavailable",
      }),
    ).toBe(false);
  });

  it("marks only a confirmed submitted outcome", () => {
    expect(
      shouldMarkAscReviewSubmissionOutcomePushed({
        item: reviewItem("Consumable"),
        status: "submitted",
      }),
    ).toBe(true);
  });
});

describe("mapAscReviewProductType", () => {
  it("preserves Apple's non-renewing subscription type for manual gates", () => {
    expect(
      mapAscReviewProductType("NON_RENEWING_SUBSCRIPTION", "NonConsumable"),
    ).toBe("NonRenewingSubscription");
    expect(mapAscReviewProductType("NON_CONSUMABLE", "Consumable")).toBe(
      "NonConsumable",
    );
  });
});

describe("ascCustomerPriceToMicros", () => {
  it("converts ASC customerPrice strings to micros", () => {
    expect(ascCustomerPriceToMicros("0.99")).toBe(990_000);
    expect(ascCustomerPriceToMicros("9")).toBe(9_000_000);
  });

  it("returns undefined for malformed or unsafe prices", () => {
    expect(ascCustomerPriceToMicros(undefined)).toBeUndefined();
    expect(ascCustomerPriceToMicros("abc")).toBeUndefined();
    expect(ascCustomerPriceToMicros("-1")).toBeUndefined();
    expect(ascCustomerPriceToMicros("10000000000")).toBeUndefined();
  });
});

describe("pickPricePointIdMatching", () => {
  const list = {
    data: [
      {
        id: "tier-29",
        type: "inAppPurchasePricePoints" as const,
        attributes: { customerPrice: "0.29" },
      },
      {
        id: "tier-99",
        type: "inAppPurchasePricePoints" as const,
        attributes: { customerPrice: "0.99" },
      },
      {
        id: "tier-999",
        type: "inAppPurchasePricePoints" as const,
        attributes: { customerPrice: "9.99" },
      },
      {
        id: "tier-9999",
        type: "inAppPurchasePricePoints" as const,
        attributes: { customerPrice: "99.99" },
      },
      {
        id: "tier-malformed",
        type: "inAppPurchasePricePoints" as const,
        attributes: { customerPrice: "abc" },
      },
      {
        id: "tier-unsafe",
        type: "inAppPurchasePricePoints" as const,
        attributes: { customerPrice: "9007199254.740993" },
      },
      {
        id: "tier-empty",
        type: "inAppPurchasePricePoints" as const,
        attributes: {},
      },
    ],
  };

  it("returns null when the catalog response is null", () => {
    expect(pickPricePointIdMatching(null, 9_990_000)).toBeNull();
  });

  it("prefers the exact price over a tier one cent away", () => {
    const point = (id: string, customerPrice: string) => ({
      id,
      type: "subscriptionPricePoints" as const,
      attributes: { customerPrice },
    });
    const adjacent = {
      data: [point("tier-999", "9.99"), point("tier-1000", "10.00")],
    };
    expect(pickPricePointIdMatching(adjacent, 10_000_000)).toBe("tier-1000");
    expect(pickPricePointIdMatching(adjacent, 9_980_000)).toBe("tier-999");
  });

  it("returns null when no tier matches the requested USD amount", () => {
    expect(pickPricePointIdMatching(list, 1_500_000)).toBeNull();
  });

  it("returns null for invalid requested amounts", () => {
    expect(pickPricePointIdMatching(list, -1)).toBeNull();
    expect(pickPricePointIdMatching(list, 1.5)).toBeNull();
    expect(
      pickPricePointIdMatching(list, Number.MAX_SAFE_INTEGER + 1),
    ).toBeNull();
  });

  it("matches an exact tier on the cent boundary", () => {
    expect(pickPricePointIdMatching(list, 9_990_000)).toBe("tier-999");
    expect(pickPricePointIdMatching(list, 290_000)).toBe("tier-29");
    expect(pickPricePointIdMatching(list, 99_990_000)).toBe("tier-9999");
  });

  it("absorbs one-cent floating-point drift in the requested amount", () => {
    expect(pickPricePointIdMatching(list, 9_989_999)).toBe("tier-999");
    expect(pickPricePointIdMatching(list, 9_985_000)).toBe("tier-999");
  });

  it("skips malformed, missing, and unsafe customerPrice rows", () => {
    expect(pickPricePointIdMatching(list, 0)).toBeNull();
    expect(pickPricePointIdMatching(list, Number.MAX_SAFE_INTEGER)).toBeNull();
  });
});

describe("mapBillingPeriodToAsc", () => {
  it.each([
    ["P1W", "ONE_WEEK"],
    ["P1M", "ONE_MONTH"],
    ["P2M", "TWO_MONTHS"],
    ["P3M", "THREE_MONTHS"],
    ["P6M", "SIX_MONTHS"],
    ["P1Y", "ONE_YEAR"],
  ] as const)("maps %s → %s", (iso, asc) => {
    expect(mapBillingPeriodToAsc(iso)).toBe(asc);
  });

  it("defaults undefined / unknown periods to ONE_MONTH so push doesn't silently drop the picker", () => {
    expect(mapBillingPeriodToAsc(undefined)).toBe("ONE_MONTH");
    // Unknown periods throw rather than become ONE_MONTH: a wrong duration in
    // ASC is much harder to undo than a failed sync. processOneDraft records
    // the throw as a per-row failure.
    const wider = mapBillingPeriodToAsc as (
      period: string | undefined,
    ) => string;
    expect(() => wider("P9X")).toThrow(/Invalid billing period/);
  });
});

describe("mapAscOfferDurationToIso", () => {
  it.each([
    ["THREE_DAYS", "P3D"],
    ["ONE_WEEK", "P1W"],
    ["TWO_WEEKS", "P2W"],
    ["ONE_MONTH", "P1M"],
    ["TWO_MONTHS", "P2M"],
    ["THREE_MONTHS", "P3M"],
    ["SIX_MONTHS", "P6M"],
    ["ONE_YEAR", "P1Y"],
  ])("normalizes ASC enum %s → ISO %s", (asc, iso) => {
    expect(mapAscOfferDurationToIso(asc)).toBe(iso);
  });

  it("returns undefined when no input", () => {
    expect(mapAscOfferDurationToIso(undefined)).toBeUndefined();
  });

  it("passes unknown enum values through unchanged so future Apple values still render", () => {
    expect(mapAscOfferDurationToIso("FOUR_MOONS")).toBe("FOUR_MOONS");
  });
});

describe("mapAscOfferKind", () => {
  it.each([
    ["FREE_TRIAL", "FreeTrial"],
    ["PAY_UP_FRONT", "IntroPayUpFront"],
    ["PAY_AS_YOU_GO", "IntroPayAsYouGo"],
  ] as const)("maps %s → %s", (mode, kind) => {
    expect(mapAscOfferKind(mode)).toBe(kind);
  });

  it("falls back to FreeTrial for unknown / undefined modes", () => {
    expect(mapAscOfferKind(undefined)).toBe("FreeTrial");
    expect(mapAscOfferKind("UNKNOWN")).toBe("FreeTrial");
  });
});

describe("ascPriceStartAttributes", () => {
  it("omits startDate for an immediately effective IAP price", () => {
    expect(ascPriceStartAttributes()).toEqual({});
  });

  it("keeps an explicitly scheduled startDate", () => {
    expect(ascPriceStartAttributes("2026-08-08")).toEqual({
      startDate: "2026-08-08",
    });
  });
});

describe("pickActivePriceRow", () => {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86_400_000)
    .toISOString()
    .slice(0, 10);
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  it("returns null for empty input", () => {
    expect(pickActivePriceRow([])).toBeNull();
  });

  it("picks the row whose date window covers today", () => {
    const rows = [
      { id: "future", attributes: { startDate: tomorrow, endDate: null } },
      { id: "active", attributes: { startDate: yesterday, endDate: null } },
    ];
    expect(pickActivePriceRow(rows)?.id).toBe("active");
  });

  it("treats null start / end as open bounds", () => {
    const rows = [
      { id: "open", attributes: { startDate: null, endDate: null } },
    ];
    expect(pickActivePriceRow(rows)?.id).toBe("open");
  });

  it("rejects rows whose endDate has already passed", () => {
    const rows = [
      {
        id: "expired",
        attributes: { startDate: yesterday, endDate: yesterday },
      },
      { id: "active", attributes: { startDate: yesterday, endDate: tomorrow } },
    ];
    expect(pickActivePriceRow(rows)?.id).toBe("active");
  });

  it("falls back to the first row when no window covers today (defensive default)", () => {
    const rows = [
      { id: "future-a", attributes: { startDate: tomorrow, endDate: null } },
      { id: "future-b", attributes: { startDate: tomorrow, endDate: null } },
    ];
    expect(pickActivePriceRow(rows)?.id).toBe("future-a");
  });

  it("accepts a row whose startDate equals today (only strictly-future startDates are rejected)", () => {
    const rows = [
      { id: "starts-today", attributes: { startDate: today, endDate: null } },
    ];
    expect(pickActivePriceRow(rows)?.id).toBe("starts-today");
  });
});

describe("parseIntroOffers", () => {
  const today = new Date().toISOString().slice(0, 10);

  it("returns [] when no response or empty data", () => {
    expect(parseIntroOffers(null)).toEqual([]);
    expect(parseIntroOffers({ data: [] })).toEqual([]);
  });

  it("parses a free-trial offer (no pricePoint, just duration)", () => {
    const out = parseIntroOffers({
      data: [
        {
          id: "offer-free",
          type: "subscriptionIntroductoryOffers" as const,
          attributes: {
            offerMode: "FREE_TRIAL",
            duration: "ONE_WEEK",
            numberOfPeriods: 1,
            startDate: today,
            endDate: null,
          },
          relationships: {},
        },
      ],
    });
    expect(out).toEqual([
      {
        id: "offer-free",
        kind: "FreeTrial",
        duration: "P1W",
        numberOfPeriods: 1,
        priceAmountMicros: undefined,
        currency: undefined,
      },
    ]);
  });

  it("parses a pay-up-front intro with included pricePoint", () => {
    const out = parseIntroOffers({
      data: [
        {
          id: "offer-paid",
          type: "subscriptionIntroductoryOffers" as const,
          attributes: {
            offerMode: "PAY_UP_FRONT",
            duration: "THREE_MONTHS",
            numberOfPeriods: 1,
          },
          relationships: {
            subscriptionPricePoint: {
              data: { id: "pp-99" },
            },
          },
        },
      ],
      included: [
        {
          id: "pp-99",
          type: "subscriptionPricePoints" as const,
          attributes: { customerPrice: "0.99" },
        },
      ],
    });
    expect(out).toEqual([
      {
        id: "offer-paid",
        kind: "IntroPayUpFront",
        duration: "P3M",
        numberOfPeriods: 1,
        priceAmountMicros: 990_000,
        currency: "USD",
      },
    ]);
  });

  it("filters out offers whose date window doesn't cover today", () => {
    const future = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const out = parseIntroOffers({
      data: [
        {
          id: "offer-future",
          type: "subscriptionIntroductoryOffers" as const,
          attributes: {
            offerMode: "FREE_TRIAL",
            duration: "ONE_WEEK",
            startDate: future,
            endDate: null,
          },
        },
      ],
    });
    expect(out).toEqual([]);
  });
});

describe("pushAscReviewLocalizations", () => {
  const listings = [
    { locale: "en-US", title: "Coins", description: "100 coins" },
    { locale: "ko-KR", title: "코인" },
    { locale: "ja-JP", title: "コイン" },
  ];

  it("writes every locale, not just the base listing", async () => {
    const seen: string[] = [];
    await pushAscReviewLocalizations({
      listings,
      productId: "coins",
      upsert: async (l) => {
        seen.push(l.locale);
      },
      recordFailure: () => {
        throw new Error("unexpected failure");
      },
    });
    expect(seen).toEqual(["en-US", "ko-KR", "ja-JP"]);
  });

  it("keeps going after one locale fails, and names it", async () => {
    const seen: string[] = [];
    const failures: Array<{ productId: string; reason: string }> = [];
    await pushAscReviewLocalizations({
      listings,
      productId: "coins",
      upsert: async (l) => {
        seen.push(l.locale);
        if (l.locale === "ko-KR") throw new Error("ASC rejected it");
      },
      recordFailure: (f) => failures.push(f),
    });
    // ja-JP must still be attempted.
    expect(seen).toEqual(["en-US", "ko-KR", "ja-JP"]);
    expect(failures).toEqual([
      { productId: "coins (localization ko-KR)", reason: "ASC rejected it" },
    ]);
  });

  it("propagates a base-listing failure so the row fails", async () => {
    await expect(
      pushAscReviewLocalizations({
        listings,
        productId: "coins",
        upsert: async () => {
          throw new Error("base blew up");
        },
        recordFailure: () => undefined,
      }),
    ).rejects.toThrow("base blew up");
  });

  it("lets a cancellation keep unwinding instead of grinding on", async () => {
    const seen: string[] = [];
    await expect(
      pushAscReviewLocalizations({
        listings,
        productId: "coins",
        upsert: async (l) => {
          seen.push(l.locale);
          if (l.locale === "ko-KR") throw new ProductSyncCancelledError();
        },
        recordFailure: () => {
          throw new Error("cancellation must not be recorded as a failure");
        },
      }),
    ).rejects.toBeInstanceOf(ProductSyncCancelledError);
    expect(seen).toEqual(["en-US", "ko-KR"]);
  });

  it("propagates cancellation through the outer review sync boundary", async () => {
    const seen: string[] = [];
    const recordFailure = vi.fn();

    await expect(
      syncAscReviewLocalization({
        reviewVersion: {
          versionId: "version-1",
          alreadySubmitted: false,
          attachedToSubmission: false,
        },
        listings,
        productId: "coins",
        findMismatchedLocale: vi.fn(async () => undefined),
        upsert: async (listing) => {
          seen.push(listing.locale);
          if (listing.locale === "ko-KR") {
            throw new ProductSyncCancelledError();
          }
        },
        recordFailure,
      }),
    ).rejects.toBeInstanceOf(ProductSyncCancelledError);

    expect(seen).toEqual(["en-US", "ko-KR"]);
    expect(recordFailure).not.toHaveBeenCalled();
  });
});

describe("relativizeAscPath", () => {
  it("passes relative paths through", () => {
    expect(relativizeAscPath("/v1/apps?limit=200")).toBe("/v1/apps?limit=200");
  });

  it("strips the ASC origin from absolute URLs", () => {
    expect(
      relativizeAscPath(
        "https://api.appstoreconnect.apple.com/v1/apps?cursor=abc",
      ),
    ).toBe("/v1/apps?cursor=abc");
  });

  it("normalizes case and default ports", () => {
    expect(
      relativizeAscPath("HTTPS://API.APPSTORECONNECT.APPLE.COM/v1/x"),
    ).toBe("/v1/x");
    expect(
      relativizeAscPath("https://api.appstoreconnect.apple.com:443/v1/x"),
    ).toBe("/v1/x");
  });

  it("refuses off-origin URLs", () => {
    for (const evil of [
      "https://api.appstoreconnect.apple.com.evil.com/v1/x",
      "https://api.appstoreconnect.apple.com@evil.com/v1/x",
      "https://evil.com/v1/x",
      "javascript:alert(1)",
      "https://api.appstoreconnect.apple.com./v1/x",
    ]) {
      expect(() => relativizeAscPath(evil)).toThrow(/off-origin/);
    }
  });
});
