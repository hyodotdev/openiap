import { h, header, redraw, section } from "../dom.ts";
import {
  connection,
  loadCatalog,
  productCard,
  productError,
  type App,
} from "../purchase-parts.ts";

/** The catalog, to look at; the purchase and subscription screens sell it. */
export function allProducts(app: App): HTMLElement[] {
  const { catalog } = app;
  const connected = connection(app);
  const list = h("div");

  const render = (): void => {
    connected.paint();
    if (catalog.state === "failed") {
      redraw(list, productError(app, load));
      return;
    }
    if (catalog.state === "loading") {
      redraw(list, h("p", { class: "muted" }, "Loading products..."));
      return;
    }
    const oneTime = catalog.products.filter((p) => p.type !== "subscription");
    const subscriptions = catalog.products.filter(
      (p) => p.type === "subscription",
    );
    redraw(
      list,
      section(
        "Products (In-App)",
        h(
          "p",
          { class: "muted" },
          oneTime.length
            ? `${oneTime.length} product(s) loaded`
            : "No products",
        ),
        ...oneTime.map((product) => productCard(product)),
      ),
      section(
        "Subscriptions",
        h(
          "p",
          { class: "muted" },
          subscriptions.length
            ? `${subscriptions.length} subscription(s) loaded`
            : "No subscriptions",
        ),
        ...subscriptions.map((product) => productCard(product)),
      ),
    );
  };

  const load = (): void => {
    const loading = loadCatalog(app);
    render();
    void loading.then(render);
  };
  load();

  return [
    header(
      "Browse the store",
      "Inspect products, prices and offers. To buy, open the purchase demo.",
    ),
    h(
      "div",
      { class: "content" },
      h(
        "a",
        { class: "button primary block", href: "#/purchase-flow" },
        "Open purchase screen",
      ),
      connected.element,
      list,
    ),
  ];
}
