#!/usr/bin/env node

// Unattended Android purchase e2e on a physical Play phone or Fire tablet. For
// each example app it builds against this checkout for one store, installs,
// and runs purchase scenarios: Maestro drives the app
// (flows/<cell>/<scenario>.yaml), store-sheet.mjs completes the store's own
// purchase UI over adb, and the local IAPKit server's log decides whether a
// purchase verified. At the end it puts the device and test account back.
//
//   node scripts/e2e/android/run.mjs [--store play|amazon|horizon]
//     [--cells google,rn,expo,crosstive,flutter,kmp,maui,godot]
//     [--scenarios consumable,non-consumable,subscription,upgrade,restore,api-check,cancel-subscription]
//     [--serial SERIAL] [--out DIR] [--skip-build (reinstall the last build)]
//     [--max-expiry-wait MINUTES] [--host-port 3101]
//
// Horizon is build-only: Meta's test payment cannot be confirmed from the
// headset (see "Horizon Test Accounts and Payments" in .claude/commands/e2e-tests.md).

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
import { allText, Device, listDevices } from "./adb.mjs";
import { AppTester } from "./app-tester.mjs";
import { canvasPoints, CELLS } from "./cells.mjs";
import { cancelPlaySubscriptions } from "./play-subscriptions.mjs";
import { buildProbe, runProbe } from "./play-probe.mjs";
import { completeStorePurchase, endDate } from "./store-sheet.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../..");
const APP_ID = "dev.hyo.martie";
const DEVICE_PORT = 3100; // every example's base URL is http://127.0.0.1:3100
// 3100 belongs to the iOS runner; a second Android run (the other device) takes another port.
const UIAUTOMATOR_PACKAGES = [
  "io.appium.uiautomator2.server",
  "io.appium.uiautomator2.server.test",
];
const PRODUCT = {
  consumable: "dev.hyo.martie.10bulbs",
  certified: "dev.hyo.martie.certified",
  monthly: "dev.hyo.martie.premium",
  yearly: "dev.hyo.martie.premium_year",
};
// License-tester renewals: a monthly plan every 5 minutes, a yearly plan every 30.
const EXPIRY_WAIT_MS = { monthly: 6 * 60_000, yearly: 31 * 60_000 };

// `upgrade` is opt-in, as on iOS: it leaves a yearly plan that takes 30 minutes to expire.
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
    store: { type: "string", default: "play" },
    cells: { type: "string", default: Object.keys(CELLS).join(",") },
    scenarios: { type: "string", default: DEFAULT_SCENARIOS.join(",") },
    serial: { type: "string" },
    out: { type: "string" },
    "skip-build": { type: "boolean", default: false },
    "max-expiry-wait": { type: "string", default: "35" },
    "host-port": { type: "string", default: "3101" },
  },
});
const HOST_PORT = Number(values["host-port"]);

const say = (line) => console.log(`[e2e-android] ${line}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const list = (value) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const store = values.store;
if (!["play", "amazon", "horizon"].includes(store))
  throw new Error(`Unknown store "${store}"; use play, amazon or horizon`);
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
const buildOnly = store === "horizon";
const verifyStore = store === "amazon" ? "amazon" : "google";

const out = createRunDir(`openiap-e2e-android-${store}`, values.out);
const maestroPath = `${path.join(os.homedir(), ".maestro-runner/bin")}:${process.env.PATH}`;
const flowFile = (cell, flow) =>
  path.join(here, "flows", CELLS[cell].flows ?? cell, `${flow}.yaml`);
const gitStatus = () =>
  execFileSync("git", ["status", "--short"], {
    cwd: repoRoot,
    encoding: "utf8",
  });

function pickSerial() {
  if (values.serial) return values.serial;
  const devices = listDevices();
  const fire = (device) => /^KF/.test(device.model ?? "");
  const quest = (device) => /Quest/i.test(device.model ?? "");
  const match = devices.find((device) =>
    store === "amazon"
      ? fire(device)
      : device.model && !fire(device) && !quest(device),
  );
  if (!match)
    throw new Error(
      `No ${store === "amazon" ? "Fire OS" : "Play"} device attached; pass --serial`,
    );
  return match.serial;
}

function run(command, args, { cwd = repoRoot, logFile, env, redact } = {}) {
  const log = fs.openSync(logFile, "a");
  const shown = args.map((arg) =>
    redact && arg === redact ? arg.replace(/=.*/, "=<redacted>") : arg,
  );
  fs.writeSync(
    log,
    `\n$ (cd ${path.relative(repoRoot, cwd) || "."} && ${command} ${shown.join(" ")})\n`,
  );
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ["ignore", log, log],
  });
  fs.closeSync(log);
  if (result.status !== 0)
    throw new Error(
      `${path.basename(command)} ${args[0] ?? ""} failed (exit ${result.status}); see ${logFile}`,
    );
}

const serial = buildOnly ? null : pickSerial();
const device = serial ? new Device(serial) : null;
const appTester =
  store === "amazon" ? new AppTester(device, (line) => say(`  ${line}`)) : null;

// What the test account holds, and what this run changed.
const state = {
  before: null, // { certified: bool, subscriptions: [product], transactions? }
  certifiedOwned: false,
  subscription: null, // "prepaid" | "monthly" | "yearly": the plan this run bought and that is still active
  expiresAfter: 0,
  probeApk: null,
  reverseCreated: false,
  uiautomatorPreinstalled: true,
  preexistingApks: [],
  exampleReplaced: false, // whether the app on the device is no longer the one found there
};

// ---------- device bookkeeping ----------

function ensureReverse() {
  const rules = device.reverseList();
  const exact = new RegExp(
    `(^|\\s)tcp:${DEVICE_PORT}\\s+tcp:${HOST_PORT}(\\s|$)`,
    "m",
  );
  if (exact.test(rules)) return;
  if (new RegExp(`(^|\\s)tcp:${DEVICE_PORT}\\s`, "m").test(rules)) {
    throw new Error(
      `BLOCKED: device tcp:${DEVICE_PORT} is already reversed to another host port (${rules.trim()}); not rebinding it`,
    );
  }
  if (state.reverseCreated)
    say(`re-create the tcp:${DEVICE_PORT} reverse rule (it was dropped)`);
  device.adb([
    "reverse",
    "--no-rebind",
    `tcp:${DEVICE_PORT}`,
    `tcp:${HOST_PORT}`,
  ]);
  state.reverseCreated = true;
}

function removeReverse() {
  if (!state.reverseCreated) return "reverse rule was reused, left in place";
  const exact = new RegExp(
    `(^|\\s)tcp:${DEVICE_PORT}\\s+tcp:${HOST_PORT}(\\s|$)`,
    "m",
  );
  if (!exact.test(device.reverseList()))
    return `SKIP: tcp:${DEVICE_PORT} reverse rule changed before cleanup`;
  device.adb(["reverse", "--remove", `tcp:${DEVICE_PORT}`]);
  return `removed the tcp:${DEVICE_PORT} -> tcp:${HOST_PORT} reverse rule this run created`;
}

function installExample(cellCtx, apk) {
  say(`${cellCtx.cell}: install ${path.relative(repoRoot, apk)}`);
  state.exampleReplaced = true;
  device.uninstall(APP_ID);
  device.install(apk);
}

// ---------- store state ----------

/** Runs the Play probe, which takes the example's place on the device; `cellCtx` names the example to put back. */
async function probePlay(options, cellCtx) {
  state.probeApk ??= buildProbe(
    repoRoot,
    out,
    path.join(out, "play-probe-build.log"),
  );
  state.exampleReplaced = true;
  try {
    return await runProbe(device, state.probeApk, options);
  } finally {
    if (cellCtx) installExample(cellCtx, CELLS[cellCtx.cell].apk(cellCtx));
  }
}

async function playOwnership(cellCtx) {
  const probe = await probePlay({}, cellCtx);
  return {
    certified: probe.owned.some((item) => item.product === PRODUCT.certified),
    subscriptions: probe.owned
      .filter((item) => item.type === "subs")
      .map((item) => ({
        product: item.product,
        autoRenewing: item.autoRenewing,
        time: item.time,
      })),
  };
}

async function amazonOwnership() {
  const transactions = await appTester.transactions();
  appTester.close();
  return {
    transactions,
    certified: transactions.some((row) => row.sku === PRODUCT.certified),
    subscriptions: transactions
      .filter(
        (row) => row.type === "SUBSCRIPTION" && !/CANCEL/i.test(row.status),
      )
      .map((row) => ({ product: row.sku, autoRenewing: true })),
  };
}

const ownership = () =>
  store === "amazon" ? amazonOwnership() : playOwnership();

/** Makes Certified purchasable again: Play consumes it through the probe, App Tester deletes this run's rows. */
async function releaseCertified(cellCtx) {
  if (store === "amazon") {
    const rows = (await appTester.transactions()).filter(
      (row) => row.sku === PRODUCT.certified,
    );
    for (const row of rows)
      if (!(await appTester.act(row.receipt, "delete")))
        throw new Error("App Tester did not delete the Certified row");
    appTester.close();
    return `deleted ${rows.length} Certified row(s) in App Tester`;
  }
  const probe = await probePlay({ consume: PRODUCT.certified }, cellCtx);
  if (!["consumed", "not-owned"].includes(probe.consume))
    throw new Error(`could not consume Certified: ${probe.consume}`);
  return `Certified ${probe.consume} through the Play probe`;
}

// ---------- IAPKit verification ----------

// Offsets are byte sizes, as verifyRequestsSince expects.
const logLength = (file) => fs.statSync(file).size;

function debugLinesSince(logFile, offset) {
  return fs
    .readFileSync(logFile)
    .subarray(offset)
    .toString("utf8")
    .split("\n")
    .filter((line) => line.includes('"kind":"verify_request_debug"'))
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

/** Waits for a verify_request of this store whose product matches; passes only on isValid true. */
async function awaitVerification(
  kitLog,
  offset,
  productPattern,
  timeoutMs = 90_000,
) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    await stopIfInterrupted();
    const products = new Map(
      debugLinesSince(kitLog, offset).map((line) => [
        line.corrId,
        line.identifiers?.sku ?? line.identifiers?.expectedProductId,
      ]),
    );
    const lines = verifyRequestsSince(kitLog, offset)
      .filter((line) => line.store === verifyStore)
      .map((line) => ({ ...line, product: products.get(line.corrId) }))
      .filter((line) => !line.product || productPattern.test(line.product));
    const valid = lines.find((line) => line.isValid === true);
    if (valid) return { ok: true, line: valid };
    last = lines.at(-1) ?? last;
    await sleep(3000);
  }
  return { ok: false, line: last };
}

// Google requests log only a token hash, so their product is unknown to the server log.
const evidence = ({ line }) =>
  `corrId ${line.corrId}, store ${line.store}${line.product ? `, product ${line.product}` : ""}, state ${line.state}, isValid ${line.isValid}`;

// ---------- scenarios ----------

/** The flow to run; a canvas example's copy gets this screen's positions, which Maestro cannot take as variables. */
function flowFor({ cell, cellOut }, flow) {
  const source = flowFile(cell, flow);
  const { canvas } = CELLS[cell];
  if (!canvas) return source;
  const points = canvasPoints(canvas, device.displaySize());
  const copy = path.join(cellOut, `${flow}.yaml`);
  fs.writeFileSync(
    copy,
    fs
      .readFileSync(source, "utf8")
      .replace(/\$\{(\w+)\}/g, (_, name) => points[name]),
  );
  return copy;
}

function maestro(cellCtx, flow, env = {}) {
  const args = [
    "--platform",
    "android",
    "--device",
    serial,
    "--no-ansi",
    "--output",
    path.join(cellCtx.cellOut, `maestro-${flow}`),
    "--flatten",
  ];
  args.push(
    "test",
    ...Object.entries(env).flatMap(([key, value]) => ["-e", `${key}=${value}`]),
    flowFor(cellCtx, flow),
  );
  device.wake();
  run("maestro-runner", args, {
    logFile: path.join(cellCtx.cellOut, `maestro-${flow}.log`),
    env: { PATH: maestroPath },
  });
}

/** Buys once; `onBought` runs when the store sold it, before the verification that may still fail. */
async function purchaseOnce(
  cellCtx,
  flow,
  productPattern,
  onBought = () => {},
) {
  ensureReverse();
  const offset = logLength(cellCtx.kitLog);
  maestro(cellCtx, flow);
  const sheet = await completeStorePurchase(device, {
    store,
    stopCheck: stopIfInterrupted,
    log: (step) => say(`${cellCtx.cell} ${flow}:   ${step}`),
  });
  fs.appendFileSync(
    path.join(cellCtx.cellOut, "sheets.jsonl"),
    `${JSON.stringify({ flow, ...sheet })}\n`,
  );
  if (sheet.outcome === "blocked")
    return { result: "BLOCKED", detail: sheet.detail };
  if (sheet.outcome === "not-test")
    return {
      result: "BLOCKED",
      detail: "store sheet did not identify a test purchase; cancelled",
    };
  if (sheet.outcome !== "purchased")
    return {
      result: "FAIL",
      detail: `store sheet: ${sheet.outcome}${sheet.detail ? ` (${sheet.detail})` : ""}`,
    };
  // A prepaid plan ("Your plan will expire on ...") never renews, so there is nothing to cancel.
  if (/plan will expire on|extend your plan/i.test(sheet.text ?? ""))
    cellCtx.prepaid =
      endDate(sheet.text) ?? Date.now() + EXPIRY_WAIT_MS.monthly;
  onBought();
  const verified = await awaitVerification(
    cellCtx.kitLog,
    offset,
    productPattern,
  );
  if (!verified.ok) {
    return {
      result: "FAIL",
      detail: verified.line
        ? `IAPKit answered isValid ${verified.line.isValid} (${evidence(verified)})`
        : "the IAPKit server logged no verify_request for this purchase",
    };
  }
  return { result: "PASS", detail: evidence(verified), line: verified.line };
}

async function waitForExpiry() {
  const remaining = state.expiresAfter - Date.now();
  if (remaining > 0) {
    say(
      `wait ${Math.ceil(remaining / 60_000)} min for the test subscription to expire`,
    );
    while (Date.now() < state.expiresAfter) {
      await stopIfInterrupted();
      await sleep(1000);
    }
  }
  state.expiresAfter = 0;
  if (state.subscription === "prepaid") state.subscription = null;
}

// Play keeps a subscription's purchase time across renewals, so a newer one is this run's.
const renewedBefore = (sub) =>
  state.before.subscriptions.some(
    (old) =>
      old.autoRenewing && old.product === sub.product && old.time === sub.time,
  );

/**
 * The products whose renewal to turn off, never one that renewed before the run.
 * A plan change moves some examples to another product, so Play is asked.
 */
async function renewingProducts(cellCtx) {
  if (state.subscription !== "yearly") return [PRODUCT.monthly];
  const { subscriptions } = await playOwnership(cellCtx);
  return subscriptions
    .filter((sub) => sub.autoRenewing && !renewedBefore(sub))
    .map((sub) => sub.product);
}

/** Turns renewal off; without a cell (reset), the example is neither put back nor checked. */
async function cancelSubscription(cellCtx) {
  let outcome;
  if (store === "amazon") {
    const rows = (await appTester.transactions()).filter(
      (row) =>
        row.type === "SUBSCRIPTION" &&
        !/CANCEL/i.test(row.status) &&
        !state.before.transactions.some((old) => old.receipt === row.receipt),
    );
    for (const row of rows) await appTester.act(row.receipt, "cancel");
    const after = await appTester.transactions();
    appTester.close();
    const still = after.filter(
      (row) =>
        rows.some((cancelled) => cancelled.receipt === row.receipt) &&
        !/CANCEL/i.test(row.status),
    );
    outcome =
      rows.length && !still.length
        ? {
            result: "PASS",
            detail: `App Tester cancelled ${rows.map((row) => `${row.sku} (now ${after.find((entry) => entry.receipt === row.receipt)?.status})`).join(", ")}`,
          }
        : {
            result: "FAIL",
            detail: rows.length
              ? `App Tester still shows ${still.map((row) => `${row.sku} ${row.status}`).join(", ")}`
              : "App Tester lists no active subscription from this run",
          };
  } else {
    const cancel = await cancelPlaySubscriptions(device, {
      appId: APP_ID,
      products: await renewingProducts(cellCtx),
      log: (step) => say(`${cellCtx?.cell ?? "reset"} cancel:   ${step}`),
    });
    fs.appendFileSync(
      path.join(cellCtx?.cellOut ?? out, "sheets.jsonl"),
      `${JSON.stringify({ flow: "cancel-subscription", ...cancel })}\n`,
    );
    if (cancel.outcome === "blocked")
      return { result: "BLOCKED", detail: cancel.detail };
    outcome =
      cancel.outcome === "cancelled"
        ? {
            result: "PASS",
            detail: cancel.steps.join("; "),
            endsAt: cancel.endsAt,
          }
        : {
            result: "FAIL",
            detail: `Play: ${cancel.outcome}; ${cancel.steps.join("; ")}`,
          };
  }
  if (outcome.result === "PASS") {
    // App Tester ends a cancelled subscription at once; Play keeps it until the period ends.
    if (store === "amazon") state.expiresAfter = 0;
    else
      state.expiresAfter = outcome.endsAt
        ? outcome.endsAt + 60_000
        : Date.now() + EXPIRY_WAIT_MS[state.subscription ?? "monthly"];
    delete outcome.endsAt;
    state.subscription = null;
    // The app's own view of it on Play: the example's subscription screen after relaunch
    // (Play reports autoRenewing; Amazon's purchase updates carry no renewal flag the examples show).
    if (
      store === "play" &&
      cellCtx &&
      fs.existsSync(flowFile(cellCtx.cell, "cancel-check"))
    ) {
      try {
        maestro(cellCtx, "cancel-check");
        outcome.detail += "; the example shows auto-renew off";
      } catch (error) {
        return {
          result: "FAIL",
          detail: `${outcome.detail}; but the example does not show it: ${error.message}`,
        };
      }
    }
  }
  return outcome;
}

async function loggedApiCheck() {
  // The flow started a new process, so an earlier run's result cannot match.
  const pid = device.shell(`pidof ${APP_ID}`, { allowFailure: true }).trim();
  if (!pid) return "";
  let log = "";
  for (let attempt = 0; attempt < 30; attempt += 1) {
    log = device.logcat([`--pid=${pid}`, "-s", "godot:I"]);
    if (log.includes("API check:")) break;
    await sleep(2000);
  }
  return log;
}

async function runScenario(cellCtx, scenario) {
  switch (scenario) {
    case "consumable": {
      // Twice: a second purchase of the same product only succeeds if the first was consumed.
      const first = await purchaseOnce(cellCtx, "consumable", /10bulbs/);
      if (first.result !== "PASS") return first;
      const second = await purchaseOnce(cellCtx, "consumable", /10bulbs/);
      if (second.result !== "PASS")
        return {
          ...second,
          detail: `first ${first.detail}; second: ${second.detail}`,
        };
      return {
        result: "PASS",
        detail: `bought twice: ${first.line.corrId}, ${second.line.corrId} (${evidence(second)})`,
      };
    }
    case "non-consumable": {
      // App Tester cannot recreate a deleted row, so one from before the run stays.
      if (store === "amazon" && state.before.certified)
        return {
          result: "SKIP",
          detail:
            "App Tester already held a Certified row before the run; delete it there to test this purchase",
        };
      let note = "";
      if (state.certifiedOwned) {
        note = `${await releaseCertified(cellCtx)}; `;
        state.certifiedOwned = false;
      }
      const outcome = await purchaseOnce(
        cellCtx,
        "non-consumable",
        /certified/,
        () => (state.certifiedOwned = true),
      );
      return { ...outcome, detail: note + outcome.detail };
    }
    case "subscription": {
      if (state.subscription && state.subscription !== "prepaid")
        return {
          result: "SKIP",
          detail: `a ${state.subscription} subscription from this run is still active`,
        };
      await waitForExpiry();
      cellCtx.prepaid = false;
      const outcome = await purchaseOnce(
        cellCtx,
        "subscription",
        /premium/,
        () => {
          state.subscription = cellCtx.prepaid ? "prepaid" : "monthly";
          if (cellCtx.prepaid) state.expiresAfter = cellCtx.prepaid + 30_000;
        },
      );
      if (outcome.result === "PASS" && cellCtx.prepaid) {
        return {
          ...outcome,
          detail: `${outcome.detail}; a prepaid plan (no auto-renew), expires ${new Date(cellCtx.prepaid).toLocaleTimeString()}`,
        };
      }
      return outcome;
    }
    case "upgrade": {
      if (!["prepaid", "monthly"].includes(state.subscription))
        return {
          result: "SKIP",
          detail: "needs the monthly plan from the subscription scenario",
        };
      return purchaseOnce(
        cellCtx,
        "upgrade",
        /premium/,
        () => (state.subscription = "yearly"),
      );
    }
    case "restore": {
      const subscribed =
        state.subscription &&
        (state.subscription !== "prepaid" ||
          Date.now() < state.expiresAfter - 60_000);
      // A plan change may move to the premium_year product, so match either id.
      const expected = [
        state.certifiedOwned && PRODUCT.certified,
        subscribed && `${PRODUCT.monthly}.*`,
      ].filter(Boolean);
      maestro(cellCtx, "restore");
      // A canvas example (Godot) exposes no text to check, so only the restore tap is covered.
      if (!fs.existsSync(flowFile(cellCtx.cell, "restore-check")))
        return {
          result: "PASS",
          detail:
            "restore tapped; the example draws on a canvas, so the restored list was not read",
        };
      for (const product of expected)
        maestro(cellCtx, "restore-check", { PRODUCT: product });
      return {
        result: "PASS",
        detail: expected.length
          ? `restore lists ${expected.join(", ")}`
          : "restore finished (nothing owned to list)",
      };
    }
    case "api-check": {
      const { canvas } = CELLS[cellCtx.cell];
      maestro(cellCtx, "api-check");
      // A canvas example (Godot) logs its result instead of exposing text.
      return judgeApiCheck(
        canvas ? await loggedApiCheck() : allText(await device.nodes()),
        apiCheckCount(cellCtx.cell, "android"),
      );
    }
    case "cancel-subscription": {
      if (state.subscription === "prepaid")
        return {
          result: "SKIP",
          detail:
            "the active plan is prepaid, which has no renewal to turn off (run with upgrade for the auto-renewing yearly plan)",
        };
      if (!state.subscription)
        return {
          result: "SKIP",
          detail: "needs an active subscription from the subscription scenario",
        };
      return cancelSubscription(cellCtx);
    }
    default:
      throw new Error(`unhandled scenario ${scenario}`);
  }
}

async function runCell(cell, ctx) {
  const cellOut = path.join(out, cell);
  fs.mkdirSync(cellOut, { recursive: true });
  const buildLog = path.join(cellOut, "build.log");
  // With a reused --out, an earlier build's store line must not count for this one.
  fs.rmSync(buildLog, { force: true });
  const cellCtx = {
    ...ctx,
    cell,
    cellOut,
    buildLog,
    run: (command, args, options = {}) =>
      run(command, args, { logFile: buildLog, ...options }),
  };
  const rows = [];
  const row = (scenario, outcome) => {
    const { line, ...rest } = outcome;
    rows.push({ store, cell, scenario, ...rest });
    say(
      `${cell} ${scenario}: ${outcome.result}${outcome.result === "PASS" ? "" : ` (${outcome.detail})`}`,
    );
  };

  let apk;
  try {
    CELLS[cell].preflight(cellCtx);
    apk = CELLS[cell].apk(cellCtx);
    if (values["skip-build"]) {
      if (!fs.existsSync(apk))
        throw new Error(`--skip-build needs an earlier build at ${apk}`);
    } else {
      say(`${cell}: build for ${store}`);
      const before = gitStatus();
      const storeLine = await CELLS[cell].build(cellCtx);
      const after = gitStatus();
      if (after !== before)
        say(`${cell}: WARNING git status changed during the build:\n${after}`);
      row("build", { result: "PASS", detail: storeLine });
      if (!fs.existsSync(apk))
        throw new Error(`build finished but ${apk} is missing`);
    }
  } catch (error) {
    row("build", {
      result: error.message.startsWith("preflight:") ? "BLOCKED" : "FAIL",
      detail: error.message,
    });
    return rows;
  }
  if (buildOnly) return rows;

  try {
    installExample(cellCtx, apk);
  } catch (error) {
    row("install", { result: "FAIL", detail: error.message });
    return rows;
  }

  for (const scenario of scenarios) {
    if (await wasInterrupted()) break;
    const unavailable = CELLS[cell].unavailable?.[store]?.[scenario];
    if (unavailable) {
      row(scenario, { result: "N/A", detail: unavailable });
      continue;
    }
    // Cancelling happens in the store's own UI, so it needs no example flow.
    if (
      scenario !== "cancel-subscription" &&
      !fs.existsSync(flowFile(cell, scenario))
    ) {
      row(scenario, {
        result: "N/A",
        detail: "the example has no UI for this on Android",
      });
      continue;
    }
    say(`${cell} ${scenario}`);
    try {
      row(scenario, await runScenario(cellCtx, scenario));
    } catch (error) {
      row(scenario, {
        result: error.message.startsWith("BLOCKED") ? "BLOCKED" : "FAIL",
        detail: error.message,
      });
    }
  }
  return rows;
}

// ---------- reset ----------

/** Cancels what this run bought and puts the test account back; reports what it could not. */
async function resetAccount(note, fail) {
  if (state.subscription && state.subscription !== "prepaid") {
    const { subscription } = state;
    // Whether anything still renews is decided below, from what the store lists.
    const outcome = await cancelSubscription().catch((error) => ({
      result: "FAIL",
      detail: error.message,
    }));
    note(
      `cancel the ${subscription} subscription this run bought: ${outcome.result} (${outcome.detail})`,
    );
  }
  const maxWait = Number(values["max-expiry-wait"]) * 60_000;
  // An interrupt ends this wait, not the reset.
  if (state.expiresAfter - Date.now() <= maxWait)
    await waitForExpiry().catch(() => {});
  const remaining = state.expiresAfter - Date.now();
  if (remaining > 0)
    note(
      `a cancelled test subscription stays active for up to ${Math.ceil(remaining / 60_000)} more min (renewal off; it expires by itself)`,
    );

  if (store === "amazon") {
    // Delete what this run added so App Tester holds exactly the rows it held before.
    const added = (await appTester.transactions()).filter(
      (row) =>
        !state.before.transactions.some((old) => old.receipt === row.receipt),
    );
    for (const row of added.filter(
      (entry) => entry.type === "SUBSCRIPTION" && !/CANCEL/i.test(entry.status),
    ))
      await appTester.act(row.receipt, "cancel");
    // A cancelled subscription row has no Delete button (only "Delete All", which would also wipe older rows).
    let deleted = 0;
    for (const row of (await appTester.transactions()).filter(
      (entry) =>
        added.some((add) => add.receipt === entry.receipt) &&
        !/CANCEL/i.test(entry.status),
    )) {
      if (await appTester.act(row.receipt, "delete")) deleted += 1;
    }
    const after = await appTester.transactions();
    appTester.close();
    const extra = after.filter(
      (row) =>
        !state.before.transactions.some((old) => old.receipt === row.receipt),
    );
    const missing = state.before.transactions.filter(
      (old) => !after.some((row) => row.receipt === old.receipt),
    );
    note(`App Tester: deleted ${deleted} transaction(s) this run created`);
    const uncancelled = extra.filter((row) => !/CANCEL/i.test(row.status));
    if (uncancelled.length)
      fail(
        `App Tester STILL HOLDS ${uncancelled.length} row(s) from this run (${uncancelled.map((row) => `${row.sku} ${row.status}`).join(", ")}); delete them there`,
      );
    const cancelled = extra.filter((row) => /CANCEL/i.test(row.status));
    if (cancelled.length)
      note(
        `App Tester keeps ${cancelled.length} cancelled subscription row(s) from this run (${cancelled.map((row) => `${row.sku} ${row.status}`).join(", ")}): it offers no per-row Delete for them; nothing renews`,
      );
    if (missing.length)
      fail(
        `App Tester LOST ${missing.length} row(s) that existed before the run`,
      );
    if (!extra.length && !missing.length)
      note("App Tester rows match the start of the run");
  } else {
    let now = await playOwnership();
    if (!state.before.certified && now.certified) {
      const { consume } = await probePlay({ consume: PRODUCT.certified });
      if (consume === "consumed")
        note("consumed Certified, which was not owned before the run");
      else fail(`could not consume Certified again: ${consume}`);
    } else if (state.before.certified && !now.certified) {
      // The run consumed it for a purchase that did not complete; buy it back with a test purchase.
      const probe = await probePlay({
        buy: PRODUCT.certified,
        log: (step) => say(`reset:   ${step}`),
      });
      // Play refunds a purchase that was not acknowledged.
      if (probe.buy === "acknowledged")
        note("bought back Certified, which the run had consumed");
      else
        fail(
          `could not buy Certified back: ${probe.buy ?? probe.sheet.outcome}`,
        );
    } else {
      note(
        `Certified ownership unchanged (${now.certified ? "owned" : "not owned"})`,
      );
    }
    if (now.certified !== state.before.certified) {
      now = await playOwnership();
      if (now.certified !== state.before.certified)
        fail(
          `Certified is ${now.certified ? "still owned" : "no longer owned"}, unlike before the run`,
        );
    }
    const active = now.subscriptions.filter(
      (sub) => sub.autoRenewing && !renewedBefore(sub),
    );
    const lapsing = now.subscriptions.filter((sub) => !sub.autoRenewing);
    if (active.length)
      fail(
        `STILL AUTO-RENEWING: ${active.map((sub) => sub.product).join(", ")}; cancel it in Play Store > Payments & subscriptions`,
      );
    if (lapsing.length)
      note(
        `cancelled, not yet expired: ${lapsing.map((sub) => sub.product).join(", ")}`,
      );
    if (!now.subscriptions.length) note("no test subscription is active");
  }
}

/** Puts the device back: the example found on it, the UIAutomator2 driver, and the reverse rule. */
async function resetDevice(note, attempt) {
  if (state.exampleReplaced)
    await attempt("reinstall the example", () => {
      device.uninstall(APP_ID);
      if (!state.preexistingApks.length)
        return note(
          "no example was installed before the run; left none installed",
        );
      device.install(state.preexistingApks);
      device.shell(
        `monkey -p ${APP_ID} -c android.intent.category.LAUNCHER 1`,
        { allowFailure: true },
      );
      note(
        `reinstalled and launched the example that was on the device before the run (${state.preexistingApks.map((file) => path.basename(file)).join(", ")})`,
      );
    });
  if (!state.uiautomatorPreinstalled)
    await attempt("remove the UIAutomator2 driver", () => {
      for (const pkg of UIAUTOMATOR_PACKAGES) device.uninstall(pkg);
      note("uninstalled the UIAutomator2 driver maestro-runner installed");
    });
  await attempt("remove the reverse rule", () => note(removeReverse()));
}

/** Undoes the run; a step that fails is a FAIL row and does not stop the others. */
async function reset() {
  const notes = [];
  const note = (line) => {
    notes.push(line);
    say(`reset: ${line}`);
  };
  const fail = (detail) => failed("reset", detail);
  const attempt = async (what, step) => {
    try {
      await step();
    } catch (error) {
      fail(`${what}: ${error.message}`);
    }
  };
  if (state.before)
    await attempt("test account", () => resetAccount(note, fail));
  await resetDevice(note, attempt);
  return notes;
}

// ---------- main ----------

const statusBefore = gitStatus();
const ctx = { repoRoot, store, serial, kitLog: null };
const results = [];
let resetNotes = [];
let kit = null;
function failed(scenario, detail) {
  results.push({ store, cell: "-", scenario, result: "FAIL", detail });
  say(`${scenario}: FAIL (${detail})`);
}
finishOnInterrupt(() =>
  say(
    "interrupted: resetting after this step (interrupt again to stop at once)",
  ),
);
try {
  if (device) {
    say(
      `device ${serial} (${device.prop("ro.product.model")}, Android ${device.prop("ro.build.version.release")}), store ${store}`,
    );
    device.wake();
    const installed = device.packages();
    state.uiautomatorPreinstalled = UIAUTOMATOR_PACKAGES.every((pkg) =>
      installed.includes(pkg),
    );
    const keep = path.join(out, "preexisting-example");
    fs.mkdirSync(keep, { recursive: true });
    for (const remote of device.apkPaths(APP_ID)) {
      device.adb(["pull", remote, keep]);
      state.preexistingApks.push(path.join(keep, path.basename(remote)));
    }
    say(
      `saved the installed example (${state.preexistingApks.length} apk) to restore at the end`,
    );
    if (
      (await health(`http://127.0.0.1:${HOST_PORT}`))?.verificationSourceReady
    ) {
      throw new Error(
        `Port ${HOST_PORT} already serves an IAPKit server this run did not start, so its log cannot be checked; stop it first`,
      );
    }
    say(`start the local IAPKit server on port ${HOST_PORT} (dev deployment)`);
    kit = await startKitServer({
      repoRoot,
      port: HOST_PORT,
      logFile: path.join(out, "kit-server.log"),
    });
    ctx.kitLog = kit.logFile;
    ensureReverse();
    say("read what the test account owns before the run");
    state.before = await ownership();
    state.certifiedOwned = state.before.certified;
    fs.writeFileSync(
      path.join(out, "before.json"),
      `${JSON.stringify(state.before, null, 2)}\n`,
    );
    if (state.before.subscriptions.some((sub) => sub.autoRenewing)) {
      say(
        `WARNING: an auto-renewing subscription exists before the run (${state.before.subscriptions.map((sub) => sub.product).join(", ")}); subscription scenarios will meet it`,
      );
    }
  }
  for (const cell of cells) {
    if (await wasInterrupted()) break;
    const rows = await runCell(cell, ctx);
    results.push(...rows);
  }
  if (await wasInterrupted()) failed("run", "interrupted");
} catch (error) {
  failed("run", error.message);
}
try {
  if (device) resetNotes = await reset();
} finally {
  kit?.stop();
}
resetNotes.push(
  kit
    ? `stopped the IAPKit server on port ${HOST_PORT}`
    : "no IAPKit server was started",
);
const statusAfter = gitStatus();
resetNotes.push(
  statusAfter === statusBefore
    ? "git status --short is identical to the start of the run"
    : `git status --short CHANGED:\n${statusAfter}`,
);

const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
  cwd: repoRoot,
  encoding: "utf8",
}).trim();
const summary = [
  "# Android purchase e2e",
  "",
  `Commit ${commit}, store ${store}, device ${serial ?? "none (build only)"}, IAPKit http://127.0.0.1:${HOST_PORT} (device tcp:${DEVICE_PORT})`,
  "",
  "| Store | Cell | Scenario | Result | Detail |",
  "| --- | --- | --- | --- | --- |",
  ...results.map(
    ({ cell, scenario, result, detail }) =>
      `| ${store} | ${cell} | ${scenario} | ${result} | ${tableCell(detail)} |`,
  ),
  "",
  "Reset:",
  ...resetNotes.map((line) => `- ${line}`),
  "",
].join("\n");
fs.writeFileSync(path.join(out, "summary.md"), summary);
fs.writeFileSync(
  path.join(out, "summary.json"),
  `${JSON.stringify({ commit, store, serial, results, reset: resetNotes }, null, 2)}\n`,
);
console.log(`\n${summary}\nLogs: ${out}`);
process.exitCode = results.every(({ result }) =>
  /^(PASS|N\/A|SKIP)/.test(result),
)
  ? 0
  : 1;
