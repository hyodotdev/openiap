import { describe, expect, it } from "vitest";

import type { Doc, Id } from "../_generated/dataModel";
import { testableFunction } from "../test.setup";
import { MemoryDb, memoryCtx, seedProject } from "../test.memoryDb";
import {
  catalogStatus,
  exportCatalog,
  MAX_CATALOG_PROJECT_ROWS,
  pageCatalog,
  planCatalog,
  type CatalogProduct,
} from "./catalog";
import { getActiveSyncJob as registeredGetActiveSyncJob } from "./jobs";
import { applyCatalog as registeredApplyCatalog } from "./mutation";
import { getCatalog as registeredGetCatalog } from "./query";

const applyCatalog = testableFunction(registeredApplyCatalog);
const getCatalog = testableFunction(registeredGetCatalog);
const getActiveSyncJob = testableFunction(registeredGetActiveSyncJob);
const PROJECT = "projects_1" as Id<"projects">;

const monthly: CatalogProduct = {
  productId: "pro.monthly",
  platforms: ["IOS", "Android"],
  type: "Subscription",
  title: "Pro Monthly",
  description: "Every feature",
  localizations: [{ locale: "ko-KR", title: "프로 월간" }],
  priceAmountMicros: 9_990_000,
  currency: "USD",
  billingPeriod: "P1M",
  subscriptionGroupName: "Pro",
};
const coins: CatalogProduct = {
  productId: "coins.100",
  platforms: ["IOS", "Android"],
  type: "Consumable",
  title: "100 Coins",
  priceAmountMicros: 990_000,
  currency: "USD",
  regions: ["us", "KR"],
};

function row(fields: Partial<Doc<"products">>): Doc<"products"> {
  return {
    _id: "products_x" as Id<"products">,
    _creationTime: 0,
    projectId: PROJECT,
    productId: "pro.monthly",
    platform: "IOS",
    type: "Subscription",
    title: "Pro Monthly",
    state: "Active",
    updatedAt: 0,
    ...fields,
  };
}

describe("planCatalog", () => {
  it("splits each product into one row per store with that store's fields", () => {
    const { rows, errors } = planCatalog([monthly, coins], []);
    expect(errors).toEqual([]);
    const args = Object.fromEntries(
      rows.map((r) => [`${r.args.platform}:${r.args.productId}`, r.args]),
    );
    // ASC takes `ko`; Play keeps `ko-KR`.
    expect(args["IOS:pro.monthly"].localizations).toEqual([
      { locale: "ko", title: "프로 월간" },
    ]);
    expect(args["Android:pro.monthly"].localizations).toEqual([
      { locale: "ko-KR", title: "프로 월간" },
    ]);
    expect(args["IOS:pro.monthly"].subscriptionGroupName).toBe("Pro");
    expect(args["Android:pro.monthly"].subscriptionGroupName).toBeUndefined();
    expect(args["Android:coins.100"].regions).toEqual(["KR", "US"]);
    expect(args["IOS:coins.100"].regions).toBeUndefined();
    expect(rows.every((r) => r.change.action === "create")).toBe(true);
    expect(rows.every((r) => r.change.pendingPush)).toBe(true);
  });

  it("reports every problem with its path instead of stopping at the first", () => {
    const { rows, errors } = planCatalog(
      [
        { ...monthly, currency: "KRW", subscriptionGroupName: undefined },
        { ...coins, productId: "Coins-100", priceAmountMicros: 0.5 },
        { ...coins, platforms: [] },
      ],
      [],
    );
    // Play converts a KRW price itself, so only the iOS row is refused.
    expect(rows.map((r) => `${r.args.platform}:${r.args.productId}`)).toEqual([
      "Android:pro.monthly",
    ]);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "products[0].currency",
          message: expect.stringContaining("USD price point"),
        }),
        expect.objectContaining({ path: "products[0].subscriptionGroupName" }),
        expect.objectContaining({ path: "products[1].priceAmountMicros" }),
        expect.objectContaining({
          path: "products[1].productId",
          message: expect.stringContaining("Android"),
        }),
        expect.objectContaining({ path: "products[2].platforms" }),
      ]),
    );
  });

  it("requires a price and a billing period only when the store row lacks them", () => {
    const bare: CatalogProduct = {
      productId: "pro.monthly",
      platforms: ["IOS"],
      type: "Subscription",
      title: "Pro Monthly",
    };
    expect(planCatalog([bare], []).errors.map((e) => e.path)).toEqual([
      "products[0].priceAmountMicros",
      "products[0].billingPeriod",
      "products[0].subscriptionGroupName",
    ]);
    const existing = row({
      priceAmountMicros: 9_990_000,
      currency: "USD",
      billingPeriod: "P1M",
      subscriptionGroupName: "Pro",
    });
    const { rows, errors } = planCatalog([bare], [existing]);
    expect(errors).toEqual([]);
    expect(rows[0].change).toMatchObject({ action: "unchanged", fields: [] });
    // A changed row carries the stored group, which upsertProduct requires.
    const retitled = planCatalog([{ ...bare, title: "Pro 2" }], [existing]);
    expect(retitled.rows[0].change.fields).toEqual(["title"]);
    expect(retitled.rows[0].args.subscriptionGroupName).toBe("Pro");
    // A pulled row may have no price; left as it is, it round-trips.
    const android = { ...coins, platforms: ["Android" as const] };
    const unpriced = row({
      productId: "coins.100",
      platform: "Android",
      type: "Consumable",
      title: "100 Coins",
    });
    const {
      priceAmountMicros: _p,
      currency: _c,
      regions: _r,
      ...noPrice
    } = android;
    expect(planCatalog([noPrice], [unpriced]).errors).toEqual([]);
    // Play refuses a push without a positive price, so the plan does too.
    expect(
      planCatalog([{ ...android, priceAmountMicros: 0 }], [unpriced]).errors,
    ).toEqual([
      expect.objectContaining({
        path: "products[0].priceAmountMicros",
        message: expect.stringContaining("price above zero"),
      }),
    ]);
  });

  it("ignores whitespace the store kept and treats a blank description as none", () => {
    const stored = row({
      productId: "coins.100",
      platform: "Android",
      type: "Consumable",
      title: "100 Coins ",
      priceAmountMicros: 990_000,
      currency: "USD",
    });
    const android: CatalogProduct = {
      productId: "coins.100",
      platforms: ["Android"],
      type: "Consumable",
      title: "100 Coins",
      description: "",
    };
    expect(planCatalog([android], [stored]).rows[0].change.action).toBe(
      "unchanged",
    );
  });

  it("allows Play one-time type fixes but no change a store refuses", () => {
    const stored = row({
      productId: "coins.100",
      platform: "Android",
      type: "NonConsumable",
      title: "100 Coins",
      storeRef: "coins.100",
      priceAmountMicros: 990_000,
      currency: "USD",
    });
    const plan = (type: CatalogProduct["type"], platform: "IOS" | "Android") =>
      planCatalog(
        [
          {
            productId: "coins.100",
            platforms: [platform],
            type,
            title: "100 Coins",
            ...(type === "Subscription"
              ? { billingPeriod: "P1M" as const, subscriptionGroupName: "G" }
              : {}),
          },
        ],
        [{ ...stored, platform }],
      ).errors.map((e) => e.path);
    // Play's pull imports every one-time product as NonConsumable.
    expect(plan("Consumable", "Android")).toEqual([]);
    expect(plan("Subscription", "Android")).toContain("products[0].type");
    expect(plan("Consumable", "IOS")).toEqual(["products[0].type"]);
  });

  it("checks stored locales against the limits of a new type", () => {
    const stored = row({
      productId: "pro",
      platform: "Android",
      type: "Subscription",
      title: "Pro",
      localizations: [{ locale: "ko-KR", title: "가".repeat(70) }],
    });
    expect(
      planCatalog(
        [
          {
            productId: "pro",
            platforms: ["Android"],
            type: "Consumable",
            title: "Pro",
            priceAmountMicros: 990_000,
            currency: "USD",
          },
        ],
        [stored],
      ).errors.map((e) => e.path),
    ).toEqual(["products[0].localizations"]);
  });

  it("lists Ready iOS products a push would submit for review", () => {
    const ready = (lastAppleReviewScreenshotFileId?: string) =>
      row({
        productId: "ready",
        state: "Ready",
        origin: "kit",
        storeRef: "r",
        ...(lastAppleReviewScreenshotFileId
          ? {
              lastAppleReviewScreenshotFileId:
                lastAppleReviewScreenshotFileId as Id<"files">,
            }
          : {}),
      });
    const plan = (stored: Doc<"products">, current?: string) =>
      planCatalog([coins], [stored], current as Id<"files"> | undefined)
        .alsoPushed;
    // Submitted with an older screenshot: the next push resubmits it.
    expect(plan(ready("files_old"), "files_new")).toEqual([
      { productId: "ready", platform: "IOS", action: "submit" },
    ]);
    // Already has the current one, or none exists yet: only a new upload does.
    for (const [stored, current] of [
      [ready("files_new"), "files_new"],
      [ready(), undefined],
    ] as const)
      expect(plan(stored, current)).toEqual([
        {
          productId: "ready",
          platform: "IOS",
          action: "submit",
          withNewScreenshot: true,
        },
      ]);
  });

  it("pushes a listed Ready iOS product the current screenshot resubmits", () => {
    const stored = row({
      productId: "coins.100",
      type: "Consumable",
      title: "100 Coins",
      priceAmountMicros: 990_000,
      currency: "USD",
      state: "Ready",
      origin: "kit",
      storeRef: "c",
      lastAppleReviewScreenshotFileId: "files_old" as Id<"files">,
    });
    const pending = (current?: string) =>
      planCatalog(
        [{ ...coins, platforms: ["IOS"], regions: undefined }],
        [stored],
        current as Id<"files"> | undefined,
      ).rows[0].change;
    // A screenshot uploaded since its last submission resubmits it.
    expect(pending("files_new")).toMatchObject({
      action: "unchanged",
      pendingPush: true,
    });
    expect(pending("files_old").pendingPush).toBe(false);
    expect(pending(undefined).pendingPush).toBe(false);
  });

  it("requires a billing period when a product becomes a subscription", () => {
    const stored = row({
      productId: "pro",
      platform: "Android",
      type: "NonConsumable",
      title: "Pro",
    });
    expect(
      planCatalog(
        [
          {
            productId: "pro",
            platforms: ["Android"],
            type: "Subscription",
            title: "Pro",
          },
        ],
        [stored],
      ).errors.map((e) => e.path),
    ).toEqual(["products[0].billingPeriod", "products[0].priceAmountMicros"]);
  });

  it("refuses what a Play or App Store push would refuse", () => {
    const sub = row({
      productId: "pro",
      platform: "Android",
      type: "Subscription",
      title: "Pro",
      priceAmountMicros: 9_990_000,
      currency: "USD",
      billingPeriod: "P1M",
      storeRef: "pro",
    });
    const paths = (product: Partial<CatalogProduct>, stored = sub) =>
      planCatalog(
        [
          {
            productId: stored.productId,
            platforms: [stored.platform],
            type: stored.type,
            title: stored.title,
            ...product,
          },
        ],
        [stored],
      ).errors.map((e) => e.path);
    // Push edits a Play subscription's listing only, never its base plan.
    expect(paths({ priceAmountMicros: 12_990_000, currency: "USD" })).toEqual([
      "products[0].priceAmountMicros",
    ]);
    expect(paths({ billingPeriod: "P1Y" })).toEqual([
      "products[0].billingPeriod",
    ]);
    expect(paths({ title: "Pro Plus" })).toEqual([]);
    // A stored non-USD iOS price fails the push, so an edit must fix it.
    const euro = row({
      productId: "coins",
      type: "Consumable",
      title: "Coins",
      priceAmountMicros: 990_000,
      currency: "EUR",
    });
    expect(paths({ title: "More Coins" }, euro)).toEqual([
      "products[0].currency",
    ]);
    expect(
      paths(
        { title: "More Coins", priceAmountMicros: 990_000, currency: "USD" },
        euro,
      ),
    ).toEqual([]);
    expect(paths({}, euro)).toEqual([]);
  });

  it("stops planning a file with more entries than a catalog holds", () => {
    const plan = planCatalog(
      Array.from({ length: MAX_CATALOG_PROJECT_ROWS + 1 }, (_, i) => ({
        ...coins,
        productId: `p${i}`,
      })),
      [],
    );
    expect(plan.errors).toEqual([
      { path: "products", message: "A catalog holds at most 2000 products." },
    ]);
    expect(plan.rows).toEqual([]);
  });

  it("refuses a catalog that would grow the project past its limit", () => {
    const full = Array.from({ length: MAX_CATALOG_PROJECT_ROWS }, (_, i) =>
      row({ productId: `p${i}`, _id: `products_${i}` as Id<"products"> }),
    );
    expect(
      planCatalog(
        [{ ...coins, platforms: ["IOS"], regions: undefined }],
        full,
      ).errors.map((e) => e.path),
    ).toEqual(["products"]);
    // An update at the limit adds no row.
    expect(
      planCatalog(
        [
          {
            productId: "p0",
            platforms: ["IOS"],
            type: "Subscription",
            title: "P",
            subscriptionGroupName: "G",
          },
        ],
        full,
      ).errors,
    ).toEqual([]);
  });

  it("reads an iOS amount stored without a currency as USD", () => {
    const stored = row({
      productId: "coins",
      type: "Consumable",
      title: "Coins",
      priceAmountMicros: 990_000,
    });
    const plan = (currency: string) =>
      planCatalog(
        [
          {
            productId: "coins",
            platforms: ["IOS"],
            type: "Consumable",
            title: "Coins",
            priceAmountMicros: 990_000,
            currency,
          },
        ],
        [stored],
      );
    // The exported pair applies back unchanged.
    expect(
      planCatalog(exportCatalog([stored]), [stored]).rows[0].change.action,
    ).toBe("unchanged");
    expect(plan("USD").rows[0].change.action).toBe("unchanged");
    expect(plan("EUR").errors.map((e) => e.path)).toEqual([
      "products[0].currency",
    ]);
  });

  it("keeps a product split when a store locale has no ASC shortcode", () => {
    const rows = ["Android", "IOS"].map((platform) =>
      row({
        _id: `products_${platform}` as Id<"products">,
        productId: "coins",
        platform: platform as "IOS" | "Android",
        type: "Consumable",
        title: "Coins",
        localizations: [
          { locale: "es-419", title: "Monedas" },
          { locale: "de-DE", title: "Münzen" },
        ],
      }),
    );
    // Same listings, compared with their locales sorted, so they merge.
    expect(exportCatalog(rows).map((p) => p.platforms)).toEqual([
      ["Android", "IOS"],
    ]);
  });

  it("exports only complete price pairs", () => {
    const priced = (fields: Partial<Doc<"products">>) =>
      exportCatalog([
        row({ productId: "x", type: "Consumable", ...fields }),
      ])[0];
    // Push prices an iOS amount without a currency in USD.
    expect(priced({ priceAmountMicros: 990_000 })).toMatchObject({
      priceAmountMicros: 990_000,
      currency: "USD",
    });
    expect(
      priced({ platform: "Android", priceAmountMicros: 990_000 }),
    ).not.toHaveProperty("priceAmountMicros");
    expect(priced({ currency: "USD" })).not.toHaveProperty("currency");
  });

  it("lists the rows outside the file that a push would also send", () => {
    const outside = (fields: Partial<Doc<"products">>) =>
      row({ productId: "other", platform: "Android", ...fields });
    const { alsoPushed, notInCatalog } = planCatalog(
      [coins],
      [
        outside({ productId: "new", state: "Draft", origin: "kit" }),
        outside({
          productId: "edit",
          state: "Draft",
          origin: "kit",
          storeRef: "e",
        }),
        outside({
          productId: "gone",
          state: "Removed",
          origin: "kit",
          storeRef: "g",
        }),
        outside({
          productId: "pulled",
          state: "Draft",
          origin: "store",
          storeRef: "p",
        }),
        outside({
          productId: "live",
          state: "Active",
          origin: "kit",
          storeRef: "l",
        }),
      ],
    );
    expect(alsoPushed).toEqual([
      { productId: "new", platform: "Android", action: "create" },
      { productId: "edit", platform: "Android", action: "update" },
      { productId: "gone", platform: "Android", action: "delete" },
    ]);
    expect(notInCatalog.map((r) => r.productId)).toEqual([
      "new",
      "edit",
      "pulled",
      "live",
    ]);
  });

  it("diffs against stored rows, including normalized locales and review notes", () => {
    const stored = row({
      description: "Every feature",
      localizations: [{ locale: "ko", title: "프로 월간" }],
      priceAmountMicros: 9_990_000,
      currency: "USD",
      billingPeriod: "P1M",
      subscriptionGroupName: "Pro",
      reviewNote: "old",
      storeRef: "123",
    });
    const plan = (product: CatalogProduct, rows = [stored]) =>
      planCatalog([{ ...product, platforms: ["IOS"] }], rows);
    // An omitted field keeps the stored value, as upsertProduct does.
    expect(plan(monthly).rows[0].change.action).toBe("unchanged");
    expect(
      plan({ ...monthly, reviewNote: "new" }).rows[0].change,
    ).toMatchObject({
      action: "update",
      fields: ["reviewNote"],
    });
    expect(
      plan({ ...monthly, reviewNote: "old" }).rows[0].change,
    ).toMatchObject({ action: "unchanged", pendingPush: false });
    expect(
      plan({ ...monthly, reviewNote: "old", priceAmountMicros: 4_990_000 })
        .rows[0].change.fields,
    ).toEqual(["priceAmountMicros"]);
    expect(
      plan({ ...monthly, reviewNote: "old" }, [
        { ...stored, state: "Draft", origin: "kit" },
      ]).rows[0].change,
    ).toMatchObject({ action: "unchanged", pendingPush: true });
    // Push skips a store-imported Draft, so the plan must not promise one.
    expect(
      plan({ ...monthly, reviewNote: "old" }, [
        { ...stored, state: "Draft", origin: "store" },
      ]).rows[0].change.pendingPush,
    ).toBe(false);
    expect(
      plan({ ...monthly, reviewNote: "old" }, [{ ...stored, state: "Removed" }])
        .rows[0].change.action,
    ).toBe("restore");
    expect(
      plan({ ...monthly, type: "NonConsumable" }).errors.map((e) => e.path),
    ).toEqual([
      "products[0].subscriptionGroupName",
      "products[0].billingPeriod",
      "products[0].type",
    ]);
  });

  it("clears stored sales regions with an empty list, once", () => {
    const android = { ...coins, platforms: ["Android" as const] };
    const stored = row({
      productId: "coins.100",
      platform: "Android",
      type: "Consumable",
      title: "100 Coins",
      priceAmountMicros: 990_000,
      currency: "USD",
      regions: ["KR", "US"],
    });
    const cleared = planCatalog([{ ...android, regions: [] }], [stored])
      .rows[0];
    expect(cleared.args.regions).toEqual([]);
    expect(cleared.change.fields).toEqual(["regions"]);
    expect(
      planCatalog([{ ...android, regions: [] }], [{ ...stored, regions: null }])
        .rows[0].change.action,
    ).toBe("unchanged");
    expect(planCatalog([android], [stored]).rows[0].change.action).toBe(
      "unchanged",
    );
  });

  it("refuses a product listed twice for the same store", () => {
    const { errors } = planCatalog(
      [coins, { ...coins, platforms: ["Android"] }],
      [],
    );
    expect(errors).toEqual([
      expect.objectContaining({
        path: "products[1].productId",
        message: "coins.100 is listed twice for Android.",
      }),
    ]);
  });
});

describe("planCatalog input checks", () => {
  const consumable: CatalogProduct = {
    productId: "coins",
    platforms: ["Android"],
    type: "Consumable",
    title: "Coins",
    priceAmountMicros: 990_000,
    currency: "USD",
  };
  const paths = (products: CatalogProduct[], rows: Doc<"products">[] = []) =>
    planCatalog(products, rows).errors.map((e) => e.path);

  it("rejects an empty or oversized catalog", () => {
    expect(paths([])).toEqual(["products"]);
    const many = Array.from({ length: 2_001 }, (_, i) => ({
      ...consumable,
      productId: `coins.${i}`,
    }));
    expect(paths(many)).toContain("products");
  });

  it("names each malformed field", () => {
    expect(
      paths([
        { ...consumable, platforms: ["Android", "Android"] },
        {
          ...consumable,
          productId: "a",
          type: "Subscription",
          billingPeriod: "P1M",
          regions: ["US"],
        },
        { ...consumable, productId: "b", currency: undefined },
        { ...consumable, productId: "c", currency: "usd" },
        { ...consumable, productId: "d", title: "   " },
        {
          ...consumable,
          productId: "e",
          platforms: ["IOS"],
          title: "x".repeat(31),
        },
        { ...consumable, productId: "f", description: "x".repeat(201) },
        { ...consumable, productId: "g", regions: ["ZZ"] },
      ]),
    ).toEqual(
      expect.arrayContaining([
        "products[0].platforms",
        "products[1].regions",
        "products[2].currency",
        "products[3].currency",
        "products[4].title",
        "products[5].title",
        "products[6].description",
        "products[7].regions",
      ]),
    );
  });

  it("compares against stored locales a store wrote that do not normalize", () => {
    // Play accepts "es-419", which no ASC shortcode matches.
    const stored = row({
      productId: "coins",
      platform: "IOS",
      type: "Consumable",
      title: "Coins",
      priceAmountMicros: 990_000,
      currency: "USD",
      localizations: [{ locale: "es-419", title: "Monedas" }],
    });
    const plan = planCatalog(
      [
        {
          ...consumable,
          platforms: ["IOS"],
          localizations: [{ locale: "ja", title: "コイン" }],
        },
      ],
      [stored],
    );
    expect(plan.rows[0].change.fields).toEqual(["localizations"]);
  });
});

describe("catalogStatus", () => {
  it("lists each live store row with App Store Connect's own state", () => {
    expect(
      catalogStatus([
        row({
          productId: "pro",
          platform: "IOS",
          state: "Ready",
          storeStatus: "IN_REVIEW",
        }),
        row({
          productId: "pro",
          platform: "Android",
          state: "Active",
          storeStatus: null,
        }),
        row({ productId: "old", state: "Removed" }),
        row({ productId: "coins", platform: "IOS", state: "Draft" }),
      ]),
    ).toEqual([
      { productId: "coins", platform: "IOS", state: "Draft" },
      { productId: "pro", platform: "Android", state: "Active" },
      {
        productId: "pro",
        platform: "IOS",
        state: "Ready",
        storeStatus: "IN_REVIEW",
      },
    ]);
  });
});

describe("exportCatalog", () => {
  it("merges a product's store rows and round-trips through planCatalog", () => {
    const rows = planCatalog([monthly, coins], []).rows.map((planned, index) =>
      row({
        ...planned.args,
        _id: `products_${index}` as Id<"products">,
        state: "Active",
      }),
    );
    rows.push(row({ productId: "old", state: "Removed" }));
    const exported = exportCatalog(rows);
    // ASC stores `ko` and Play `ko-KR`; they still merge, in Play's form.
    expect(exported.map((p) => [p.productId, p.platforms])).toEqual([
      ["coins.100", ["Android", "IOS"]],
      ["pro.monthly", ["Android", "IOS"]],
    ]);
    expect(exported[1].localizations).toEqual([
      { locale: "ko-KR", title: "프로 월간" },
    ]);
    expect(exported[0].regions).toEqual(["KR", "US"]);
    const replanned = planCatalog(exported, rows);
    expect(replanned.errors).toEqual([]);
    expect(replanned.rows.map((r) => r.change.action)).toEqual(
      Array(4).fill("unchanged"),
    );
    // A listing that really differs per store stays split.
    const differing = rows.map((r) =>
      r.platform === "IOS" && r.productId === "pro.monthly"
        ? { ...r, localizations: [{ locale: "ja", title: "プロ" }] }
        : r,
    );
    expect(
      exportCatalog(differing)
        .filter((p) => p.productId === "pro.monthly")
        .map((p) => p.platforms),
    ).toEqual([["Android"], ["IOS"]]);
  });
});

describe("catalog base locale", () => {
  const korean: CatalogProduct = {
    ...coins,
    title: "코인 100개",
    baseLocale: "ko-KR",
    localizations: [{ locale: "en-US", title: "100 Coins" }],
  };

  it("creates each store row with the base locale in that store's form", () => {
    const { rows, errors } = planCatalog([korean], []);
    expect(errors).toEqual([]);
    const args = Object.fromEntries(rows.map((r) => [r.args.platform, r.args]));
    expect(args.IOS.baseLocale).toBe("ko");
    expect(args.Android.baseLocale).toBe("ko-KR");
    expect(args.IOS.localizations).toEqual([
      { locale: "en-US", title: "100 Coins" },
    ]);
  });

  it("exports a base locale other than en-US and plans it back unchanged", () => {
    const rows = planCatalog([korean, monthly], []).rows.map((planned, index) =>
      row({
        ...planned.args,
        _id: `products_${index}` as Id<"products">,
        state: "Active",
      }),
    );
    const exported = exportCatalog(rows);
    // Play's `ko-KR` and ASC's `ko` still merge into one entry.
    expect(
      exported.map((p) => [p.productId, p.platforms, p.baseLocale]),
    ).toEqual([
      ["coins.100", ["Android", "IOS"], "ko-KR"],
      ["pro.monthly", ["Android", "IOS"], undefined],
    ]);
    const replanned = planCatalog(exported, rows);
    expect(replanned.errors).toEqual([]);
    expect(replanned.rows.every((r) => r.change.action === "unchanged")).toBe(
      true,
    );
  });

  it("takes Play's code for a language App Store Connect writes shorter", () => {
    const { rows, errors } = planCatalog(
      [
        {
          ...coins,
          baseLocale: "it-IT",
          localizations: [
            { locale: "zh-CN", title: "100 金币" },
            { locale: "sv-SE", title: "100 mynt" },
          ],
        },
      ],
      [],
    );
    expect(errors).toEqual([]);
    const args = Object.fromEntries(rows.map((r) => [r.args.platform, r.args]));
    expect(args.IOS.baseLocale).toBe("it");
    expect(args.IOS.localizations?.map((l) => l.locale).sort()).toEqual([
      "sv",
      "zh-Hans",
    ]);
    expect(args.Android.baseLocale).toBe("it-IT");
  });

  it("refuses a malformed base locale with its path", () => {
    const { errors } = planCatalog(
      [{ ...coins, baseLocale: "not a locale" }],
      [],
    );
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "products[0].baseLocale",
          message: expect.stringContaining("Invalid base locale"),
        }),
      ]),
    );
  });

  it("refuses a localization in the base locale", () => {
    const { errors } = planCatalog(
      [{ ...korean, localizations: [{ locale: "ko-KR", title: "코인" }] }],
      [],
    );
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "products[0].localizations",
          message: expect.stringContaining("reserved"),
        }),
      ]),
    );
  });

  it("changes the base locale of a draft but not of a product in the store", () => {
    const draft = row({
      productId: "coins.100",
      platform: "Android",
      type: "Consumable",
      title: "100 Coins",
      priceAmountMicros: 990_000,
      currency: "USD",
      regions: ["KR", "US"],
      state: "Draft",
      origin: "kit",
    });
    const plan = (stored: Doc<"products">) =>
      planCatalog(
        [{ ...coins, platforms: ["Android"], baseLocale: "ko-KR" }],
        [stored],
      );
    expect(plan(draft).errors).toEqual([]);
    expect(plan(draft).rows[0].change).toMatchObject({
      action: "update",
      fields: ["baseLocale"],
    });
    // A stored en-US label matches an explicit en-US.
    expect(
      planCatalog(
        [{ ...coins, platforms: ["Android"], baseLocale: "en-US" }],
        [draft],
      ).rows[0].change.action,
    ).toBe("unchanged");
    expect(plan({ ...draft, storeRef: "coins.100" }).errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "products[0].baseLocale",
          message: expect.stringContaining("cannot change from en-US"),
        }),
      ]),
    );
  });

  it("checks stored localizations against a new base locale", () => {
    const draft = row({
      productId: "coins.100",
      platform: "Android",
      type: "Consumable",
      title: "100 Coins",
      priceAmountMicros: 990_000,
      currency: "USD",
      regions: ["KR", "US"],
      localizations: [{ locale: "ko-KR", title: "코인 100개" }],
      state: "Draft",
      origin: "kit",
    });
    const { errors } = planCatalog(
      [{ ...coins, platforms: ["Android"], baseLocale: "ko-KR" }],
      [draft],
    );
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "products[0].localizations" }),
      ]),
    );
  });
});

describe("pageCatalog", () => {
  const entries: CatalogProduct[] = [
    { ...coins, productId: "a", platforms: ["Android"] },
    { ...coins, productId: "a", platforms: ["IOS"], title: "A on iOS" },
    { ...coins, productId: "b" },
    { ...coins, productId: "c" },
  ];
  const status = [
    { productId: "a", platform: "IOS" as const, state: "Active" as const },
    { productId: "c", platform: "IOS" as const, state: "Active" as const },
  ];

  it("keeps a product's entries and status together and resumes after the cursor", () => {
    const first = pageCatalog(entries, status, { limit: 2 });
    expect(first.products.map((p) => p.productId)).toEqual(["a", "a"]);
    expect(first.status.map((s) => s.productId)).toEqual(["a"]);
    expect(first).toMatchObject({ hasMore: true, nextCursor: "a" });
    const second = pageCatalog(entries, status, { limit: 2, cursor: "a" });
    expect(second.products.map((p) => p.productId)).toEqual(["b", "c"]);
    expect(second.status.map((s) => s.productId)).toEqual(["c"]);
    expect(second.hasMore).toBe(false);
    expect(second.nextCursor).toBeUndefined();
  });

  it("never splits a product, even past the limit", () => {
    const page = pageCatalog(entries, status, { limit: 1 });
    expect(page.products.map((p) => p.productId)).toEqual(["a", "a"]);
    expect(page.nextCursor).toBe("a");
  });

  it("stops at the byte budget but always returns one product", () => {
    const page = pageCatalog(entries, status, { limit: 500, maxBytes: 1 });
    expect(page.products.map((p) => p.productId)).toEqual(["a", "a"]);
    expect(page.hasMore).toBe(true);
    const all = pageCatalog(entries, status, { limit: 500 });
    expect(all.products).toEqual(entries);
    expect(all.hasMore).toBe(false);
  });

  it("returns an empty last page past the end", () => {
    expect(pageCatalog(entries, status, { limit: 2, cursor: "z" })).toEqual({
      products: [],
      status: [],
      hasMore: false,
    });
  });
});

describe("applyCatalog", () => {
  function setup() {
    const db = new MemoryDb();
    seedProject(db, "member");
    db.seed("products", {
      projectId: PROJECT,
      productId: "legacy",
      platform: "IOS",
      type: "NonConsumable",
      title: "Legacy",
      state: "Active",
      updatedAt: 0,
    });
    const storage = new Map<string, { sha256: string }>();
    const ctx = {
      ...memoryCtx(db, "users_1"),
      db: Object.assign(db, {
        system: { get: async (id: string) => storage.get(id) ?? null },
      }),
    };
    return { db, ctx, storage };
  }

  it("plans without writing, then applies only the changed rows", async () => {
    const { db, ctx, storage } = setup();
    db.seed("files", {
      projectId: PROJECT,
      organizationId: "organizations_1",
      purpose: "apple_iap_review_screenshot",
      fileName: "review.png",
      storageId: "_storage_1",
    });
    storage.set("_storage_1", { sha256: "abc=" });
    const args = { projectId: PROJECT, products: [monthly] };

    const plan = await applyCatalog._handler(ctx, args);
    expect(plan).toMatchObject({
      applied: false,
      errors: [],
      notInCatalog: [{ productId: "legacy", platform: "IOS" }],
      appleReviewScreenshot: { fileName: "review.png", sha256: "abc=" },
      storeSetupMissing: {
        IOS: ["iosBundleId", "iosAppAppleId", "iosAscKeyId"],
        Android: ["androidPackageName", "googleServiceAccount"],
      },
    });
    expect(db.rows("products")).toHaveLength(1);

    const applied = await applyCatalog._handler(ctx, {
      ...args,
      dryRun: false,
    });
    expect(applied.applied).toBe(true);
    expect(db.rows("products")).toHaveLength(3);
    expect(
      db.rows("products").find((r) => r.platform === "Android")?.state,
    ).toBe("Draft");

    const again = await applyCatalog._handler(ctx, {
      ...args,
      dryRun: false,
    });
    expect(again.changes.map((c) => c.action)).toEqual([
      "unchanged",
      "unchanged",
    ]);
    // Still Draft until a push succeeds, so the CLI pushes again.
    expect(again.changes.every((c) => c.pendingPush)).toBe(true);
  });

  it("leaves pushed rows alone when the file has not changed", async () => {
    const { db, ctx } = setup();
    const args = { projectId: PROJECT, products: [coins], dryRun: false };
    await applyCatalog._handler(ctx, args);
    // A finished store push marks the rows Active.
    for (const product of db.rows("products")) product.state = "Active";
    const again = await applyCatalog._handler(ctx, args);
    expect(again.changes.map((c) => [c.action, c.pendingPush])).toEqual([
      ["unchanged", false],
      ["unchanged", false],
    ]);
    expect(db.rows("products").map((r) => r.state)).toEqual([
      "Active",
      "Active",
      "Active",
    ]);
  });

  it("applies a change to a subscription without restating its group", async () => {
    const { db, ctx } = setup();
    const args = {
      projectId: PROJECT,
      products: [{ ...monthly, platforms: ["IOS" as const] }],
      dryRun: false,
    };
    await applyCatalog._handler(ctx, args);
    const { subscriptionGroupName: _g, ...withoutGroup } = args.products[0];
    const result = await applyCatalog._handler(ctx, {
      ...args,
      products: [{ ...withoutGroup, title: "Pro Monthly 2" }],
    });
    expect(result.applied).toBe(true);
    expect(
      db.rows("products").find((r) => r.productId === "pro.monthly"),
    ).toMatchObject({ title: "Pro Monthly 2", subscriptionGroupName: "Pro" });
  });

  it("never reads review notes back", async () => {
    const { ctx } = setup();
    await applyCatalog._handler(ctx, {
      projectId: PROJECT,
      products: [{ ...monthly, reviewNote: "demo login: secret" }],
      dryRun: false,
    });
    const exported = await getCatalog._handler(ctx, {
      projectId: PROJECT,
    });
    expect(JSON.stringify(exported)).not.toContain("demo login");
  });

  it("finds the App Store key where push sync finds it", async () => {
    const { db, ctx } = setup();
    await db.patch("projects_1", {
      iosBundleId: "dev.example",
      iosAppAppleId: "123",
      iosAscKeyId: "KEY1",
    });
    const missing = async () =>
      (
        await applyCatalog._handler(ctx, {
          projectId: PROJECT,
          products: [{ ...coins, platforms: ["IOS"] }],
        })
      ).storeSetupMissing.IOS;
    expect(await missing()).toEqual(["appStoreConnectApiKey"]);
    // A team key uploaded once for the organization signs every project.
    db.seed("files", {
      organizationId: "organizations_1",
      purpose: "apple_p8_asc_api_key",
      fileName: "AuthKey_KEY1.p8",
      storageId: "_storage_key",
    });
    expect(await missing()).toEqual([]);
  });

  it("reports setup for a store only pending rows would push", async () => {
    const { db, ctx } = setup();
    db.seed("products", {
      projectId: PROJECT,
      productId: "gone",
      platform: "Android",
      type: "Consumable",
      title: "Gone",
      state: "Removed",
      origin: "kit",
      storeRef: "gone",
      updatedAt: 0,
    });
    const plan = await applyCatalog._handler(ctx, {
      projectId: PROJECT,
      products: [{ ...monthly, platforms: ["IOS"] }],
    });
    expect(plan.alsoPushed).toEqual([
      { productId: "gone", platform: "Android", action: "delete" },
    ]);
    expect(plan.storeSetupMissing.Android).toEqual([
      "androidPackageName",
      "googleServiceAccount",
    ]);
  });

  it("writes nothing when any product is invalid", async () => {
    const { db, ctx } = setup();
    const result = await applyCatalog._handler(ctx, {
      projectId: PROJECT,
      products: [coins, { ...monthly, currency: "EUR" }],
      dryRun: false,
    });
    expect(result.applied).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(db.rows("products")).toHaveLength(1);
  });

  it("refuses a project past the row limit, for plans and pulls", async () => {
    const { db, ctx } = setup();
    for (let i = 0; i < MAX_CATALOG_PROJECT_ROWS; i++)
      db.seed("products", {
        projectId: PROJECT,
        productId: `p${i}`,
        platform: "Android",
        type: "Consumable",
        title: "P",
        state: "Active",
        updatedAt: 0,
      });
    await expect(
      applyCatalog._handler(ctx as never, {
        projectId: PROJECT,
        products: [coins],
      }),
    ).rejects.toThrow(/more than 2000 products/);
    await expect(
      getCatalog._handler(ctx as never, { projectId: PROJECT }),
    ).rejects.toThrow(/more than 2000 products/);
  });

  it("refuses viewers", async () => {
    const db = new MemoryDb();
    seedProject(db, "viewer");
    await expect(
      applyCatalog._handler(memoryCtx(db, "users_1") as never, {
        projectId: PROJECT,
        products: [coins],
      }),
    ).rejects.toThrow(/Viewers/);
  });

  it("saves a product's base locale and reads it back", async () => {
    const { ctx, db } = setup();
    await applyCatalog._handler(ctx, {
      projectId: PROJECT,
      products: [{ ...coins, title: "코인 100개", baseLocale: "ko-KR" }],
      dryRun: false,
    });
    const saved = db
      .rows("products")
      .filter((r) => r.productId === "coins.100")
      .map((r) => [r.platform, r.baseLocale])
      .sort();
    expect(saved).toEqual([
      ["Android", "ko-KR"],
      ["IOS", "ko"],
    ]);
    const exported = await getCatalog._handler(ctx, { projectId: PROJECT });
    expect(exported.products[0]).toMatchObject({
      productId: "coins.100",
      platforms: ["Android", "IOS"],
      baseLocale: "ko-KR",
    });
  });

  it("reads the catalog a page at a time when asked", async () => {
    const { ctx } = setup();
    await applyCatalog._handler(ctx, {
      projectId: PROJECT,
      products: [coins],
      dryRun: false,
    });
    const first = await getCatalog._handler(ctx, {
      projectId: PROJECT,
      limit: 1,
    });
    expect(first.products.map((p) => p.productId)).toEqual(["coins.100"]);
    expect(first).toMatchObject({ hasMore: true, nextCursor: "coins.100" });
    const second = await getCatalog._handler(ctx, {
      projectId: PROJECT,
      limit: 1,
      cursor: first.nextCursor,
    });
    expect(second.products.map((p) => p.productId)).toEqual(["legacy"]);
    expect(second.hasMore).toBe(false);
    for (const page of [
      { limit: 0 },
      { limit: 501 },
      { limit: 1.5 },
      { cursor: " " },
    ])
      await expect(
        getCatalog._handler(ctx, { projectId: PROJECT, ...page }),
      ).rejects.toThrow(/limit must be|cursor must be/);
  });

  it("exports what it applied", async () => {
    const { ctx } = setup();
    await applyCatalog._handler(ctx, {
      projectId: PROJECT,
      products: [coins],
      dryRun: false,
    });
    const exported = await getCatalog._handler(ctx, {
      projectId: PROJECT,
    });
    expect(exported.products).toEqual([
      {
        productId: "coins.100",
        platforms: ["Android", "IOS"],
        type: "Consumable",
        title: "100 Coins",
        priceAmountMicros: 990_000,
        currency: "USD",
        regions: ["KR", "US"],
      },
      {
        productId: "legacy",
        platforms: ["IOS"],
        type: "NonConsumable",
        title: "Legacy",
      },
    ]);
  });
});

describe("sync job reads", () => {
  it("keep a push scope out of the published job shape", async () => {
    const db = new MemoryDb();
    seedProject(db, "member");
    db.seed("productSyncJobs", {
      projectId: PROJECT,
      platform: "IOS",
      direction: "push",
      dryRun: false,
      scope: { productIds: ["a"], removeProductIds: [] },
      status: "queued",
      progress: { phase: "queued" },
      createdAt: 1,
    });
    const job = await getActiveSyncJob._handler(memoryCtx(db, "users_1"), {
      projectId: PROJECT,
      platform: "IOS",
    });
    expect(job).toMatchObject({ status: "queued", direction: "push" });
    expect(job).not.toHaveProperty("scope");
  });
});
