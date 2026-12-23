// Turns off renewal for the license tester's test subscriptions through Play
// Store's own subscription management UI, opened by deep link. Like the
// purchase sheet driver, it never types anything and backs out of any
// credential prompt.

import { allText } from "./adb.mjs";
import { classifyStoreUi, endDate } from "./store-sheet.mjs";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const PLAY = "com.android.vending";
const RELOAD_MS = 25_000;
const label = (node) => (node.text || node.desc).trim();

const CANCEL = /^cancel subscription$/i;
const CONTINUE = /^(continue|next|submit)$/i;
const SKIP_SURVEY = /^(decline to answer|skip|no thanks)$/i;
// Play's Compose UI marks few nodes clickable, so buttons are found by label and tapped at their centre.
const byLabel = (nodes, pattern) =>
  nodes.filter((node) => node.enabled && pattern.test(label(node)));

/** What the Play subscription page shows now. Pure, for tests. */
export function classifySubscriptionPage(nodes) {
  const credential = classifyStoreUi(nodes, "play");
  if (credential.state === "credential") return credential;
  const play = nodes.filter((node) => node.pkg === PLAY);
  if (!play.length) return { state: "none" };
  const text = allText(play);
  // A cancelled plan offers Resubscribe and names its end date.
  if (byLabel(play, /^resubscribe$/i).length || /^canceled$/im.test(text)) {
    return { state: "cancelled", endsAt: endDate(text) };
  }
  // The details page and the reason page both end with a "Cancel subscription" button;
  // the reason page's title says the same, so take the lowest one on screen.
  const cancel = byLabel(play, CANCEL).sort(
    (a, b) => b.bounds.y1 - a.bounds.y1,
  )[0];
  if (cancel && cancel.bounds.y1 > 400)
    return { state: "cancel", button: cancel };
  const radios = play.filter(
    (node) => node.cls === "RadioButton" && node.enabled,
  );
  const next = byLabel(play, CONTINUE)[0];
  if (radios.length && next) {
    return {
      state: "survey",
      skip: byLabel(play, SKIP_SURVEY)[0],
      radio:
        radios.find((node) => /other|don'?t use/i.test(label(node))) ??
        radios.at(-1),
      next,
    };
  }
  // A prepaid plan can only be extended; it expires by itself.
  if (byLabel(play, /^extend\b/i).length)
    return { state: "prepaid", endsAt: endDate(text) };
  return { state: "loading" };
}

/**
 * Cancels each of `products` that renews. Returns { outcome, steps, endsAt?, detail? } with
 * outcome "cancelled" | "blocked" | "nothing-renews" | "timeout" (a product's page never said
 * whether it renews); endsAt is the latest end date Play shows.
 */
export async function cancelPlaySubscriptions(
  device,
  { appId, products, timeoutMs = 120_000, log = () => {}, wait = sleep },
) {
  const steps = [];
  const note = (step) => {
    steps.push(step);
    log(step);
  };
  let cancelledAny = false;
  let unresolved = false;
  let endsAt = null;
  for (const product of products) {
    device.wake();
    const open = () => {
      device.shell(
        `am force-stop ${PLAY}; am start -a android.intent.action.VIEW -d 'https://play.google.com/store/account/subscriptions?sku=${product}&package=${appId}' ${PLAY}`,
      );
      return Date.now();
    };
    let respondedAt = open();
    await wait(4000);
    const deadline = Date.now() + timeoutMs;
    let tappedCancel = 0;
    let done = false;
    let surveyed = false;
    while (Date.now() < deadline && !done) {
      const page = classifySubscriptionPage(await device.nodes());
      const idle = page.state === "loading" || page.state === "none";
      if (!idle) respondedAt = Date.now();
      // Play sometimes shows its spinner forever; a fresh start loads the page.
      else if (Date.now() - respondedAt > RELOAD_MS) {
        note(`${product}: page still loading; reopen it`);
        respondedAt = open();
      }
      if (page.state === "credential") {
        note(
          `${product}: credential prompt "${page.prompt}"; backing out without typing`,
        );
        for (let back = 0; back < 3; back += 1) device.key("KEYCODE_BACK");
        return { outcome: "blocked", steps, detail: `needs ${page.prompt}` };
      }
      if (page.state === "cancel") {
        note(`${product}: tap ${label(page.button)}`);
        device.tap(page.button);
        tappedCancel += 1;
      } else if (page.state === "survey") {
        if (page.skip) {
          note(`${product}: survey: tap ${label(page.skip)}`);
          device.tap(page.skip);
        } else {
          if (page.radio && !surveyed) {
            note(`${product}: survey: choose "${label(page.radio)}"`);
            device.tap(page.radio);
            surveyed = true;
            await wait(800);
          }
          if (page.next) {
            note(`${product}: survey: tap ${label(page.next)}`);
            device.tap(page.next);
          }
        }
      } else if (page.state === "cancelled") {
        const ends = page.endsAt
          ? `, ends ${new Date(page.endsAt).toLocaleTimeString()}`
          : "";
        note(
          tappedCancel
            ? `${product}: Play shows it cancelled${ends}`
            : `${product}: already cancelled${ends}`,
        );
        if (tappedCancel) cancelledAny = true;
        if (page.endsAt) endsAt = Math.max(endsAt ?? 0, page.endsAt);
        done = true;
      } else if (page.state === "prepaid") {
        note(`${product}: prepaid plan, nothing to cancel`);
        if (page.endsAt) endsAt = Math.max(endsAt ?? 0, page.endsAt);
        done = true;
      }
      await wait(2000);
    }
    if (!done) {
      note(
        `${product}: no cancellable subscription page${tappedCancel ? " after cancelling" : ""}`,
      );
      unresolved = true;
    }
  }
  device.key("KEYCODE_BACK");
  if (unresolved) return { outcome: "timeout", steps, endsAt };
  return {
    outcome: cancelledAny ? "cancelled" : "nothing-renews",
    steps,
    endsAt,
  };
}
