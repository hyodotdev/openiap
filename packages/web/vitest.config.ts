import { defineConfig } from "vitest/config";

// Unit tests only; e2e/*.spec.ts belongs to Playwright (`bun run e2e`).
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Ledger tests sync real files, and a CI disk can stall for seconds.
    testTimeout: 30_000,
  },
});
