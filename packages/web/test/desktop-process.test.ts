import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import { afterEach, expect, it } from "vitest";

import { PRODUCT, sessionOf, startServer, type Running } from "./harness.ts";

const DESKTOP = fileURLToPath(
  new URL("../src/clients/desktop/main.ts", import.meta.url),
);

let running: Running | undefined;
afterEach(async () => {
  await running?.close();
  running = undefined;
});

/** Runs the desktop sample as its own OS process; `onLine` sees each stdout line. */
function runDesktop(
  args: string[],
  onLine: (line: string) => void = () => {},
): Promise<{ code: number | null; output: string }> {
  const child = spawn(process.execPath, [DESKTOP, ...args], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
    output += chunk;
    chunk.split("\n").filter(Boolean).forEach(onLine);
  });
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
    output += chunk;
  });
  return new Promise((resolve) =>
    child.on("exit", (code) => resolve({ code, output })),
  );
}

/** Runs purchase-flow until its first poll, then sends the browser's return through the server to the app's loopback. */
async function buyAndReturn(
  server: Running,
  common: string[],
  result: "success" | "cancel",
  beforeReturn: (attemptId: string) => void = () => {},
): Promise<{ code: number | null; output: string }> {
  let attemptLines = 0;
  let returned: Promise<void> | undefined;
  // A 60 s first poll leaves the loopback return as the only thing that can wake the client in time.
  const buy = await runDesktop(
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
    (line) => {
      const attemptId = line.match(/ attempt (pa_\w+)/)?.[1];
      // The second attempt line is the first poll's result; the client now sleeps until woken.
      if (attemptId && ++attemptLines === 2) {
        returned = (async () => {
          beforeReturn(attemptId);
          const toApp = await fetch(
            `${server.url}/checkout/return?attempt=${attemptId}&result=${result}`,
            { redirect: "manual" },
          );
          await fetch(toApp.headers.get("location") ?? "");
        })();
      }
    },
  );
  await returned;
  return buy;
}

/** The desktop sample returns to its own loopback listener, so the server has to allow that. */
async function start(): Promise<{ server: Running; common: string[] }> {
  running = await startServer(undefined, undefined, {
    allowLoopbackReturn: true,
  });
  return {
    server: running,
    common: ["--server", running.url, "--account", "desktop-a"],
  };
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

it("cancels the attempt at the server when the buyer leaves checkout, instead of waiting out the timeout", async () => {
  const { server, common } = await start();
  const buy = await buyAndReturn(server, common, "cancel");

  expect(buy.output).toMatch(/return signal[\s\S]*attempt pa_\w+ cancelled/);
  expect(buy.code).toBe(2);
  expect(server.app.ledger.openAttempts("desktop-a", PRODUCT)).toEqual([]);
  expect(server.app.ledger.grants("desktop-a")).toEqual([]);
}, 30_000);
