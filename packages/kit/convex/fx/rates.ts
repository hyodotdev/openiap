import { v } from "convex/values";

import { internal } from "../_generated/api";
import type { QueryCtx } from "../_generated/server";
import { internalAction, internalMutation } from "../_generated/server";

// Daily ECB reference rates, re-based on USD, so revenue in many currencies
// can be summed. They are reference rates, not what a store paid out.
const ECB_DAILY_URL =
  "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";

export const usdRatesValidator = v.object({
  asOf: v.string(),
  // Units of each currency per 1 USD.
  perUsd: v.record(v.string(), v.number()),
});

/** Parses the ECB daily file into units per 1 USD; null if it is unusable. */
export function parseEcbDailyRates(
  xml: string,
): { asOf: string; perUsd: Record<string, number> } | null {
  const asOf = /time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1];
  const perEur: Record<string, number> = { EUR: 1 };
  for (const match of xml.matchAll(
    /currency=['"]([A-Z]{3})['"]\s+rate=['"]([0-9.]+)['"]/g,
  )) {
    const rate = Number(match[2]);
    if (rate > 0) perEur[match[1]] = rate;
  }
  const usdPerEur = perEur.USD;
  if (!asOf || !usdPerEur) return null;
  const perUsd: Record<string, number> = {};
  for (const [currency, rate] of Object.entries(perEur)) {
    perUsd[currency] = rate / usdPerEur;
  }
  return { asOf, perUsd };
}

export async function latestUsdRates(ctx: QueryCtx) {
  const row = await ctx.db
    .query("fxRates")
    .withIndex("by_as_of")
    .order("desc")
    .first();
  return row ? { asOf: row.asOf, perUsd: row.perUsd } : null;
}

export const refreshUsdRates = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const response = await fetch(ECB_DAILY_URL, {
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok)
      throw new Error(`ECB rates fetch failed: ${response.status}`);
    const rates = parseEcbDailyRates(await response.text());
    if (!rates) throw new Error("ECB rates file had no USD rate");
    await ctx.runMutation(internal.fx.rates.saveUsdRates, rates);
    return null;
  },
});

export const saveUsdRates = internalMutation({
  args: usdRatesValidator,
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("fxRates")
      .withIndex("by_as_of", (q) => q.eq("asOf", args.asOf))
      .unique();
    if (existing) await ctx.db.patch(existing._id, { perUsd: args.perUsd });
    else await ctx.db.insert("fxRates", args);
    // Keep a month of days; analytics read only the latest.
    const old = await ctx.db
      .query("fxRates")
      .withIndex("by_as_of")
      .order("asc")
      .take(40);
    for (const row of old.slice(0, Math.max(0, old.length - 31))) {
      await ctx.db.delete(row._id);
    }
    return null;
  },
});
