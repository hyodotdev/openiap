import { defineConfig } from "vitest/config";

// Unit tests only; e2e/*.spec.ts belongs to Playwright (`bun run e2e`).
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
  },
});
