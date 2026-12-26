import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll } from "vitest";

import { HostedCheckoutClient } from "../src/core/hosted-checkout-client.ts";
import { devAccountHeaders } from "../src/core/example-flows.ts";
import {
  CheckoutServer,
  devAccountHeader,
  type CheckoutServerOptions,
} from "../src/server/app.ts";
import { fileLedgerStore } from "../src/server/ledger.ts";
import { listen } from "../src/server/listen.ts";
import { SAMPLE_CATALOG } from "../src/server/catalog.ts";
import { StubProvider } from "./stub-provider.ts";

function catalogProduct(id: string): (typeof SAMPLE_CATALOG)[number] {
  const product = SAMPLE_CATALOG.find((p) => p.id === id);
  if (!product) throw new Error(`no catalog product ${id}`);
  return product;
}

/** The non-consumable most tests buy. */
export const PRODUCT = catalogProduct("dev.hyo.martie.certified");
export const CONSUMABLE = catalogProduct("dev.hyo.martie.10bulbs");
export const MONTHLY = catalogProduct("dev.hyo.martie.premium");
export const YEARLY = catalogProduct("dev.hyo.martie.premium_year");

export interface Running {
  url: string;
  app: CheckoutServer;
  provider: StubProvider;
  dataDir: string;
  close: () => Promise<void>;
}

const dataDirs: string[] = [];
afterAll(() => {
  for (const dir of dataDirs.splice(0))
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

/** A fresh directory, removed after the test file. */
export function newDataDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "openiap-web-"));
  dataDirs.push(dir);
  return dir;
}

export async function startServer(
  dataDir = newDataDir(),
  provider = new StubProvider(),
  options: Partial<CheckoutServerOptions> = {},
): Promise<Running> {
  // The server picks its port when it binds; the app reads `publicUrl` only when a request comes in.
  const settings: CheckoutServerOptions = {
    publicUrl: "http://127.0.0.1",
    store: fileLedgerStore(dataDir),
    authenticate: devAccountHeader,
    catalog: SAMPLE_CATALOG,
    provider,
    ...options,
  };
  const app = new CheckoutServer(settings);
  const { server, port } = await listen(app, 0);
  const url = `http://127.0.0.1:${port}`;
  settings.publicUrl = options.publicUrl ?? url;
  return {
    url,
    app,
    provider,
    dataDir,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

export function clientFor(
  running: Running,
  accountId = "account-a",
): { client: HostedCheckoutClient; opened: string[] } {
  const opened: string[] = [];
  const client = new HostedCheckoutClient({
    serverUrl: running.url,
    headers: devAccountHeaders(accountId),
    channel: "desktop-direct",
    storeId: running.provider.storeId,
    openUrl: (url) => {
      opened.push(url);
    },
  });
  return { client, opened };
}

export function sessionOf(running: Running, attemptId: string): string {
  const attempt = running.app.ledger.attempt(attemptId);
  if (!attempt) throw new Error(`no attempt ${attemptId}`);
  return attempt.sessionId;
}

export function grantCount(running: Running, accountId: string): number {
  return running.app.ledger.ownedProducts(accountId).length;
}
