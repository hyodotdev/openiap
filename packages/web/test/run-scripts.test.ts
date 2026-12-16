import { spawnSync } from "node:child_process";
import {
  chmodSync,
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

/** Runs a copy of `script` whose .env.local names `port` and whose stripe, cargo and curl only leave a file behind. */
function launch(script: string, port: number) {
  const dir = newDataDir();
  const web = path.join(dir, "web");
  const bin = path.join(dir, "bin");
  const copy = path.resolve(web, script);
  const started = path.join(dir, "started");
  for (const folder of [web, bin, path.dirname(copy)])
    mkdirSync(folder, { recursive: true });
  copyFileSync(path.resolve(root, script), copy);
  writeFileSync(path.join(web, ".env.local"), `PORT=${port}\n`);
  for (const tool of ["stripe", "cargo", "curl"]) {
    const stub = path.join(bin, windows ? `${tool}.cmd` : tool);
    writeFileSync(
      stub,
      windows
        ? `@echo ${tool}>>"${started}"\r\n`
        : `#!/bin/sh\necho ${tool} >>"${started}"\n`,
    );
    chmodSync(stub, 0o755);
  }
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: dir,
    USERPROFILE: dir,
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
        ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", copy],
        { env, encoding: "utf8" },
      )
    : spawnSync("bash", [copy], { env, encoding: "utf8" });
  return {
    status: result.status,
    output: result.stdout + result.stderr,
    started: existsSync(started) ? readFileSync(started, "utf8") : "",
  };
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

  it("opens the example only once stripe listen is ready", () => {
    const ready = source.indexOf("Ready!");
    expect(ready).toBeGreaterThan(0);
    expect(ready).toBeLessThan(
      source.search(
        /Write-Host 'Open|Start-Process "http|xdg-open|echo 'Opening/,
      ),
    );
    expect(source).toContain("stripe listen did not become ready");
  });

  it("takes the port from .env.local and gives the server the same one", () => {
    expect(source).not.toMatch(/port ?= ?\d/);
    expect(source).toContain("process.env.PORT || 8787");
    expect(source).toMatch(/PUBLIC_URL ?= ?"http:\/\/localhost:\$port"/);
  });
});
