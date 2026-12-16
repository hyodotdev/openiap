import { describe, expect, it } from "vitest";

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
