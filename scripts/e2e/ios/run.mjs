#!/usr/bin/env node

// Unattended iOS purchase e2e on a physical iPhone. For each example app it
// builds against this checkout, installs, and runs purchase scenarios: Maestro
// drives the app (flows/<cell>/<scenario>.yaml), WDA completes Apple's system
// sheets, and the local IAPKit server's log decides whether a purchase
// verified. At the end it puts the device and sandbox account back.
//
//   node scripts/e2e/ios/run.mjs [--cells apple,rn,expo,expo-onside,crosstive,flutter,kmp,maui,godot]
//     [--scenarios consumable,non-consumable,subscription,restore,api-check,cancel-subscription,upgrade]
//     [--device UDID] [--team TEAM_ID] [--out DIR] [--skip-build (reinstall the last build)]
//     [--enter-sandbox-password] [--clear-sandbox-history]
//
// Without --enter-sandbox-password every step runs except the password: each
// purchase stops at the prompt and closes the sheet, and the scenarios that
// need a completed subscription are skipped. With it, the Sandbox Apple Account
// password is read from the login keychain (sandbox-password.mjs) and typed
// through WDA. Only the maintainer starts that mode.

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { judgeApiCheck } from "../api-check.mjs";
import { apiCheckCount } from "../api-coverage.mjs";
import { health, startKitServer, verifyRequestsSince } from "../kit-server.mjs";
import {
  finishOnInterrupt,
  stopIfInterrupted,
  wasInterrupted,
} from "../on-interrupt.mjs";
import { createRunDir, tableCell } from "../run-output.mjs";
import { clearSandboxPurchaseHistory } from "./asc-sandbox.mjs";
import { cancelSubscription } from "./cancel-subscription.mjs";
import { CELLS } from "./cells.mjs";
import {
  assertNoPasswordIn,
  assertSandboxPasswordStored,
} from "./sandbox-password.mjs";
import {
  classifySheet,
  closeEverything,
  completeSandboxSheet,
} from "./sandbox-sheet.mjs";
import { flatten, scrollAndTap, startWda, Wda } from "./wda.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../..");
const BUNDLE_ID = "dev.hyo.martie";
// Sandbox renews a monthly plan every 5 minutes and a yearly plan every hour.
const EXPIRY_WAIT_MS = { monthly: 6 * 60_000, yearly: 61 * 60_000 };

// Apps finish a transaction after the server verifies it; the next flow kills the
// app, and an unfinished consumable then reaches the next cell without a sheet.
const FINISH_WAIT_MS = 5000;

// `upgrade` is opt-in: it leaves a yearly sandbox plan that takes an hour to expire.
const DEFAULT_SCENARIOS = [
  "consumable",
  "non-consumable",
  "subscription",
  "restore",
  "api-check",
  "cancel-subscription",
];
const SCENARIO_ORDER = [
  "consumable",
  "non-consumable",
  "subscription",
  "upgrade",
  "restore",
  "api-check",
  "cancel-subscription",
];

const { values } = parseArgs({
  options: {
    cells: { type: "string", default: Object.keys(CELLS).join(",") },
    scenarios: { type: "string", default: DEFAULT_SCENARIOS.join(",") },
    device: { type: "string", default: process.env.IOS_UDID },
    team: {
      type: "string",
      default: process.env.DEVELOPMENT_TEAM ?? "PRDQGB267K",
    },
    out: { type: "string" },
    "skip-build": { type: "boolean", default: false },
    "enter-sandbox-password": { type: "boolean", default: false },
    "clear-sandbox-history": { type: "boolean", default: false },
  },
});

const say = (line) => console.log(`[e2e-ios] ${line}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const list = (value) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

function firstWiredIphone() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openiap-devicectl-"));
  const json = path.join(dir, "devices.json");
  spawnSync("xcrun", ["devicectl", "list", "devices", "--json-output", json], {
    stdio: "ignore",
  });
  const devices = JSON.parse(fs.readFileSync(json, "utf8")).result.devices;
  fs.rmSync(dir, { recursive: true });
  const iphone = devices.find(
    (device) =>
      device.hardwareProperties?.reality === "physical" &&
      device.hardwareProperties?.deviceType === "iPhone" &&
      device.connectionProperties?.transportType === "wired",
  );
  if (!iphone) throw new Error("No wired iPhone; connect one or pass --device");
  return iphone.hardwareProperties.udid;
}

// The phone reaches the Mac over the LAN; iOS has no adb reverse.
function lanAddress() {
  for (const iface of ["en1", "en0"]) {
    const result = spawnSync("ipconfig", ["getifaddr", iface], {
      encoding: "utf8",
    });
    if (result.status === 0 && result.stdout.trim())
      return result.stdout.trim();
  }
  throw new Error(
    "No LAN address on en0/en1; the iPhone cannot reach the IAPKit server",
  );
}

// A publishable key only; Flutter takes it as a --dart-define.
function iapkitApiKey() {
  const envFile = path.join(
    repoRoot,
    "libraries/react-native-iap/example/.env",
  );
  const fromFile = fs.existsSync(envFile)
    ? fs.readFileSync(envFile, "utf8").match(/^IAPKIT_API_KEY=(\S+)/m)?.[1]
    : undefined;
  const key = process.env.IAPKIT_API_KEY ?? fromFile;
  if (key && !key.startsWith("openiap-kit_pk_"))
    throw new Error(
      "IAPKIT_API_KEY must be an openiap-kit_pk_ publishable key",
    );
  return key;
}

function run(command, args, { cwd = repoRoot, logFile, env } = {}) {
  const log = fs.openSync(logFile, "a");
  fs.writeSync(
    log,
    `\n$ (cd ${path.relative(repoRoot, cwd) || "."} && ${command} ${args.join(" ")})\n`,
  );
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ["ignore", log, log],
  });
  fs.closeSync(log);
  if (result.status !== 0)
    throw new Error(
      `${command} ${args[0] ?? ""} failed (exit ${result.status}); see ${logFile}`,
    );
}

const udid = values.device ?? firstWiredIphone();
const mode = values["enter-sandbox-password"] ? "purchase" : "stop-at-password";
if (mode === "purchase") assertSandboxPasswordStored();
const apiKey = iapkitApiKey();
const cells = list(values.cells);
const scenarios = SCENARIO_ORDER.filter((name) =>
  list(values.scenarios).includes(name),
);
for (const name of cells)
  if (!CELLS[name])
    throw new Error(
      `Unknown cell "${name}"; known: ${Object.keys(CELLS).join(", ")}`,
    );
for (const name of list(values.scenarios))
  if (!SCENARIO_ORDER.includes(name))
    throw new Error(
      `Unknown scenario "${name}"; known: ${SCENARIO_ORDER.join(", ")}`,
    );

const out = createRunDir("openiap-e2e-ios", values.out);
const maestroPath = `${path.join(os.homedir(), ".maestro-runner/bin")}:${process.env.PATH}`;
const flowFile = (cell, flow) =>
  path.join(here, "flows", CELLS[cell].flows ?? cell, `${flow}.yaml`);

// What the sandbox account holds because of this run.
// E2E_IOS_SANDBOX_ACCOUNT names the tester up front; otherwise the first Sandbox sheet does.
const state = {
  subscription: null,
  cancelTried: false, // whether that subscription may already be cancelled
  expiresAfter: 0,
  account: process.env.E2E_IOS_SANDBOX_ACCOUNT ?? null,
  otherAccount: false, // whether a Sandbox sheet named an account other than that one
  purchasedNonConsumable: false,
  app: null, // { cell, appPath }: the last example that installed and launched
  installed: false, // whether that example is still on the device
};
const sheetOptions = (log) => ({
  mode,
  sandboxAccount: state.account,
  onAccount: (account) => {
    state.account ??= account;
    state.otherAccount ||=
      account.toLowerCase() !== state.account.toLowerCase();
  },
  stopCheck: stopIfInterrupted,
  log,
});

function maestro(cell, flow, cellOut) {
  run(
    "maestro-runner",
    [
      "--platform",
      "ios",
      "--device",
      udid,
      "--team-id",
      values.team,
      "--no-ansi",
      "--output",
      path.join(cellOut, `maestro-${flow}`),
      "test",
      flowFile(cell, flow),
    ],
    {
      logFile: path.join(cellOut, `maestro-${flow}.log`),
      env: { PATH: maestroPath },
    },
  );
}

/** Runs `fn` with a WDA session; maestro-runner needs the device's only XCTest slot back afterwards. */
async function withWda(cellOut, fn) {
  const server = await startWda({
    udid,
    logFile: path.join(cellOut, "wda.log"),
  });
  try {
    return await fn(new Wda(server.url));
  } finally {
    server.stop();
  }
}

// First LAN access shows SpringBoard's Local Network alert; the app's request waits on it.
async function allowLocalNetwork(wda, waitMs) {
  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline) {
    const sheet = classifySheet(flatten(await wda.tree()));
    if (sheet.state === "local-network" && sheet.allow) {
      await wda.tapNode(sheet.allow);
      return true;
    }
    await sleep(1500);
  }
  return false;
}

/** Saves what the device shows, for a failure the steps alone cannot explain; never one with an account or a password prompt. */
async function saveScreen(wda, cellOut, name) {
  const nodes = flatten(await wda.tree());
  if (
    nodes.some(
      ({ type, label, value }) =>
        type === "SecureTextField" || /\S@\S/.test(`${label}\n${value}`),
    )
  )
    return "not saved, it shows an account or a password prompt";
  const file = path.join(cellOut, `${name}-screen.png`);
  const png = await wda.request("GET", "/screenshot");
  fs.writeFileSync(file, Buffer.from(png, "base64"));
  return file;
}

async function waitForExpiry() {
  const remaining = state.expiresAfter - Date.now();
  if (remaining > 0) {
    say(
      `wait ${Math.ceil(remaining / 60_000)} min for the cancelled sandbox subscription to expire`,
    );
    while (Date.now() < state.expiresAfter) {
      await stopIfInterrupted();
      await sleep(1000);
    }
  }
  state.expiresAfter = 0;
}

/**
 * Waits for a valid Apple verification logged after `logOffset`, in `state` when
 * given; returns its corrId once the app has had time to finish the transaction.
 */
async function verifiedSince(kitLog, logOffset, { attempts = 20, state } = {}) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    await stopIfInterrupted();
    const verified = verifyRequestsSince(kitLog, logOffset).filter(
      (line) =>
        line.store === "apple" &&
        line.isValid === true &&
        (!state || line.state === state),
    );
    if (verified.length) {
      await sleep(FINISH_WAIT_MS);
      return verified.at(-1).corrId;
    }
    await sleep(3000);
  }
  return null;
}

/** Runs `flow`, then the sheet driver; repeats the flow when an alert ate its tap. */
async function flowThenSheet(cell, flow, cellOut, options, withSheet) {
  const tap = CELLS[cell].taps?.[flow];
  const log = (step) => say(`${cell} ${flow}:   ${step}`);
  // Read for each drive: an earlier one may have learned the sandbox account.
  const driver = () => ({ ...sheetOptions(log), ...options });
  for (let attempt = 1; ; attempt += 1) {
    await stopIfInterrupted();
    let flowError = null;
    try {
      maestro(cell, flow, cellOut);
    } catch (error) {
      flowError = error;
    }
    const drive = async (wda) => {
      // A failed flow is often an alert Maestro cannot see; clear it and try again.
      if (flowError) {
        const sheet = await completeSandboxSheet(wda, {
          ...driver(),
          appearWithinMs: 3000,
        });
        if (sheet.outcome === "alert-dismissed" && attempt < 3) return null;
        throw flowError;
      }
      if (tap) {
        // An alert raised by the flow's last screen would swallow the tap.
        const pending = await completeSandboxSheet(wda, {
          ...driver(),
          appearWithinMs: 2000,
        });
        if (pending.outcome === "alert-dismissed" && attempt < 3) return null;
        log(`tap ${await scrollAndTap(wda, tap)}`);
      }
      const sheet = await completeSandboxSheet(wda, driver());
      return sheet.outcome === "alert-dismissed" && attempt < 3
        ? null
        : withSheet(wda, sheet);
    };
    const outcome = await withWda(cellOut, async (wda) => {
      try {
        return await drive(wda);
      } catch (error) {
        // The step's own error matters more than one from WDA here.
        const shot = await saveScreen(wda, cellOut, flow).catch(() => "none");
        // A sheet left open would cover the next scenario.
        await closeEverything(wda).catch(() => {});
        throw new Error(`${error.message}; screen: ${shot}`);
      }
    });
    if (outcome) return outcome;
  }
}

async function purchaseScenario(cell, scenario, cellOut, kitLog) {
  if (scenario === "subscription") {
    // An earlier cell's plan is still active, so this cell's Subscribe would not open a sheet.
    if (state.subscription) {
      const cancel = fs.existsSync(flowFile(cell, "manage"))
        ? await cancelScenario(cell, cellOut)
        : { result: "N/A", detail: "the example has no manage UI on iOS" };
      if (cancel.result !== "PASS")
        return {
          result: "FAIL",
          detail: `an earlier cell's subscription is still active and cancelling it failed: ${cancel.detail}`,
        };
    }
    await waitForExpiry();
  }
  let logOffset = fs.statSync(kitLog).size;
  // The app may also verify an owned purchase, which must not pass for this one.
  const expectedState =
    scenario === "consumable" ? "READY_TO_CONSUME" : "ENTITLED";
  let redelivered = 0;
  // StoreKit hands an owned non-consumable back without a sheet or a password.
  const owned = scenario === "non-consumable";
  let flowError;
  // Recorded as soon as the store may have sold it, so a later failure still resets it.
  const onPurchase = () => {
    if (owned) state.purchasedNonConsumable = true;
    const plan = { subscription: "monthly", upgrade: "yearly" }[scenario];
    if (!plan) return;
    state.subscription = plan;
    state.cancelTried = false;
  };
  const outcome = await flowThenSheet(
    cell,
    scenario,
    cellOut,
    { onPurchase },
    async (wda, sheet) => {
      if (sheet.outcome === "stopped-at-password")
        return {
          result: "PASS (stopped at password)",
          detail: sheet.steps.join("; "),
        };
      const delivered =
        sheet.outcome === "purchased" ||
        (owned && sheet.outcome === "no-sheet");
      // StoreKit returned a consumable an interrupted run never finished; the app
      // has now finished it, so buy again.
      if (
        scenario === "consumable" &&
        sheet.outcome === "no-sheet" &&
        redelivered < 2 &&
        (await verifiedSince(kitLog, logOffset, {
          attempts: 1,
          state: expectedState,
        }))
      ) {
        say(
          `${cell} consumable:   got an unfinished earlier purchase; buy again`,
        );
        redelivered += 1;
        logOffset = fs.statSync(kitLog).size;
        return null;
      }
      if (!delivered) {
        const shot = await saveScreen(wda, cellOut, scenario);
        return {
          result: "FAIL",
          detail: `sheet: ${sheet.outcome}; screen: ${shot}`,
        };
      }
      const alertBlockedVerification = await allowLocalNetwork(wda, 15_000);
      // The app verifies with the local IAPKit server before finishing the transaction.
      const corrId = await verifiedSince(kitLog, logOffset, {
        state: expectedState,
      });
      if (!corrId)
        return {
          result: "FAIL",
          detail: "the IAPKit server logged no valid Apple verification",
          retryVerification: alertBlockedVerification,
        };
      const how =
        sheet.outcome === "no-sheet"
          ? "already owned, delivered without a sheet"
          : sheet.steps.join("; ");
      return { result: "PASS", detail: `verified (corrId ${corrId}); ${how}` };
    },
  ).catch((error) => {
    flowError = error;
    return null;
  });
  // The Local Network alert failed the app's first request and left the receipt
  // retained; the cell's retry flow verifies it again (maestro needs WDA stopped).
  const retryFlow = `retry-${scenario}`;
  if (outcome?.retryVerification && fs.existsSync(flowFile(cell, retryFlow))) {
    maestro(cell, retryFlow, cellOut);
    const corrId = await verifiedSince(kitLog, logOffset, {
      state: expectedState,
    });
    if (corrId)
      return {
        result: "PASS",
        detail: `verified on retry after allowing Local Network (corrId ${corrId})`,
      };
  }
  if (outcome) return outcome;
  // Some examples hide a non-consumable the tester owns; their owned check finds it in Available Purchases.
  if (owned && fs.existsSync(flowFile(cell, "non-consumable-owned"))) {
    try {
      maestro(cell, "non-consumable-owned", cellOut);
    } catch {
      throw flowError;
    }
    return {
      result: "SKIP",
      detail:
        "already owned: the example hides it and lists it in Available Purchases, so nothing was bought or verified",
    };
  }
  throw flowError;
}

/** Judges a restore by the screen, for an example that does not verify what it restores. */
async function restoreOnScreen(wda, { done, failed, purchase }) {
  let labels = [];
  for (let attempt = 0; attempt < 15; attempt += 1) {
    labels = flatten(await wda.tree()).map((node) => node.label);
    const error = labels.find((label) => failed.test(label));
    if (error) return { result: "FAIL", detail: error };
    if (labels.some((label) => done.test(label))) break;
    await sleep(2000);
  }
  if (!labels.some((label) => done.test(label)))
    return { result: "FAIL", detail: "the example never reported the restore" };
  const listed = [...new Set(labels.filter((label) => purchase.test(label)))];
  return listed.length
    ? {
        result: "PASS",
        detail: `restored; the example lists ${listed.join(", ")}`,
      }
    : { result: "FAIL", detail: "restored, but the example lists no purchase" };
}

async function restoreScenario(cell, cellOut, kitLog) {
  const logOffset = fs.statSync(kitLog).size;
  // StoreKit's sync may ask the Sandbox Apple Account to sign in.
  const sheet = await flowThenSheet(
    cell,
    "restore",
    cellOut,
    { appearWithinMs: 10_000 },
    async (wda, result) => {
      const { restoreShows } = CELLS[cell];
      if (!restoreShows || !["no-sheet", "purchased"].includes(result.outcome))
        return result;
      const row = await restoreOnScreen(wda, restoreShows);
      if (row.result === "FAIL")
        row.detail += `; screen: ${await saveScreen(wda, cellOut, "restore")}`;
      return { ...result, row };
    },
  );
  if (sheet.row) return sheet.row;
  if (sheet.outcome === "stopped-at-password")
    return {
      result: "PASS (stopped at password)",
      detail: "restore asked for the password",
    };
  if (!["no-sheet", "purchased"].includes(sheet.outcome))
    return { result: "FAIL", detail: `restore: ${sheet.outcome}` };
  // Restored purchases go through the app's verification, like new ones.
  const corrId = await verifiedSince(kitLog, logOffset, { attempts: 10 });
  return corrId
    ? { result: "PASS", detail: `restored and verified (corrId ${corrId})` }
    : { result: "FAIL", detail: "restore logged no valid Apple verification" };
}

async function loggedApiCheck(cell, cellOut) {
  const copy = path.join(cellOut, "api-check.log");
  let log = "";
  // An interrupted run can leave its copy in a reused --out folder.
  fs.rmSync(copy, { force: true });
  for (let attempt = 0; attempt < 15; attempt += 1) {
    spawnSync(
      "xcrun",
      [
        ...["devicectl", "device", "copy", "from", "--device", udid],
        ...["--domain-type", "appDataContainer"],
        ...["--domain-identifier", BUNDLE_ID],
        ...["--source", CELLS[cell].logFile, "--destination", copy],
      ],
      { stdio: "ignore" },
    );
    if (fs.existsSync(copy)) log = fs.readFileSync(copy, "utf8");
    // The app's whole log, which can name purchases, does not belong in the results.
    fs.rmSync(copy, { force: true });
    if (log.includes("API check:")) break;
    await sleep(2000);
  }
  return log;
}

async function apiCheckScenario(cell, cellOut) {
  return flowThenSheet(
    cell,
    "api-check",
    cellOut,
    { mode: "reject", appearWithinMs: 3000 },
    async (wda, sheet) => {
      const row = judgeApiCheck(
        CELLS[cell].logFile
          ? await loggedApiCheck(cell, cellOut)
          : flatten(await wda.tree())
              .map((node) => node.label)
              .join("\n"),
        apiCheckCount(cell, "ios"),
      );
      if (sheet.outcome !== "no-sheet") {
        row.result = "FAIL";
        row.detail += `; a store sheet opened (${sheet.outcome})`;
      }
      if (row.result === "FAIL")
        row.detail += `; screen: ${await saveScreen(wda, cellOut, "api-check")}`;
      return row;
    },
  );
}

async function cancelScenario(cell, cellOut) {
  const { cancelTried } = state;
  maestro(cell, "manage", cellOut);
  state.cancelTried = true;
  const log = (step) => say(`${cell} cancel:   ${step}`);
  const tap = CELLS[cell].taps?.manage;
  const cancel = await withWda(cellOut, async (wda) => {
    if (tap) log(`tap ${await scrollAndTap(wda, tap)}`);
    const result = await cancelSubscription(wda, {
      mode,
      sandboxAccount: state.account,
      mayBeCancelled: cancelTried,
      log,
    });
    if (result.outcome !== "cancelled")
      result.steps.push(
        `screen: ${await saveScreen(wda, cellOut, "manage").catch(() => "none")}`,
      );
    // Signing in may have left the app; failing to return must not undo the result.
    await wda
      .request("POST", `${await wda.session()}/wda/apps/activate`, {
        bundleId: BUNDLE_ID,
      })
      .catch(() => {});
    return result;
  });
  if (cancel.outcome !== "cancelled")
    return {
      result: "FAIL",
      detail: `cancel: ${cancel.outcome}; ${cancel.steps.join("; ")}`,
    };
  state.expiresAfter = Date.now() + EXPIRY_WAIT_MS[state.subscription];
  state.subscription = null;
  return { result: "PASS", detail: cancel.steps.join("; ") };
}

async function installExample(cell, cellOut, appPath) {
  say(`${cell}: install`);
  state.installed = false;
  // Every example shares the bundle id; a leftover install keeps stale scene state.
  spawnSync(
    "xcrun",
    ["devicectl", "device", "uninstall", "app", "--device", udid, BUNDLE_ID],
    { stdio: "ignore" },
  );
  run(
    "xcrun",
    ["devicectl", "device", "install", "app", "--device", udid, appPath],
    { logFile: path.join(cellOut, "install.log") },
  );
  // Most examples touch the LAN at launch; answer the one-time Local Network alert before any flow.
  await withWda(cellOut, async (wda) => {
    await wda.request("POST", `${await wda.session()}/wda/apps/launch`, {
      bundleId: BUNDLE_ID,
    });
    if (await allowLocalNetwork(wda, 15_000))
      say(`${cell}: allowed Local Network access`);
    const { screenRatio } = CELLS[cell];
    if (!screenRatio) return;
    const { width, height } = flatten(await wda.tree())[0].rect;
    const ratio = height / width;
    if (ratio < screenRatio.min || ratio > screenRatio.max)
      throw new Error(
        `the ${cell} flows tap positions for a tall iPhone (height/width ${screenRatio.min} to ${screenRatio.max}); this one is ${ratio.toFixed(2)}`,
      );
  });
  state.installed = true;
  state.app = { cell, appPath };
}

async function runCell(cell, ctx) {
  const cellOut = path.join(out, cell);
  fs.mkdirSync(cellOut, { recursive: true });
  const cellCtx = {
    ...ctx,
    run: (command, args, options = {}) =>
      run(command, args, {
        logFile: path.join(cellOut, "build.log"),
        ...options,
      }),
    runQuiet: (command, args) =>
      spawnSync(command, args, { stdio: "ignore" }).status === 0,
  };
  const rows = [];
  const row = (scenario, outcome) => {
    rows.push({ cell, scenario, ...outcome });
    say(
      `${cell} ${scenario}: ${outcome.result}${outcome.result.startsWith("FAIL") ? ` (${outcome.detail})` : ""}`,
    );
  };

  if (CELLS[cell].buildOnly && values["skip-build"]) return rows;
  let appPath;
  try {
    if (values["skip-build"]) {
      appPath = CELLS[cell].app(cellCtx);
      if (!fs.existsSync(appPath))
        throw new Error(`--skip-build needs an earlier build at ${appPath}`);
    } else {
      say(`${cell}: build`);
      appPath = await CELLS[cell].build(cellCtx);
    }
  } catch (error) {
    row("build", { result: "FAIL", detail: error.message });
    return rows;
  }
  if (CELLS[cell].buildOnly) {
    row("build", { result: "PASS (build only)", detail: "built" });
    return rows;
  }
  try {
    await installExample(cell, cellOut, appPath);
  } catch (error) {
    row("install", { result: "FAIL", detail: error.message });
    return rows;
  }

  for (const scenario of scenarios) {
    if (await wasInterrupted()) break;
    const flow = scenario === "cancel-subscription" ? "manage" : scenario;
    if (!fs.existsSync(flowFile(cell, flow))) {
      row(scenario, {
        result: "N/A",
        detail: "the example has no UI for this on iOS",
      });
      continue;
    }
    if (
      (scenario === "upgrade" || scenario === "cancel-subscription") &&
      !state.subscription
    ) {
      row(scenario, {
        result: "SKIP",
        detail: "needs an active subscription from the subscription scenario",
      });
      continue;
    }
    say(`${cell} ${scenario}`);
    try {
      if (scenario === "restore")
        row(scenario, await restoreScenario(cell, cellOut, ctx.kitLog));
      else if (scenario === "api-check")
        row(scenario, await apiCheckScenario(cell, cellOut));
      else if (scenario === "cancel-subscription")
        row(scenario, await cancelScenario(cell, cellOut));
      else
        row(
          scenario,
          await purchaseScenario(cell, scenario, cellOut, ctx.kitLog),
        );
    } catch (error) {
      row(scenario, { result: "FAIL", detail: error.message });
    }
  }
  return rows;
}

/** Puts the sandbox account back: no active subscription, and history cleared when asked. */
async function reset() {
  const notes = [];
  if (state.subscription) {
    say("reset: cancel the subscription this run left active");
    const resetOut = path.join(out, "reset");
    fs.mkdirSync(resetOut, { recursive: true });
    const { cell, appPath } = state.app;
    let outcome;
    try {
      if (!state.installed) await installExample(cell, resetOut, appPath);
      outcome = await cancelScenario(cell, resetOut);
    } catch (error) {
      outcome = { result: "FAIL", detail: error.message };
    }
    notes.push(`cancel the leftover subscription: ${outcome.result}`);
  }
  if (state.subscription)
    notes.push(
      `a ${state.subscription} sandbox subscription is still active; cancel it in Settings > Developer > Sandbox Apple Account`,
    );
  // An interrupt ends this wait, not the reset; the cancelled plan expires by itself.
  await waitForExpiry().catch(() => {});
  if (values["clear-sandbox-history"] && state.account) {
    if (state.otherAccount)
      throw new Error(
        "a Sandbox sheet named a different account than the one this run would clear; purchase history left as it is",
      );
    await clearSandboxPurchaseHistory(state.account);
    notes.push("cleared the sandbox account's purchase history");
  } else if (state.purchasedNonConsumable) {
    notes.push(
      "Certified Badge stays owned, as it was before the run or since this run bought it; only --clear-sandbox-history makes it purchasable again",
    );
  }
  return notes;
}

const iapkitUrl = `http://${lanAddress()}:3100`;
// Verifications are judged from this server's log, so the run owns it.
if (await health("http://127.0.0.1:3100")) {
  throw new Error(
    "Port 3100 already serves an IAPKit server this run did not start, so its log cannot be checked; stop it first",
  );
}
say("start the local IAPKit server (dev deployment)");
const kit = await startKitServer({
  repoRoot,
  port: 3100,
  logFile: path.join(out, "kit-server.log"),
});
const ctx = {
  udid,
  team: values.team,
  repoRoot,
  iapkitUrl,
  iapkitApiKey: apiKey,
  kitLog: kit.logFile,
};

const results = [];
let resetNotes = [];
const failed = (scenario, detail) =>
  results.push({ cell: "-", scenario, result: "FAIL", detail });
finishOnInterrupt(() =>
  say(
    "interrupted: resetting after this step (interrupt again to stop at once)",
  ),
);
try {
  for (const cell of cells)
    if (!(await wasInterrupted())) results.push(...(await runCell(cell, ctx)));
  if (await wasInterrupted()) failed("run", "interrupted");
} catch (error) {
  failed("run", error.message);
}
try {
  resetNotes = await reset();
  if (state.subscription)
    failed("reset", "the subscription this run bought is still active");
} catch (error) {
  failed("reset", error.message);
} finally {
  kit.stop();
}

if (mode === "purchase") assertNoPasswordIn(out);

const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
  cwd: repoRoot,
  encoding: "utf8",
}).trim();
const summary = [
  "# iOS purchase e2e",
  "",
  `Commit ${commit}, device ${udid}, mode ${mode}, IAPKit ${iapkitUrl}`,
  "",
  "| Cell | Scenario | Result | Detail |",
  "| --- | --- | --- | --- |",
  ...results.map(
    ({ cell, scenario, result, detail }) =>
      `| ${cell} | ${scenario} | ${result} | ${tableCell(detail)} |`,
  ),
  "",
  ...(resetNotes.length
    ? ["Reset:", ...resetNotes.map((note) => `- ${note}`), ""]
    : []),
].join("\n");
fs.writeFileSync(path.join(out, "summary.md"), summary);
fs.writeFileSync(
  path.join(out, "summary.json"),
  `${JSON.stringify({ commit, udid, mode, results, reset: resetNotes }, null, 2)}\n`,
);
console.log(`\n${summary}\nLogs: ${out}`);
process.exitCode = results.every(({ result }) =>
  /^(PASS|N\/A|SKIP)/.test(result),
)
  ? 0
  : 1;
