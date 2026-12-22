// The Play ownership probe (play-probe/): a tiny app with the example's
// application id that reads what the license tester owns and can consume one
// product, so a non-consumable test purchase can be undone, or buy and
// acknowledge one through Play's test sheet to give it back. Installing it
// replaces the example, so callers reinstall the example afterwards.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { completeStorePurchase } from "./store-sheet.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const APP_ID = "dev.hyo.martie";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Builds the probe with packages/google's Gradle wrapper; outputs stay under `workDir`. */
export function buildProbe(repoRoot, workDir, logFile) {
  const buildDir = path.join(workDir, "play-probe-build");
  const apk = path.join(
    buildDir,
    "outputs/apk/debug/openiap-e2e-play-probe-debug.apk",
  );
  const log = fs.openSync(logFile, "a");
  const result = spawnSync(
    path.join(repoRoot, "packages/google/gradlew"),
    [
      "-p",
      path.join(here, "play-probe"),
      "--project-cache-dir",
      path.join(workDir, "play-probe-gradle"),
      "assembleDebug",
      "-q",
    ],
    {
      cwd: repoRoot,
      env: { ...process.env, E2E_PROBE_BUILD_DIR: buildDir },
      stdio: ["ignore", log, log],
    },
  );
  fs.closeSync(log);
  if (result.status !== 0 || !fs.existsSync(apk))
    throw new Error(`play probe build failed; see ${logFile}`);
  return apk;
}

/** Parses `E2EPROBE` logcat lines. */
export function parseProbeLog(text) {
  const owned = [];
  let consume = null;
  let buy = null;
  let error = null;
  let done = false;
  for (const line of text.split("\n")) {
    const body = line.slice(line.indexOf("E2EPROBE") + "E2EPROBE ".length);
    if (!line.includes("E2EPROBE")) continue;
    if (body.startsWith("owned ")) {
      const fields = Object.fromEntries(
        [...body.matchAll(/(\w+)=(\S+)/g)].map(([, key, value]) => [
          key,
          value,
        ]),
      );
      owned.push({
        type: fields.type,
        product: fields.product,
        state: Number(fields.state),
        acknowledged: fields.acknowledged === "true",
        autoRenewing: fields.autoRenewing === "true",
        time: Number(fields.time),
      });
    } else if (body.startsWith("buy ")) {
      buy = body.match(/result=(\S+)/)?.[1] ?? null;
    } else if (body.startsWith("consume ")) {
      consume = body.match(/result=(\S+)/)?.[1] ?? null;
    } else if (body.startsWith("error")) {
      error = body;
    } else if (body.startsWith("done")) {
      done = true;
    }
  }
  return { owned, consume, buy, error, done };
}

/** Swaps the probe in, runs it once, and returns what it logged. The example is left uninstalled. */
export async function runProbe(
  device,
  apk,
  { consume, buy, log = () => {} } = {},
) {
  device.uninstall(APP_ID);
  try {
    device.install(apk);
    device.wake();
    device.logcatClear();
    const extra = consume
      ? ` --es consume ${consume}`
      : buy
        ? ` --es buy ${buy}`
        : "";
    device.shell(`am start -W -n ${APP_ID}/.e2eprobe.ProbeActivity${extra}`);
    const sheet = buy
      ? await completeStorePurchase(device, { store: "play", log })
      : null;
    let result = parseProbeLog("");
    for (
      let attempt = 0;
      attempt < 30 && !result.done && !result.error;
      attempt += 1
    ) {
      await sleep(1000);
      result = parseProbeLog(device.logcat(["-s", "OpenIapE2E:I"]));
    }
    if (result.error) throw new Error(`play probe: ${result.error}`);
    if (!result.done) throw new Error("play probe did not finish within 30s");
    return { ...result, sheet };
  } finally {
    device.uninstall(APP_ID);
  }
}
