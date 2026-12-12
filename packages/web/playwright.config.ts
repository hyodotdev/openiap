import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { defineConfig } from "@playwright/test";

import { STRIPE_WEBHOOK_EVENTS } from "./src/server/providers/stripe.ts";

// Real Stripe sandbox (test mode), like the iOS and Android examples use the store sandboxes. Needs .env.local and a logged-in `stripe` CLI profile,
// or, with STRIPE_E2E_WEBHOOKS=off, only a test secret key: the server then confirms every payment by reading it from Stripe's API.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const webhooks = process.env.STRIPE_E2E_WEBHOOKS !== "off";
if (!webhooks) {
  // Signs only the local replay test's events; nothing comes from Stripe without `stripe listen`.
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_local_e2e_without_webhooks";
}
if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
  throw new Error(
    "e2e runs against the Stripe sandbox: set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in .env.local, or STRIPE_SECRET_KEY with STRIPE_E2E_WEBHOOKS=off (see README)",
  );
}
const port = 8789;
const profile = process.env.STRIPE_PROJECT_NAME ?? "openiap-poc";
const server = {
  command: "node src/server/main.ts",
  url: `http://localhost:${port}/v1/products`,
  // Server log lines show whether the webhook or the provider-API read confirmed each attempt.
  stdout: "pipe" as const,
  reuseExistingServer: false,
  // The server inherits .env.local; e2e is Stripe only and expects the page to verify with the server alone.
  env: {
    PORT: String(port),
    PUBLIC_URL: `http://localhost:${port}`,
    DATA_DIR: mkdtempSync(path.join(tmpdir(), "openiap-e2e-")),
    SANDBOX_RENEWAL: "1",
    PROVIDER: "stripe",
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    IAPKIT_API_KEY: "",
    IAPKIT_BASE_URL: "",
  },
};

export default defineConfig({
  testDir: "e2e",
  // Refunds and disputes reach the server only as Stripe webhooks.
  testIgnore: webhooks ? [] : ["refund.spec.ts"],
  timeout: 120_000,
  workers: 1,
  use: {
    baseURL: `http://localhost:${port}`,
    // Set PW_CHANNEL=msedge to use an installed Edge instead of a downloaded Chromium.
    channel: process.env.PW_CHANNEL || undefined,
    locale: "en-US",
  },
  webServer: webhooks
    ? [
        {
          command: `stripe listen --project-name ${profile} --forward-to localhost:${port}/v1/webhooks/stripe --events ${STRIPE_WEBHOOK_EVENTS.join(",")}`,
          wait: { stderr: /Ready!/ },
          reuseExistingServer: false,
        },
        server,
      ]
    : [server],
});
