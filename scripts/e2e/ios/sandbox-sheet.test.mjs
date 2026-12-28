import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { classifySheet, completeSandboxSheet } from "./sandbox-sheet.mjs";
import { flatten, scrollAndTap } from "./wda.mjs";

const rect = { x: 10, y: 10, width: 100, height: 40 };
const node = (type, label, extra = {}) => ({
  type: `XCUIElementType${type}`,
  label,
  rect,
  isVisible: true,
  ...extra,
});

// Trees as WDA returns them on iOS 27.3 (labels from a recorded sandbox run).
const paymentSheet = (
  marker = "For testing purposes only. You will not be charged for confirming this purchase.",
) => ({
  type: "XCUIElementTypeApplication",
  rect,
  children: [
    node("NavigationBar", "ServicesPaymentUI.PaymentSheetView"),
    node("Button", "close"),
    node("StaticText", "30 Bulbs"),
    node("StaticText", marker),
    node("Button", "Purchase"),
  ],
});
const passwordPrompt = (value = "") => ({
  type: "XCUIElementTypeApplication",
  rect,
  children: [
    node(
      "StaticText",
      "Enter the password for tester@example.com to authorise this transaction.\n\n[Environment: Sandbox]",
    ),
    node("SecureTextField", "Password", { value }),
    node("Button", "Confirm"),
    node("Button", "close"),
  ],
});

test("recognises a sandbox payment sheet and its confirm button", () => {
  const sheet = classifySheet(flatten(paymentSheet()));
  assert.equal(sheet.state, "payment");
  assert.equal(sheet.sandbox, true);
  assert.equal(sheet.confirm.label, "Purchase");
  assert.equal(sheet.close.label, "close");
});

test("a payment sheet without a sandbox marker is not sandbox", () => {
  const sheet = classifySheet(
    flatten(paymentSheet("Account: someone@example.com")),
  );
  assert.equal(sheet.state, "payment");
  assert.equal(sheet.sandbox, false);
});

test("recognises the sandbox password prompt and reads the field's bullets as value", () => {
  const sheet = classifySheet(flatten(passwordPrompt("••••")));
  assert.equal(sheet.state, "password");
  assert.equal(sheet.sandbox, true);
  assert.equal(sheet.field.value, "••••");
  assert.equal(sheet.confirm.label, "Confirm");
});

test("restore's sign-in alert counts as sandbox only for the account a Sandbox sheet showed", () => {
  const alert = {
    type: "XCUIElementTypeAlert",
    rect,
    children: [
      node("StaticText", "Sign in to Apple Account"),
      node(
        "StaticText",
        "Enter the password for your Apple Account “tester@example.com”.",
      ),
      node("SecureTextField", "", { value: "Password" }),
      node("Button", "Cancel"),
      node("Button", "OK"),
    ],
  };
  assert.equal(classifySheet(flatten(alert)).sandbox, false);
  assert.equal(
    classifySheet(flatten(alert), { sandboxAccount: "someone@example.com" })
      .sandbox,
    false,
  );
  const known = classifySheet(flatten(alert), {
    sandboxAccount: "tester@example.com",
  });
  assert.equal(known.state, "password");
  assert.equal(known.sandbox, true);
  assert.equal(known.confirm.label, "OK");
});

test("the Local Network alert is its own state", () => {
  const alert = {
    type: "XCUIElementTypeAlert",
    rect,
    children: [
      node("StaticText", "Allow “Example” to find devices on local networks?"),
      node("Button", "Don’t Allow"),
      node("Button", "Allow"),
    ],
  };
  const sheet = classifySheet(flatten(alert));
  assert.equal(sheet.state, "local-network");
  assert.equal(sheet.allow.label, "Allow");
});

test("the app's own alert is dismissed, not mistaken for a result", () => {
  const alert = {
    type: "XCUIElementTypeAlert",
    rect,
    children: [
      node("StaticText", "Verification Failed"),
      node(
        "StaticText",
        "Purchase verification failed: Network connection error.",
      ),
      node("Button", "OK"),
    ],
  };
  const sheet = classifySheet(flatten(alert));
  assert.equal(sheet.state, "app-alert");
  assert.equal(sheet.done.label, "OK");
});

test("an app screen is neither a sheet nor a result", () => {
  const app = {
    type: "XCUIElementTypeApplication",
    rect,
    children: [node("Button", "OK"), node("StaticText", "Purchase Flow")],
  };
  assert.equal(classifySheet(flatten(app)).state, "none");
});

test("recognises the purchase result alert", () => {
  const alert = {
    type: "XCUIElementTypeAlert",
    rect,
    children: [node("StaticText", "You're all set."), node("Button", "OK")],
  };
  const sheet = classifySheet(flatten(alert));
  assert.equal(sheet.state, "done");
  assert.equal(sheet.done.label, "OK");
});

test("treats StoreKit's already-purchased notice as a result", () => {
  const alert = {
    type: "XCUIElementTypeAlert",
    rect,
    children: [
      node(
        "StaticText",
        "You've already purchased this. Would you like to get it again for free?",
      ),
      node("Button", "OK"),
    ],
  };
  assert.equal(classifySheet(flatten(alert)).state, "done");
});

test("hidden or zero-size nodes are ignored", () => {
  const tree = {
    type: "XCUIElementTypeApplication",
    rect,
    children: [
      node("Button", "Purchase", { isVisible: false }),
      node("Button", "Buy", { rect: { x: 0, y: 0, width: 0, height: 0 } }),
    ],
  };
  assert.deepEqual(
    flatten(tree).map((n) => n.label),
    [""],
  );
});

test("manage screen: list row, cancel button, confirmation, then the expiry notice", async () => {
  const { classifyManageScreen } = await import("./cancel-subscription.mjs");
  const screen = (...children) =>
    flatten({ type: "XCUIElementTypeApplication", rect, children });
  assert.equal(
    classifyManageScreen(
      screen(
        node("Cell", "Premium\nRenews 21 Dec"),
        node("Cell", "Premium Yearly\nExpired 1 Dec"),
      ),
    ).button.label,
    "Premium\nRenews 21 Dec",
  );
  assert.equal(
    classifyManageScreen(
      screen(
        node("StaticText", "Renews 21 Dec"),
        node("Button", "Cancel Subscription"),
      ),
    ).state,
    "details",
  );
  assert.equal(
    classifyManageScreen(
      screen(
        node("StaticText", "Confirm Cancellation"),
        node("Button", "Confirm"),
      ),
    ).state,
    "confirm",
  );
  assert.equal(
    classifyManageScreen(
      screen(
        node("StaticText", "Expires 21 Dec"),
        node("Button", "Resubscribe"),
      ),
    ).state,
    "cancelled",
  );
});

// Labels from the iOS 27.3 manage sheet after a cancel, and the screens around it.
test("manage screen: iOS 27's cancelled notice, the sign-in sheet, and the prompts around them", async () => {
  const { classifyManageScreen } = await import("./cancel-subscription.mjs");
  const screen = (...children) =>
    flatten({ type: "XCUIElementTypeApplication", rect, children });
  assert.equal(
    classifyManageScreen(
      screen(
        node("StaticText", "You have cancelled your subscription."),
        node("Button", "Renew: 9,99 €/month"),
      ),
    ).state,
    "cancelled",
  );
  // The keyboard hides Sign In, so the sheet has no visible button.
  const signIn = classifyManageScreen(
    screen(
      node("TextField", "", { value: "tester@example.com", isEnabled: false }),
      node("SecureTextField", "", { value: "" }),
      node("Button", "Sign In", { isVisible: false }),
    ),
  );
  assert.equal(signIn.state, "password");
  assert.equal(signIn.account, "tester@example.com");
  assert.equal(signIn.button, undefined);
  assert.equal(
    classifyManageScreen(
      screen(
        node("Sheet", "Update Password?"),
        node("Button", "Not Now"),
        node("Button", "Update"),
      ),
    ).state,
    "save-password",
  );
});

test("an already cancelled subscription counts only for the product, and only when an earlier attempt may have cancelled it", async () => {
  const { cancelSubscription } = await import("./cancel-subscription.mjs");
  const outcomeOf = async (mayBeCancelled, ...labels) => {
    const wda = {
      tree: async () => ({
        type: "XCUIElementTypeApplication",
        rect,
        children: labels.map((label) => node("StaticText", label)),
      }),
    };
    const options = { mode: "purchase", mayBeCancelled, timeoutMs: 10 };
    return (await cancelSubscription(wda, options)).outcome;
  };
  const ended = "Expires 21 Dec";
  assert.deepEqual(
    await Promise.all([
      outcomeOf(true, "Premium", ended),
      outcomeOf(false, "Premium", ended),
      outcomeOf(true, "Another app", ended),
      outcomeOf(true, "Premium", ended, "Renews 21 Dec"),
      outcomeOf(true, "Premium", "Another app", ended),
      outcomeOf(true, "Another app", ended, "Premium"),
      // Texts of the iOS 27.3 sheet for an ended plan, recorded on 2026-12-22.
      outcomeOf(
        true,
        "Edit Subscription",
        "[Sandbox]",
        "Martie - Daily Trivia Quiz",
        "Premium",
        "You have cancelled your subscription.",
        "Your subscription ended on 22 December.",
        "About Subscriptions and Privacy",
      ),
    ]),
    [
      "cancelled",
      "not-found",
      "not-found",
      "not-found",
      "not-found",
      "not-found",
      "cancelled",
    ],
  );
});

test("reports a purchase as soon as the store may have sold it", async () => {
  const buy = async (...screens) => {
    let bought = 0;
    const wda = {
      tree: async () => {
        const next = screens.length > 1 ? screens.shift() : screens[0];
        if (next instanceof Error) throw next;
        return next;
      },
      tapNode: async () => {},
    };
    await completeSandboxSheet(wda, {
      mode: "purchase",
      onPurchase: () => (bought += 1),
    }).catch(() => {});
    return bought;
  };
  const lost = new Error("WebDriverAgent went away");
  assert.equal(await buy(paymentSheet(), lost), 1);
  assert.equal(await buy(lost), 0);
});

test("reject mode closes a store sheet without confirming or typing", async () => {
  for (const sheet of [paymentSheet(), passwordPrompt()]) {
    const tapped = [];
    const screens = [
      sheet,
      sheet,
      { type: "XCUIElementTypeApplication", rect },
    ];
    const { outcome } = await completeSandboxSheet(
      {
        tree: async () => (screens.length > 1 ? screens.shift() : screens[0]),
        tapNode: async (target) => tapped.push(target.label),
      },
      { mode: "reject", onPurchase: () => tapped.push("bought") },
    );
    assert.equal(outcome, "rejected");
    assert.deepEqual(tapped, ["close"]);
  }
});

test("an interrupt stops the drive before Confirm, but not after it", async () => {
  const drive = async (interruptedAfter) => {
    const tapped = [];
    let checks = 0;
    const appScreen = {
      type: "XCUIElementTypeApplication",
      rect,
      children: [node("StaticText", "You're all set."), node("Button", "OK")],
    };
    const screens = [paymentSheet(), appScreen];
    const result = await completeSandboxSheet(
      {
        tree: async () => (screens.length > 1 ? screens.shift() : screens[0]),
        tapNode: async (target) => tapped.push(target.label),
      },
      {
        mode: "purchase",
        stopCheck: () => {
          checks += 1;
          if (checks > interruptedAfter) throw new Error("interrupted");
        },
      },
    ).catch((error) => ({ outcome: error.message }));
    return { outcome: result.outcome, tapped };
  };
  assert.deepEqual(await drive(0), { outcome: "interrupted", tapped: [] });
  assert.deepEqual(await drive(1), {
    outcome: "purchased",
    tapped: ["Purchase", "OK"],
  });
});

test("waits for the result alert that follows the sheet and dismisses it", async () => {
  const appScreen = { type: "XCUIElementTypeApplication", rect, children: [] };
  const resultAlert = {
    type: "XCUIElementTypeAlert",
    rect,
    children: [node("StaticText", "You're all set."), node("Button", "OK")],
  };
  // One screen per poll; the last one stays up.
  const screens = [paymentSheet(), appScreen, appScreen, resultAlert];
  const tapped = [];
  const wda = {
    tree: async () => (screens.length > 1 ? screens.shift() : screens[0]),
    tapNode: async (target) => tapped.push(target.label),
  };
  const result = await completeSandboxSheet(wda, { mode: "purchase" });
  assert.equal(result.outcome, "purchased");
  assert.deepEqual(tapped, ["Purchase", "OK"]);
});

test("taps the Subscribe under the plan whose title matches, whatever order the store returned", async () => {
  const at = (type, label, y) =>
    node(type, label, { rect: { x: 10, y, width: 100, height: 40 } });
  const tree = {
    type: "XCUIElementTypeApplication",
    rect: { x: 0, y: 0, width: 390, height: 844 },
    children: [
      at("StaticText", "Premium Yearly", 100),
      at("Button", "Subscribe", 160),
      at("StaticText", "Premium\n9,99 €", 300),
      at("Button", "Subscribe", 360),
    ],
  };
  const tapped = [];
  const wda = {
    tree: async () => tree,
    tapNode: async (target) => tapped.push(target.rect.y),
  };
  await scrollAndTap(wda, { below: /^Premium(\n|$)/, target: /^Subscribe$/ });
  assert.deepEqual(tapped, [360]);
});

test("taps a button only once it stops moving", async () => {
  const positions = [500, 430, 400];
  const tapped = [];
  const wda = {
    tree: async () => ({
      type: "XCUIElementTypeApplication",
      rect: { x: 0, y: 0, width: 390, height: 844 },
      children: [
        node("Button", "Subscribe", {
          rect: {
            x: 10,
            y: positions.length > 1 ? positions.shift() : positions[0],
            width: 100,
            height: 40,
          },
        }),
      ],
    }),
    tapNode: async (target) => tapped.push(target.rect.y),
  };
  await scrollAndTap(wda, { target: /^Subscribe$/ });
  assert.deepEqual(tapped, [400]);
});

test("submits again when the filled password prompt stays up, then gives up", async (t) => {
  // Stands in for macOS `security`, so no real password is read.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "openiap-e2e-security-"));
  fs.writeFileSync(path.join(bin, "security"), "#!/bin/sh\necho secret\n", {
    mode: 0o755,
  });
  const savedPath = process.env.PATH;
  process.env.PATH = `${bin}:${savedPath}`;
  t.after(() => {
    process.env.PATH = savedPath;
    fs.rmSync(bin, { recursive: true, force: true });
  });
  const run = async (submitsNeeded) => {
    const submits = [];
    let typed = "";
    const wda = {
      tree: async () =>
        submits.length < submitsNeeded
          ? passwordPrompt("•".repeat(typed.length))
          : {
              type: "XCUIElementTypeApplication",
              rect,
              children: [
                node("StaticText", "You're all set."),
                node("Button", "OK"),
              ],
            },
      tapNode: async (target) => {
        if (target.label === "Confirm") submits.push("tap");
      },
      keys: async (text) => {
        if (text === "\n") submits.push("return");
        else typed += text;
      },
    };
    const result = await completeSandboxSheet(wda, {
      mode: "purchase",
      resubmitAfterMs: 0,
    }).catch((error) => ({ outcome: error.message }));
    return { outcome: result.outcome, submits };
  };
  assert.deepEqual(await run(2), {
    outcome: "purchased",
    submits: ["tap", "tap"],
  });
  assert.deepEqual(await run(4), {
    outcome: "password prompt still up after submitting it three times",
    submits: ["tap", "tap", "return"],
  });
});
