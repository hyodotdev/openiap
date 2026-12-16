import { describe, expect, it, vi } from "vitest";

import { parseEcbDailyRates } from "./rates";

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope><Cube><Cube time='2026-12-15'>
<Cube currency='USD' rate='1.25'/><Cube currency='JPY' rate='150'/>
<Cube currency='KRW' rate='1500.5'/></Cube></Cube></gesmes:Envelope>`;

describe("parseEcbDailyRates", () => {
  it("re-bases ECB euro rates on USD", () => {
    expect(parseEcbDailyRates(SAMPLE)).toEqual({
      asOf: "2026-12-15",
      perUsd: { EUR: 0.8, USD: 1, JPY: 120, KRW: 1200.4 },
    });
  });

  it("refuses a file without a date or a USD rate", () => {
    expect(
      parseEcbDailyRates(SAMPLE.replace("time='2026-12-15'", "")),
    ).toBeNull();
    expect(parseEcbDailyRates(SAMPLE.replace("'USD'", "'GBP'"))).toBeNull();
  });
});

describe("stored USD rates", async () => {
  const { MemoryDb } = await import("../test.memoryDb");
  const { testableFunction } = await import("../test.setup");
  const { latestUsdRates, refreshUsdRates, saveUsdRates } =
    await import("./rates");
  const save = testableFunction(saveUsdRates)._handler;
  const refresh = testableFunction(refreshUsdRates)._handler;

  it("keeps one row per day, updates a republished day and prunes old ones", async () => {
    const db = new MemoryDb();
    const ctx = { db } as never;
    expect(await latestUsdRates(ctx)).toBeNull();
    for (let day = 1; day <= 35; day++) {
      const asOf = `2026-11-${String(day).padStart(2, "0")}`;
      await save(ctx, { asOf, perUsd: { EUR: 0.9 } });
    }
    await save(ctx, { asOf: "2026-11-35", perUsd: { EUR: 0.8 } });
    expect(db.rows("fxRates")).toHaveLength(31);
    expect(await latestUsdRates(ctx)).toEqual({
      asOf: "2026-11-35",
      perUsd: { EUR: 0.8 },
    });
  });

  it("fetches the ECB file and saves it, failing loudly on a bad answer", async () => {
    const runMutation = vi.fn();
    const ctx = { runMutation } as never;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(SAMPLE, { status: 200 })),
    );
    await refresh(ctx, {});
    expect(runMutation).toHaveBeenCalledWith(expect.anything(), {
      asOf: "2026-12-15",
      perUsd: { EUR: 0.8, USD: 1, JPY: 120, KRW: 1200.4 },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 503 })),
    );
    await expect(refresh(ctx, {})).rejects.toThrow("503");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<Cube/>", { status: 200 })),
    );
    await expect(refresh(ctx, {})).rejects.toThrow("no USD rate");
    vi.unstubAllGlobals();
  });
});
