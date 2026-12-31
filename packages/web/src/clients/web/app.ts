import {
  EXAMPLE_FLOWS,
  errorText,
  isAccountId,
  unsupportedReason,
} from "../../core/example-flows.ts";
import { loadIapkitConfig, savedMethod } from "./iapkit.ts";
import { ACCOUNT_RULE, titleOf, type App } from "./purchase-parts.ts";
import { PurchaseFlow, RunningWork } from "./purchase-flow.ts";
import { allProducts } from "./screens/all-products.ts";
import { appOwnership } from "./screens/app-ownership.ts";
import { availablePurchases } from "./screens/available-purchases.ts";
import { home } from "./screens/home.ts";
import { purchaseFlow } from "./screens/purchase-flow.ts";
import { subscriptionFlow } from "./screens/subscription-flow.ts";
import { unsupported } from "./screens/unsupported.ts";
import { ShellBridge } from "./shell-bridge.ts";
import { openShop } from "./shops.ts";

// Web example: the same flow menu and screens as the framework example apps (libraries/expo-iap/example); in the Windows and Linux example apps it buys through their native bridge.
const params = new URLSearchParams(location.search);
const accountId = params.get("account") ?? "dev-account";
const attemptId = params.get("attempt");
const screen = document.getElementById("screen")!;
const pageTitle = document.title;
if (!isAccountId(accountId)) {
  screen.textContent = `The account in this page's address is not valid. ${ACCOUNT_RULE}`;
  throw new Error("invalid account in the address");
}

// Only the shell's channel is awaited here; each screen loads the catalog itself, so a failed load never blanks the app.
const shop = await openShop(accountId).catch((error: unknown) => {
  screen.textContent = `The app could not open its shop: ${errorText(error)}`;
  throw error;
});
const hosted = shop.descriptor.capabilities.purchaseUi === "hosted-checkout";
const iapkit = await loadIapkitConfig(ShellBridge.detect());

const app: App = {
  shop,
  hosted,
  accountId,
  iapkit,
  method: savedMethod(iapkit.config),
  flow: new PurchaseFlow({
    shop,
    hosted,
    iapkitConfig: iapkit.config,
    method: () => app.method,
    titleOf: (productId) => titleOf(app, productId),
  }),
  purchaseWork: new RunningWork(),
  subscriptionWork: new RunningWork(),
  catalog: { state: "loading", products: [], error: null },
  returning: attemptId
    ? { attemptId, left: params.get("result") === "cancel" }
    : null,
};

// The hash only selects among these fixed screens; it never names the function to call (#/constructor shows home).
function screenFor(id: string): HTMLElement[] {
  const flow = EXAMPLE_FLOWS.find((entry) => entry.id === id);
  const reason = flow ? unsupportedReason(flow, shop.descriptor) : null;
  if (flow && reason) return unsupported(app, flow, reason);
  switch (id) {
    case "all-products":
      return allProducts(app);
    case "purchase-flow":
      return purchaseFlow(app);
    case "subscription-flow":
      return subscriptionFlow(app);
    case "available-purchases":
      return availablePurchases(app);
    case "app-ownership":
      return appOwnership(app);
    default:
      return home(app);
  }
}

function render(): void {
  screen.replaceChildren(...screenFor(location.hash.replace(/^#\/?/, "")));
  document.title = `${screen.querySelector("h1")?.textContent} · ${pageTitle}`;
  scrollTo(0, 0);
}

addEventListener("hashchange", () => {
  render();
  // The link that led here is gone, so the keyboard and a screen reader start at the new heading.
  const heading = screen.querySelector("h1");
  heading?.setAttribute("tabindex", "-1");
  heading?.focus({ preventScroll: true });
});
render();
