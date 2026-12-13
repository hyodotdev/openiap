import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { parseArgs } from "node:util";

import {
  devAccountHeaders,
  EXAMPLE_FLOWS,
  kindOf,
  periodOf,
  unsupportedReason,
} from "../../core/example-flows.ts";
import {
  HostedCheckoutClient,
  Wake,
  requireOpenableUrl,
} from "../../core/hosted-checkout-client.ts";
import { PurchaseError, type CheckoutProduct } from "../../core/types.ts";

// Direct-distribution desktop example (Windows or Linux): the example apps' flow menu as commands, checkout in the system browser.
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    server: {
      type: "string",
      default: process.env.SERVER_URL ?? "http://localhost:8787",
    },
    account: {
      type: "string",
      default: process.env.APP_ACCOUNT ?? "dev-account",
    },
    product: { type: "string", default: "dev.hyo.martie.certified" },
    open: { type: "string", default: "system" },
    timeout: { type: "string", default: "300" },
    poll: { type: "string", default: "1" },
  },
});
const [command, action] = positionals;
// Lines carry user input (account, product, URLs); a line break in it must not forge another log line.
const log = (line: string): void =>
  console.log(
    `[desktop ${process.pid}] ${line.replace(/\r/g, "").replace(/\n/g, "")}`,
  );

function openInSystemBrowser(candidate: string): void {
  // The client already refuses other URLs; checked again because rundll32 and xdg-open run anything they are given.
  const url = requireOpenableUrl(candidate);
  if (values.open === "print") {
    log(`OPEN_URL ${url}`);
    return;
  }
  // rundll32 passes the URL through untouched; `cmd /c start` would split it at `&`.
  const [file, args]: [string, string[]] =
    process.platform === "win32"
      ? ["rundll32.exe", ["url.dll,FileProtocolHandler", url]]
      : process.platform === "darwin"
        ? ["open", [url]]
        : ["xdg-open", [url]];
  spawn(file, args, { detached: true, stdio: "ignore" }).unref();
  log(`opened system browser (${file})`);
}

const { client, products } = await HostedCheckoutClient.connect({
  serverUrl: values.server,
  headers: devAccountHeaders(values.account),
  channel: "desktop-direct",
  openUrl: openInSystemBrowser,
});
log(
  `${process.platform} | account ${values.account} | provider ${client.descriptor.storeId}`,
);

function productOf(id: string): CheckoutProduct {
  const product = products.find((entry) => entry.id === id);
  if (!product) throw new PurchaseError("item-unavailable", `unknown ${id}`);
  return product;
}

function describeError(error: unknown): string {
  return error instanceof PurchaseError
    ? `${error.code}: ${error.message}`
    : String(error);
}

async function availablePurchases(): Promise<number> {
  const owned = await client.getEntitlements();
  log(`entitlements: ${owned.length ? owned.join(", ") : "(none)"}`);
  for (const purchase of await client.getAvailablePurchases())
    log(
      `purchase ${purchase.id} ${purchase.productId} ${kindOf(productOf(purchase.productId))} finished=${purchase.isFinishedWeb}`,
    );
  for (const subscription of await client.getActiveSubscriptions())
    log(
      `subscription ${subscription.productId} ${subscription.isActive ? "Active" : "Inactive"} expires ${new Date(subscription.expirationDateWeb ?? 0).toISOString()} willRenew=${subscription.willRenewWeb}${subscription.pendingProductIdWeb ? ` then ${subscription.pendingProductIdWeb}` : ""}`,
    );
  return owned.includes(values.product) ? 0 : 3;
}

/** Checkout in the system browser; a loopback hit only wakes the server re-query, or asks the server to close a checkout the buyer left. Exit 0 succeeded, 2 cancelled, 1 otherwise. */
async function buy(product: CheckoutProduct): Promise<number> {
  const wake = new Wake();
  const left = new AbortController();
  const loopback = createServer((request, response) => {
    // Browsers also ask for /favicon.ico; only the return path wakes the app.
    if (!request.url?.startsWith("/return")) {
      response.writeHead(404).end();
      return;
    }
    log(`return signal ${request.url} (re-querying the server)`);
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(
      "<!doctype html><title>Return to the app</title><p>Return to the app. You can close this tab.</p>",
    );
    if (request.url.includes("result=cancel")) left.abort();
    wake.wake();
  });
  await new Promise<void>((resolve) =>
    loopback.listen(0, "127.0.0.1", resolve),
  );
  const returnUrl = `http://127.0.0.1:${(loopback.address() as AddressInfo).port}/return`;
  try {
    const attempt = await client.requestPurchase(product.id, {
      returnUrl,
      idempotencyKey: randomUUID(),
    });
    log(`attempt ${attempt.id} ${attempt.status}`);
    const waited = await client.waitForAttempt(attempt.id, {
      wake,
      signal: left.signal,
      timeoutMs: Number(values.timeout) * 1000,
      initialDelayMs: Number(values.poll) * 1000,
      onUpdate: (update) => log(`attempt ${update.id} ${update.status}`),
    });
    // The server closes the checkout the buyer left, or answers with the payment if one got in first.
    const final = left.signal.aborted
      ? await client.cancelAttempt(attempt.id)
      : waited;
    if (final.status !== waited.status)
      log(`attempt ${final.id} ${final.status}`);
    if (final.status !== "succeeded")
      return final.status === "cancelled" ? 2 : 1;
    // Verified by the server; finishing consumes a consumable and acknowledges anything else.
    const finished = await client.finishTransaction({
      purchase: { id: final.id },
    });
    log(`finished ${finished.id} ${finished.productId}`);
    return 0;
  } catch (error) {
    log(describeError(error));
    return error instanceof PurchaseError && error.code === "already-owned"
      ? 0
      : 1;
  } finally {
    loopback.close();
  }
}

async function purchaseFlow(): Promise<number> {
  const product = productOf(values.product);
  if (product.type === "subs") {
    log(`${product.id} is a subscription; use subscription-flow subscribe`);
    return 64;
  }
  const code = await buy(product);
  if (code !== 0) return code;
  return product.isConsumableWeb ? 0 : availablePurchases();
}

const SUBSCRIPTION_ACTIONS: Record<string, () => Promise<number>> = {
  status: availablePurchases,
  subscribe: async () => {
    const code = await buy(productOf(values.product));
    return code === 0 ? availablePurchases() : code;
  },
  change: async () => {
    const updated = await client.changeSubscription(values.product);
    log(
      `plan ${updated.productId}${updated.pendingProductIdWeb ? ` -> ${updated.pendingProductIdWeb} on ${new Date(updated.expirationDateWeb ?? 0).toISOString()}` : ""}`,
    );
    return 0;
  },
  cancel: async () => {
    const updated = await client.setAutoRenew(false);
    log(`willRenew=${updated.willRenewWeb}`);
    return 0;
  },
  reactivate: async () => {
    const updated = await client.setAutoRenew(true);
    log(`willRenew=${updated.willRenewWeb}`);
    return 0;
  },
  manage: async () => {
    await client.deepLinkToSubscriptions();
    return 0;
  },
};

async function subscriptionFlow(): Promise<number> {
  const run = SUBSCRIPTION_ACTIONS[action ?? "status"];
  if (!run) {
    log(
      `subscription-flow ${Object.keys(SUBSCRIPTION_ACTIONS).join("|")} [--product id]`,
    );
    return 64;
  }
  try {
    return await run();
  } catch (error) {
    log(describeError(error));
    return 1;
  }
}

const FLOWS: Record<string, () => Promise<number>> = {
  "all-products": async () => {
    for (const entry of products)
      log(
        `${entry.title} (${entry.id}) ${entry.displayPrice} ${kindOf(entry)}${entry.type === "subs" ? ` per ${periodOf(entry)}` : ""}`,
      );
    return 0;
  },
  "purchase-flow": purchaseFlow,
  "subscription-flow": subscriptionFlow,
  "available-purchases": availablePurchases,
};

const flow = EXAMPLE_FLOWS.find((entry) => entry.id === command);
if (!flow) {
  log("Choose a flow:");
  for (const entry of EXAMPLE_FLOWS)
    log(`  ${entry.id.padEnd(20)} ${entry.title} - ${entry.subtitle}`);
  process.exit(command ? 64 : 0);
}
const reason = unsupportedReason(flow, client.descriptor);
const run = FLOWS[flow.id];
if (reason || !run) {
  log(
    `${flow.title}: not supported on ${client.descriptor.channel}. ${reason ?? ""}`,
  );
  process.exit(0);
}
process.exit(await run());
