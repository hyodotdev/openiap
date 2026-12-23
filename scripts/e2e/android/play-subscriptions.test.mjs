import assert from "node:assert/strict";
import test from "node:test";

import { parseUiXml } from "./adb.mjs";
import {
  cancelPlaySubscriptions,
  classifySubscriptionPage,
} from "./play-subscriptions.mjs";
import { endDate } from "./store-sheet.mjs";

const vending = (text, bounds, extra = {}) =>
  `<node text="${text}" resource-id="" class="android.widget.TextView" package="com.android.vending" content-desc="" clickable="false" enabled="true" password="false" bounds="${bounds}" ${Object.entries(
    extra,
  )
    .map(([key, value]) => `${key}="${value}"`)
    .join(" ")} />`;
const page = (...nodes) =>
  parseUiXml(`<hierarchy>${nodes.join("")}</hierarchy>`);

// Recorded on SM-F731N, Play Store "Manage subscription", license tester, 2026-12-20.
const details = page(
  vending(
    "Premium Year&#10;Next payment: ₩140,000 on Dec 20, 2026, 8:00 PM GMT+9",
    "[288,370][1008,514]",
  ),
  vending("Test card, always approves", "[72,961][520,1009]"),
  vending("Pause payments", "[135,2394][459,2454]"),
  vending("Cancel subscription", "[587,2394][979,2454]"),
);
const reason = page(
  vending("Cancel subscription", "[192,142][688,214]"),
  vending("Select a reason for canceling", "[120,874][750,946]"),
  vending("Keep subscription", "[119,2370][476,2430]"),
  vending("Cancel subscription", "[587,2370][979,2430]"),
);
const cancelled = page(
  vending("Canceled", "[72,757][258,817]"),
  vending(
    "Your subscription will end on Dec 20, 2026, 8:00 PM GMT+9",
    "[72,823][740,919]",
  ),
  vending("Resubscribe", "[764,808][1008,868]"),
);
const prepaid = page(
  vending(
    "Premium&#10;Expires on Dec 20, 2026, 6:59 PM GMT+9",
    "[288,370][1008,466]",
  ),
  vending("Extend 5 minutes", "[288,508][628,568]"),
);

test("the details page offers Cancel subscription even though Play marks it unclickable", () => {
  const screen = classifySubscriptionPage(details);
  assert.equal(screen.state, "cancel");
  assert.equal(screen.button.y, 2424);
});

test("on the reason page the bottom button is taken, not the title", () => {
  const screen = classifySubscriptionPage(reason);
  assert.equal(screen.state, "cancel");
  assert.equal(screen.button.bounds.y1, 2370);
});

test("a cancelled plan is recognised with its end date", () => {
  const screen = classifySubscriptionPage(cancelled);
  assert.equal(screen.state, "cancelled");
  assert.equal(screen.endsAt, Date.parse("2026-12-20T11:00:00Z"));
});

test("a prepaid plan has nothing to cancel", () => {
  const screen = classifySubscriptionPage(prepaid);
  assert.equal(screen.state, "prepaid");
  assert.equal(screen.endsAt, Date.parse("2026-12-20T09:59:00Z"));
});

test("a Google password prompt over the page is a credential prompt", () => {
  const screen = classifySubscriptionPage(
    page(
      `<node text="Verify it's you" package="com.google.android.gms" class="android.widget.TextView" bounds="[0,0][100,50]" />`,
    ),
  );
  assert.equal(screen.state, "credential");
});

test("endDate reads both wordings and rejects others", () => {
  assert.equal(
    endDate("Expires on Dec 20, 2026, 7:07:17 PM GMT+9"),
    Date.parse("2026-12-20T10:07:17Z"),
  );
  assert.equal(endDate("Next payment: ₩140,000 on Dec 20, 2026"), null);
});

test("a product whose page never resolves is a timeout, even after another was cancelled", async (t) => {
  t.mock.timers.enable({ apis: ["Date"] });
  const outcomeOf = async (pages) => {
    let shown = [];
    const device = {
      wake() {},
      key() {},
      shell: (command) => (shown = [...pages[command.match(/sku=(\w+)/)[1]]]),
      tap: () => shown.shift(),
      nodes: async () => shown[0],
    };
    const result = await cancelPlaySubscriptions(device, {
      appId: "app",
      products: Object.keys(pages),
      wait: async (ms) => t.mock.timers.tick(ms),
    });
    return result.outcome;
  };
  const loading = page(vending("Subscriptions", "[0,0][100,50]"));
  const renewing = [details, reason, cancelled];
  assert.equal(await outcomeOf({ monthly: renewing }), "cancelled");
  assert.equal(
    await outcomeOf({ monthly: renewing, yearly: [loading] }),
    "timeout",
  );
  assert.equal(await outcomeOf({ monthly: [prepaid] }), "nothing-renews");
});

test("a page that keeps loading is opened again", async (t) => {
  t.mock.timers.enable({ apis: ["Date"] });
  const opens = [
    [page(vending("Subscriptions", "[0,0][100,50]"))],
    [details, reason, cancelled],
  ];
  let shown = [];
  const device = {
    wake() {},
    key() {},
    shell: () => (shown = opens.shift()),
    tap: () => shown.shift(),
    nodes: async () => shown[0],
  };
  const result = await cancelPlaySubscriptions(device, {
    appId: "app",
    products: ["yearly"],
    wait: async (ms) => t.mock.timers.tick(ms),
  });
  assert.equal(result.outcome, "cancelled");
  assert.equal(opens.length, 0);
});
