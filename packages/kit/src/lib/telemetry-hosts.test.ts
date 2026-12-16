import { describe, expect, test } from "vitest";

import { isTelemetryHost } from "./telemetry-hosts";

describe("isTelemetryHost", () => {
  test("allows OpenIAP's hosts without any setting", () => {
    expect(isTelemetryHost("kit.openiap.dev", {})).toBe(true);
    expect(isTelemetryHost("localhost", {})).toBe(true);
  });

  test("keeps telemetry off on other hosts unless they are listed", () => {
    expect(isTelemetryHost("iap.example.com", {})).toBe(false);
    expect(
      isTelemetryHost("iap.example.com", { VITE_KIT_TELEMETRY_HOSTS: "" }),
    ).toBe(false);
  });

  test("adds the hosts a self-hosted build lists", () => {
    const env = { VITE_KIT_TELEMETRY_HOSTS: " IAP.example.com , other.dev " };
    expect(isTelemetryHost("iap.example.com", env)).toBe(true);
    expect(isTelemetryHost("other.dev", env)).toBe(true);
    expect(isTelemetryHost("example.com", env)).toBe(false);
  });
});
