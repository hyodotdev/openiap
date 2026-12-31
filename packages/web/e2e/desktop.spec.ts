import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";

import { CARD_SUCCESS, payWithCard } from "./stripe.ts";

const DESKTOP = fileURLToPath(
  new URL("../src/clients/desktop/main.ts", import.meta.url),
);
const SERVER = "http://localhost:8789";

const children = new Set<ChildProcess>();
test.afterEach(() => {
  for (const child of children) child.kill();
  children.clear();
});

interface DesktopRun {
  /** The hosted checkout URL the process asked the system browser to open. */
  checkoutUrl: Promise<string>;
  exit: Promise<{ code: number | null; output: string }>;
}

/** Runs the desktop sample as its own OS process; `--open print` hands the URL to the test's browser instead of the system one. */
function runDesktop(account: string, ...args: string[]): DesktopRun {
  const child = spawn(
    process.execPath,
    [DESKTOP, "--server", SERVER, "--account", account, ...args],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  children.add(child);
  let output = "";
  for (const stream of [child.stdout, child.stderr])
    stream.setEncoding("utf8").on("data", (chunk: string) => {
      output += chunk;
    });
  const exit = new Promise<{ code: number | null; output: string }>(
    (resolve, reject) => {
      child.on("error", reject);
      // "close" comes after the output ended, "exit" may come before.
      child.on("close", (code) => resolve({ code, output }));
    },
  );
  const checkoutUrl = new Promise<string>((resolve, reject) => {
    child.stdout.on("data", () => {
      const url = output.match(/OPEN_URL (\S+)\r?\n/)?.[1];
      if (url) resolve(url);
    });
    exit.then(({ code }) => {
      reject(new Error(`exited with ${code} before a checkout:\n${output}`));
    }, reject);
  });
  // A run that opens no checkout never awaits this.
  checkoutUrl.catch(() => {});
  return { checkoutUrl, exit };
}

test("desktop: a native process pays in the browser, wakes on the loopback return, and a restarted process re-reads the grant", async ({
  page,
}) => {
  const account = `desktop-${randomUUID().slice(0, 8)}`;
  const before = await runDesktop(account, "available-purchases").exit;
  expect(before.code).toBe(3);

  // The first poll comes after the test's own timeout, so only the loopback return can wake the process.
  const buy = runDesktop(
    account,
    "purchase-flow",
    "--open",
    "print",
    "--poll",
    "600",
    "--timeout",
    "600",
  );
  await page.goto(await buy.checkoutUrl);
  await payWithCard(page, CARD_SUCCESS);
  await expect(page).toHaveURL(
    /127\.0\.0\.1:\d+\/return\/[0-9a-f-]+\?.*result=success/,
    {
      timeout: 60_000,
    },
  );

  const bought = await buy.exit;
  expect(bought.output).toMatch(/return signal[\s\S]*succeeded/);
  expect(bought.code).toBe(0);

  const restarted = await runDesktop(account, "available-purchases").exit;
  expect(restarted.output).toContain("entitlements: dev.hyo.martie.certified");
  expect(restarted.output).toMatch(
    /purchase pa_\w+ dev\.hyo\.martie\.certified non-consumable finished=true/,
  );
  expect(restarted.code).toBe(0);
});

test("desktop: subscribes in the browser, then upgrades, schedules a downgrade, cancels, and reactivates from the command line", async ({
  page,
}) => {
  const account = `desktop-${randomUUID().slice(0, 8)}`;
  const monthly = ["--product", "dev.hyo.martie.premium"];
  const yearly = ["--product", "dev.hyo.martie.premium_year"];
  const subscribe = runDesktop(
    account,
    "subscription-flow",
    "subscribe",
    ...monthly,
    "--open",
    "print",
    "--timeout",
    "110",
  );
  await page.goto(await subscribe.checkoutUrl);
  await payWithCard(page, CARD_SUCCESS);
  const subscribed = await subscribe.exit;
  expect(subscribed.output).toMatch(
    /subscription dev\.hyo\.martie\.premium Active .* willRenew=true/,
  );
  expect(subscribed.code).toBe(0);

  const step = async (...args: string[]): Promise<string> => {
    const run = await runDesktop(account, "subscription-flow", ...args).exit;
    expect(run.code).toBe(0);
    return run.output;
  };
  expect(await step("change", ...yearly)).toContain(
    "plan dev.hyo.martie.premium_year",
  );
  expect(await step("change", ...monthly)).toMatch(
    /plan dev\.hyo\.martie\.premium_year -> dev\.hyo\.martie\.premium on /,
  );
  expect(await step("cancel")).toContain("willRenew=false");
  expect(await step("reactivate")).toContain("willRenew=true");
  expect(await step("status", ...yearly)).toMatch(
    /subscription dev\.hyo\.martie\.premium_year Active .* willRenew=true/,
  );
});

test("desktop: leaving checkout makes the process cancel the attempt at the server, and nothing is granted", async ({
  page,
}) => {
  const account = `desktop-${randomUUID().slice(0, 8)}`;
  const buy = runDesktop(
    account,
    "purchase-flow",
    "--open",
    "print",
    "--timeout",
    "110",
  );
  await page.goto(await buy.checkoutUrl);
  await page.locator('a[href*="result=cancel"]').first().click();
  await expect(page).toHaveURL(
    /127\.0\.0\.1:\d+\/return\/[0-9a-f-]+\?.*result=cancel/,
  );

  const cancelled = await buy.exit;
  expect(cancelled.output).toMatch(/attempt pa_\w+ cancelled/);
  expect(cancelled.code).toBe(2);
  expect((await runDesktop(account, "available-purchases").exit).code).toBe(3);
});
