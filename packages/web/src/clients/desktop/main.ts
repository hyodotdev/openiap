import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { parseArgs } from "node:util";

import {
  devAccountHeaders,
  errorText,
  EXAMPLE_FLOWS,
  isCode,
  kindOf,
  periodOf,
  unsupportedReason,
  type ExampleFlow,
} from "../../core/example-flows.ts";
import {
  HostedCheckoutClient,
  Wake,
  requireOpenableUrl,
} from "../../core/hosted-checkout-client.ts";
import {
  PurchaseError,
  type CheckoutProduct,
  type PurchaseWeb,
} from "../../core/types.ts";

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
    // How long the loopback listener stays for a browser still on its way back after the server confirmed the payment.
    "return-wait": { type: "string", default: "15" },
  },
});
const [command, action] = positionals;
// Lines carry user input (account, product, URLs); a line break in it must not forge another log line.
const log = (line: string): void =>
  console.log(
    `[desktop ${process.pid}] ${line.replace(/\r/g, "").replace(/\n/g, "")}`,
  );

/** A polling option in milliseconds; refused here, as a NaN or overflowing timer would never end the wait. */
function milliseconds(name: "timeout" | "poll" | "return-wait"): number {
  const ms = Number(values[name]) * 1000;
  if (ms > 0 && ms < 2 ** 31) return ms;
  log(`--${name} must be a positive number of seconds, not ${values[name]}`);
  process.exit(64);
}
const timeoutMs = milliseconds("timeout");
const pollMs = milliseconds("poll");
const returnWaitMs = milliseconds("return-wait");

async function openInSystemBrowser(candidate: string): Promise<void> {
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
  const opener = spawn(file, args, { detached: true, stdio: "ignore" });
  await new Promise<void>((resolve, reject) => {
    opener.once("spawn", resolve);
    opener.once("error", (error) =>
      reject(
        new PurchaseError("service-error", `${file} did not start: ${error}`),
      ),
    );
  });
  opener.unref();
  log(`opened system browser (${file})`);
}

/** Both are set by `run` before any flow starts. */
let client: HostedCheckoutClient;
let products: CheckoutProduct[];

function productOf(id: string): CheckoutProduct {
  const product = products.find((entry) => entry.id === id);
  if (!product) throw new PurchaseError("item-unavailable", `unknown ${id}`);
  return product;
}

function isoDate(ms: number | null | undefined): string {
  return ms == null ? "unknown" : new Date(ms).toISOString();
}

/** A purchase paid after its own run ended is still unfinished; a failure here leaves it so and is only logged. */
async function finishLeftOver(purchase: PurchaseWeb): Promise<boolean> {
  if (purchase.isFinishedWeb) return true;
  try {
    return (await client.finishTransaction({ purchase })).isFinishedWeb;
  } catch (error) {
    log(`finishing ${purchase.id} failed: ${errorText(error)}`);
    return false;
  }
}

/** Finishes and lists what the account has. Exit 0 when it owns --product, 3 otherwise. */
async function availablePurchases(): Promise<number> {
  const owned = await client.getEntitlements();
  log(`entitlements: ${owned.length ? owned.join(", ") : "(none)"}`);
  for (const purchase of await client.getAvailablePurchases()) {
    // The server still lists a purchase whose product left the catalog.
    const product = products.find((entry) => entry.id === purchase.productId);
    log(
      `purchase ${purchase.id} ${purchase.productId} ${product ? kindOf(product) : "unknown"} finished=${await finishLeftOver(purchase)}`,
    );
  }
  for (const subscription of await client.getActiveSubscriptions())
    log(
      `subscription ${subscription.productId} ${subscription.isActive ? "Active" : "Inactive"} expires ${isoDate(subscription.expirationDateWeb)} willRenew=${subscription.willRenewWeb}${subscription.pendingProductIdWeb ? ` then ${subscription.pendingProductIdWeb}` : ""}`,
    );
  return owned.includes(values.product) ? 0 : 3;
}

/** Checkout in the system browser; a loopback hit only wakes the server re-query, or asks the server to close a checkout the buyer left. Exit 0 succeeded, 2 cancelled, 1 otherwise. */
async function buy(product: CheckoutProduct): Promise<number> {
  const wake = new Wake();
  const left = new AbortController();
  // Only the browser this checkout sent out knows the path, so no other local request can end it.
  const returnPath = `/return/${randomUUID()}`;
  let arrived = (): void => {};
  const arrival = new Promise<void>((resolve) => (arrived = resolve));
  /** The checkout this run opened was paid, so the provider sends the browser back. */
  let paid = false;
  const loopback = createServer((request, response) => {
    const [path, query] = (request.url ?? "").split("?");
    if (path !== returnPath) {
      response.writeHead(404).end();
      return;
    }
    log(`return signal ${request.url} (re-querying the server)`);
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(
      "<!doctype html><title>Return to the app</title><p>Return to the app. You can close this tab.</p>",
    );
    if (new URLSearchParams(query).get("result") === "cancel") left.abort();
    wake.wake();
    arrived();
  });
  await new Promise<void>((resolve) =>
    loopback.listen(0, "127.0.0.1", resolve),
  );
  const returnUrl = `http://127.0.0.1:${(loopback.address() as AddressInfo).port}${returnPath}`;
  try {
    const attempt = await client.requestPurchase(product.id, {
      returnUrl,
      idempotencyKey: randomUUID(),
    });
    log(`attempt ${attempt.id} ${attempt.status}`);
    const waited = await client
      .waitForAttempt(attempt.id, {
        wake,
        signal: left.signal,
        timeoutMs,
        initialDelayMs: pollMs,
        onUpdate: (update) => log(`attempt ${update.id} ${update.status}`),
      })
      .catch((error: unknown) => {
        // The buyer can leave before the first read succeeds; the cancel request below still goes out.
        if (left.signal.aborted) return attempt;
        throw error;
      });
    // The server closes the checkout the buyer left, or answers with the payment if one got in first.
    const final = left.signal.aborted
      ? await client.cancelAttempt(attempt.id)
      : waited;
    if (final.status !== waited.status)
      log(`attempt ${final.id} ${final.status}`);
    if (final.status !== "succeeded")
      return final.status === "cancelled" ? 2 : 1;
    // A replayed attempt that had already ended opened no checkout, so no browser is on its way.
    paid = attempt.status === "pending";
    // Verified by the server; finishing consumes a consumable and acknowledges anything else.
    const finished = await client.finishTransaction({
      purchase: { id: final.id },
    });
    log(`finished ${finished.id} ${finished.productId}`);
    return 0;
  } catch (error) {
    log(errorText(error));
    return isCode(error, "already-owned") ? 0 : 1;
  } finally {
    // A poll can see the payment before the provider sends the browser back, which would then find the listener gone.
    if (paid) await arrivalOr(arrival, returnWaitMs);
    loopback.close();
  }
}

/** Ends when the browser's return arrived, or after `ms`. */
async function arrivalOr(arrival: Promise<void>, ms: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    arrival,
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, ms);
    }),
  ]);
  clearTimeout(timer);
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

async function setAutoRenew(willRenew: boolean): Promise<number> {
  const updated = await client.setAutoRenew(willRenew);
  log(`willRenew=${updated.willRenewWeb}`);
  return 0;
}

const SUBSCRIPTION_ACTIONS = new Map<string, () => Promise<number>>([
  ["status", availablePurchases],
  [
    "subscribe",
    async () => {
      const product = productOf(values.product);
      if (product.type !== "subs") {
        log(`${product.id} is not a subscription; use purchase-flow`);
        return 64;
      }
      const code = await buy(product);
      return code === 0 ? availablePurchases() : code;
    },
  ],
  [
    "change",
    async () => {
      const updated = await client.changeSubscription(values.product);
      log(
        `plan ${updated.productId}${updated.pendingProductIdWeb ? ` -> ${updated.pendingProductIdWeb} on ${isoDate(updated.expirationDateWeb)}` : ""}`,
      );
      return 0;
    },
  ],
  ["cancel", () => setAutoRenew(false)],
  ["reactivate", () => setAutoRenew(true)],
  [
    "manage",
    async () => {
      await client.deepLinkToSubscriptions();
      return 0;
    },
  ],
]);

async function subscriptionFlow(): Promise<number> {
  const act = SUBSCRIPTION_ACTIONS.get(action ?? "status");
  if (!act) {
    log(
      `subscription-flow ${[...SUBSCRIPTION_ACTIONS.keys()].join("|")} [--product id]`,
    );
    return 64;
  }
  return act();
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

async function run(flow: ExampleFlow): Promise<number> {
  ({ client, products } = await HostedCheckoutClient.connect({
    serverUrl: values.server,
    headers: devAccountHeaders(values.account),
    channel: "desktop-direct",
    openUrl: openInSystemBrowser,
  }));
  log(
    `${process.platform} | account ${values.account} | provider ${client.descriptor.storeId}`,
  );
  const reason = unsupportedReason(flow, client.descriptor);
  if (reason) {
    log(
      `${flow.title}: not supported on ${client.descriptor.channel}. ${reason}`,
    );
    return 0;
  }
  return FLOWS[flow.id]();
}

process.exit(
  await run(flow).catch((error: unknown) => {
    log(errorText(error));
    return 1;
  }),
);
