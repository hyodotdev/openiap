// A local IAPKit server built from this checkout against the dev Convex
// deployment named in packages/kit/.env.local. Refuses the production
// deployment, following .codex/skills/iapkit-e2e-martie (Make the Local Server
// Reachable). The verification secret goes from `convex env get` straight
// into the server's environment and is never printed.

import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { onInterrupt } from "./on-interrupt.mjs";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(file, "utf8")
      .split("\n")
      .map((line) =>
        line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/),
      )
      .filter(Boolean)
      .map(([, key, value]) => [key, value]),
  );
}

export async function health(url) {
  try {
    const response = await fetch(`${url}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/** Starts the server on `port` and returns { url, logFile, stop }. */
export async function startKitServer({ repoRoot, port = 3100, logFile }) {
  const kit = path.join(repoRoot, "packages/kit");
  const convexUrl = readEnvFile(
    path.join(kit, ".env.local"),
  ).VITE_KIT_CONVEX_URL;
  if (!convexUrl)
    throw new Error(
      "packages/kit/.env.local has no VITE_KIT_CONVEX_URL (the dev deployment)",
    );
  const host = new URL(convexUrl).hostname.toLowerCase();
  const name = host.split(".")[0];
  const production = readEnvFile(path.join(kit, "production.env"));
  if (!production.IAPKIT_PRODUCTION_CONVEX_DEPLOYMENT) {
    throw new Error(
      "packages/kit/production.env is missing; production cannot be ruled out",
    );
  }
  const productionHost = (
    production.IAPKIT_PRODUCTION_CONVEX_URL ?? ""
  ).replace(/^https:\/\//, "");
  if (
    name === production.IAPKIT_PRODUCTION_CONVEX_DEPLOYMENT ||
    host === productionHost
  ) {
    throw new Error(
      "packages/kit/.env.local points at the production deployment",
    );
  }

  const env = {
    ...process.env,
    PATH: `${path.join(os.homedir(), ".bun/bin")}:${process.env.PATH}`,
  };
  const secret = execFileSync(
    "bunx",
    [
      "convex",
      "env",
      "get",
      "--deployment",
      name,
      "IAPKIT_VERIFICATION_SOURCE_SECRET",
    ],
    { cwd: kit, env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  ).trim();
  if (!/^[a-f0-9]{64}$/.test(secret)) {
    throw new Error(
      `No valid IAPKIT_VERIFICATION_SOURCE_SECRET on the dev deployment ${name}`,
    );
  }

  const log = fs.openSync(logFile, "a");
  execFileSync("bun", ["run", "build:all"], {
    cwd: kit,
    env: { ...env, VITE_KIT_CONVEX_URL: convexUrl },
    stdio: ["ignore", log, log],
  });
  const server = spawn("./openiap-kit-server", [], {
    cwd: kit,
    detached: true,
    stdio: ["ignore", log, log],
    env: {
      ...env,
      IAPKIT_VERIFICATION_SOURCE_SECRET: secret,
      CONVEX_URL: convexUrl,
      VITE_KIT_CONVEX_URL: convexUrl,
      STATIC_ROOT: path.join(kit, "dist"),
      PORT: String(port),
      KIT_DEBUG_VERIFY_LOGS: "1",
    },
  });
  const url = `http://127.0.0.1:${port}`;
  const kill = () => {
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {
      // Already gone.
    }
  };
  const forget = onInterrupt(kill);
  const stop = () => {
    forget();
    kill();
  };
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const status = await health(url);
    if (status?.verificationSourceReady) return { url, logFile, stop };
    if (server.exitCode !== null) break;
    await sleep(1000);
  }
  stop();
  throw new Error(`IAPKit server did not become ready; see ${logFile}`);
}

/** verify_request lines the server logged after the first `sinceOffset` bytes of its log. */
export function verifyRequestsSince(logFile, sinceOffset) {
  // The offset is a byte size (fs.stat), so slice bytes: build output in the log is not ASCII.
  const text = fs.readFileSync(logFile).subarray(sinceOffset).toString("utf8");
  return text
    .split("\n")
    .filter((line) => line.includes('"kind":"verify_request"'))
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}
