import { errorText } from "../../../core/example-flows.ts";
import {
  button,
  formatDate,
  h,
  header,
  redraw,
  section,
  setBusy,
  type Child,
} from "../dom.ts";
import {
  connection,
  loadCatalog,
  purchaseEntry,
  storefrontRow,
  subscriptionDetails,
  type App,
} from "../purchase-parts.ts";
import { newestRead, type Report } from "../purchase-flow.ts";
import type { ShopPurchase, ShopSubscription } from "../shops.ts";

const DAY_MS = 86_400_000;

/** Keeps one purchase per product, the latest, as the framework examples' Available Purchases does. */
function latestPerProduct(purchases: ShopPurchase[]): ShopPurchase[] {
  const latest = new Map<string, ShopPurchase>();
  for (const purchase of purchases) {
    const kept = latest.get(purchase.productId);
    if (!kept || purchase.transactionDate > kept.transactionDate)
      latest.set(purchase.productId, purchase);
  }
  return [...latest.values()];
}

/** A subscription that opens its details; only text-level elements may stand in a button. */
function subscriptionCard(sub: ShopSubscription): HTMLElement {
  const daysLeft =
    sub.expiresAt === undefined
      ? null
      : Math.max(0, Math.ceil((sub.expiresAt - Date.now()) / DAY_MS));
  const row = (label: string, value: string): Child[] => [
    h("span", { class: "muted" }, label),
    h("strong", {}, value),
  ];
  const card = h(
    "button",
    { class: "active-subscription", "data-subscription": sub.productId },
    h(
      "span",
      { class: "row" },
      h("strong", {}, sub.productId),
      h("span", { class: "pill ok-pill" }, "✅ Active"),
    ),
    h(
      "span",
      { class: "rows" },
      ...row(
        "Expires:",
        `${formatDate(sub.expiresAt)}${daysLeft !== null && daysLeft <= 7 ? " (Soon)" : ""}`,
      ),
      ...row("Environment:", sub.environment),
      ...(daysLeft === null ? [] : row("Days Left:", `${daysLeft} days`)),
    ),
  );
  card.addEventListener("click", () => subscriptionDetails(sub));
  return card;
}

/** Lists what the owner has, and restores it. */
export function availablePurchases(app: App): HTMLElement[] {
  const { shop, flow } = app;
  const connected = connection(app);
  const subscriptionList = h("div", { id: "active-subscriptions" });
  const purchaseList = h("div", { id: "available-list" });
  const empty = h("div", { id: "purchase-status" });
  const loadStatus = h("p", { id: "load-status", class: "muted" });
  const restoreStatus = h("p", { id: "restore-status", class: "muted" });
  const recoveryStatus = h("p", {
    id: "recovery-status",
    class: "mono",
    role: "status",
  });
  const manageStatus = h("p", { class: "muted" });
  const report: Report = (text, tone) => {
    recoveryStatus.textContent = text;
    recoveryStatus.dataset.tone = tone ?? "";
  };

  const render = (
    subscriptions: ShopSubscription[],
    purchases: ShopPurchase[],
  ): void => {
    redraw(
      subscriptionList,
      subscriptions.length > 0 &&
        section(
          "🔄 Active Subscriptions",
          h("p", { class: "muted" }, "Currently active subscription services"),
          ...subscriptions.map(subscriptionCard),
        ),
    );
    redraw(
      purchaseList,
      purchases.length > 0 &&
        section(
          "💰 Available Purchases",
          h(
            "p",
            { class: "muted" },
            "Non-consumed purchases and active transactions (deduplicated)",
          ),
          ...purchases.map((p) => purchaseEntry(app, p, report, refresh)),
        ),
    );
    redraw(
      empty,
      !subscriptions.length &&
        !purchases.length &&
        section(
          "📋 Purchase Status",
          h(
            "p",
            { class: "empty" },
            "No purchases or active subscriptions found",
          ),
        ),
    );
  };

  const beginRead = newestRead();
  /** Rejects only when the newest read failed; an older one no longer matters. */
  const read = async (): Promise<void> => {
    const isNewest = beginRead();
    try {
      const [subscriptions, purchases] = await Promise.all([
        shop.activeSubscriptions(),
        shop.availablePurchases(),
      ]);
      if (!isNewest()) return;
      loadStatus.textContent = "";
      render(subscriptions, latestPerProduct(purchases));
    } catch (error) {
      if (!isNewest()) return;
      loadStatus.textContent = `Failed to load purchase data: ${errorText(error)}`;
      throw error;
    }
  };
  // A failed read reports itself.
  const refresh = (): Promise<void> => read().catch(() => {});

  const restore = button(
    "Restore Purchases",
    { class: "primary", id: "restore" },
    () => {
      setBusy(restore, true);
      restoreStatus.textContent = "Restoring purchases...";
      // Restore re-queries the owner of the purchases (the server, or the Store's licenses) and finishes what is unfinished.
      flow
        .recoverUnfinished(report)
        .then(async (recovery) => {
          await read();
          restoreStatus.textContent = {
            completed: "Purchases restored.",
            failed:
              "Restore incomplete: not every unfinished purchase was recovered.",
            busy: "Restore incomplete: another purchase is still being processed; try again when it finishes.",
          }[recovery];
        })
        .catch((error: unknown) => {
          restoreStatus.textContent = `Restore failed: ${errorText(error)}`;
        })
        .finally(() => setBusy(restore, false));
    },
  );

  const manage = (): void => {
    shop.manageSubscriptions().then(
      () => (manageStatus.textContent = "Opened."),
      (error: unknown) => (manageStatus.textContent = errorText(error)),
    );
  };

  const load = async (): Promise<void> => {
    // Product titles name the recovered purchases; a failed catalog load only leaves ids.
    const loading = loadCatalog(app);
    connected.paint();
    await loading;
    connected.paint();
    await flow.recoverUnfinished(report);
    await refresh();
  };
  void load();

  return [
    header(
      "Available Purchases",
      `What belongs to ${shop.owner}.`,
      connected.element,
    ),
    h(
      "div",
      { class: "content" },
      subscriptionList,
      purchaseList,
      empty,
      h(
        "div",
        { class: "stack" },
        button(
          "🔄 Refresh Purchases",
          { class: "primary", id: "refresh" },
          () => void refresh(),
        ),
        loadStatus,
        restore,
        restoreStatus,
        recoveryStatus,
      ),
      section(
        "🛠️ Tools",
        storefrontRow(app),
        button(
          "🔗 Manage Subscriptions",
          { class: "primary block", id: "manage-subscriptions" },
          manage,
        ),
        manageStatus,
      ),
    ),
  ];
}
