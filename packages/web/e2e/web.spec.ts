import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

import type { ActiveSubscription } from "../src/core/types.ts";
import { stripeSignature } from "../src/server/signature.ts";
import {
  answer3ds,
  CARD_3DS,
  CARD_DECLINED,
  CARD_SUCCESS,
  entitlementsOf,
  inFrames,
  paidInvoicesOf,
  payWithCard,
  sessionIdOf,
} from "./stripe.ts";

const CERTIFIED = "dev.hyo.martie.certified";
const BULBS = "dev.hyo.martie.10bulbs";
const MONTHLY = "dev.hyo.martie.premium";
const YEARLY = "dev.hyo.martie.premium_year";
const VERIFIED = "Purchase verified. Access granted.";

function newAccount(): string {
  return `web-${randomUUID().slice(0, 8)}`;
}

function productCard(page: Page, productId: string) {
  return page.locator(`#available-products [data-product="${productId}"]`);
}

function subscriptionButton(page: Page, productId: string) {
  return page.locator(
    `[data-subscription="${productId}"] [data-action="subscribe"]`,
  );
}

async function openPurchaseFlow(page: Page, account: string): Promise<void> {
  await page.goto(`/?account=${account}#/purchase-flow`);
  await expect(
    page.getByRole("heading", { name: "Pay, verify, finish" }),
  ).toBeVisible();
}

async function startCheckout(
  page: Page,
  productId = CERTIFIED,
): Promise<string> {
  const account = newAccount();
  await openPurchaseFlow(page, account);
  await productCard(page, productId)
    .locator('[data-action="purchase"]')
    .click();
  await expect(page).toHaveURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });
  return account;
}

test("home shows the example apps' flow menu and explains unsupported flows", async ({
  page,
}) => {
  await page.goto("/?account=menu-check");
  await expect(
    page.getByRole("heading", { name: "Choose a flow" }),
  ).toBeVisible();
  await expect(page.locator(".menu-item strong")).toHaveText([
    "All Products",
    "Purchase",
    "Subscription Flow",
    "Available Purchases",
    "Offer Code Redemption",
    "Alternative Billing",
    "App Ownership",
  ]);
  await page.getByRole("link", { name: /All Products/ }).click();
  await expect(page.getByText("3 product(s) loaded")).toBeVisible();
  await expect(page.getByText("2 subscription(s) loaded")).toBeVisible();
  await page
    .locator(`[data-product="${YEARLY}"] [data-action="details"]`)
    .click();
  await expect(page.locator("dialog")).toContainText("Product Details");
  await expect(page.locator("dialog")).toContainText("$49.99");
  await page.keyboard.press("Escape");

  await page.goto("/?account=menu-check#/offer-code");
  await expect(page.locator('[data-unsupported="offer-code"]')).toContainText(
    "Not supported on web",
  );
});

test("non-consumable 4242: pays, returns, verifies, finishes, and stays owned after a reload", async ({
  page,
  request,
}) => {
  const account = await startCheckout(page, CERTIFIED);
  await payWithCard(page, CARD_SUCCESS);

  await expect(page).toHaveURL(/localhost:8789/, { timeout: 60_000 });
  await expect(page.locator("#latest-status")).toHaveText(VERIFIED, {
    timeout: 30_000,
  });
  await expect(page.locator('#purchase-steps [data-state="done"]')).toHaveCount(
    3,
  );
  await expect(
    page.locator(`#available-purchases [data-purchase-product="${CERTIFIED}"]`),
  ).toBeVisible();
  // An owned non-consumable leaves the list of products to buy.
  await expect(productCard(page, CERTIFIED)).toHaveCount(0);
  await page.reload();
  await expect(
    page.locator(`#available-purchases [data-purchase-product="${CERTIFIED}"]`),
  ).toBeVisible();
  await expect(productCard(page, CERTIFIED)).toHaveCount(0);
  expect(await entitlementsOf(request, account)).toEqual([CERTIFIED]);
});

test("consumable 4242: pays, is consumed on finish, and can be bought again", async ({
  page,
  request,
}) => {
  const account = await startCheckout(page, BULBS);
  await payWithCard(page, CARD_SUCCESS);
  await expect(page.locator("#latest-status")).toHaveText(VERIFIED, {
    timeout: 60_000,
  });
  await expect(page.locator("#latest-purchase")).toContainText(BULBS);

  const purchases = await request.get("/v1/purchases", {
    headers: { "x-openiap-account": account },
  });
  expect(await purchases.json()).toEqual([]);
  expect(await entitlementsOf(request, account)).toEqual([]);
  await expect(
    productCard(page, BULBS).locator('[data-action="purchase"]'),
  ).toBeEnabled();
});

test("declined card: checkout stays open and nothing is granted", async ({
  page,
  request,
}) => {
  const account = await startCheckout(page);
  await payWithCard(page, CARD_DECLINED);

  await expect(
    await inFrames(page, (frame) => frame.getByText(/declined/i)),
  ).toBeVisible();
  expect(page.url()).toMatch(/^https:\/\/checkout\.stripe\.com\//);
  expect(await entitlementsOf(request, account)).toEqual([]);
});

test("3D Secure: a failed bank check grants nothing, and completing it grants the product", async ({
  page,
  request,
}) => {
  const account = await startCheckout(page);
  await payWithCard(page, CARD_3DS);
  await answer3ds(page, "fail");
  await expect(
    await inFrames(page, (frame) =>
      frame.getByText(/unable to authenticate|authentication failed/i),
    ),
  ).toBeVisible();
  expect(await entitlementsOf(request, account)).toEqual([]);

  await payWithCard(page, CARD_3DS);
  await answer3ds(page, "complete");
  await expect(page.locator("#latest-status")).toHaveText(VERIFIED, {
    timeout: 60_000,
  });
  expect(await entitlementsOf(request, account)).toEqual([CERTIFIED]);
});

test("cancel: leaving checkout closes it at the server and grants nothing", async ({
  page,
  request,
}) => {
  const account = await startCheckout(page);
  await page.locator('a[href*="result=cancel"]').first().click();

  // The page asks the server to cancel the attempt; nothing here expires the session.
  await expect(page).toHaveURL(/localhost:8789/);
  await expect(page.locator("#latest-status")).toHaveText(
    "Purchase cancelled by user",
    { timeout: 30_000 },
  );
  await expect(productCard(page, CERTIFIED)).toBeVisible();
  expect(await entitlementsOf(request, account)).toEqual([]);
});

test("a success URL without a payment grants nothing", async ({
  page,
  request,
}) => {
  const account = newAccount();
  await openPurchaseFlow(page, account);
  const created = await request.post("/v1/purchase-attempts", {
    headers: { "x-openiap-account": account },
    data: {
      productId: CERTIFIED,
      returnUrl: new URL(`/?account=${account}#/purchase-flow`, page.url())
        .href,
    },
  });
  const attempt = (await created.json()) as { id: string };

  await page.goto(`/checkout/return?attempt=${attempt.id}&result=success`);
  await expect(page.locator("#latest-status")).toHaveText(
    "Processing purchase...",
  );
  await page.waitForTimeout(3_000);
  await expect(page.locator("#latest-status")).not.toHaveText(VERIFIED);
  expect(await entitlementsOf(request, account)).toEqual([]);
});

test("a replayed webhook event grants once and a forged signature is refused", async ({
  page,
  request,
}) => {
  const account = await startCheckout(page);
  const sessionId = sessionIdOf(page);
  await payWithCard(page, CARD_SUCCESS);
  await expect(page.locator("#latest-status")).toHaveText(VERIFIED, {
    timeout: 60_000,
  });

  // A correctly signed event for the real paid session, delivered twice, then once with a wrong key.
  const body = JSON.stringify({
    id: `evt_replay_${randomUUID().slice(0, 8)}`,
    type: "checkout.session.completed",
    livemode: false,
    data: { object: { id: sessionId } },
  });
  const deliver = (secret: string) =>
    request.post("/v1/webhooks/stripe", {
      headers: {
        "content-type": "application/json",
        "stripe-signature": stripeSignature.sign(
          secret,
          body,
          Math.floor(Date.now() / 1000),
        ),
      },
      data: body,
    });
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
  expect(await (await deliver(secret)).json()).toEqual({ received: true });
  expect(await (await deliver(secret)).json()).toEqual({ duplicate: true });
  expect((await deliver("whsec_not_the_secret")).status()).toBe(400);
  // Entitlements name each product once, so only the purchases can show a second grant.
  const purchases = await request.get("/v1/purchases", {
    headers: { "x-openiap-account": account },
  });
  expect(await purchases.json()).toHaveLength(1);
  expect(await entitlementsOf(request, account)).toEqual([CERTIFIED]);
});

test("subscription: subscribe, upgrade now, schedule a downgrade, cancel at period end, reactivate, manage", async ({
  page,
  request,
}) => {
  test.setTimeout(240_000);
  const account = newAccount();
  const headers = { "x-openiap-account": account };
  await page.goto(`/?account=${account}#/subscription-flow`);
  await expect(
    page.getByRole("heading", { name: "Subscription Flow" }),
  ).toBeVisible();
  await expect(subscriptionButton(page, MONTHLY)).toHaveText("Subscribe");

  await subscriptionButton(page, MONTHLY).click();
  await expect(page).toHaveURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });
  await payWithCard(page, CARD_SUCCESS);
  await expect(page).toHaveURL(/localhost:8789\/.*#\/subscription-flow/, {
    timeout: 60_000,
  });
  await expect(page.locator("#latest-status")).toHaveText(
    "Subscription verified. Access granted.",
    { timeout: 30_000 },
  );
  await expect(page.locator("#subscription-status")).toContainText(MONTHLY);
  await expect(page.locator("#auto-renew")).toHaveText("✅ Enabled");
  await expect(subscriptionButton(page, MONTHLY)).toHaveText("✅ Subscribed");
  await expect(subscriptionButton(page, YEARLY)).toHaveText("⬆️ Upgrade");
  expect(await entitlementsOf(request, account)).toEqual([MONTHLY]);

  // Upgrade: confirmed in the app, charged now with proration.
  await subscriptionButton(page, YEARLY).click();
  await expect(page.locator("dialog")).toContainText("Upgrade Subscription");
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#latest-status")).toHaveText(
    "Upgraded to Premium (yearly). The prorated difference was charged now.",
    { timeout: 30_000 },
  );
  await expect(subscriptionButton(page, YEARLY)).toHaveText("✅ Subscribed");
  await expect(subscriptionButton(page, MONTHLY)).toHaveText("⬇️ Downgrade");
  expect(await entitlementsOf(request, account)).toEqual([YEARLY]);

  // Downgrade: scheduled for the renewal date, the yearly plan stays until then.
  await subscriptionButton(page, MONTHLY).click();
  await expect(page.locator("dialog")).toContainText("Downgrade Subscription");
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#latest-status")).toContainText(
    "Downgrade to Premium (monthly) scheduled for",
    { timeout: 30_000 },
  );
  await expect(subscriptionButton(page, MONTHLY)).toHaveText("⏳ Scheduled");
  await expect(page.locator("#subscription-status")).toContainText(
    "Will renew as Premium (monthly)",
  );
  const [scheduled] = (await (
    await request.get("/v1/subscriptions", { headers })
  ).json()) as ActiveSubscription[];
  expect(scheduled).toMatchObject({
    productId: YEARLY,
    pendingProductIdWeb: MONTHLY,
  });

  // Cancel at period end, as the provider's page would; access stays until expiry.
  const cancelled = await request.post("/v1/subscriptions/auto-renew", {
    headers,
    data: { willRenew: false },
  });
  expect(await cancelled.json()).toMatchObject({
    isActive: true,
    willRenewWeb: false,
  });
  await page.locator("#refresh-status").click();
  await expect(page.locator("#auto-renew")).toHaveText("⚠️ Cancelled");
  await expect(subscriptionButton(page, YEARLY)).toHaveText("🔄 Reactivate");
  expect(await entitlementsOf(request, account)).toEqual([YEARLY]);

  await subscriptionButton(page, YEARLY).click();
  await expect(page.locator("dialog")).toContainText("Reactivate Subscription");
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#latest-status")).toHaveText(
    "Subscription reactivated. Auto-renew is on.",
    { timeout: 30_000 },
  );
  await expect(page.locator("#auto-renew")).toHaveText("✅ Enabled");

  // Available Purchases lists the live subscription; Manage opens Stripe's billing portal.
  await page.goto(`/?account=${account}#/available-purchases`);
  await expect(
    page.locator(`#active-subscriptions [data-subscription="${YEARLY}"]`),
  ).toContainText("✅ Active");
  await page.locator("#restore").click();
  await expect(page.locator("#restore-status")).toHaveText(
    "Purchases restored.",
  );
  await page.locator("#manage-subscriptions").click();
  await expect(page).toHaveURL(/^https:\/\/billing\.stripe\.com\//, {
    timeout: 30_000,
  });
});

test("subscription screen: reopened while a change runs, it stays locked and shows the result, not an older screen's failed read", async ({
  page,
}) => {
  const account = newAccount();
  let willRenewWeb = true;
  let failRead: (() => void) | undefined;
  let holdRead = false;
  let finishChange: () => void = () => {};
  const changing = new Promise<void>((resolve) => (finishChange = resolve));
  const subscription = () => ({
    productId: MONTHLY,
    isActive: true,
    transactionId: "pa_e2e",
    transactionDate: Date.now(),
    purchaseToken: "sub_e2e",
    expirationDateWeb: Date.now() + 86_400_000,
    willRenewWeb,
    environmentWeb: "sandbox",
  });
  await page.route("**/v1/subscriptions", async (route) => {
    if (!holdRead) return route.fulfill({ json: [subscription()] });
    holdRead = false;
    await new Promise<void>((resolve) => (failRead = resolve));
    await route.abort();
  });
  await page.route("**/v1/subscriptions/auto-renew", async (route) => {
    await changing;
    willRenewWeb = false;
    await route.fulfill({ json: subscription() });
  });
  await page.goto(`/?account=${account}#/subscription-flow`);
  await expect(page.locator("#auto-renew")).toHaveText("✅ Enabled");

  // The first screen leaves a read unanswered and a cancellation running.
  holdRead = true;
  await page.locator("#header-refresh").click();
  await expect.poll(() => Boolean(failRead)).toBe(true);
  await page.locator("#cancel-subscription").click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#cancel-subscription")).toBeDisabled();

  await page.evaluate(() => (location.hash = "#/"));
  await expect(
    page.getByRole("heading", { name: "Subscription Flow" }),
  ).toBeHidden();
  await page.evaluate(() => (location.hash = "#/subscription-flow"));
  await expect(page.locator("#auto-renew")).toHaveText("✅ Enabled");
  await expect(page.locator("#cancel-subscription")).toBeDisabled();
  await expect(page.locator("#latest-status")).toHaveText(
    "A subscription change is still running...",
  );

  finishChange();
  await expect(page.locator("#latest-status")).toContainText(
    "Subscription cancelled. Access lasts until",
  );
  await expect(page.locator("#auto-renew")).toHaveText("⚠️ Cancelled");
  const aborted = page.waitForEvent("requestfailed");
  failRead?.();
  await aborted;
  await page.waitForTimeout(500);
  await expect(page.locator("#latest-status")).toContainText(
    "Subscription cancelled. Access lasts until",
  );
});

test("keyboard: a button keeps the focus while its own work runs", async ({
  page,
}) => {
  await page.goto(`/?account=${newAccount()}#/available-purchases`);
  const restore = page.locator("#restore");
  await restore.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#restore-status")).toHaveText(
    "Purchases restored.",
  );

  let answer: () => void = () => {};
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/v1/subscriptions", async (route) => {
    await answered;
    await route.fulfill({ json: [] });
  });
  await page.keyboard.press("Enter");
  await expect(restore).toBeDisabled();
  await expect(restore).toBeFocused();
  answer();
  await expect(restore).toBeEnabled();
  await expect(restore).toBeFocused();
});

test("subscription renewals: Renew Now charges the next period, applies a scheduled downgrade, and ends a cancelled subscription", async ({
  page,
  request,
}) => {
  test.setTimeout(1_920_000);
  const renewal = { timeout: 600_000 };
  const account = newAccount();
  const headers = { "x-openiap-account": account };
  const expiresAt = async (): Promise<number> => {
    const [live] = (await (
      await request.get("/v1/subscriptions", { headers })
    ).json()) as ActiveSubscription[];
    return live.expirationDateWeb ?? 0;
  };
  await page.goto(`/?account=${account}#/subscription-flow`);
  await subscriptionButton(page, MONTHLY).click();
  await expect(page).toHaveURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });
  await payWithCard(page, CARD_SUCCESS);
  await expect(page.locator("#latest-status")).toHaveText(
    "Subscription verified. Access granted.",
    { timeout: 90_000 },
  );
  const firstPeriodEnd = await expiresAt();

  // Renewal: Stripe's scheduler opens the next period and bills it with a renewal invoice.
  await page.locator("#renew-now").click();
  await expect(page.locator("#latest-status")).toContainText(
    "Renewed Premium (monthly). Next renewal",
    renewal,
  );
  expect(await expiresAt()).toBeGreaterThan(firstPeriodEnd);
  const cycles = async (): Promise<number> =>
    (await paidInvoicesOf(account)).filter(
      (reason) => reason === "subscription_cycle",
    ).length;
  await expect.poll(cycles, { timeout: 30_000 }).toBe(1);

  // A downgrade scheduled for the renewal takes effect when it renews.
  await subscriptionButton(page, YEARLY).click();
  await page.locator("#confirm-ok").click();
  await expect(subscriptionButton(page, YEARLY)).toHaveText("✅ Subscribed", {
    timeout: 30_000,
  });
  await subscriptionButton(page, MONTHLY).click();
  await page.locator("#confirm-ok").click();
  await expect(subscriptionButton(page, MONTHLY)).toHaveText("⏳ Scheduled", {
    timeout: 30_000,
  });
  await page.locator("#renew-now").click();
  await expect(page.locator("#latest-status")).toHaveText(
    "Renewed as Premium (monthly). The scheduled change is now active.",
    renewal,
  );
  await expect(subscriptionButton(page, MONTHLY)).toHaveText("✅ Subscribed");
  await expect(page.locator("#subscription-status")).not.toContainText(
    "Will renew as",
  );
  expect(await entitlementsOf(request, account)).toEqual([MONTHLY]);

  // A subscription cancelled at the period end ends at that renewal; access goes with it.
  const cancelled = await request.post("/v1/subscriptions/auto-renew", {
    headers,
    data: { willRenew: false },
  });
  expect(await cancelled.json()).toMatchObject({ willRenewWeb: false });
  await page.locator("#refresh-status").click();
  await expect(page.locator("#auto-renew")).toHaveText("⚠️ Cancelled");
  await page.locator("#renew-now").click();
  await expect(page.locator("#latest-status")).toHaveText(
    "The cancelled subscription ended. Access removed.",
    renewal,
  );
  await expect(subscriptionButton(page, MONTHLY)).toHaveText("Subscribe");
  expect(await entitlementsOf(request, account)).toEqual([]);
});
