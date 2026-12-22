import assert from "node:assert/strict";
import test from "node:test";

import { Device } from "./adb.mjs";
import { APP_TESTER, AppTester } from "./app-tester.mjs";

const node = (id, text, y) => ({
  pkg: APP_TESTER,
  id,
  text,
  x: 400,
  y,
  bounds: { x1: 0, y1: y, x2: 800, y2: y + 20 },
});

/** An App Tester list that shows two rows per page and applies a tapped Delete once confirmed. */
function fakeDevice({
  receipts,
  dialogAfter = 1,
  endless = false,
  leaves = false,
  stuck = false,
  status = "FULFILLED",
}) {
  let page = 0;
  let dialog = null;
  const rows = [...receipts];
  const row = (receipt, y) => [
    node("item_type", "CONSUMABLE", y),
    node("sku", "bulbs", y + 1),
    node("receipt_id", receipt, y + 2),
    ...(status ? [node("status", status, y + 3)] : []),
    { ...node("delete_button", "Delete", y + 4), receipt },
  ];
  return {
    rows,
    wake() {},
    shell(command) {
      if (command.startsWith("am force-stop")) [page, dialog] = [0, null];
    },
    displaySize: () => ({ width: 800, height: 1280 }),
    swipe() {
      if (stuck) return;
      if (endless || leaves) page += 1;
      else
        page = Math.min(page + 1, Math.max(0, Math.ceil(rows.length / 2) - 1));
    },
    tap(target) {
      if (target.receipt) dialog = { receipt: target.receipt, polls: 0 };
      if (target.id === "button1") {
        rows.splice(rows.indexOf(dialog.receipt), 1);
        dialog = null;
      }
    },
    async nodes() {
      if (dialog && (dialog.polls += 1) >= dialogAfter)
        return [node("button1", "OK", 600)];
      if (leaves && page) return [node("", "Appstore SDK API's", 0)];
      const shown = endless
        ? [`receipt-${page}`]
        : rows.slice(page * 2, page * 2 + 2);
      const ended = !endless && (page + 1) * 2 >= rows.length;
      return [
        node("", "Appstore SDK API's", 0),
        node("accordiontitle_textview", "8. Manage Transactions", 2),
        node("refresh_button", "Refresh", 30),
        ...shown.flatMap((receipt, index) => row(receipt, 100 + index * 50)),
        ...(ended
          ? [node("accordiontitle_textview", "9. Manage Metrics", 300)]
          : []),
      ];
    },
  };
}
const appTester = (device) => new AppTester(device, undefined, async () => {});

test("reads every page of the list", async () => {
  const device = fakeDevice({ receipts: ["a", "b", "c", "d", "e"] });
  const rows = await appTester(device).transactions();
  assert.deepEqual(
    rows.map((row) => row.receipt),
    ["a", "b", "c", "d", "e"],
  );
});

test("a list that does not end is an error, never a partial list", async () => {
  const device = fakeDevice({ receipts: [], endless: true });
  await assert.rejects(appTester(device).transactions(), /did not end/);
});

test("a screen that stops moving before the end is an error, never a partial list", async () => {
  const device = fakeDevice({ receipts: ["a", "b", "c"], stuck: true });
  await assert.rejects(
    appTester(device).transactions(),
    /before the end of its list/,
  );
});

test("an empty list is empty", async () => {
  const device = fakeDevice({ receipts: [] });
  assert.deepEqual(await appTester(device).transactions(), []);
});

test("leaving the list or missing a status is an error, never a partial list", async () => {
  await assert.rejects(
    appTester(fakeDevice({ receipts: ["a"], leaves: true })).transactions(),
    /left Manage Transactions/,
  );
  await assert.rejects(
    appTester(fakeDevice({ receipts: ["a"], status: null })).transactions(),
    /without its status/,
  );
});

test("a page that shows only known rows is not the end", async () => {
  const device = fakeDevice({ receipts: ["a", "b", "b", "a", "a", "b", "c"] });
  const rows = await appTester(device).transactions();
  assert.deepEqual(
    rows.map((row) => row.receipt),
    ["a", "b", "c"],
  );
});

test("a confirmation that appears late is still accepted", async () => {
  const device = fakeDevice({ receipts: ["a", "b", "c"], dialogAfter: 3 });
  assert.equal(await appTester(device).act("c", "delete"), true);
  assert.deepEqual(device.rows, ["a", "b"]);
});

test("a delete that did not take effect is not reported as done", async () => {
  const device = fakeDevice({ receipts: ["a"], dialogAfter: Infinity });
  assert.equal(await appTester(device).act("a", "delete"), false);
  assert.deepEqual(device.rows, ["a"]);
});

test("the display size is the override when there is one", () => {
  const device = new Device("serial");
  device.shell = () => "Physical size: 1600x2560\nOverride size: 800x1280\n";
  assert.deepEqual(device.displaySize(), { width: 800, height: 1280 });
  device.shell = () => "Physical size: 1600x2560\n";
  assert.deepEqual(device.displaySize(), { width: 1600, height: 2560 });
});
