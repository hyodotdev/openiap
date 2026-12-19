import { randomUUID } from "node:crypto";

import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  CARD_DISPUTED,
  CARD_SUCCESS,
  payWithCard,
  refundLatestInvoice,
  refundSession,
  sessionIdOf,
  subscriptionStatusOf,
} from "./stripe.ts";

const CERTIFIED = "dev.hyo.martie.certified";
const MONTHLY = "dev.hyo.martie.premium";
const VERIFIED = "Purchase verified. Access granted.";

async function entitlementsOf(
  request: APIRequestContext,
  account: string,
): Promise<string[]> {
  const owned = await request.get("/v1/entitlements", {
    headers: { "x-openiap-account": account },
  });
  return ((await owned.json()) as { productIds: string[] }).productIds;
}

function buyButton(page: import("@playwright/test").Page, productId: string) {
  return page.locator(
    `#available-products [data-product="${productId}"] [data-action="purchase"]`,
  );
}

test("refund: a refunded non-consumable is revoked and can be bought again", async ({
  page,
  request,
}) => {
  const account = `web-${randomUUID().slice(0, 8)}`;
  await page.goto(`/?account=${account}#/purchase-flow`);
  await buyButton(page, CERTIFIED).click();
  await expect(page).toHaveURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });
  const sessionId = sessionIdOf(page);
  await payWithCard(page, CARD_SUCCESS);
  await expect(page.locator("#latest-status")).toHaveText(VERIFIED, {
    timeout: 60_000,
  });
  expect(await entitlementsOf(request, account)).toEqual([CERTIFIED]);

  await refundSession(sessionId);
  await expect
    .poll(() => entitlementsOf(request, account), { timeout: 60_000 })
    .toEqual([]);
  await page.reload();
  await expect(buyButton(page, CERTIFIED)).toBeEnabled();
});

test("dispute: a disputed payment is revoked", async ({ page, request }) => {
  const account = `web-${randomUUID().slice(0, 8)}`;
  await page.goto(`/?account=${account}#/purchase-flow`);
  await buyButton(page, CERTIFIED).click();
  await expect(page).toHaveURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });
  const returned = page.waitForRequest(/\/checkout\/return\?/, {
    timeout: 60_000,
  });
  await payWithCard(page, CARD_DISPUTED);
  const attempt = new URL((await returned).url()).searchParams.get("attempt");
  // Paid by now: held as `processing`, since Stripe opens the dispute at once, or granted when the server read the payment first.
  await expect
    .poll(
      async () =>
        (
          (await (
            await request.get(`/v1/purchase-attempts/${attempt}`, {
              headers: { "x-openiap-account": account },
            })
          ).json()) as { status: string }
        ).status,
      { timeout: 60_000 },
    )
    .toMatch(/^(succeeded|processing)$/);
  await expect
    .poll(
      async () =>
        (
          (await (
            await request.get("/v1/purchases", {
              headers: { "x-openiap-account": account },
            })
          ).json()) as unknown[]
        ).length,
      { timeout: 90_000 },
    )
    .toBe(0);
  expect(await entitlementsOf(request, account)).toEqual([]);
  // Opened again without the returned attempt, the page sells the product anew; the dispute blocks nothing.
  await page.goto(`/?account=${account}#/purchase-flow`);
  await buyButton(page, CERTIFIED).click();
  await expect(page).toHaveURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });
});

test("refund: refunding a subscription's latest invoice ends it at Stripe and here", async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const account = `web-${randomUUID().slice(0, 8)}`;
  await page.goto(`/?account=${account}#/subscription-flow`);
  await page
    .locator(`[data-subscription="${MONTHLY}"] [data-action="subscribe"]`)
    .click();
  await expect(page).toHaveURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });
  await payWithCard(page, CARD_SUCCESS);
  await expect(page.locator("#latest-status")).toHaveText(
    "Subscription verified. Access granted.",
    { timeout: 60_000 },
  );
  expect(await entitlementsOf(request, account)).toEqual([MONTHLY]);

  const subscriptionId = await refundLatestInvoice(account);
  await expect
    .poll(() => entitlementsOf(request, account), { timeout: 60_000 })
    .toEqual([]);
  expect(await subscriptionStatusOf(subscriptionId)).toBe("canceled");
});
