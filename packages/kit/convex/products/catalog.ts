// A catalog file lists a project's products once for both stores. Planning is
// pure so the CLI, MCP and tests share one validation and diff.
import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import {
  BASE_LISTING_LOCALE,
  listingLimitsFor,
  localeForAppStoreConnect,
  normalizeBaseLocale,
  normalizeProductLocalizations,
  productLocalizationsValidator,
  type ProductLocalization,
} from "./localizations";
import { isKitAuthored, resubmitsForReview } from "./sync";
import {
  normalizeProductRegions,
  productRegionsValidator,
  type ProductRegions,
} from "./regions";

// A project read past this many rows is refused rather than diffed partially.
export const MAX_CATALOG_PROJECT_ROWS = 2_000;
// Every pulled catalog fits: an entry holds at least one row.
export const MAX_CATALOG_PRODUCTS = MAX_CATALOG_PROJECT_ROWS;

export const productPlatformValidator = v.union(
  v.literal("IOS"),
  v.literal("Android"),
);
export const productTypeValidator = v.union(
  v.literal("Subscription"),
  v.literal("NonConsumable"),
  v.literal("Consumable"),
);
export const billingPeriodValidator = v.union(
  v.literal("P1W"),
  v.literal("P1M"),
  v.literal("P2M"),
  v.literal("P3M"),
  v.literal("P6M"),
  v.literal("P1Y"),
);

export const catalogProductValidator = v.object({
  productId: v.string(),
  platforms: v.array(productPlatformValidator),
  type: productTypeValidator,
  title: v.string(),
  description: v.optional(v.string()),
  // Language of `title` and `description`; en-US when omitted.
  baseLocale: v.optional(v.string()),
  localizations: v.optional(productLocalizationsValidator),
  regions: v.optional(productRegionsValidator),
  priceAmountMicros: v.optional(v.number()),
  currency: v.optional(v.string()),
  billingPeriod: v.optional(billingPeriodValidator),
  subscriptionGroupName: v.optional(v.string()),
  reviewNote: v.optional(v.string()),
});

// Where each product stands, which the file itself leaves out.
export const catalogStatusValidator = v.object({
  productId: v.string(),
  platform: productPlatformValidator,
  state: v.union(
    v.literal("Draft"),
    v.literal("Ready"),
    v.literal("Active"),
    v.literal("Removed"),
  ),
  // App Store Connect's own state, such as WAITING_FOR_REVIEW.
  storeStatus: v.optional(v.string()),
});

const catalogActionValidator = v.union(
  v.literal("create"),
  v.literal("update"),
  v.literal("restore"),
  v.literal("unchanged"),
);

export const catalogPlanValidator = v.object({
  applied: v.boolean(),
  changes: v.array(
    v.object({
      productId: v.string(),
      platform: productPlatformValidator,
      action: catalogActionValidator,
      fields: v.array(v.string()),
      pendingPush: v.boolean(),
    }),
  ),
  errors: v.array(v.object({ path: v.string(), message: v.string() })),
  notInCatalog: v.array(
    v.object({ productId: v.string(), platform: productPlatformValidator }),
  ),
  // Rows outside the file that a push of their store sends too.
  alsoPushed: v.array(
    v.object({
      productId: v.string(),
      platform: productPlatformValidator,
      action: v.union(
        v.literal("create"),
        v.literal("update"),
        v.literal("delete"),
        v.literal("submit"),
      ),
      // Sent only if this push also uploads a new App Review screenshot.
      withNewScreenshot: v.optional(v.literal(true)),
    }),
  ),
  storeSetupMissing: v.object({
    IOS: v.array(v.string()),
    Android: v.array(v.string()),
  }),
  appleReviewScreenshot: v.union(
    v.object({ fileName: v.string(), sha256: v.string() }),
    v.null(),
  ),
});

export type CatalogProduct = Infer<typeof catalogProductValidator>;
export type CatalogPlan = Infer<typeof catalogPlanValidator>;
type AlsoPushed = CatalogPlan["alsoPushed"][number];
type Platform = "IOS" | "Android";
type BillingPeriod = Infer<typeof billingPeriodValidator>;

/** The `upsertProduct` arguments one catalog entry produces for one store. */
export interface CatalogRowArgs {
  productId: string;
  platform: Platform;
  type: CatalogProduct["type"];
  title: string;
  description?: string;
  baseLocale?: string;
  localizations?: ProductLocalization[];
  regions?: ProductRegions;
  priceAmountMicros?: number;
  currency?: string;
  billingPeriod?: BillingPeriod;
  subscriptionGroupName?: string;
  reviewNote?: string;
}

export interface PlannedRow {
  args: CatalogRowArgs;
  change: CatalogPlan["changes"][number];
}

const PRODUCT_ID_PATTERN: Record<Platform, RegExp> = {
  // Play: starts with a lowercase letter or digit; then a-z, 0-9, _ and .
  Android: /^[a-z0-9][a-z0-9._]*$/,
  // App Store Connect: letters, digits, _ and .
  IOS: /^[A-Za-z0-9._]+$/,
};

/** Splits catalog entries into per-store rows, validates them, and diffs them. */
export function planCatalog(
  products: CatalogProduct[],
  existingRows: Doc<"products">[],
  screenshotFileId?: Id<"files">,
): Pick<CatalogPlan, "errors" | "notInCatalog" | "alsoPushed"> & {
  rows: PlannedRow[];
} {
  const errors: CatalogPlan["errors"] = [];
  const rows: PlannedRow[] = [];
  if (products.length === 0)
    errors.push({ path: "products", message: "List at least one product." });
  // Stop here: planning every entry would return more changes than fit.
  if (products.length > MAX_CATALOG_PRODUCTS)
    return {
      errors: [
        {
          path: "products",
          message: `A catalog holds at most ${MAX_CATALOG_PRODUCTS} products.`,
        },
      ],
      rows,
      notInCatalog: [],
      alsoPushed: [],
    };

  const existingByKey = new Map(
    existingRows.map((row) => [`${row.platform}:${row.productId}`, row]),
  );
  const seen = new Set<string>();

  products.forEach((product, index) => {
    const path = `products[${index}]`;
    const fail = (message: string, field?: string) =>
      errors.push({ path: field ? `${path}.${field}` : path, message });

    if (product.platforms.length === 0)
      fail("List at least one platform: IOS, Android.", "platforms");
    if (new Set(product.platforms).size !== product.platforms.length)
      fail("Each platform may appear once.", "platforms");
    if (product.regions !== undefined && product.type === "Subscription")
      fail(
        "Sales regions apply only to Android one-time products. Set a subscription's regions in Play Console.",
        "regions",
      );
    if (product.regions !== undefined && !product.platforms.includes("Android"))
      fail("Sales regions apply only to Android.", "regions");
    if (
      product.subscriptionGroupName !== undefined &&
      product.type !== "Subscription"
    )
      fail(
        "subscriptionGroupName applies only to subscriptions.",
        "subscriptionGroupName",
      );
    if (product.billingPeriod !== undefined && product.type !== "Subscription")
      fail("billingPeriod applies only to subscriptions.", "billingPeriod");
    if (
      (product.priceAmountMicros === undefined) !==
      (product.currency === undefined)
    )
      fail("Set priceAmountMicros and currency together.", "currency");
    if (
      product.priceAmountMicros !== undefined &&
      (!Number.isSafeInteger(product.priceAmountMicros) ||
        product.priceAmountMicros < 0)
    )
      fail(
        "priceAmountMicros must be a whole number of micros (USD 9.99 is 9990000).",
        "priceAmountMicros",
      );
    if (product.currency !== undefined && !/^[A-Z]{3}$/.test(product.currency))
      fail("currency must be an ISO 4217 code such as USD.", "currency");

    for (const platform of new Set(product.platforms)) {
      const key = `${platform}:${product.productId}`;
      if (seen.has(key)) {
        fail(
          `${product.productId} is listed twice for ${platform}.`,
          "productId",
        );
        continue;
      }
      seen.add(key);
      const existing = existingByKey.get(key) ?? null;
      const planned = planRow(
        product,
        platform,
        existing,
        screenshotFileId,
        (message, field) => fail(`${platform}: ${message}`, field),
      );
      if (planned) rows.push(planned);
    }
  });

  const creates = rows.filter((row) => row.change.action === "create").length;
  if (existingRows.length + creates > MAX_CATALOG_PROJECT_ROWS)
    errors.push({
      path: "products",
      message: `A project holds at most ${MAX_CATALOG_PROJECT_ROWS} products; this catalog would make ${existingRows.length + creates}.`,
    });

  const listed = new Set(
    products.flatMap((product) =>
      product.platforms.map((platform) => `${platform}:${product.productId}`),
    ),
  );
  const others = existingRows.filter(
    (row) => !listed.has(`${row.platform}:${row.productId}`),
  );
  return {
    rows,
    errors,
    notInCatalog: others
      .filter((row) => row.state !== "Removed")
      .map(({ productId, platform }) => ({ productId, platform })),
    alsoPushed: others.filter(isKitAuthored).flatMap((row): AlsoPushed[] => {
      const { productId, platform, state, storeRef } = row;
      if (state === "Draft")
        return [
          { productId, platform, action: storeRef ? "update" : "create" },
        ];
      if (state === "Removed" && storeRef)
        return [{ productId, platform, action: "delete" }];
      // Push resubmits Ready iOS rows when the review screenshot changes.
      if (platform !== "IOS" || state !== "Ready") return [];
      return [
        {
          productId,
          platform,
          action: "submit",
          ...(screenshotFileId && resubmitsForReview(row, screenshotFileId)
            ? {}
            : { withNewScreenshot: true }),
        },
      ];
    }),
  };
}

function planRow(
  product: CatalogProduct,
  platform: Platform,
  existing: Doc<"products"> | null,
  screenshotFileId: Id<"files"> | undefined,
  fail: (message: string, field?: string) => void,
): PlannedRow | null {
  let failed = false;
  const report = (message: string, field?: string) => {
    failed = true;
    fail(message, field);
  };
  const { productId, type } = product;
  if (productId.length > 256 || !PRODUCT_ID_PATTERN[platform].test(productId))
    report(
      platform === "Android"
        ? "productId must start with a lowercase letter or digit and use only a-z, 0-9, _ and . (at most 256 characters)."
        : "productId may use only letters, digits, _ and . (at most 256 characters).",
      "productId",
    );
  const title = product.title.trim();
  const limits = listingLimitsFor(platform, type);
  if (!title) report("title is required.", "title");
  else if (limits.title !== undefined && title.length > limits.title)
    report(
      `title is ${title.length} characters; ${platform} accepts at most ${limits.title}.`,
      "title",
    );
  const description = product.description?.trim();
  if (description && description.length > limits.description)
    report(
      `description is ${description.length} characters; ${platform} accepts at most ${limits.description}.`,
      "description",
    );

  let baseLocale: string | undefined;
  if (product.baseLocale !== undefined) {
    try {
      baseLocale = normalizeBaseLocale(product.baseLocale, platform);
    } catch (error) {
      report(messageOf(error), "baseLocale");
    }
  }
  const baseLocaleChanges =
    !!existing &&
    baseLocale !== undefined &&
    baseLocale !== storedBaseLocale(existing);
  // The store keeps a product's main language; IAPKit only labels the text.
  if (baseLocaleChanges && existing?.storeRef)
    report(
      `baseLocale cannot change from ${storedBaseLocale(existing)} after the product exists in the store.`,
      "baseLocale",
    );

  let localizations: ProductLocalization[] | undefined;
  try {
    // A retyped row keeps its stored locales, which must fit the new limits,
    // and none of them may take the new base locale.
    localizations = normalizeProductLocalizations(
      product.localizations ??
        (existing && (existing.type !== type || baseLocaleChanges)
          ? (existing.localizations ?? undefined)
          : undefined),
      platform,
      type,
      baseLocale ?? existing?.baseLocale,
    );
  } catch (error) {
    report(messageOf(error), "localizations");
  }
  let regions: ProductRegions | undefined;
  const usesRegions = platform === "Android" && type !== "Subscription";
  if (usesRegions) {
    try {
      regions = normalizeProductRegions(product.regions);
    } catch (error) {
      report(messageOf(error), "regions");
    }
  }

  // Omitted fields keep the stored value, exactly as `upsertProduct` does,
  // so only a new product must state its price and period.
  if (!existing && product.priceAmountMicros === undefined)
    report("priceAmountMicros and currency are required.", "priceAmountMicros");
  if (
    type === "Subscription" &&
    existing?.type !== "Subscription" &&
    !product.billingPeriod
  )
    report("billingPeriod is required for subscriptions.", "billingPeriod");
  // `upsertProduct` requires the group on every iOS subscription write.
  const subscriptionGroupName =
    platform === "IOS" && type === "Subscription"
      ? (
          product.subscriptionGroupName ?? existing?.subscriptionGroupName
        )?.trim()
      : undefined;
  if (platform === "IOS" && type === "Subscription" && !subscriptionGroupName)
    report(
      "subscriptionGroupName is required for iOS subscriptions. Reuse one name for tiers a user can switch between.",
      "subscriptionGroupName",
    );
  // Play converts between one-time types (its pull imports them all as
  // NonConsumable); no store turns a subscription into a one-time product.
  if (
    existing?.storeRef &&
    existing.type !== type &&
    (platform === "IOS" ||
      (existing.type === "Subscription") !== (type === "Subscription"))
  )
    report(
      `type cannot change from ${existing.type} after the product exists in the store.`,
      "type",
    );
  const args: CatalogRowArgs = {
    productId,
    platform,
    type,
    title,
    ...(description !== undefined ? { description } : {}),
    ...(baseLocale !== undefined ? { baseLocale } : {}),
    ...(product.localizations !== undefined
      ? { localizations: localizations ?? [] }
      : {}),
    // `[]` clears a stored list, as it does for `upsertProduct`.
    ...(usesRegions && product.regions !== undefined
      ? { regions: regions ?? [] }
      : {}),
    ...(product.priceAmountMicros !== undefined
      ? { priceAmountMicros: product.priceAmountMicros }
      : {}),
    ...(product.currency !== undefined ? { currency: product.currency } : {}),
    ...(product.billingPeriod !== undefined
      ? { billingPeriod: product.billingPeriod }
      : {}),
    ...(subscriptionGroupName ? { subscriptionGroupName } : {}),
    ...(platform === "IOS" && product.reviewNote !== undefined
      ? { reviewNote: product.reviewNote }
      : {}),
  };
  const fields = existing ? changedFields(args, existing) : [];
  const action = !existing
    ? "create"
    : existing.state === "Removed"
      ? "restore"
      : fields.length > 0
        ? "update"
        : "unchanged";
  const pendingPush =
    action !== "unchanged" ||
    (!!existing &&
      isKitAuthored(existing) &&
      (existing.state === "Draft" ||
        // Push resubmits it with the project's screenshot.
        (platform === "IOS" &&
          screenshotFileId !== undefined &&
          resubmitsForReview(existing, screenshotFileId))));

  // What the store push checks, for the rows this catalog sends to a store.
  if (pendingPush) {
    const price = product.priceAmountMicros ?? existing?.priceAmountMicros;
    const currency = product.currency ?? existing?.currency;
    if (platform === "IOS" && currency && currency !== "USD")
      report(
        "IAPKit sets App Store prices from a USD price point. Use currency USD.",
        "currency",
      );
    // Play needs a price for every one-time push and to mint a base plan.
    if (
      platform === "Android" &&
      (type !== "Subscription" || !existing?.storeRef) &&
      (!price || !currency)
    )
      report(
        "Google Play needs a price above zero and a currency for this product.",
        "priceAmountMicros",
      );
  }
  // Push updates only a Play subscription's listing, not its base plan.
  const basePlanField = fields.find((field) =>
    ["priceAmountMicros", "currency", "billingPeriod"].includes(field),
  );
  if (
    platform === "Android" &&
    type === "Subscription" &&
    existing?.storeRef &&
    basePlanField
  )
    report(
      "Change a Google Play subscription's price or billing period in Play Console; IAPKit updates its listing only.",
      basePlanField,
    );
  if (failed) return null;
  return {
    args,
    change: { productId, platform, action, fields, pendingPush },
  };
}

function changedFields(
  args: CatalogRowArgs,
  existing: Doc<"products">,
): string[] {
  const fields: string[] = [];
  const differs = (field: keyof CatalogRowArgs, current: unknown) => {
    if (args[field] !== undefined && !sameValue(args[field], current))
      fields.push(field);
  };
  // Stored text may carry whitespace the planner trimmed, and a blank
  // description reads the same as none.
  const text = (value: string | null | undefined) => value?.trim() ?? "";
  const textDiffers = (field: "title" | "description", current?: string) => {
    if (args[field] !== undefined && text(args[field]) !== text(current))
      fields.push(field);
  };
  differs("type", existing.type);
  textDiffers("title", existing.title);
  textDiffers("description", existing.description);
  if (
    args.baseLocale !== undefined &&
    args.baseLocale !== storedBaseLocale(existing)
  )
    fields.push("baseLocale");
  if (args.localizations !== undefined) {
    let current: ProductLocalization[] = [];
    try {
      current =
        normalizeProductLocalizations(
          existing.localizations ?? undefined,
          existing.platform,
          existing.type,
          existing.baseLocale,
        ) ?? [];
    } catch {
      current = existing.localizations ?? [];
    }
    if (!sameValue(args.localizations, current)) fields.push("localizations");
  }
  if (
    args.regions !== undefined &&
    !sameValue(
      args.regions.length === 0 ? undefined : args.regions,
      existing.regions ?? undefined,
    )
  )
    fields.push("regions");
  differs("priceAmountMicros", existing.priceAmountMicros);
  // Push prices an iOS amount stored without a currency in USD, as export does.
  differs(
    "currency",
    existing.currency ??
      (existing.platform === "IOS" && existing.priceAmountMicros !== undefined
        ? "USD"
        : undefined),
  );
  differs("billingPeriod", existing.billingPeriod);
  if (
    args.subscriptionGroupName !== undefined &&
    args.subscriptionGroupName !== text(existing.subscriptionGroupName)
  )
    fields.push("subscriptionGroupName");
  differs("reviewNote", existing.reviewNote);
  return fields;
}

/** A row's base locale in its store's form; en-US when none is stored. */
export function storedBaseLocale(row: Doc<"products">): string {
  const stored = row.baseLocale ?? BASE_LISTING_LOCALE;
  try {
    return normalizeBaseLocale(stored, row.platform);
  } catch {
    return stored;
  }
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function messageOf(error: unknown): string {
  const data = (error as { data?: { message?: unknown } })?.data;
  if (typeof data?.message === "string") return data.message;
  return error instanceof Error ? error.message : String(error);
}

/**
 * The catalog entries that recreate a project's rows. iOS and Android rows of
 * one product merge into one entry when everything they share is equal, with
 * Play's locale codes kept: planning maps `ko-KR` back to ASC's `ko`.
 * Review notes can hold demo-account passwords, so a catalog never reads them
 * back; an omitted note keeps the stored one.
 */
function catalogRows(rows: Doc<"products">[]): Doc<"products">[] {
  return rows
    .filter((row) => row.state !== "Removed")
    .sort(
      (a, b) =>
        a.productId.localeCompare(b.productId) ||
        a.platform.localeCompare(b.platform),
    );
}

export function catalogStatus(
  rows: Doc<"products">[],
): Infer<typeof catalogStatusValidator>[] {
  return catalogRows(rows).map((row) => ({
    productId: row.productId,
    platform: row.platform,
    state: row.state,
    ...(row.storeStatus ? { storeStatus: row.storeStatus } : {}),
  }));
}

// A catalog page stays well under the 1 MiB an MCP client reads at once.
export const CATALOG_PAGE_BYTES = 512 * 1024;
export const DEFAULT_CATALOG_PAGE_SIZE = 200;
export const MAX_CATALOG_PAGE_SIZE = 500;

type CatalogStatus = Infer<typeof catalogStatusValidator>;

/**
 * One page of an exported catalog. Entries of one product stay on one page,
 * so a page always merges back into whole products. The cursor is the last
 * product id on the page; the next page starts after it, so products added or
 * removed between reads shift no other entry.
 */
export interface CatalogResponse {
  products: CatalogProduct[];
  status: CatalogStatus[];
  // Set on a page only.
  hasMore?: boolean;
  nextCursor?: string;
}

export function pageCatalog(
  products: CatalogProduct[],
  status: CatalogStatus[],
  options: { cursor?: string; limit: number; maxBytes?: number },
): CatalogResponse {
  const maxBytes = options.maxBytes ?? CATALOG_PAGE_BYTES;
  const cursor = options.cursor;
  const remaining =
    cursor === undefined
      ? products
      : products.filter((entry) => entry.productId.localeCompare(cursor) > 0);
  const statusById = new Map<string, CatalogStatus[]>();
  for (const row of status)
    statusById.set(row.productId, [
      ...(statusById.get(row.productId) ?? []),
      row,
    ]);
  const encoder = new TextEncoder();
  const page: CatalogProduct[] = [];
  const pageStatus: CatalogStatus[] = [];
  let bytes = 0;
  let index = 0;
  while (index < remaining.length) {
    const productId = remaining[index].productId;
    let end = index;
    while (end < remaining.length && remaining[end].productId === productId)
      end += 1;
    const group = remaining.slice(index, end);
    const groupStatus = statusById.get(productId) ?? [];
    const groupBytes = encoder.encode(
      JSON.stringify([group, groupStatus]),
    ).length;
    // Always take one product, so a page can never come back empty.
    if (
      page.length > 0 &&
      (page.length + group.length > options.limit ||
        bytes + groupBytes > maxBytes)
    )
      break;
    page.push(...group);
    pageStatus.push(...groupStatus);
    bytes += groupBytes;
    index = end;
  }
  const hasMore = index < remaining.length;
  return {
    products: page,
    status: pageStatus,
    hasMore,
    ...(hasMore && page.length > 0
      ? { nextCursor: page[page.length - 1].productId }
      : {}),
  };
}

export function exportCatalog(rows: Doc<"products">[]): CatalogProduct[] {
  const entries: CatalogProduct[] = [];
  const byId = new Map<string, CatalogProduct>();
  for (const row of catalogRows(rows)) {
    const entry = entryFor(row);
    const other = byId.get(row.productId);
    if (other && sameValue(sharedFields(other), sharedFields(entry))) {
      // Android sorts first, so `other` keeps Play's locale codes.
      other.platforms.push(row.platform);
      Object.assign(other, platformFields(entry));
      continue;
    }
    if (!other) byId.set(row.productId, entry);
    entries.push(entry);
  }
  return entries;
}

function entryFor(row: Doc<"products">): CatalogProduct {
  const regions = row.regions ?? undefined;
  // en-US is the default, so only another base language is written out.
  const baseLocale = storedBaseLocale(row);
  const price = row.priceAmountMicros;
  const currency =
    row.currency ??
    (row.platform === "IOS" && price !== undefined ? "USD" : undefined);
  return {
    productId: row.productId,
    platforms: [row.platform],
    type: row.type,
    title: row.title,
    ...(row.description ? { description: row.description } : {}),
    ...(baseLocale !== BASE_LISTING_LOCALE ? { baseLocale } : {}),
    ...(row.localizations?.length ? { localizations: row.localizations } : {}),
    // Only a complete price pair; push treats an iOS amount alone as USD.
    ...(price !== undefined && currency
      ? { priceAmountMicros: price, currency }
      : {}),
    ...(row.type === "Subscription" && row.billingPeriod
      ? { billingPeriod: row.billingPeriod }
      : {}),
    ...(row.platform === "Android" &&
    row.type !== "Subscription" &&
    (regions === "all" || (Array.isArray(regions) && regions.length > 0))
      ? { regions }
      : {}),
    ...(row.platform === "IOS" &&
    row.type === "Subscription" &&
    row.subscriptionGroupName
      ? { subscriptionGroupName: row.subscriptionGroupName }
      : {}),
  };
}

const PLATFORM_FIELDS = ["regions", "subscriptionGroupName"];

function sharedFields(entry: CatalogProduct): Record<string, unknown> {
  const fields: Record<string, unknown> = Object.fromEntries(
    Object.entries(entry).filter(
      ([key]) => key !== "platforms" && !PLATFORM_FIELDS.includes(key),
    ),
  );
  // Play's `ko-KR` and ASC's `ko` name one language.
  if (entry.baseLocale) fields.baseLocale = ascLocaleOrSelf(entry.baseLocale);
  if (entry.localizations)
    fields.localizations = entry.localizations
      .map((listing) => ({
        ...listing,
        locale: ascLocaleOrSelf(listing.locale),
      }))
      .sort((a, b) => a.locale.localeCompare(b.locale));
  return fields;
}

function ascLocaleOrSelf(locale: string): string {
  try {
    return localeForAppStoreConnect(locale);
  } catch {
    return locale;
  }
}

function platformFields(entry: CatalogProduct): Partial<CatalogProduct> {
  return Object.fromEntries(
    Object.entries(entry).filter(([key]) => PLATFORM_FIELDS.includes(key)),
  );
}
