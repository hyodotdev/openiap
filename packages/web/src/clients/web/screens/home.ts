import {
  BILLING_ROUTE_LABEL,
  EXAMPLE_FLOWS,
  errorText,
} from "../../../core/example-flows.ts";
import { h } from "../dom.ts";
import { loadCatalog, storefrontReason, type App } from "../purchase-parts.ts";

/** The flow menu, with which provider and channel this build buys through. */
export function home(app: App): HTMLElement[] {
  const { shop, catalog } = app;
  const subtitle = h("p", { class: "subtitle" });
  const paint = (): void => {
    const { storeId, channel, billingRoute } = shop.descriptor;
    subtitle.textContent = [
      "Start with the catalog or try a purchase.",
      `Provider: ${storeId === "unknown" ? "…" : storeId}.`,
      `Channel: ${channel}.`,
      `Billing: ${BILLING_ROUTE_LABEL[billingRoute]}.`,
      `Purchases belong to ${shop.owner}.`,
      `Storefront: unavailable (${storefrontReason(app).short}).`,
      ...(catalog.state === "failed"
        ? [`Product loading failed: ${errorText(catalog.error)}`]
        : []),
    ].join(" ");
  };
  const loading = loadCatalog(app);
  paint();
  void loading.then(paint);
  return [
    h("header", { class: "header" }, h("h1", {}, "Choose a flow"), subtitle),
    h(
      "nav",
      { class: "menu" },
      ...EXAMPLE_FLOWS.map((flow) =>
        h(
          "a",
          { class: "menu-item", href: `#/${flow.id}` },
          h(
            "span",
            { class: "icon", style: `background:${flow.accentColor}` },
            flow.icon,
          ),
          h(
            "span",
            {},
            h("strong", {}, flow.title),
            h("small", {}, flow.subtitle),
          ),
          h("span", { class: "chevron" }, "›"),
        ),
      ),
    ),
  ];
}
