import { randomUUID } from "node:crypto";

import {
  expect,
  type APIRequestContext,
  type Frame,
  type Locator,
  type Page,
} from "@playwright/test";

// Stripe sandbox helpers: published test cards only, nothing is charged.
export const CARD_SUCCESS = "4242 4242 4242 4242";
export const CARD_DECLINED = "4000 0000 0000 0002";
/** Asks for 3D Secure on every payment. */
export const CARD_3DS = "4000 0027 6000 3184";
/** Pays, then Stripe opens a dispute on the charge at once. */
export const CARD_DISPUTED = "4000 0000 0000 0259";

/** The first version with `invoice.parent` and /invoice_payments, so the account's default version does not matter. */
const apiHeaders = (): Record<string, string> => ({
  authorization: `Bearer ${process.env.STRIPE_SECRET_KEY ?? ""}`,
  "stripe-version": "2025-03-31.basil",
});

/** Checkout renders its form in nested iframes; find the frame that holds a field. */
export async function inFrames(
  page: Page,
  find: (frame: Frame) => Locator,
): Promise<Locator> {
  for (let tries = 0; tries < 60; tries += 1) {
    for (const frame of page.frames()) {
      const candidate = find(frame).first();
      if (await candidate.isVisible().catch(() => false)) return candidate;
    }
    await page.waitForTimeout(500);
  }
  throw new Error("checkout field not found in any frame");
}

export async function payWithCard(page: Page, card: string): Promise<void> {
  const field = (name: RegExp) =>
    inFrames(page, (frame) => frame.getByRole("textbox", { name }));
  // A fresh email per payment keeps Stripe Link from asking to verify a returning buyer.
  await (
    await field(/^email$/i)
  ).fill(`test+${randomUUID().slice(0, 8)}@example.com`);
  // Payment-mode checkout lists methods behind a Card button; subscription mode shows the card form directly.
  const cardEntry = await inFrames(page, (frame) =>
    frame
      .getByRole("textbox", { name: /card number/i })
      .or(frame.getByRole("button", { name: /^card/i })),
  );
  if ((await cardEntry.evaluate((node) => node.tagName)) !== "INPUT")
    await cardEntry.click();
  await (await field(/card number/i)).fill(card);
  await (await field(/expir|mm/i)).fill("12 / 34");
  await (await field(/cvc|security/i)).fill("123");
  await (await field(/name on card|cardholder|full name/i)).fill("Test Buyer");
  // Checkout can re-render the contact form while the card form opens and drop the email, so confirm it before paying.
  const email = await field(/^email$/i);
  if (!(await email.inputValue()))
    await email.fill(`test+${randomUUID().slice(0, 8)}@example.com`);
  await expect(email).not.toHaveValue("");
  await (
    await inFrames(page, (frame) =>
      frame.getByRole("button", { name: /^(pay|subscribe)$/i }),
    )
  ).click();
}

/** Answers the bank page Stripe's sandbox shows for a 3D Secure card. */
export async function answer3ds(
  page: Page,
  answer: "complete" | "fail",
): Promise<void> {
  const button = await inFrames(page, (frame) =>
    frame.getByRole("button", { name: new RegExp(`^${answer}$`, "i") }),
  );
  // The bank page shows its buttons before they work, so press until it closes.
  await expect(async () => {
    if (await button.isVisible()) await button.click({ timeout: 2_000 });
    await expect(button).toBeHidden({ timeout: 4_000 });
  }).toPass({ timeout: 40_000 });
}

export function sessionIdOf(page: Page): string {
  const id = new URL(page.url()).pathname.split("/").pop() ?? "";
  expect(id).toMatch(/^cs_test_/);
  return id;
}

/** The products the example server says an account may use. */
export async function entitlementsOf(
  request: APIRequestContext,
  account: string,
): Promise<string[]> {
  const owned = await request.get("/v1/entitlements", {
    headers: { "x-openiap-account": account },
  });
  return ((await owned.json()) as { productIds: string[] }).productIds;
}

/** Billing reasons of the paid invoices Stripe holds for an account's subscriptions, newest first. */
export async function paidInvoicesOf(accountId: string): Promise<string[]> {
  const { data } = await stripe<{
    data: Array<{
      billing_reason: string;
      parent?: {
        subscription_details?: { metadata?: Record<string, string> };
      } | null;
    }>;
  }>("GET", "/invoices?status=paid&limit=50");
  return data
    .filter(
      (invoice) =>
        invoice.parent?.subscription_details?.metadata?.accountId === accountId,
    )
    .map((invoice) => invoice.billing_reason);
}

async function stripe<T>(
  method: "GET" | "POST",
  path: string,
  form?: Record<string, string>,
): Promise<T> {
  const response = await fetch(`https://api.stripe.com/v1${path}`, {
    method,
    headers: apiHeaders(),
    body: form ? new URLSearchParams(form) : undefined,
  });
  expect(response.status, `${method} ${path.split("?")[0]}`).toBe(200);
  return (await response.json()) as T;
}

/** Refunds a paid one-time session in full, as a merchant would from the dashboard. */
export async function refundSession(sessionId: string): Promise<void> {
  const session = await stripe<{ payment_intent: string }>(
    "GET",
    `/checkout/sessions/${sessionId}`,
  );
  await stripe("POST", "/refunds", { payment_intent: session.payment_intent });
}

/** Refunds the latest invoice of an account's subscription in full; returns the subscription id. */
export async function refundLatestInvoice(accountId: string): Promise<string> {
  const { data } = await stripe<{
    data: Array<{
      id: string;
      latest_invoice: string;
      metadata: Record<string, string>;
    }>;
  }>("GET", "/subscriptions?status=active&limit=100");
  const subscription = data.find(
    (entry) => entry.metadata.accountId === accountId,
  );
  expect(subscription, `subscription of ${accountId}`).toBeTruthy();
  const payments = await stripe<{
    data: Array<{ payment: { payment_intent: string } }>;
  }>(
    "GET",
    `/invoice_payments?invoice=${subscription!.latest_invoice}&limit=1`,
  );
  await stripe("POST", "/refunds", {
    payment_intent: payments.data[0]!.payment.payment_intent,
  });
  return subscription!.id;
}

export async function subscriptionStatusOf(
  subscriptionId: string,
): Promise<string> {
  return (
    await stripe<{ status: string }>("GET", `/subscriptions/${subscriptionId}`)
  ).status;
}
