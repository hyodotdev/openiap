import { errorText } from "../../../core/example-flows.ts";
import { button, h, header, redraw } from "../dom.ts";
import {
  confirmationSettings,
  connection,
  latestActivity,
  loadCatalog,
  productCard,
  productError,
  purchaseEntry,
  purchaseSteps,
  storefrontRow,
  takeReturningAttempt,
  type App,
} from "../purchase-parts.ts";
import { newestRead } from "../purchase-flow.ts";
import type { PurchaseOutcome, ShopProduct } from "../shops.ts";

/** Buys a one-time product, verifies the payment, then finishes it. */
export function purchaseFlow(app: App): HTMLElement[] {
  const { shop, hosted, catalog, flow, purchaseWork } = app;
  const steps = purchaseSteps(app);
  const activity = latestActivity("Latest Status");
  const connected = connection(app);
  const howTo = h("ol");
  const productCount = h("p", { class: "muted" });
  const productList = h("div", { id: "available-products" });
  const purchaseCount = h("p", { class: "muted" });
  const purchaseList = h("div", { id: "available-purchases" });
  let owned = new Set<string>();

  const productCards = (): HTMLElement[] => {
    const all = catalog.products.filter((p) => p.type !== "subscription");
    const visible = all.filter(
      (p) => !(p.type === "non-consumable" && owned.has(p.id)),
    );
    const allOwned = !visible.length && all.length > 0;
    productCount.textContent = visible.length
      ? `${visible.length} product(s) available`
      : allOwned
        ? "All non-consumable products already purchased"
        : "No products";
    if (!visible.length)
      return [
        h(
          "p",
          { class: "empty" },
          allOwned
            ? "All available non-consumable products have already been purchased."
            : hosted
              ? "No products available. Check the checkout server's catalog."
              : "No products available. Please check your app store configuration.",
        ),
      ];
    return visible.map((product) => {
      const buy = button(
        purchaseWork.running ? "Processing..." : "Purchase",
        { class: "primary", "data-action": "purchase" },
        () =>
          void purchase(product, (onProcessing) =>
            shop.purchase(product.id, onProcessing),
          ),
      );
      buy.disabled = purchaseWork.running;
      return productCard(product, buy);
    });
  };

  const renderProducts = (): void => {
    if (catalog.state === "loaded") {
      redraw(productList, ...productCards());
      return;
    }
    const loading = catalog.state === "loading";
    productCount.textContent = loading ? "Loading products..." : "";
    redraw(productList, !loading && productError(app, () => void load()));
  };

  const beginRead = newestRead();
  const refresh = async (): Promise<void> => {
    const isNewest = beginRead();
    try {
      const [ids, purchases] = await Promise.all([
        shop.owned(),
        shop.availablePurchases(),
      ]);
      if (!isNewest()) return;
      activity.readProblem("");
      owned = new Set(ids);
      const oneTime = purchases.filter((p) => p.productType !== "subscription");
      purchaseCount.textContent = oneTime.length
        ? `${oneTime.length} stored purchase(s)`
        : "Purchase a non-consumable to view it here";
      redraw(
        purchaseList,
        ...oneTime.map((p) => purchaseEntry(app, p, activity.status, refresh)),
        !oneTime.length &&
          h(
            "p",
            { class: "empty" },
            "No saved purchases yet. Complete a non-consumable purchase to see it listed here.",
          ),
      );
    } catch (error) {
      if (!isNewest()) return;
      activity.readProblem(`Refresh failed: ${errorText(error)}`);
    }
    renderProducts();
  };

  // A purchase started on an earlier visit to this screen reports here from now on, and its end reads the purchases again.
  purchaseWork.showOn({
    ...steps,
    ...activity,
    changed: () => (purchaseWork.running ? renderProducts() : refresh()),
  });
  if (purchaseWork.running)
    activity.status("A purchase is still being processed...");

  /** `product` is null for a checkout that returned to the page. */
  const purchase = (
    product: ShopProduct | null,
    start: (onProcessing: () => void) => Promise<PurchaseOutcome>,
  ): Promise<void> =>
    purchaseWork.run(() =>
      flow.buy(
        product,
        start,
        "Purchase verified. Access granted.",
        purchaseWork.screen,
      ),
    );

  /** Asks again about a checkout that came back unsettled; null when there is none. */
  const resumeReturn = (): Promise<void> | null => {
    const returning = takeReturningAttempt(app);
    return returning && purchase(null, returning);
  };

  /** Loads the catalog and shows what it says about the provider. */
  const load = async (): Promise<void> => {
    const paint = (): void => {
      connected.paint();
      howTo.replaceChildren(...shop.howTo().map((step) => h("li", {}, step)));
    };
    const loading = loadCatalog(app);
    paint();
    renderProducts();
    await loading;
    paint();
    await (resumeReturn() ??
      flow.recoverUnfinished(activity.status).then(refresh));
  };
  void load();

  return [
    header(
      "Pay, verify, finish",
      "Buy a one-time product, verify the payment, then finish the transaction.",
    ),
    h(
      "div",
      { class: "content" },
      steps.element,
      confirmationSettings(app),
      connected.element,
      h("h2", {}, "Available Products"),
      productCount,
      productList,
      storefrontRow(app),
      h("h2", {}, "Available Purchases"),
      purchaseCount,
      purchaseList,
      button(
        "Refresh available purchases",
        { class: "outline block", id: "refresh-purchases" },
        () => void (resumeReturn() ?? refresh()),
      ),
      activity.element,
      h("div", { class: "instructions" }, h("h3", {}, "How to test:"), howTo),
    ),
  ];
}
