// Turns off auto-renew for the active sandbox subscription from whatever
// manage-subscriptions sheet the example opened (showManageSubscriptionsIOS or
// deepLinkToSubscriptions).

import { flatten } from "./wda.mjs";
import {
  holdsSandboxPassword,
  submitSandboxPassword,
  typeSandboxPassword,
} from "./sandbox-password.mjs";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const CANCEL = /^Cancel (Subscription|Free Trial)$/;
// An active plan says "Renews <date>"; a cancelled one says "Expires <date>",
// or on iOS 27 "You have cancelled your subscription." once it has ended.
const CANCELLED =
  /\bExpires\b|will expire|Resubscribe|cancelled your subscription|subscription ended/i;

/** Whether a cancelled notice is the product's own: in the same label, or the text right after its name. */
function showsProductCancelled(nodes, productPattern) {
  const texts = nodes.filter((node) => node.type === "StaticText");
  return (
    nodes.some(
      ({ label }) => CANCELLED.test(label) && productPattern.test(label),
    ) ||
    texts.some(
      ({ label }, index) =>
        CANCELLED.test(label) &&
        index > 0 &&
        productPattern.test(texts[index - 1].label),
    )
  );
}

/** What the subscription UI shows now. Pure, for tests. */
export function classifyManageScreen(nodes, productPattern = /Premium/) {
  const buttons = nodes.filter(
    (node) => node.type === "Button" && node.enabled,
  );
  // Passwords offers to save what the sign-in prompt was given.
  const notNow = buttons.find((node) => node.label === "Not Now");
  if (notNow) return { state: "save-password", button: notNow };
  const confirm = buttons.find((node) => node.label === "Confirm");
  if (
    confirm &&
    nodes.some((node) => /cancel/i.test(node.label) && node.type !== "Button")
  )
    return { state: "confirm", button: confirm };
  const cancel = buttons.find((node) => CANCEL.test(node.label));
  if (cancel) return { state: "details", button: cancel };
  const field = nodes.find((node) => node.type === "SecureTextField");
  if (field) {
    return {
      state: "password",
      field,
      // The sign-in sheet shows the account in a disabled field above the password.
      account: nodes.find(
        (node) => node.type === "TextField" && node.value.includes("@"),
      )?.value,
      button: buttons.find(
        (node) => node.label === "Confirm" || node.label === "Sign In",
      ),
    };
  }
  if (nodes.some((node) => CANCELLED.test(node.label)))
    return {
      state: "cancelled",
      // Whether this is the product, with no plan of it still renewing.
      product:
        showsProductCancelled(nodes, productPattern) &&
        !nodes.some((node) => /\bRenews\b/i.test(node.label)),
    };
  const row = nodes.find(
    (node) =>
      (node.type === "Cell" || node.type === "Button") &&
      productPattern.test(node.label) &&
      !/Expired/i.test(node.label),
  );
  if (row) return { state: "list", button: row };
  return { state: "none" };
}

/**
 * mode "purchase" types the keychain password if the store asks for the
 * sandbox account's; any other mode stops there. Returns { outcome:
 * "cancelled" | "stopped-at-password" | "not-sandbox" |
 * "password-not-entered" | "password-rejected" | "not-found", steps }.
 * `mayBeCancelled` says an earlier attempt may have cancelled it already.
 */
export async function cancelSubscription(
  wda,
  {
    mode,
    sandboxAccount,
    mayBeCancelled = false,
    timeoutMs = 90_000,
    log = () => {},
  },
) {
  const steps = [];
  const note = (step) => {
    steps.push(step);
    log(step);
  };
  const deadline = Date.now() + timeoutMs;
  let sawCancel = false;
  let typed = false;
  while (Date.now() < deadline) {
    const screen = classifyManageScreen(flatten(await wda.tree()));
    if (
      screen.state === "cancelled" &&
      (sawCancel || (mayBeCancelled && screen.product))
    ) {
      note("subscription shows it is cancelled");
      return { outcome: "cancelled", steps };
    }
    if (screen.state === "password") {
      if (mode !== "purchase") {
        note("password prompt reached; leaving without typing");
        return { outcome: "stopped-at-password", steps };
      }
      const account = screen.account?.toLowerCase();
      if (!account || account !== sandboxAccount?.toLowerCase()) {
        note("password prompt is not for the Sandbox Apple Account; leaving");
        return { outcome: "not-sandbox", steps };
      }
      if (typed) {
        note("password prompt came back after signing in");
        return { outcome: "password-rejected", steps };
      }
      note("password prompt: typing from keychain");
      await typeSandboxPassword(wda, screen.field);
      await sleep(1000);
      const after = classifyManageScreen(flatten(await wda.tree()));
      if (!holdsSandboxPassword(after.field)) {
        note("password field did not take the text");
        return { outcome: "password-not-entered", steps };
      }
      typed = true;
      note(
        `password prompt: ${await submitSandboxPassword(wda, after.button)}`,
      );
    } else if (screen.button) {
      if (screen.state === "details" || screen.state === "confirm")
        sawCancel = true;
      note(`${screen.state}: tap ${screen.button.label.split("\n")[0]}`);
      await wda.tapNode(screen.button);
    }
    await sleep(2000);
  }
  note("no active subscription to cancel was found");
  return { outcome: "not-found", steps };
}
