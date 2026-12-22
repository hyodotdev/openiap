import assert from "node:assert/strict";
import test from "node:test";

import { parseUiXml } from "./adb.mjs";
import {
  classifyStoreUi,
  completeStorePurchase,
  endDate,
} from "./store-sheet.mjs";
import { parseAppTesterTransactions } from "./app-tester.mjs";

const node = (attributes) =>
  `<node ${Object.entries({
    text: "",
    "resource-id": "",
    class: "android.widget.TextView",
    package: "dev.hyo.martie",
    "content-desc": "",
    clickable: "false",
    enabled: "true",
    password: "false",
    bounds: "[0,0][100,50]",
    ...attributes,
  })
    .map(([key, value]) => `${key}="${value}"`)
    .join(" ")} />`;
const dump = (...nodes) =>
  `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">${nodes.join("")}</hierarchy>`;
const vending = (attributes) =>
  node({
    package: "com.android.vending",
    "resource-id": "com.android.vending:id/0_resource_name_obfuscated",
    ...attributes,
  });
const tester = (id, attributes) =>
  node({
    package: "com.amazon.sdktestclient",
    "resource-id": `com.amazon.sdktestclient:id/${id}`,
    ...attributes,
  });

// Recorded on SM-F731N (Android 16), Play license tester, 2026-12-20.
const playSheet = (
  paymentText = "Test card, always approves",
  notice = "This is a test order, you will not be charged.",
) =>
  dump(
    vending({
      class: "android.widget.ImageView",
      "content-desc": "Google Play",
      bounds: "[72,1462][309,1510]",
    }),
    vending({ text: "10 Bulbs", bounds: "[240,1621][765,1702]" }),
    vending({
      text: "Martie - Daily Trivia Quiz",
      bounds: "[240,1702][765,1766]",
    }),
    vending({ text: "₩1,400", bounds: "[765,1621][1008,1702]" }),
    vending({ text: paymentText, bounds: "[240,1905][888,1969]" }),
    notice ? vending({ text: notice, bounds: "[0,2036][1080,2136]" }) : "",
    vending({
      text: "1-tap buy",
      class: "android.widget.Button",
      clickable: "true",
      bounds: "[72,2346][1008,2454]",
    }),
  );

// Recorded on KFRASWI (Fire OS 8), Amazon App Tester, 2026-12-20.
const appTesterDialog = dump(
  tester("purchase_name", { text: "10 Bulbs", bounds: "[191,558][302,597]" }),
  tester("purchase_price", { text: "$0.99", bounds: "[191,597][249,630]" }),
  tester("cancel_button", {
    text: "Cancel",
    class: "android.widget.Button",
    clickable: "true",
    bounds: "[58,689][271,742]",
  }),
  tester("buy_button", {
    text: "Get Item",
    class: "android.widget.Button",
    clickable: "true",
    bounds: "[293,689][506,742]",
  }),
  tester("request_purchase_button", {
    text: "Request Purchase",
    class: "android.widget.Button",
    clickable: "true",
    bounds: "[528,689][742,742]",
  }),
);

test("parses bounds into a tap point and decodes entities", () => {
  const [parsed] = parseUiXml(
    dump(
      node({ text: "&#128421;️ Local (IAPKit)", bounds: "[96,1042][984,1210]" }),
    ),
  );
  assert.equal(parsed.text, "🖥️ Local (IAPKit)");
  assert.deepEqual([parsed.x, parsed.y], [540, 1126]);
});

test("a Play sheet that says test order is a test purchase with its buy button", () => {
  const ui = classifyStoreUi(parseUiXml(playSheet()), "play");
  assert.equal(ui.state, "sheet");
  assert.equal(ui.test, true);
  assert.equal(ui.buy.text, "1-tap buy");
  assert.equal(ui.product, "10 Bulbs");
});

test("a Play sheet with a real payment method is not a test purchase", () => {
  const ui = classifyStoreUi(parseUiXml(playSheet("Visa-1234", "")), "play");
  assert.equal(ui.state, "sheet");
  assert.equal(ui.test, false);
});

test("a Google password prompt is a credential prompt, never something to fill", () => {
  const ui = classifyStoreUi(
    parseUiXml(
      dump(
        node({ package: "com.google.android.gms", text: "Verify it's you" }),
        node({
          package: "com.google.android.gms",
          class: "android.widget.EditText",
          password: "true",
          text: "",
        }),
      ),
    ),
    "play",
  );
  assert.equal(ui.state, "credential");
  assert.equal(ui.prompt, "Verify it's you");
});

test("a password field in a system dialog counts even without words", () => {
  const ui = classifyStoreUi(
    parseUiXml(
      dump(
        node({
          package: "com.android.systemui",
          class: "android.widget.EditText",
          password: "true",
          text: "typed password",
        }),
      ),
    ),
    "play",
  );
  assert.equal(ui.state, "credential");
  assert.equal(ui.prompt, "password field in com.android.systemui");
});

test("a password field inside the example app is not a store prompt", () => {
  const ui = classifyStoreUi(
    parseUiXml(
      dump(node({ class: "android.widget.EditText", password: "true" })),
    ),
    "play",
  );
  assert.equal(ui.state, "none");
});

test("the purchase-authentication preference is recognised so it can be left unchanged", () => {
  const ui = classifyStoreUi(
    parseUiXml(
      dump(
        vending({ text: "Require authentication for purchases?" }),
        vending({
          text: "Not now",
          class: "android.widget.Button",
          clickable: "true",
        }),
      ),
    ),
    "play",
  );
  assert.equal(ui.state, "auth-preference");
});

test("Play success and errors are told apart", () => {
  assert.equal(
    classifyStoreUi(
      parseUiXml(dump(vending({ text: "Payment successful" }))),
      "play",
    ).state,
    "done",
  );
  const continued = classifyStoreUi(
    parseUiXml(
      dump(
        vending({ text: "Payment successful" }),
        vending({
          text: "Continue",
          class: "android.widget.Button",
          clickable: "true",
        }),
      ),
    ),
    "play",
  );
  assert.equal(continued.state, "done");
  assert.equal(continued.dismiss.text, "Continue");
  const error = classifyStoreUi(
    parseUiXml(
      dump(
        vending({ text: "You already own this item." }),
        vending({
          text: "OK",
          class: "android.widget.Button",
          clickable: "true",
        }),
      ),
    ),
    "play",
  );
  assert.equal(error.state, "error");
  assert.equal(error.dismiss.text, "OK");
});

test("an app screen with no store UI is none", () => {
  assert.equal(
    classifyStoreUi(
      parseUiXml(dump(node({ text: "Buy" }), node({ text: "10 Bulbs" }))),
      "play",
    ).state,
    "none",
  );
});

test("the App Tester dialog is a test purchase whose buy is Get Item", () => {
  const ui = classifyStoreUi(parseUiXml(appTesterDialog), "amazon");
  assert.equal(ui.state, "sheet");
  assert.equal(ui.test, true);
  assert.equal(ui.buy.text, "Get Item");
  assert.equal(ui.cancel.text, "Cancel");
  assert.equal(ui.product, "10 Bulbs");
});

test("the App Tester subscription dialog subscribes with its own buttons", () => {
  const ui = classifyStoreUi(
    parseUiXml(
      dump(
        tester("subscribe_name", {
          text: "Premium Monthly",
          bounds: "[191,507][418,546]",
        }),
        tester("cancel_sub_button", {
          text: "Cancel",
          class: "android.widget.Button",
          clickable: "true",
          bounds: "[58,739][389,792]",
        }),
        tester("subscribe_button", {
          text: "Subscribe",
          class: "android.widget.Button",
          clickable: "true",
          bounds: "[411,739][742,792]",
        }),
      ),
    ),
    "amazon",
  );
  assert.equal(ui.state, "sheet");
  assert.equal(ui.buy.text, "Subscribe");
  assert.equal(ui.cancel.text, "Cancel");
  assert.equal(ui.product, "Premium Monthly");
});

test("App Tester's thank-you dialog must be closed before the app hears of the purchase", () => {
  const ui = classifyStoreUi(
    parseUiXml(
      dump(
        tester("thankyou_message", {
          text: "Thank you! Your order is complete.",
          bounds: "[63,608][432,641]",
        }),
        tester("thankyou_close_button", {
          text: "Close",
          class: "android.widget.Button",
          clickable: "true",
          bounds: "[58,662][742,715]",
        }),
      ),
    ),
    "amazon",
  );
  assert.equal(ui.state, "done");
  assert.equal(ui.dismiss.text, "Close");
});

test("an Amazon PIN prompt is a credential prompt", () => {
  const ui = classifyStoreUi(
    parseUiXml(
      dump(
        node({ package: "com.amazon.venezia", text: "Enter your Amazon PIN" }),
      ),
    ),
    "amazon",
  );
  assert.equal(ui.state, "credential");
});

test("App Tester's unfulfilled-purchase message is an error", () => {
  const ui = classifyStoreUi(
    parseUiXml(
      dump(
        tester("message", {
          text: "A previous purchase has not been fulfilled",
        }),
      ),
    ),
    "amazon",
  );
  assert.equal(ui.state, "error");
});

// App Tester, Manage Transactions, as recorded on the Fire tablet.
const transaction = (type, sku, receipt, status, y) =>
  [
    tester("item_type", { text: type, bounds: `[227,${y}][352,${y + 27}]` }),
    tester("sku", { text: sku, bounds: `[227,${y + 27}][425,${y + 54}]` }),
    tester("receipt_id", {
      text: receipt,
      bounds: `[227,${y + 54}][773,${y + 150}]`,
    }),
    tester("purchase_date", {
      text: "Thu Dec 10 23:28:34 GMT+09:00 2026",
      bounds: `[227,${y + 177}][558,${y + 204}]`,
    }),
    tester("status", {
      text: status,
      bounds: `[227,${y + 204}][319,${y + 231}]`,
    }),
    tester("cancel_button", {
      text: "Cancel",
      class: "android.widget.Button",
      clickable: "true",
      bounds: `[27,${y + 242}][227,${y + 306}]`,
    }),
    tester("delete_button", {
      text: "Delete",
      class: "android.widget.Button",
      clickable: "true",
      bounds: `[248,${y + 242}][448,${y + 306}]`,
    }),
  ].join("");

test("reads App Tester transactions with their own Cancel and Delete buttons", () => {
  const nodes = parseUiXml(
    dump(
      transaction(
        "CONSUMABLE",
        "dev.hyo.martie.10bulbs",
        "R1",
        "FULFILLED",
        100,
      ),
      transaction(
        "SUBSCRIPTION",
        "dev.hyo.martie.premium",
        "R2",
        "FULFILLED",
        440,
      ),
    ),
  );
  const rows = parseAppTesterTransactions(nodes);
  assert.equal(rows.length, 2);
  assert.deepEqual(
    rows.map(({ type, sku, receipt, status }) => ({
      type,
      sku,
      receipt,
      status,
    })),
    [
      {
        type: "CONSUMABLE",
        sku: "dev.hyo.martie.10bulbs",
        receipt: "R1",
        status: "FULFILLED",
      },
      {
        type: "SUBSCRIPTION",
        sku: "dev.hyo.martie.premium",
        receipt: "R2",
        status: "FULFILLED",
      },
    ],
  );
  assert.equal(rows[1].cancel.y, 440 + 274);
  assert.equal(rows[1].delete.text, "Delete");
});

test("a row cut off at the bottom of the screen has no buttons yet", () => {
  const nodes = parseUiXml(
    dump(
      tester("item_type", { text: "ENTITLED", bounds: "[227,1100][352,1127]" }),
      tester("sku", {
        text: "dev.hyo.martie.certified",
        bounds: "[227,1127][425,1154]",
      }),
    ),
  );
  const [row] = parseAppTesterTransactions(nodes);
  assert.equal(row.sku, "dev.hyo.martie.certified");
  assert.equal(row.delete, undefined);
});

test("reads a prepaid test plan's expiry from the Play sheet", () => {
  const text =
    "Entering list. Item 1 of 2. Your plan will expire on Dec 20, 2026, 7:07:17\u202fPM GMT+9";
  assert.equal(endDate(text), Date.parse("2026-12-20T10:07:17Z"));
  assert.equal(endDate("This is a test order, you will not be charged."), null);
});

test("an interrupt closes the store sheet instead of buying", async () => {
  const actions = [];
  let open = true;
  const device = {
    nodes: async () => parseUiXml(open ? playSheet() : dump()),
    tap: () => actions.push("tap"),
    key: (key) => {
      actions.push(key);
      open = false;
    },
  };
  await assert.rejects(
    completeStorePurchase(device, {
      store: "play",
      stopCheck: () => {
        throw new Error("interrupted");
      },
    }),
    /interrupted/,
  );
  assert.deepEqual(actions, ["KEYCODE_BACK"]);
});
