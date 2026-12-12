import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { defineConfig } from "@playwright/test";

import { STRIPE_WEBHOOK_EVENTS } from "./src/server/providers/stripe.ts";

// Real Stripe sandbox (test mode), like the iOS and Android examples use the store sandboxes. Needs .env.local and a logged-in `stripe` CLI profile.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
  throw new Error(
    "e2e runs against the Stripe sandbox: set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in .env.local (see README)",
  );
}
const port = 8789;
const profile = process.env.STRIPE_PROJECT_NAME ?? "openiap-poc";

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  workers: 1,
  use: {
    baseURL: `http://localhost:${port}`,
    // Set PW_CHANNEL=msedge to use an installed Edge instead of a downloaded Chromium.
    channel: process.env.PW_CHANNEL || undefined,
    locale: "en-US",
  },
  webServer: [
    {
      command: `stripe listen --project-name ${profile} --forward-to localhost:${port}/v1/webhooks/stripe --events ${STRIPE_WEBHOOK_EVENTS.join(",")}`,
      wait: { stderr: /Ready!/ },
      reuseExistingServer: false,
    },
    {
      command: "node src/server/main.ts",
      url: `http://localhost:${port}/v1/products`,
      // Server log lines show whether the webhook or the provider-API read confirmed each attempt.
      stdout: "pipe",
      reuseExistingServer: false,
      // The server inherits .env.local; e2e is Stripe only and expects the page to verify with the server alone.
      env: {
        PORT: String(port),
        PUBLIC_URL: `http://localhost:${port}`,
        DATA_DIR: mkdtempSync(path.join(tmpdir(), "openiap-e2e-")),
        SANDBOX_RENEWAL: "1",
        PROVIDER: "stripe",
        IAPKIT_API_KEY: "",
        IAPKIT_BASE_URL: "",
      },
    },
  ],
});
