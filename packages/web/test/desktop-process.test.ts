import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { afterEach, expect, it } from "vitest";

import { SAMPLE_CATALOG } from "../src/server/catalog.ts";
import { toCheckoutProduct } from "../src/server/wire.ts";
import {
  MONTHLY,
  PRODUCT,
  sessionOf,
  startServer,
  type Running,
} from "./harness.ts";

const DESKTOP = fileURLToPath(
  new URL("../src/clients/desktop/main.ts", import.meta.url),
);

let running: { close: () => Promise<void> } | undefined;
const children = new Set<ChildProcess>();
afterEach(async () => {
  for (const child of children) child.kill();
  children.clear();
  await running?.close();
  running = undefined;
});

/** Runs the desktop sample as its own OS process; `onLine` sees each stdout line, and its failure ends the run. */
function runDesktop(
  args: string[],
  onLine: (line: string) => void | Promise<void> = () => {},
): Promise<{ code: number | null; output: string }> {
  const child = spawn(process.execPath, [DESKTOP, ...args], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.add(child);
  let output = "";
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
    output += chunk;
  });
  return new Promise((resolve, reject) => {
    createInterface({ input: child.stdout }).on("line", (line) => {
      output += `${line}\n`;
      Promise.resolve(onLine(line)).catch(reject);
    });
    child.on("error", reject);
    // "close" comes after the output ended, "exit" may come before.
    child.on("close", (code) => resolve({ code, output }));
  });
}

/** Runs purchase-flow until its first poll, then sends the browser's return through the server to the app's loopback. */
async function buyAndReturn(
  server: Running,
  common: string[],
  result: "success" | "cancel",
  beforeReturn: (attemptId: string) => void = () => {},
): Promise<{ code: number | null; output: string }> {
  let attemptLines = 0;
  // A 60 s first poll leaves the loopback return as the only thing that can wake the client in time.
  return runDesktop(
    [
      ...common,
      "purchase-flow",
      "--open",
      "print",
      "--poll",
      "60",
      "--timeout",
      "120",
    ],
    async (line) => {
      const attemptId = line.match(/ attempt (pa_\w+)/)?.[1];
      // The second attempt line is the first poll's result; the client now sleeps until woken.
      if (!attemptId || ++attemptLines !== 2) return;
      beforeReturn(attemptId);
      const toApp = await fetch(
        `${server.url}/checkout/return?attempt=${attemptId}&result=${result}`,
        { redirect: "manual" },
      );
      expect(toApp.status).toBe(303);
      const location = toApp.headers.get("location") ?? "";
      expect(location).toMatch(
        /^http:\/\/127\.0\.0\.1:\d+\/return\/[0-9a-f-]{36}\?/,
      );
      // Only the path this checkout gave out ends it.
      const stray = new URL(location);
      stray.pathname = "/return";
      stray.searchParams.set("result", "cancel");
      expect((await fetch(stray)).status).toBe(404);
      expect((await fetch(location)).status).toBe(200);
    },
  );
}

/** The desktop sample returns to its own loopback listener, so the server has to allow that. */
async function start(): Promise<{ server: Running; common: string[] }> {
  const server = await startServer(undefined, undefined, {
    allowLoopbackReturn: true,
  });
  running = server;
  return {
    server,
    common: ["--server", server.url, "--account", "desktop-a"],
  };
}

/** A stand-in for the sample server that serves the catalog and leaves the rest to `handle`. */
async function startFake(handle: RequestListener): Promise<string> {
  const server = createServer((request, response) => {
    if (request.url !== "/v1/products") return handle(request, response);
    response.end(
      JSON.stringify({
        storeId: "stripe",
        products: SAMPLE_CATALOG.map((product) => toCheckoutProduct(product)),
        sandboxRenewal: false,
      }),
    );
  });
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  running = {
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

it("buys from a desktop process, wakes on the return signal, and a restarted process re-reads the grant", async () => {
  const { server, common } = await start();
  const buy = await buyAndReturn(server, common, "success", (attemptId) =>
    server.provider.setStatus(sessionOf(server, attemptId), "paid"),
  );

  expect(buy.output).toMatch(/return signal[\s\S]*succeeded/);
  expect(buy.code).toBe(0);

  const restarted = await runDesktop([...common, "available-purchases"]);
  expect(restarted.output).toContain(`entitlements: ${PRODUCT.id}`);
  expect(restarted.output).toMatch(/purchase pa_\w+ .* finished=true/);
  expect(restarted.code).toBe(0);
}, 30_000);

it("sends the cancel request when the buyer leaves before the first poll is answered", async () => {
  const attempt = {
    id: "pa_1",
    productId: PRODUCT.id,
    status: "pending",
    checkoutUrl: "https://checkout.example/pay",
  };
  const requests: string[] = [];
  const url = await startFake(async (request, response) => {
    const call = `${request.method} ${request.url}`;
    requests.push(call);
    if (call === "POST /v1/purchase-attempts/pa_1/cancel")
      response.end(JSON.stringify({ ...attempt, status: "cancelled" }));
    if (call === "POST /v1/purchase-attempts") {
      let body = "";
      for await (const chunk of request) body += chunk;
      response.end(JSON.stringify(attempt));
      const { returnUrl } = JSON.parse(body) as { returnUrl: string };
      await fetch(`${returnUrl}?attempt=pa_1&result=cancel`);
    }
    // The poll of the attempt is never answered.
  });
  const buy = await runDesktop([
    "--server",
    url,
    "purchase-flow",
    "--open",
    "print",
  ]);

  expect(requests.at(-1)).toBe("POST /v1/purchase-attempts/pa_1/cancel");
  expect(buy.output).toContain("attempt pa_1 cancelled");
  expect(buy.code).toBe(2);
}, 30_000);

it("keeps the loopback listener for a browser that returns after the poll already saw the payment", async () => {
  const attempt = {
    id: "pa_1",
    productId: PRODUCT.id,
    status: "pending",
    checkoutUrl: "https://checkout.example/pay",
  };
  let returnUrl = "";
  const answers: Record<string, unknown> = {
    "GET /v1/purchase-attempts/pa_1": { ...attempt, status: "succeeded" },
    "POST /v1/purchases/pa_1/finish": {
      id: "pa_1",
      productId: PRODUCT.id,
      isFinishedWeb: true,
    },
    "GET /v1/entitlements": {
      userId: "dev-account",
      productIds: [PRODUCT.id],
      subscriptions: [],
    },
    "GET /v1/purchases": [],
    "GET /v1/subscriptions": [],
  };
  const url = await startFake(async (request, response) => {
    const call = `${request.method} ${request.url}`;
    if (call !== "POST /v1/purchase-attempts") {
      response.end(JSON.stringify(answers[call] ?? null));
      return;
    }
    let body = "";
    for await (const chunk of request) body += chunk;
    ({ returnUrl } = JSON.parse(body) as { returnUrl: string });
    response.end(JSON.stringify(attempt));
  });
  let returned = 0;
  // A return wait longer than the test's timeout: only the browser's arrival can end the run in time.
  const buy = await runDesktop(
    [
      "--server",
      url,
      "purchase-flow",
      "--open",
      "print",
      "--poll",
      "0.05",
      "--return-wait",
      "120",
    ],
    async (line) => {
      if (!line.includes("finished pa_1")) return;
      // The provider's redirect lands after the server confirmed and the app finished.
      returned = (await fetch(`${returnUrl}?attempt=pa_1&result=success`))
        .status;
    },
  );

  expect(returned).toBe(200);
  expect(buy.output).toMatch(/finished pa_1[\s\S]*return signal/);
  expect(buy.code).toBe(0);
}, 30_000);

it("refuses a wait that could never end", async () => {
  const refused = async (name: string, value: string) => {
    // No server: the options are checked before anything is requested.
    const run = await runDesktop([
      "--server",
      "http://127.0.0.1:9",
      "purchase-flow",
      `${name}=${value}`,
    ]);
    expect(run.output).toContain(`${name} must be a positive number`);
    expect(run.code).toBe(64);
  };
  await Promise.all([
    refused("--timeout", "soon"),
    refused("--timeout", "0"),
    refused("--poll", "-1"),
    refused("--poll", "Infinity"),
    refused("--timeout", "2147484"),
  ]);
}, 30_000);

it("refuses a subscription action it does not have and a one-time product to subscribe to", async () => {
  const { common } = await start();
  const inherited = await runDesktop([
    ...common,
    "subscription-flow",
    "constructor",
  ]);
  expect(inherited.output).toContain("subscription-flow status|subscribe|");
  expect(inherited.code).toBe(64);

  const oneTime = await runDesktop([
    ...common,
    "subscription-flow",
    "subscribe",
    "--product",
    PRODUCT.id,
  ]);
  expect(oneTime.output).toContain("is not a subscription; use purchase-flow");
  expect(oneTime.code).toBe(64);

  const subscription = await runDesktop([
    ...common,
    "purchase-flow",
    "--product",
    MONTHLY.id,
  ]);
  expect(subscription.code).toBe(64);
}, 30_000);

it("lists a purchase whose product left the catalog", async () => {
  const answers: Record<string, unknown> = {
    "/v1/entitlements": {
      userId: "dev-account",
      productIds: ["retired"],
      subscriptions: [],
    },
    "/v1/purchases": [
      { id: "pa_1", productId: "retired", isFinishedWeb: true },
    ],
    "/v1/subscriptions": [],
  };
  const url = await startFake((request, response) =>
    response.end(JSON.stringify(answers[request.url ?? ""] ?? null)),
  );
  const run = await runDesktop(["--server", url, "available-purchases"]);
  expect(run.output).toContain("purchase pa_1 retired unknown finished=true");
  expect(run.code).toBe(3);
}, 30_000);

it("finishes what an earlier run left unfinished, and lists the rest when one refuses", async () => {
  const purchase = (id: string, isFinishedWeb: boolean) => ({
    id,
    productId: PRODUCT.id,
    isFinishedWeb,
  });
  const answers: Record<string, unknown> = {
    "GET /v1/entitlements": {
      userId: "dev-account",
      productIds: [PRODUCT.id],
      subscriptions: [],
    },
    "GET /v1/purchases": [
      purchase("pa_refused", false),
      purchase("pa_paid", false),
      purchase("pa_done", true),
    ],
    "POST /v1/purchases/pa_paid/finish": purchase("pa_paid", true),
    // The server may leave out a subscription's expiry.
    "GET /v1/subscriptions": [{ productId: MONTHLY.id, isActive: true }],
  };
  const finishes: string[] = [];
  const url = await startFake((request, response) => {
    const call = `${request.method} ${request.url}`;
    if (request.method === "POST") finishes.push(call);
    const answer = answers[call];
    response.statusCode = answer ? 200 : 502;
    response.end(
      JSON.stringify(answer ?? { code: "service-error", message: "down" }),
    );
  });
  const run = await runDesktop(["--server", url, "available-purchases"]);
  expect(finishes).toEqual([
    "POST /v1/purchases/pa_refused/finish",
    "POST /v1/purchases/pa_paid/finish",
  ]);
  expect(run.output).toContain("finishing pa_refused failed: service-error");
  expect(run.output).toMatch(/purchase pa_refused .* finished=false/);
  expect(run.output).toMatch(/purchase pa_paid .* finished=true/);
  expect(run.output).toMatch(/purchase pa_done .* finished=true/);
  expect(run.output).toContain("Active expires unknown");
  expect(run.code).toBe(0);
}, 30_000);

it("shows the menu without a server, and one line instead of a stack trace for a flow", async () => {
  const offline = ["--server", "http://127.0.0.1:9"];
  const menu = await runDesktop(offline);
  expect(menu.output).toContain("Choose a flow:");
  expect(menu.code).toBe(0);
  const listing = await runDesktop([...offline, "all-products"]);
  expect(listing.output).toMatch(/^\[desktop \d+\] network-error: .*\n$/);
  expect(listing.code).toBe(1);
}, 30_000);

it("cancels the attempt at the server when the buyer leaves checkout, instead of waiting out the timeout", async () => {
  const { server, common } = await start();
  const buy = await buyAndReturn(server, common, "cancel");

  expect(buy.output).toMatch(/return signal[\s\S]*attempt pa_\w+ cancelled/);
  expect(buy.code).toBe(2);
  expect(server.app.ledger.openAttempts("desktop-a", PRODUCT)).toEqual([]);
  expect(server.app.ledger.ownedProducts("desktop-a")).toEqual([]);
}, 30_000);
