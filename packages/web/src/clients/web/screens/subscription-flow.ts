import { errorText } from "../../../core/example-flows.ts";
import {
  button,
  confirmDialog,
  formatDate,
  h,
  header,
  redraw,
  section,
  setBusy,
  type Child,
} from "../dom.ts";
import {
  confirmationSettings,
  connection,
  latestActivity,
  loadCatalog,
  productDetails,
  productError,
  purchaseSteps,
  subscriptionDetails,
  takeReturningAttempt,
  titleOf,
  type App,
} from "../purchase-parts.ts";
import { newestRead } from "../purchase-flow.ts";
import {
  providerName,
  type PurchaseOutcome,
  type ShopProduct,
  type ShopSubscription,
} from "../shops.ts";

/** What a plan's button says and does now. */
interface PlanAction {
  label: string;
  tone: string;
  /** Why the button is what it is. */
  badge: string | null;
  /** null disables the button. */
  press: (() => Promise<void>) | null;
}

const HOSTED_FEATURES = [
  "Server-confirmed subscription purchases (never the return page)",
  "Upgrade now with proration, downgrade at the renewal date",
  "Cancel at period end and reactivate",
  "Client Protocol ActiveSubscription state and expiry",
  "Subscription management deep link",
];

const STORE_FEATURES = [
  "Subscription purchases through the Microsoft Store sheet",
  "Each plan is a separate Store subscription; no in-app plan change",
  "Cancel and renewal settings on the Microsoft account page",
  "Expiry read from the Store license",
  "Subscription management deep link",
];

function statusRow(label: string, value: Child): HTMLElement {
  return h("div", { class: "status-row" }, h("span", {}, label), value);
}

/** Subscribes, changes plans, cancels, and reactivates. */
export function subscriptionFlow(app: App): HTMLElement[] {
  const { shop, hosted, catalog, flow, subscriptionWork } = app;
  const { setAutoRenew, changeSubscription } = shop;
  const steps = purchaseSteps(app);
  const activity = latestActivity("Latest Activity");
  const connected = connection(app);
  const status = h("div", { id: "subscription-status" });
  const listHeader = h("div", { class: "row section-header" });
  const list = h("div", { id: "available-subscriptions" });
  let active: ShopSubscription[] = [];

  // ---- Changes: one at a time, and each one's end reads the subscriptions again ----

  /** Reports to the screen open when the change ends, which may be a newer one than this. */
  const show = subscriptionWork.screen.status;

  /** Runs a change that ends in one message. */
  const change = (
    failure: string,
    work: () => Promise<string>,
  ): Promise<void> =>
    subscriptionWork.run(async () => {
      try {
        show(await work(), "ok");
      } catch (error) {
        show(`${failure}: ${errorText(error)}`, "error");
      }
    });

  /** `product` is null for a checkout that returned to the page. */
  const subscribe = (
    product: ShopProduct | null,
    start: (onProcessing: () => void) => Promise<PurchaseOutcome>,
  ): Promise<void> =>
    subscriptionWork.run(() =>
      flow.buy(
        product,
        start,
        "Subscription verified. Access granted.",
        subscriptionWork.screen,
      ),
    );

  const cancel = async (
    turnOff: () => Promise<ShopSubscription>,
    current: ShopSubscription,
  ): Promise<void> => {
    const ok = await confirmDialog(
      "Cancel Subscription",
      `Turn off auto-renew for ${titleOf(app, current.productId)}?\n\nAccess stays until ${formatDate(current.expiresAt)}; you can reactivate before then.`,
      "Cancel Auto-Renew",
    );
    if (!ok) return;
    await change("Cancellation failed", async () => {
      const { expiresAt } = await turnOff();
      return `Subscription cancelled. Access lasts until ${formatDate(expiresAt)}.`;
    });
  };

  const reactivate = async (
    turnOn: () => Promise<ShopSubscription>,
  ): Promise<void> => {
    const ok = await confirmDialog(
      "Reactivate Subscription",
      "This subscription is cancelled but still active until expiry. Do you want to reactivate it?",
      "Reactivate",
    );
    if (!ok) return;
    await change("Reactivation failed", async () => {
      await turnOn();
      return "Subscription reactivated. Auto-renew is on.";
    });
  };

  const changePlan = async (
    upgrade: boolean,
    from: ShopSubscription,
    to: ShopProduct,
    switchPlan: () => Promise<ShopSubscription>,
  ): Promise<void> => {
    const plans = `from ${titleOf(app, from.productId)} to ${to.title}`;
    const ok = await (upgrade
      ? confirmDialog(
          "Upgrade Subscription",
          `Upgrade ${plans}?\n\n✅ Takes effect immediately\n💰 The prorated difference is charged now`,
          "Upgrade Now",
        )
      : confirmDialog(
          "Downgrade Subscription",
          `Downgrade ${plans}?\n\n⏰ Takes effect at next renewal date\n📅 Current subscription continues until then`,
          "Downgrade",
        ));
    if (!ok) return;
    await change("Plan change failed", async () => {
      const updated = await switchPlan();
      return updated.pendingProductId
        ? `Downgrade to ${titleOf(app, updated.pendingProductId)} scheduled for ${formatDate(updated.expiresAt)}.`
        : `Upgraded to ${titleOf(app, updated.productId)}. The prorated difference was charged now.`;
    });
  };

  const renew = (
    renewNow: NonNullable<typeof shop.renewNow>,
    before: ShopSubscription,
  ): Promise<void> =>
    change("Renewal failed", async () => {
      show(
        `Waiting for ${providerName(shop.descriptor.storeId)} to renew (up to a few minutes)...`,
      );
      const { subscription } = await renewNow();
      if (!subscription)
        return "The cancelled subscription ended. Access removed.";
      const title = titleOf(app, subscription.productId);
      return before.pendingProductId === subscription.productId
        ? `Renewed as ${title}. The scheduled change is now active.`
        : `Renewed ${title}. Next renewal ${formatDate(subscription.expiresAt)}.`;
    });

  // ---- The current subscriptions ----

  const statusOf = (sub: ShopSubscription, index: number): Child[] => {
    const renews = sub.willRenew;
    return [
      statusRow("Product:", h("strong", {}, sub.productId)),
      statusRow("Expires:", h("strong", {}, formatDate(sub.expiresAt))),
      statusRow(
        "Auto-Renew:",
        h(
          "strong",
          {
            class: renews === undefined ? "" : renews ? "ok" : "warn",
            // The Store can list several subscriptions, and an id names one element.
            ...(index === 0 ? { id: "auto-renew" } : {}),
          },
          renews === undefined
            ? "Unknown; check the store account page"
            : renews
              ? "✅ Enabled"
              : "⚠️ Cancelled",
        ),
      ),
      statusRow("Environment:", h("strong", {}, sub.environment)),
      sub.state === "InGracePeriod" &&
        h(
          "div",
          { class: "billing-issue", id: "billing-issue" },
          h("strong", {}, "⚠️ Billing issue"),
          h(
            "p",
            {},
            "The last renewal payment failed. Access continues during the grace period; update the payment method on the management page.",
          ),
        ),
      sub.pendingProductId &&
        h(
          "div",
          { class: "renewal-box" },
          h("strong", {}, "🔄 Next Renewal"),
          h(
            "p",
            {},
            `Will renew as ${titleOf(app, sub.pendingProductId)} on ${formatDate(sub.expiresAt)}`,
          ),
        ),
    ];
  };

  const manage = (): void => {
    shop.manageSubscriptions().then(
      () =>
        activity.status(
          hosted
            ? "Opened the provider's subscription page."
            : "Opened the Microsoft account subscriptions page.",
        ),
      (error: unknown) =>
        activity.status(
          `Failed to open subscription management: ${errorText(error)}`,
          "error",
        ),
    );
  };

  /** A button that starts a change, disabled while one runs. */
  const changeButton = (
    label: string,
    id: string,
    press: () => void,
  ): HTMLButtonElement => {
    const control = button(label, { class: "outline", id }, press);
    control.disabled = subscriptionWork.running;
    return control;
  };

  const renderStatus = (): void => {
    const [current] = active;
    if (!current) {
      redraw(status);
      return;
    }
    // Known only once the shop is connected, so it is read at each drawing.
    const { renewNow } = shop;
    redraw(
      status,
      section(
        hosted
          ? "Server-verified Subscription Status"
          : "Store-reported Subscription Status",
        h(
          "p",
          { class: "muted" },
          hosted
            ? "The server re-reads each subscription from the provider; access follows its state."
            : "Store ownership is not server verification. Grant access only after successful verification.",
        ),
        h(
          "div",
          { class: "status-card" },
          statusRow("Status:", h("strong", { class: "ok" }, "✅ Active")),
          ...active.flatMap(statusOf),
        ),
        h(
          "div",
          { class: "actions" },
          button(
            "🔄 Refresh Status",
            { class: "outline", id: "refresh-status" },
            recheck,
          ),
          button(
            "⚙️ Manage Subscription",
            { class: "manage", id: "manage-subscription" },
            manage,
          ),
          setAutoRenew &&
            current.willRenew === true &&
            changeButton(
              "⏹️ Cancel Auto-Renew",
              "cancel-subscription",
              () => void cancel(() => setAutoRenew(false), current),
            ),
        ),
        renewNow &&
          h(
            "div",
            { class: "renewal-box sandbox-renewal" },
            h("strong", {}, "🧪 Sandbox renewal"),
            h(
              "p",
              { class: "muted" },
              `Moves the renewal date to now. ${providerName(shop.descriptor.storeId)} then runs it within a few minutes: a real renewal invoice, a scheduled plan change taking effect, or a cancelled subscription ending.`,
            ),
            changeButton(
              "⏩ Renew Now",
              "renew-now",
              () => void renew(renewNow, current),
            ),
          ),
      ),
    );
  };

  // ---- The plans ----

  const tierOf = (productId: string): number =>
    catalog.products.find((p) => p.id === productId)?.subscriptionTier ?? 0;

  /** The one place that decides what a plan's button means. */
  const actionOf = (plan: ShopProduct): PlanAction => {
    const buy: PlanAction = {
      label: "Subscribe",
      tone: "subscribe",
      badge: null,
      press: () =>
        subscribe(plan, (onProcessing) => shop.purchase(plan.id, onProcessing)),
    };
    if (subscriptionWork.running)
      return { ...buy, label: "Processing...", press: null };
    if (active.some((sub) => sub.pendingProductId === plan.id))
      return {
        label: "⏳ Scheduled",
        tone: "scheduled",
        badge: "This change will activate on your next renewal date",
        press: null,
      };
    const own = active.find((sub) => sub.productId === plan.id);
    if (own?.willRenew === false && setAutoRenew)
      return {
        label: "🔄 Reactivate",
        tone: "reactivate",
        badge: null,
        press: () => reactivate(() => setAutoRenew(true)),
      };
    if (own)
      return {
        label: "✅ Subscribed",
        tone: "subscribed",
        badge: null,
        press: null,
      };
    const [current] = active;
    if (!current) return buy;
    if (!changeSubscription)
      // Each Store subscription add-on is its own subscription, so another plan stays purchasable.
      return {
        ...buy,
        badge:
          "A separate Store subscription; cancel the other one on your Microsoft account page.",
      };
    if (current.willRenew === false)
      return {
        ...buy,
        badge: "Reactivate current subscription or wait until it expires",
        press: null,
      };
    const upgrade = tierOf(plan.id) > tierOf(current.productId);
    return {
      label: upgrade ? "⬆️ Upgrade" : "⬇️ Downgrade",
      tone: upgrade ? "upgrade" : "downgrade",
      badge: upgrade ? "Upgrade available" : "Downgrade option",
      press: () =>
        changePlan(upgrade, current, plan, () => changeSubscription(plan.id)),
    };
  };

  const planCard = (plan: ShopProduct): HTMLElement => {
    const own = active.find((sub) => sub.productId === plan.id);
    const { label, tone, badge, press } = actionOf(plan);
    const action = button(
      label,
      { class: `sub-button ${tone}`, "data-action": "subscribe" },
      () => void press?.(),
    );
    action.disabled = !press;
    return h(
      "div",
      { class: "subscription-card", "data-subscription": plan.id },
      h(
        "div",
        { class: "subscription-info" },
        h("strong", {}, plan.title),
        h("p", { class: "muted" }, plan.description),
        h(
          "p",
          {},
          h("span", { class: "sub-price" }, plan.displayPrice),
          " ",
          h(
            "small",
            { class: "muted" },
            `per ${plan.subscriptionPeriod ?? "period"}`,
          ),
        ),
        badge && h("span", { class: "pill upgrade-pill" }, badge),
        own?.willRenew === false &&
          h(
            "span",
            { class: "pill cancelled-pill" },
            "⚠️ Cancelled (active until expiry)",
          ),
      ),
      h(
        "div",
        { class: "subscription-actions" },
        button(
          "ℹ️",
          { class: "info", "aria-label": `Details for ${plan.title}` },
          () => (own ? subscriptionDetails(own) : productDetails(plan)),
        ),
        action,
      ),
    );
  };

  const renderList = (): void => {
    redraw(
      listHeader,
      h("h2", {}, "Available Subscriptions"),
      catalog.state === "loaded" &&
        !active.length &&
        button("Check Status", { class: "link", id: "check-status" }, recheck),
    );
    if (catalog.state === "failed") {
      redraw(list, productError(app, retryLoad));
      return;
    }
    if (catalog.state === "loading") {
      redraw(list, h("p", { class: "muted" }, "Loading products..."));
      return;
    }
    const plans = catalog.products.filter((p) => p.type === "subscription");
    redraw(
      list,
      ...plans.map(planCard),
      !plans.length &&
        h(
          "div",
          { class: "empty" },
          h(
            "p",
            {},
            hosted
              ? "No subscriptions found. Add subscription plans to the checkout server's catalog."
              : "No subscriptions found. Make sure to configure your subscription IDs in your app store.",
          ),
          button(
            "Retry",
            { class: "outline", id: "retry-subscriptions" },
            retryLoad,
          ),
        ),
    );
  };

  // ---- Reading ----

  const headerRefresh = button(
    "🔄",
    {
      class: "icon-button",
      id: "header-refresh",
      "aria-label": "Refresh subscription status",
    },
    () => recheck(),
  );

  const beginRead = newestRead();
  // A read started before a change must not hide it, so every call reads again and only the newest answer counts.
  const refresh = async (): Promise<void> => {
    const isNewest = beginRead();
    setBusy(headerRefresh, true);
    headerRefresh.textContent = "…";
    try {
      const subscriptions = await shop.activeSubscriptions();
      if (!isNewest()) return;
      activity.readProblem("");
      active = subscriptions;
    } catch (error) {
      if (!isNewest()) return;
      activity.readProblem(
        `Subscription status check failed: ${errorText(error)}`,
      );
    }
    setBusy(headerRefresh, false);
    headerRefresh.textContent = "🔄";
    renderStatus();
    renderList();
  };

  /** Asks again about a checkout that came back unsettled; null while another change runs or when there is none. */
  const resumeReturn = (): Promise<void> | null => {
    const returning = subscriptionWork.running
      ? null
      : takeReturningAttempt(app);
    return returning && subscribe(null, returning);
  };

  const recheck = (): void => void (resumeReturn() ?? refresh());

  /** Loads the catalog and shows what it says about the provider. */
  const load = async (): Promise<void> => {
    const loading = loadCatalog(app);
    connected.paint();
    renderList();
    await loading;
    connected.paint();
  };

  const retryLoad = (): void => void load().then(refresh);

  // A change started on an earlier visit to this screen reports here from now on, and its end reads the state again.
  subscriptionWork.showOn({
    ...steps,
    ...activity,
    changed: () => {
      if (!subscriptionWork.running) return refresh();
      renderStatus();
      renderList();
    },
  });
  if (subscriptionWork.running)
    activity.status("A subscription change is still running...");
  void load().then(
    () =>
      resumeReturn() ?? flow.recoverUnfinished(activity.status).then(refresh),
  );

  return [
    header(
      "Subscription Flow",
      hosted
        ? "Hosted-checkout billing with a payment provider. App-account access is handled by your backend."
        : "Store billing and offers. App-account access is handled by your backend.",
      headerRefresh,
      connected.element,
    ),
    h(
      "div",
      { class: "content" },
      steps.element,
      confirmationSettings(app),
      status,
      listHeader,
      list,
      activity.element,
      h(
        "div",
        { class: "info-section" },
        h("h3", {}, "🔄 Key Features Demonstrated"),
        h(
          "ul",
          {},
          ...(hosted ? HOSTED_FEATURES : STORE_FEATURES).map((item) =>
            h("li", {}, item),
          ),
        ),
      ),
    ),
  ];
}
