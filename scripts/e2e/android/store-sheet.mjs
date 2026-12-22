// Completes the store's own purchase UI from a `uiautomator dump`: the Google
// Play billing sheet and the Amazon App Tester dialog. It taps buy only when
// the UI identifies a test purchase, never types anything, and backs out of
// any password, PIN or verification prompt (reported as BLOCKED).

import { allText } from "./adb.mjs";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const PLAY = "com.android.vending";
const APP_TESTER = "com.amazon.sdktestclient";
const APP = "dev.hyo.martie";
// Credential prompts in words come from Play, Google Play services, or Amazon;
// a password field anywhere outside the app counts too (system lock, biometrics).
const CREDENTIAL_PACKAGES = new Set([
  PLAY,
  "com.google.android.gms",
  APP_TESTER,
  "com.amazon.venezia",
]);

const PLAY_TEST_MARKERS = [
  /This is a test order/i,
  /This is a test plan/i,
  /Test card, always approves/i,
  /\btest card\b/i,
];
const PLAY_BUY =
  /^(1-tap buy|buy|subscribe|confirm|continue|update|change|switch|upgrade|downgrade|buy now|subscribe now|start subscription|(buy|subscribe|pay) .+)$/i;
const CREDENTIAL =
  /verify it'?s you|enter (your )?password|confirm (your )?password|re-?enter (your )?password|\bpassword\b|\bPIN\b|passcode|verification code|enter (the )?code|use (your )?(fingerprint|face|screen lock)|biometric|confirm it'?s you/i;
// Asked once after a purchase; answering would change an account setting.
const AUTH_PREFERENCE = /require authentication for purchases/i;
const PLAY_DONE =
  /payment successful|purchase successful|you'?re (all set|subscribed)|subscription (started|updated|changed)|thank you/i;
const PLAY_ERROR =
  /already own|something went wrong|try again|isn'?t available|not available|can'?t (be )?(complete|process)|couldn'?t|error/i;
const APP_TESTER_ERROR =
  /not been fulfilled|unfulfilled|already (own|purchased|subscribed)|failed|error/i;

const isButton = (node) =>
  (node.clickable || node.cls === "Button") && node.enabled;
const label = (node) => (node.text || node.desc).trim();

/**
 * What the store UI in a dump is showing, for `store` "play" or "amazon".
 * Returns { state, test?, buy?, cancel?, prompt?, message?, product? } where state is
 * "credential" | "auth-preference" | "sheet" | "done" | "error" | "none".
 */
export function classifyStoreUi(nodes, store) {
  const storePackage = store === "amazon" ? APP_TESTER : PLAY;
  const storeNodes = nodes.filter((node) => node.pkg === storePackage);
  const credentialNodes = nodes.filter((node) =>
    CREDENTIAL_PACKAGES.has(node.pkg),
  );
  const masked = nodes.find((node) => node.password && node.pkg !== APP);
  if (masked || CREDENTIAL.test(allText(credentialNodes))) {
    // The prompt is logged, so it never comes from the masked field itself.
    const prompt =
      credentialNodes
        .filter((node) => !node.password)
        .map(label)
        .find((text) => CREDENTIAL.test(text)) ??
      (masked && `password field in ${masked.pkg}`);
    return { state: "credential", prompt };
  }
  if (!storeNodes.length) return { state: "none" };
  const text = allText(storeNodes);
  if (AUTH_PREFERENCE.test(text))
    return { state: "auth-preference", prompt: text.split("\n")[0] };

  if (store === "amazon") {
    // One-time products show buy_button; subscriptions show subscribe_button.
    const buy = storeNodes.find(
      (node) =>
        ["buy_button", "subscribe_button"].includes(node.id) && isButton(node),
    );
    const cancel = storeNodes.find(
      (node) =>
        ["cancel_button", "cancel_sub_button"].includes(node.id) &&
        isButton(node),
    );
    const product = storeNodes.find((node) =>
      ["purchase_name", "subscribe_name"].includes(node.id),
    )?.text;
    // App Tester only ever simulates purchases, so its own dialog is the test marker.
    if (buy) return { state: "sheet", test: true, buy, cancel, product };
    // The purchase reaches the app only after this confirmation is closed.
    const close = storeNodes.find(
      (node) => node.id === "thankyou_close_button" && isButton(node),
    );
    if (close) return { state: "done", dismiss: close };
    if (APP_TESTER_ERROR.test(text)) {
      const ok = storeNodes.find(
        (node) =>
          isButton(node) && /^(ok|close|dismiss|cancel)$/i.test(label(node)),
      );
      return {
        state: "error",
        message: text.replace(/\s+/g, " ").slice(0, 200),
        dismiss: ok,
      };
    }
    return { state: "none" };
  }

  const done = PLAY_DONE.test(text);
  // A success screen can close with Continue, which is a buy button elsewhere.
  const buy = storeNodes.find(
    (node) =>
      isButton(node) &&
      PLAY_BUY.test(label(node)) &&
      !(done && /^continue$/i.test(label(node))),
  );
  const test = PLAY_TEST_MARKERS.some((marker) => marker.test(text));
  if (buy) {
    const product = storeNodes.find(
      (node) =>
        node.cls === "TextView" && node.text && node.bounds.y1 < buy.bounds.y1,
    )?.text;
    return { state: "sheet", test, buy, product, text };
  }
  if (done) {
    const ok = storeNodes.find(
      (node) =>
        isButton(node) &&
        /^(ok|done|got it|continue|close)$/i.test(label(node)),
    );
    return { state: "done", dismiss: ok };
  }
  if (PLAY_ERROR.test(text)) {
    const ok = storeNodes.find(
      (node) =>
        isButton(node) && /^(ok|got it|close|dismiss)$/i.test(label(node)),
    );
    return {
      state: "error",
      message: text.replace(/\s+/g, " ").slice(0, 200),
      dismiss: ok,
    };
  }
  // The sheet is up but still loading, or shows a processing spinner.
  return { state: "loading" };
}

async function backOut(device, store, steps) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const ui = classifyStoreUi(await device.nodes(), store);
    if (ui.state === "none") return;
    if (ui.cancel) device.tap(ui.cancel);
    else device.key("KEYCODE_BACK");
    steps.push(`back out of ${ui.state}`);
    await sleep(1500);
  }
}

/**
 * Completes one purchase UI. Returns { outcome, steps, detail? } where outcome is
 * "purchased" | "no-sheet" | "not-test" | "blocked" | "store-error" | "timeout".
 * `stopCheck` may throw to end the drive until the buy button is tapped.
 */
export async function completeStorePurchase(
  device,
  { store, timeoutMs = 90_000, stopCheck = () => {}, log = () => {} },
) {
  const steps = [];
  const note = (step) => {
    steps.push(step);
    log(step);
  };
  const deadline = Date.now() + timeoutMs;
  let sawSheet = false;
  let tapped = false;
  let text = "";
  while (Date.now() < deadline) {
    const ui = classifyStoreUi(await device.nodes(), store);
    if (!tapped) {
      try {
        await stopCheck();
      } catch (error) {
        await backOut(device, store, steps);
        throw error;
      }
    }
    if (ui.state === "credential") {
      note(`credential prompt "${ui.prompt}"; backing out without typing`);
      await backOut(device, store, steps);
      return { outcome: "blocked", steps, detail: `needs ${ui.prompt}` };
    }
    if (ui.state === "auth-preference") {
      note(`"${ui.prompt}"; leaving the setting unchanged (Back)`);
      device.key("KEYCODE_BACK");
    } else if (ui.state === "sheet") {
      sawSheet = true;
      text = ui.text ?? text;
      if (!ui.test) {
        note(
          `sheet for ${ui.product ?? "?"} does not identify a test purchase; cancelling`,
        );
        await backOut(device, store, steps);
        return { outcome: "not-test", steps };
      }
      if (!tapped) {
        note(
          `${store === "amazon" ? "App Tester" : "Play test"} sheet for ${ui.product ?? "?"}: tap ${label(ui.buy)}`,
        );
        device.tap(ui.buy);
        tapped = true;
      }
    } else if (ui.state === "done") {
      note("store reports success");
      if (ui.dismiss) device.tap(ui.dismiss);
      return { outcome: "purchased", steps, text };
    } else if (ui.state === "error") {
      note(`store error: ${ui.message}`);
      if (ui.dismiss) device.tap(ui.dismiss);
      else await backOut(device, store, steps);
      return { outcome: "store-error", steps, detail: ui.message };
    } else if (ui.state === "loading") {
      sawSheet = true;
    } else if (sawSheet && tapped) {
      note("sheet closed");
      return { outcome: "purchased", steps, text };
    } else if (sawSheet && !tapped) {
      note("sheet closed before buy");
      return {
        outcome: "store-error",
        steps,
        detail: "sheet closed before buy",
      };
    }
    await sleep(1200);
  }
  if (!sawSheet) return { outcome: "no-sheet", steps };
  await backOut(device, store, steps);
  return { outcome: "timeout", steps, detail: steps.at(-1) };
}

/** "... end on Dec 20, 2026, 8:00 PM GMT+9" / "Expires on ..." as epoch ms, or null. */
export function endDate(text) {
  const match = (text ?? "")
    .replace(/\u202f/g, " ")
    .match(
      /(?:end|expire)s? on (\w{3} \d{1,2}, \d{4}), (\d{1,2}:\d{2}(?::\d{2})? [AP]M) GMT([+-]\d{1,2})(?::?(\d{2}))?/i,
    );
  if (!match) return null;
  const [, day, time, hours, minutes = "00"] = match;
  const offset = `${hours.startsWith("-") ? "-" : "+"}${hours.replace(/[+-]/, "").padStart(2, "0")}${minutes}`;
  const parsed = Date.parse(`${day} ${time} GMT${offset}`);
  return Number.isNaN(parsed) ? null : parsed;
}
