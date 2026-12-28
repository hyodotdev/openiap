// Drives Apple's StoreKit purchase sheet on a physical iPhone: confirm, the
// Sandbox Apple Account password prompt, and the result alert. It refuses to
// confirm a sheet that does not say it is a sandbox purchase.

import { flatten } from "./wda.mjs";
import {
  holdsSandboxPassword,
  submitSandboxPassword,
  typeSandboxPassword,
} from "./sandbox-password.mjs";

const CONFIRM_LABELS = [
  "Purchase",
  "Subscribe",
  "Buy",
  "Confirm",
  "Try It Free",
  "Redeem",
];
const DONE_LABELS = ["OK", "Done"];
const SANDBOX_MARKERS = ["[Environment: Sandbox]", "For testing purposes only"];
// StoreKit's "You're all set" alert follows the sheet by a few seconds, and some
// apps see the purchase only once it is dismissed.
const RESULT_ALERT_WAIT_MS = 8000;
// StoreKit closes a submitted prompt within seconds; one still up missed the tap.
const RESUBMIT_AFTER_MS = 15_000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const button = (nodes, labels) =>
  nodes.find(
    (node) =>
      node.type === "Button" && node.enabled && labels.includes(node.label),
  );

/**
 * What the frontmost StoreKit UI is asking for. `sandboxAccount` is an account
 * already seen on a Sandbox-marked sheet: StoreKit's restore sign-in alert
 * names the account but carries no Sandbox marker.
 */
export function classifySheet(nodes, { sandboxAccount } = {}) {
  const text = nodes.map((node) => node.label).join("\n");
  // SpringBoard asks once per install, the first time the app touches the LAN.
  if (/find devices on local networks/i.test(text))
    return { state: "local-network", allow: button(nodes, ["Allow"]) };
  const sandbox = SANDBOX_MARKERS.some((marker) => text.includes(marker));
  const account = text.match(/Account: (\S+@\S+)/)?.[1];
  const password = nodes.find((node) => node.type === "SecureTextField");
  if (password) {
    const named = text.match(
      /password for[^@]*?([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/,
    )?.[1];
    const known = Boolean(
      sandboxAccount &&
      named &&
      named.toLowerCase() === sandboxAccount.toLowerCase(),
    );
    return {
      state: "password",
      sandbox: sandbox || known,
      field: password,
      confirm: button(nodes, ["Confirm", "Sign In", "OK"]),
    };
  }
  if (text.includes("PaymentSheetView") || text.includes("payment-sheet")) {
    return {
      state: "payment",
      sandbox,
      account,
      confirm: button(nodes, CONFIRM_LABELS),
      close: button(nodes, ["close", "Close", "Cancel"]),
    };
  }
  const done = button(nodes, DONE_LABELS);
  // "Already purchased" is StoreKit re-delivering a non-consumable the tester owns.
  if (done && /all set|successful|already (purchased|bought)/i.test(text))
    return { state: "done", sandbox, done };
  // Any other alert is the app's own (e.g. a launch-time "Verification Failed") covering the screen.
  if (done && nodes.some((node) => node.type === "Alert"))
    return { state: "app-alert", sandbox, done };
  return { state: "none", sandbox };
}

async function snapshot(wda, sandboxAccount) {
  return classifySheet(flatten(await wda.tree()), { sandboxAccount });
}

/** Closes whatever StoreKit left open. */
export async function closeEverything(wda) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const nodes = flatten(await wda.tree());
    const close = button(nodes, ["close", "Close", "Cancel"]);
    if (!close) return;
    await wda.tapNode(close);
    await sleep(1500);
  }
}

/**
 * Completes one sandbox purchase sheet.
 * mode "purchase": confirm, type the keychain password if asked, accept the result.
 * mode "stop-at-password": confirm, then close the sheet when the password prompt
 * appears (verifies every step except the password itself).
 * mode "reject": close any sheet unconfirmed, for a flow that must not open one.
 * Returns { outcome: "purchased" | "stopped-at-password" | "no-sheet" | "not-sandbox" | "rejected" |
 * "password-not-entered" | "password-rejected" | "alert-dismissed", steps }.
 * "alert-dismissed" means an alert (Local Network, or the app's own) covered the
 * app before any sheet, so the tap that should have opened it was lost; the
 * caller repeats its flow. `onPurchase` runs once the store sold the product, or may
 * have when a later step throws. `stopCheck` may throw to end the drive until the
 * sheet is confirmed or a password sent; from then on the outcome is awaited.
 */
export async function completeSandboxSheet(
  wda,
  { onPurchase = () => {}, ...options },
) {
  let confirmed = false;
  try {
    return await driveSheet(wda, {
      ...options,
      onConfirm: () => (confirmed = true),
      onPurchase,
    });
  } catch (error) {
    // The store may have completed a confirmed purchase before this failed.
    if (confirmed) onPurchase();
    throw error;
  }
}

async function driveSheet(
  wda,
  {
    mode,
    timeoutMs = 120_000,
    appearWithinMs = timeoutMs,
    resubmitAfterMs = RESUBMIT_AFTER_MS,
    sandboxAccount,
    onAccount = () => {},
    stopCheck = () => {},
    onConfirm,
    onPurchase,
    log = () => {},
  },
) {
  const steps = [];
  const note = (step) => {
    steps.push(step);
    log(step);
  };
  const deadline = Date.now() + timeoutMs;
  const appearBy = Date.now() + appearWithinMs;
  let sawSheet = false;
  let account = sandboxAccount;
  let confirmed = false;
  let submits = 0;
  let submittedAt = 0;
  let resubmits = 0;
  let closedAt = 0;
  while (Date.now() < deadline) {
    const sheet = await snapshot(wda, account);
    if (!confirmed && !submits) await stopCheck();
    if (sheet.state === "payment" || sheet.state === "password") closedAt = 0;
    if (mode === "reject" && /^(payment|password)$/.test(sheet.state)) {
      note(`unexpected ${sheet.state} sheet; closing`);
      await closeEverything(wda);
      return { outcome: "rejected", steps };
    }
    if (sheet.state === "local-network" && sheet.allow) {
      note("Local Network alert: tap Allow");
      await wda.tapNode(sheet.allow);
      if (!sawSheet) return { outcome: "alert-dismissed", steps };
    } else if (sheet.state === "app-alert" && !sawSheet) {
      note(`app alert: tap ${sheet.done.label}`);
      await wda.tapNode(sheet.done);
      return { outcome: "alert-dismissed", steps };
    } else if (sheet.state === "payment") {
      sawSheet = true;
      account = sheet.account ?? account;
      // Reported now, so a later step that throws does not lose it.
      if (sheet.sandbox && sheet.account) onAccount(sheet.account);
      if (!sheet.sandbox) {
        note("payment sheet is not marked Sandbox; closing");
        await closeEverything(wda);
        return { outcome: "not-sandbox", steps };
      }
      // Tap once; the sheet stays up while StoreKit processes the purchase.
      if (sheet.confirm && !confirmed) {
        note(`payment sheet: tap ${sheet.confirm.label}`);
        onConfirm();
        await wda.tapNode(sheet.confirm);
        confirmed = true;
      }
    } else if (sheet.state === "password") {
      sawSheet = true;
      if (!sheet.sandbox) {
        note("password prompt is not marked Sandbox; closing");
        await closeEverything(wda);
        return { outcome: "not-sandbox", steps };
      }
      if (mode !== "purchase") {
        note("password prompt reached; closing without typing");
        await closeEverything(wda);
        return { outcome: "stopped-at-password", account, steps };
      }
      // The submitted prompt stays up while StoreKit checks it; a new, empty one is a second ask.
      if (submits && holdsSandboxPassword(sheet.field)) {
        if (Date.now() - submittedAt > resubmitAfterMs) {
          if (resubmits === 2)
            throw new Error(
              "password prompt still up after submitting it three times",
            );
          resubmits += 1;
          submittedAt = Date.now();
          // Tap once more, then try the keyboard.
          const button = resubmits === 1 ? sheet.confirm : undefined;
          note(
            `password prompt still up: ${await submitSandboxPassword(wda, button)}`,
          );
        }
        await sleep(1500);
        continue;
      }
      // AppStore.sync can ask twice; a third ask means the password is wrong.
      if (submits === 2) {
        note("password prompt came back after confirming twice; closing");
        await closeEverything(wda);
        return { outcome: "password-rejected", steps };
      }
      // A restore alert's OK is enabled even while empty, so the bullets prove the text landed.
      let held;
      let gone = false;
      for (let attempt = 1; attempt <= 2 && !held; attempt += 1) {
        // The screen may have changed since it was classified; type only into a prompt that still qualifies.
        const now = await snapshot(wda, account);
        gone = now.state !== "password" || !now.sandbox;
        if (gone) break;
        note(`password prompt: typing from keychain (attempt ${attempt})`);
        await typeSandboxPassword(wda, now.field);
        await sleep(1000);
        const after = await snapshot(wda, account);
        if (holdsSandboxPassword(after.field)) held = after;
      }
      if (gone) continue;
      if (!held) {
        note("password field did not take the text; closing");
        await closeEverything(wda);
        return { outcome: "password-not-entered", steps };
      }
      submits += 1;
      submittedAt = Date.now();
      note(
        `password prompt: ${await submitSandboxPassword(wda, held.confirm)}`,
      );
    } else if (sheet.state === "done") {
      onPurchase();
      note(`result: tap ${sheet.done.label}`);
      await wda.tapNode(sheet.done);
      return { outcome: "purchased", account, steps };
    } else if (sawSheet) {
      closedAt ||= Date.now();
      // No result alert came, which StoreKit does for some flows.
      if (Date.now() - closedAt > RESULT_ALERT_WAIT_MS) {
        onPurchase();
        note("sheet closed");
        return { outcome: "purchased", account, steps };
      }
    }
    if (!sawSheet && Date.now() > appearBy)
      return { outcome: "no-sheet", steps };
    await sleep(1500);
  }
  if (!sawSheet) return { outcome: "no-sheet", steps };
  throw new Error(
    `purchase sheet still open after ${timeoutMs / 1000}s: ${steps.at(-1) ?? "no step"}`,
  );
}
