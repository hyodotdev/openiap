import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { STRIPE_WEBHOOK_EVENTS } from "../src/server/providers/stripe.ts";
import { newDataDir } from "./harness.ts";

// The run scripts start `stripe listen` with an event list of their own; it must be the one the Stripe provider handles.

const root = path.resolve(import.meta.dirname, "..");
const windows = process.platform === "win32";

/** Prints `first`, then runs until the example was opened, as `stripe listen` would until it is stopped. */
const fakeListener = (first: string, opened: string): string => `
import { existsSync } from "node:fs";
console.log(${JSON.stringify(first)});
if (${JSON.stringify(first)} !== "Ready!") process.exit(1);
setInterval(() => existsSync(${JSON.stringify(opened)}) && process.exit(), 100);
setTimeout(() => process.exit(), 30_000);
`;

const FAKE_SERVER = `
import { createServer } from "node:http";
createServer((_request, response) => response.end("{}")).listen(
  Number(process.env.PORT),
  "localhost",
);
`;

/** Runs a copy of `script` whose .env.local names `port` and whose stripe, cargo and curl only leave a file behind; opening the example leaves `opened`. With `listener`, stripe prints that line first and a fake server answers. */
function launch(script: string, port: number, listener?: string) {
  const dir = newDataDir();
  const web = path.join(dir, "web");
  const bin = path.join(dir, "bin");
  const copy = path.resolve(web, script);
  const started = path.join(dir, "started");
  const opened = path.join(dir, "opened");
  const listen = path.join(dir, "listen.mjs");
  const built = path.resolve(copy, "../../Example/target/debug");
  for (const folder of [
    web,
    bin,
    built,
    path.dirname(copy),
    path.join(web, "scripts"),
    path.join(web, "src/server"),
  ])
    mkdirSync(folder, { recursive: true });
  copyFileSync(path.resolve(root, script), copy);
  writeFileSync(path.join(web, ".env.local"), `PORT=${port}\n`);
  writeFileSync(path.join(web, "package.json"), '{"type":"module"}');
  writeFileSync(path.join(web, "scripts/export-page.ts"), "");
  writeFileSync(path.join(web, "src/server/main.ts"), FAKE_SERVER);
  writeFileSync(listen, fakeListener(listener ?? "", opened));
  // PowerShell never runs this file: opening it only leaves `opened`, as below.
  writeFileSync(path.join(built, "openiap-win-example.exe"), "");
  const leaves = (file: string, tool: string, then = ""): string =>
    windows
      ? `@echo ${tool}>>"${file}"\r\n${then}\r\n`
      : `#!/bin/sh\necho ${tool} >>"${file}"\n${then}\n`;
  const stubs: Array<[string, string]> = [
    ["stripe", leaves(started, "stripe", listener && `node "${listen}"`)],
    ["cargo", leaves(started, "cargo")],
    ["curl", leaves(started, "curl")],
    ["xdg-open", leaves(opened, "page")],
    ["open", leaves(opened, "page")],
  ];
  for (const [tool, content] of stubs)
    writeFileSync(path.join(bin, windows ? `${tool}.cmd` : tool), content, {
      mode: 0o755,
    });
  writeFileSync(
    path.join(built, "openiap-linux-example"),
    leaves(opened, "app"),
    { mode: 0o755 },
  );
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: dir,
    USERPROFILE: dir,
    // Without a real profile, PowerShell would write this cache into the working directory.
    PSModuleAnalysisCachePath: path.join(dir, "ModuleAnalysisCache"),
  };
  delete env.PORT;
  const pathKey =
    Object.keys(env).find((key) => key.toUpperCase() === "PATH") ?? "PATH";
  env[pathKey] = [bin, path.dirname(process.execPath), env[pathKey]].join(
    path.delimiter,
  );
  const result = windows
    ? spawnSync(
        "powershell",
        [
          "-NoProfile",
          "-ExecutionPolicy",
          "Bypass",
          "-Command",
          // Opens neither a browser nor the app, and starts anything else as usual.
          `function Start-Process { if ("$($args[0])" -match '^http|openiap-win-example') { Add-Content '${opened}' $args[0] } else { Microsoft.PowerShell.Management\\Start-Process @args } }; & '${copy}'`,
        ],
        { env, encoding: "utf8" },
      )
    : spawnSync("bash", [copy], { env, encoding: "utf8" });
  return {
    status: result.status,
    output: result.stdout + result.stderr,
    started: existsSync(started) ? readFileSync(started, "utf8") : "",
    opened: existsSync(opened),
  };
}

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

describe.each([
  "scripts/run-example.ps1",
  "scripts/run-example.sh",
  "../win/scripts/run-example.ps1",
  "../linux/scripts/run-example.sh",
])("%s", (script) => {
  const source = readFileSync(path.resolve(root, script), "utf8");

  it("forwards exactly the webhook events the Stripe provider handles", () => {
    // The whole argument up to its delimiter, so a list cut or extended by a stray character fails.
    const argument = script.endsWith(".ps1")
      ? /'--events', '([^']*)'/g
      : /--events (\S+) \\\r?\n/g;
    const lists = [...source.matchAll(argument)].map(([, list]) => list);
    expect(lists).toEqual([STRIPE_WEBHOOK_EVENTS.join(",")]);
  });

  it("refuses an occupied port instead of stopping whatever listens on it", () => {
    expect(source).not.toMatch(/Stop-Process|fuser|lsof/);
    expect(source).toMatch(/Port \$port is in use/);
  });

  it.runIf(script.endsWith(".ps1") === windows)(
    "exits on an occupied port before it starts anything",
    { timeout: 60_000 },
    async () => {
      const listener = createServer();
      await new Promise<void>((resolve) =>
        listener.listen(0, "127.0.0.1", resolve),
      );
      const { port } = listener.address() as AddressInfo;
      try {
        const run = launch(script, port);
        expect(run.output).toContain(`Port ${port} is in use`);
        expect(run.status).not.toBe(0);
        expect(run.started).toBe("");
      } finally {
        listener.close();
      }
    },
  );

  it.runIf(script.endsWith(".ps1") === windows)(
    "opens the example only once stripe listen is ready",
    { timeout: 120_000 },
    async () => {
      const port = await freePort();
      const refused = launch(script, port, "Not signed in");
      expect(refused.output).toContain("stripe listen did not become ready");
      expect(refused.status).not.toBe(0);
      expect(refused.started).toContain("stripe");
      expect(refused.opened).toBe(false);

      const ready = launch(script, port, "Ready!");
      expect(ready.output).not.toContain("did not become ready");
      expect(ready.opened).toBe(true);
    },
  );

  it("takes the port from .env.local and gives the server the same one", () => {
    expect(source).not.toMatch(/port ?= ?\d/);
    expect(source).toContain("process.env.PORT || 8787");
    expect(source).toMatch(/PUBLIC_URL ?= ?"http:\/\/localhost:\$port"/);
  });
});
