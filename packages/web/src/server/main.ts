import path from "node:path";

import { CheckoutServer, devAccountHeader } from "./app.ts";
import { SAMPLE_CATALOG } from "./catalog.ts";
import { isLoopbackHost } from "./hosts.ts";
import { fileLedgerStore } from "./ledger.ts";
import { listen } from "./listen.ts";
import {
  PADDLE_CHECKOUT_PATH,
  PaddleCheckoutProvider,
} from "./providers/paddle.ts";
import { StripeCheckoutProvider } from "./providers/stripe.ts";
import { loadWebAssets } from "./web-assets.ts";

const port = Number(process.env.PORT ?? 8787);
const publicUrl = process.env.PUBLIC_URL ?? `http://localhost:${port}`;
const host = process.env.HOST ?? "127.0.0.1";
// The development account header below names any account, so only this computer may reach its routes.
if (!["127.0.0.1", "localhost", "::1"].includes(host))
  throw new Error("HOST must be a loopback address: the sample has no sign-in");
if (!isLoopbackHost(new URL(publicUrl).host))
  throw new Error(
    "PUBLIC_URL must be a loopback address: the sample has no sign-in. Point a tunnel for webhooks at WEBHOOK_PORT",
  );
// A tunnel or proxy gets this port, which has no account routes.
const webhookPort = Number(process.env.WEBHOOK_PORT?.trim() || 0);
if (!Number.isInteger(webhookPort) || webhookPort < 0 || webhookPort > 65_535)
  throw new Error("WEBHOOK_PORT must be a port number");
const assets = loadWebAssets();

// PROVIDER picks the sandbox provider, Stripe unless it says paddle; keys come from .env.local or the environment.
const providerName = process.env.PROVIDER ?? "stripe";
if (providerName !== "stripe" && providerName !== "paddle")
  throw new Error("PROVIDER must be stripe or paddle");
const dataDir = path.resolve(
  process.env.DATA_DIR ?? path.join(".data", providerName),
);
const store = fileLedgerStore(dataDir);
const kept = Object.values(store.load().attempts ?? {});
if (kept.some((attempt) => attempt.storeId !== providerName))
  throw new Error(
    `${dataDir} holds another provider's ledger: use a DATA_DIR of its own for ${providerName}`,
  );
const paddle =
  providerName === "paddle"
    ? new PaddleCheckoutProvider({
        apiKey: process.env.PADDLE_API_KEY ?? "",
        webhookSecret: process.env.PADDLE_WEBHOOK_SECRET ?? "",
        clientToken: process.env.PADDLE_CLIENT_TOKEN ?? "",
        checkoutUrl: new URL(PADDLE_CHECKOUT_PATH, publicUrl).href,
        catalog: SAMPLE_CATALOG,
      })
    : null;
// The page's IAPKit settings: a publishable key and, for Local (IAPKit), a local origin.
const iapkitApiKey = process.env.IAPKIT_API_KEY?.trim() ?? "";
if (iapkitApiKey.startsWith("openiap-kit_sk_"))
  throw new Error(
    "IAPKIT_API_KEY reaches the page: use an openiap-kit_pk_ key",
  );
assets.set("/iapkit.json", {
  contentType: "application/json; charset=utf-8",
  body: JSON.stringify({
    apiKey: iapkitApiKey,
    baseUrl: process.env.IAPKIT_BASE_URL?.trim() ?? "",
  }),
});
// Paddle's checkout runs in a page of the seller's own, so the server serves one.
if (paddle) assets.set(PADDLE_CHECKOUT_PATH, paddle.checkoutPage());
const provider =
  paddle ??
  new StripeCheckoutProvider({
    secretKey: process.env.STRIPE_SECRET_KEY ?? "",
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
    catalog: SAMPLE_CATALOG,
    sandboxRenewal: process.env.SANDBOX_RENEWAL === "1",
  });

// The sample signs in with a development header; a deployed server passes its own `authenticate`.
const app = new CheckoutServer({
  publicUrl,
  store,
  catalog: SAMPLE_CATALOG,
  provider,
  authenticate: devAccountHeader,
  assets,
  // The desktop example returns to a listener on 127.0.0.1.
  allowLoopbackReturn: true,
  onPurchaseRevoked: (purchase, { productIds }) =>
    console.log(
      `[server] take back ${purchase.productId} from ${purchase.accountId}${
        productIds.includes(purchase.productId)
          ? ", who still owns it through another purchase"
          : ""
      }`,
    ),
  onPurchaseRestored: (purchase) =>
    console.log(
      `[server] give back ${purchase.productId} to ${purchase.accountId}`,
    ),
  log: (line) => console.log(`[server] ${line}`),
});
await listen(app, port, host);
if (webhookPort) {
  await listen(app, webhookPort, host, { webhooksOnly: true });
  console.log(`[server] webhooks only on port ${webhookPort}`);
}
console.log(
  `[server] ${provider.storeId} checkout ready at ${publicUrl} (data: ${dataDir})`,
);
