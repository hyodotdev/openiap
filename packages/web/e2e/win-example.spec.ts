import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  chromium,
  expect,
  test,
  type Browser,
  type Page,
} from "@playwright/test";

import { CARD_SUCCESS, payWithCard } from "./stripe.ts";

// The Windows example app from packages/win, which wraps this package's page.
const EXAMPLE_EXE = fileURLToPath(
  new URL(
    "../../win/Example/target/debug/openiap-win-example.exe",
    import.meta.url,
  ),
);
const SERVER = "http://localhost:8789";
const DEBUG_PORT = 9339;

interface ExampleRun {
  page: Page;
  /** The next URL the app asked the system browser to open: a checkout, or the billing portal. */
  nextUrl: () => Promise<string>;
  close: () => Promise<void>;
}

/** Launches the example app and attaches to its WebView2 over CDP; OPENIAP_OPEN=print hands checkout to the test's browser. */
async function launchExample(account: string): Promise<ExampleRun> {
  const child = spawn(EXAMPLE_EXE, [], {
    env: {
      ...process.env,
      SERVER_URL: SERVER,
      APP_ACCOUNT: account,
      OPENIAP_OPEN: "print",
      // The app's own IAPKit settings would take over from the e2e server's, which has none.
      OPENIAP_IAPKIT_API_KEY: "",
      OPENIAP_IAPKIT_BASE_URL: "",
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${DEBUG_PORT}`,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  for (const stream of [child.stdout, child.stderr])
    stream.setEncoding("utf8").on("data", (chunk: string) => {
      output += chunk;
    });
  const exited = new Promise<void>((resolve) =>
    child.on("exit", () => resolve()),
  );

  let browser: Browser | null = null;
  let page: Page | undefined;
  for (let tries = 0; !page && tries < 60; tries += 1) {
    browser ??= await chromium
      .connectOverCDP(`http://127.0.0.1:${DEBUG_PORT}`)
      .catch(() => null);
    page = browser
      ?.contexts()
      .flatMap((context) => context.pages())
      .find((candidate) => candidate.url().startsWith(SERVER));
    if (!page) await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!browser || !page) {
    child.kill();
    throw new Error(`the example app's page never appeared:\n${output}`);
  }
  const attached = browser;
  let taken = 0;
  return {
    page,
    nextUrl: async () => {
      const urls = () =>
        [...output.matchAll(/OPEN_URL (\S+)\r?\n/g)].map((match) => match[1]!);
      await expect
        .poll(() => urls().length, { timeout: 30_000 })
        .toBeGreaterThan(taken);
      return urls()[taken++]!;
    },
    close: async () => {
      await attached.close();
      child.kill();
      await exited;
    },
  };
}

test.skip(
  process.platform !== "win32" || !existsSync(EXAMPLE_EXE),
  "needs a debug build of the Windows example: run `bun run example` in packages/win once, or `node scripts/export-page.ts ../win/Example/dist` then `cargo build --manifest-path ../win/Example/Cargo.toml`",
);

const CERTIFIED = "dev.hyo.martie.certified";
const BULBS = "dev.hyo.martie.10bulbs";
const MONTHLY = "dev.hyo.martie.premium";
const YEARLY = "dev.hyo.martie.premium_year";

test("win example: the Tauri window buys a non-consumable in the system browser through the native bridge, and a restarted app re-reads it", async ({
  page: browserPage,
}) => {
  const account = `win-example-${randomUUID().slice(0, 8)}`;
  const first = await launchExample(account);
  try {
    await expect(first.page.locator(".subtitle")).toContainText(
      "Channel: desktop-direct",
    );
    await first.page.evaluate(() => (location.hash = "#/purchase-flow"));
    await first.page
      .locator(
        `#available-products [data-product="${CERTIFIED}"] [data-action="purchase"]`,
      )
      .click();

    await browserPage.goto(await first.nextUrl());
    await payWithCard(browserPage, CARD_SUCCESS);
    // The app's own loopback listener answers the return.
    await expect(browserPage).toHaveURL(
      /127\.0\.0\.1:\d+\/return(?:\/[0-9a-f]+)?\?.*result=success/,
      { timeout: 60_000 },
    );
    await expect(browserPage.locator("body")).toContainText(
      "Return to the app",
    );

    await expect(first.page.locator("#latest-status")).toHaveText(
      "Purchase verified. Access granted.",
      { timeout: 60_000 },
    );
  } finally {
    await first.close();
  }

  const restarted = await launchExample(account);
  try {
    await restarted.page.evaluate(() => (location.hash = "#/purchase-flow"));
    await expect(
      restarted.page.locator(
        `#available-purchases [data-purchase-product="${CERTIFIED}"]`,
      ),
    ).toBeVisible();
    await expect(
      restarted.page.locator(
        `#available-products [data-product="${CERTIFIED}"]`,
      ),
    ).toHaveCount(0);
  } finally {
    await restarted.close();
  }
});

test("win example: leaving checkout in the system browser cancels the attempt from the Tauri window", async ({
  page: browserPage,
}) => {
  const example = await launchExample(
    `win-example-${randomUUID().slice(0, 8)}`,
  );
  try {
    await example.page.evaluate(() => (location.hash = "#/purchase-flow"));
    await example.page
      .locator(
        `#available-products [data-product="${CERTIFIED}"] [data-action="purchase"]`,
      )
      .click();

    await browserPage.goto(await example.nextUrl());
    await browserPage.locator('a[href*="result=cancel"]').first().click();
    await expect(browserPage).toHaveURL(
      /127\.0\.0\.1:\d+\/return(?:\/[0-9a-f]+)?\?.*result=cancel/,
    );

    await expect(example.page.locator("#latest-status")).toHaveText(
      "Purchase cancelled by user",
      { timeout: 30_000 },
    );
    await expect(
      example.page.locator(`#available-products [data-product="${CERTIFIED}"]`),
    ).toBeVisible();
  } finally {
    await example.close();
  }
});

test("win example: a consumable is consumed on finish and sells again", async ({
  page: browserPage,
}) => {
  test.setTimeout(240_000);
  const app = await launchExample(`win-example-${randomUUID().slice(0, 8)}`);
  const purchase = app.page.locator(
    `#available-products [data-product="${BULBS}"] [data-action="purchase"]`,
  );
  try {
    await app.page.evaluate(() => (location.hash = "#/purchase-flow"));
    for (let round = 0; round < 2; round += 1) {
      await purchase.click();
      await browserPage.goto(await app.nextUrl());
      await payWithCard(browserPage, CARD_SUCCESS);
      await expect(browserPage).toHaveURL(/127\.0\.0\.1:\d+\/return/, {
        timeout: 60_000,
      });
      await expect(app.page.locator("#latest-status")).toHaveText(
        "Purchase verified. Access granted.",
        { timeout: 60_000 },
      );
      await expect(purchase).toBeEnabled();
      await expect(
        app.page.locator(
          `#available-purchases [data-purchase-product="${BULBS}"]`,
        ),
      ).toHaveCount(0);
    }
  } finally {
    await app.close();
  }
});

test("win example: subscribes, upgrades, schedules a downgrade, cancels, reactivates and opens the portal in the Tauri window", async ({
  page: browserPage,
}) => {
  test.setTimeout(240_000);
  const account = `win-example-${randomUUID().slice(0, 8)}`;
  const app = await launchExample(account);
  const button = (productId: string) =>
    app.page.locator(
      `[data-subscription="${productId}"] [data-action="subscribe"]`,
    );
  try {
    await app.page.evaluate(() => (location.hash = "#/subscription-flow"));
    await button(MONTHLY).click();
    await browserPage.goto(await app.nextUrl());
    await payWithCard(browserPage, CARD_SUCCESS);
    await expect(app.page.locator("#latest-status")).toHaveText(
      "Subscription verified. Access granted.",
      { timeout: 60_000 },
    );
    await expect(button(YEARLY)).toHaveText("⬆️ Upgrade");
    await button(YEARLY).click();
    await app.page.locator("#confirm-ok").click();
    await expect(app.page.locator("#latest-status")).toHaveText(
      "Upgraded to Premium (yearly). The prorated difference was charged now.",
      { timeout: 30_000 },
    );
    await expect(button(YEARLY)).toHaveText("✅ Subscribed");

    await button(MONTHLY).click();
    await app.page.locator("#confirm-ok").click();
    await expect(app.page.locator("#latest-status")).toContainText(
      "Downgrade to Premium (monthly) scheduled for",
      { timeout: 30_000 },
    );
    await expect(button(MONTHLY)).toHaveText("⏳ Scheduled");

    await app.page.locator("#cancel-subscription").click();
    await app.page.locator("#confirm-ok").click();
    await expect(app.page.locator("#latest-status")).toContainText(
      "Subscription cancelled. Access lasts until",
      { timeout: 30_000 },
    );
    await expect(app.page.locator("#auto-renew")).toHaveText("⚠️ Cancelled");

    await button(YEARLY).click();
    await app.page.locator("#confirm-ok").click();
    await expect(app.page.locator("#latest-status")).toHaveText(
      "Subscription reactivated. Auto-renew is on.",
      { timeout: 30_000 },
    );
    await expect(app.page.locator("#auto-renew")).toHaveText("✅ Enabled");

    await app.page.evaluate(() => (location.hash = "#/available-purchases"));
    await app.page.locator("#manage-subscriptions").click();
    expect(new URL(await app.nextUrl()).host).toBe("billing.stripe.com");
  } finally {
    await app.close();
  }
});
