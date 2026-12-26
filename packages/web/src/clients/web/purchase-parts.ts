import { errorText, isAccountId } from "../../core/example-flows.ts";
import { button, formatDate, h, rows, setBusy, showDialog } from "./dom.ts";
import {
  METHOD_LABEL,
  availableMethods,
  saveMethod,
  type IapkitSetup,
  type VerificationMethod,
} from "./iapkit.ts";
import {
  resumeReturned,
  type Progress,
  type PurchaseFlow,
  type Report,
  type RunningWork,
  type StepState,
  type WorkScreen,
} from "./purchase-flow.ts";
import type {
  PurchaseOutcome,
  Shop,
  ShopProduct,
  ShopPurchase,
  ShopSubscription,
} from "./shops.ts";

// What the screens share: the open shop with its catalog, and the pieces more than one screen shows.

/** Everything a screen works with; `app.ts` builds the one there is. */
export interface App {
  readonly shop: Shop;
  /** Hosted checkout through the sample server, as opposed to the Microsoft Store. */
  readonly hosted: boolean;
  readonly accountId: string;
  readonly iapkit: IapkitSetup;
  /** The receipt verification picked now. */
  method: VerificationMethod;
  /** Verify, finish, recovery, and the one-purchase-at-a-time lock. */
  readonly flow: PurchaseFlow;
  /** The one-time purchase, and the subscription change, that runs now. */
  readonly purchaseWork: RunningWork;
  readonly subscriptionWork: RunningWork;
  /** The catalog as last loaded; `loadCatalog` keeps it. */
  catalog: {
    state: "loading" | "loaded" | "failed";
    products: ShopProduct[];
    error: unknown;
  };
  /** Web only: the attempt whose checkout returned to this page; `left` when the buyer backed out of it. */
  returning: { attemptId: string; left: boolean } | null;
}

/** A piece drawn again when what it shows has changed. */
interface Painted {
  element: HTMLElement;
  paint: () => void;
}

export const ACCOUNT_RULE =
  "An app account is 1 to 64 letters, digits, dots, hyphens or underscores.";

/** Never rejects: the outcome is `app.catalog`. The shop loads it once and tries again after a failure. */
export async function loadCatalog(app: App): Promise<void> {
  const { catalog } = app;
  catalog.state = "loading";
  try {
    catalog.products = await app.shop.loadProducts();
    catalog.state = "loaded";
  } catch (error) {
    catalog.error = error;
    catalog.state = "failed";
  }
}

export function titleOf(app: App, productId: string): string {
  return (
    app.catalog.products.find((p) => p.id === productId)?.title ?? productId
  );
}

/** Whether the shop answered, and which provider it named; paint it again once the catalog load ends. */
export function connection(app: App): Painted {
  const state = h("strong");
  const names = h("span", { class: "muted" });
  const paint = (): void => {
    const { storeId, channel } = app.shop.descriptor;
    const loaded = app.catalog.state === "loaded";
    state.className = loaded ? "ok" : "";
    state.textContent = {
      loading: "Connecting…",
      loaded: "✅ Connected",
      failed: "Not connected",
    }[app.catalog.state];
    // A hosted shop has no provider until its catalog loads.
    names.textContent = ` · ${storeId === "unknown" && !loaded ? "" : `${storeId} · `}${channel}`;
  };
  paint();
  return {
    element: h(
      "p",
      { class: "connection" },
      h(
        "span",
        { class: "muted" },
        app.hosted ? "Payment provider connection: " : "Store Connection: ",
      ),
      state,
      names,
    ),
    paint,
  };
}

/** Why no channel here reads a storefront. */
export function storefrontReason(app: App): { short: string; long: string } {
  return app.hosted
    ? {
        short: "the provider picks the country at checkout",
        long: "Hosted checkout picks the buyer's country on the provider's page, so the app has no storefront to read.",
      }
    : {
        short: "the Store bridge does not read the market",
        long: "The Windows example's Store bridge does not read the signed-in account's market.",
      };
}

/** "Storefront:" as the framework examples show it, with why this channel has none. */
export function storefrontRow(app: App): HTMLElement {
  return h(
    "div",
    { class: "storefront", id: "storefront" },
    h(
      "p",
      {},
      h("span", { class: "muted" }, "Storefront: "),
      h("strong", {}, "Unavailable"),
    ),
    h("p", { class: "muted small" }, storefrontReason(app).long),
  );
}

/** "Product loading failed: …" inside the screen, with a retry, like the framework examples. */
export function productError(app: App, retry: () => void): HTMLElement {
  return h(
    "div",
    { class: "error-box", id: "product-error", role: "alert" },
    h("p", {}, `Product loading failed: ${errorText(app.catalog.error)}`),
    button("Retry", { class: "outline", "data-action": "retry" }, retry),
  );
}

// ---- Products and purchases ----

export function productDetails(product: ShopProduct): void {
  showDialog(
    "Product Details",
    rows([
      ["Product ID:", product.id],
      ["Title:", product.title],
      ["Description:", product.description],
      ["Price:", product.displayPrice],
      ["Currency:", product.currency],
      ["Type:", product.type],
      product.subscriptionPeriod !== undefined && [
        "Period:",
        product.subscriptionPeriod,
      ],
    ]),
  );
}

export function subscriptionDetails(subscription: ShopSubscription): void {
  showDialog(
    "Subscription Details",
    rows([
      ["Product ID", subscription.productId],
      ["Transaction ID", subscription.transactionId],
      ["Active", String(subscription.active)],
      ["Auto Renew", String(subscription.willRenew ?? "unknown")],
      ["Environment", subscription.environment],
      ["Expires", formatDate(subscription.expiresAt)],
      subscription.state !== undefined && ["State", subscription.state],
      subscription.pendingProductId !== undefined && [
        "Will renew as",
        `${subscription.pendingProductId} on ${formatDate(subscription.expiresAt)}`,
      ],
    ]),
    h("pre", { class: "json" }, JSON.stringify(subscription, null, 2)),
  );
}

function purchaseDetails(purchase: ShopPurchase): void {
  showDialog(
    "Purchase Details",
    rows([
      ["Product ID", purchase.productId],
      ["Transaction ID", purchase.id],
      ["Type", purchase.productType],
      ["Store", purchase.store],
      [
        "Date",
        purchase.transactionDate
          ? new Date(purchase.transactionDate).toLocaleString()
          : "—",
      ],
      ["State", purchase.purchaseState],
      ["Quantity", purchase.quantity ? String(purchase.quantity) : "Unknown"],
      ["Finished", String(purchase.isFinished)],
      ["Auto Renew", String(purchase.isAutoRenewing)],
    ]),
    h("pre", { class: "json" }, JSON.stringify(purchase, null, 2)),
  );
}

const KIND_LABEL: Record<ShopProduct["type"], string> = {
  consumable: "Consumable product",
  "non-consumable": "Non-consumable product",
  subscription: "Subscription",
};

/** A product with its price, a Details button, and `actions` before that. */
export function productCard(
  product: ShopProduct,
  ...actions: HTMLElement[]
): HTMLElement {
  return h(
    "div",
    { class: "product-card", "data-product": product.id },
    h("span", { class: "kind" }, KIND_LABEL[product.type]),
    h("strong", { class: "product-title" }, product.title),
    product.description && h("p", { class: "muted" }, product.description),
    h(
      "span",
      { class: "price" },
      product.subscriptionPeriod
        ? `${product.displayPrice} per ${product.subscriptionPeriod}`
        : product.displayPrice,
    ),
    h(
      "div",
      { class: "actions" },
      ...actions,
      button("Details", { "data-action": "details" }, () =>
        productDetails(product),
      ),
    ),
  );
}

/** A purchase that opens its details. */
function purchaseRow(purchase: ShopPurchase): HTMLElement {
  const row = h(
    "button",
    {
      class: "purchase-row",
      "data-purchase": purchase.id,
      "data-purchase-product": purchase.productId,
    },
    h(
      "span",
      {},
      h("strong", {}, purchase.productId),
      h("small", {}, `Transaction: ${purchase.id || "N/A"}`),
    ),
    purchase.isFinished
      ? h("span", { class: "badge" }, purchase.store)
      : h("span", { class: "badge unfinished" }, "Unfinished"),
  );
  row.addEventListener("click", () => purchaseDetails(purchase));
  return row;
}

/** A purchase row with "Finish", which verifies and finishes an unfinished purchase again, or "Verify" for an owned Store add-on. */
export function purchaseEntry(
  app: App,
  purchase: ShopPurchase,
  report: Report,
  done: () => void | Promise<void>,
): HTMLElement {
  const row = purchaseRow(purchase);
  // A Store license is already finished, so its receipt is verified again from the row; the server confirms hosted purchases itself.
  const canVerifyOwned =
    !app.hosted &&
    availableMethods(app.iapkit.config).some((method) => method !== "ignore");
  const actions = purchase.isFinished
    ? canVerifyOwned && ["Verify", "Verifying...", "verify"]
    : ["Finish", "Finishing...", "finish"];
  if (!actions) return row;
  const [label, running, action] = actions;
  const retry = button(
    label,
    { class: "outline", "data-action": action },
    () => {
      setBusy(retry, true);
      retry.textContent = running;
      void app.flow
        .retry(purchase, report)
        .then(done)
        .finally(() => {
          setBusy(retry, false);
          retry.textContent = label;
        });
    },
  );
  return h(
    "div",
    { class: "purchase-entry", "data-purchase": purchase.id },
    row,
    retry,
  );
}

// ---- The running purchase ----

const STEP_LABEL: Record<StepState, string> = {
  idle: "Not observed",
  running: "Running",
  done: "Completed",
  waiting: "Waiting",
  failed: "Needs retry",
  skipped: "Skipped",
};

const HOSTED_STAGES = [
  {
    owner: "CHECKOUT",
    title: "Hosted checkout",
    detail:
      "The provider's checkout page takes the payment. Returning to the app is not proof of payment.",
  },
  {
    owner: "YOUR SERVER + IAPKIT",
    title: "Backend decision",
    detail:
      "The server re-reads the payment from the provider, checks the account binding and grants once. With IAPKit selected, IAPKit also re-reads the checkout.",
  },
  {
    owner: "SERVER",
    title: "Finish transaction",
    detail:
      "The app finishes the verified purchase: a consumable is consumed, anything else acknowledged.",
  },
];

const STORE_STAGES = [
  {
    owner: "STORE",
    title: "Store purchase",
    detail:
      "The Store sheet returns a purchase. A Store-reported purchase is not server verification.",
  },
  {
    owner: "APP + IAPKIT",
    title: "Verify the receipt",
    detail:
      "IAPKit reads the purchase from the Microsoft Store with the account's Store ID keys. With None (Skip), nothing verifies it.",
  },
  {
    owner: "SDK → STORE",
    title: "Finish transaction",
    detail:
      "A consumable is reported as fulfilled so the Store sells it again.",
  },
];

/** The "Purchase steps" card: who handles each step, highlighted only when the app observes it. */
export function purchaseSteps(
  app: App,
): Progress & Pick<WorkScreen, "reset"> & { element: HTMLElement } {
  const stages = app.hosted ? HOSTED_STAGES : STORE_STAGES;
  const states: StepState[] = ["idle", "idle", "idle"];
  const badges = stages.map(() => h("span", { class: "step-state" }));
  const items = stages.map((stage, index) =>
    h(
      "li",
      { class: "step", "data-step": String(index) },
      h("small", {}, stage.owner),
      h("strong", {}, stage.title),
      badges[index],
      h("p", { class: "muted" }, stage.detail),
    ),
  );
  const caption = h(
    "p",
    { class: "caption" },
    "Steps highlight only when the app observes them.",
  );
  const summary = h(
    "small",
    { class: "muted" },
    "See who handles each step before you buy.",
  );
  const body = h("ol", { class: "steps" }, ...items);
  const toggle = button("Hide", { class: "link" }, () => {
    body.hidden = !body.hidden;
    toggle.textContent = body.hidden ? "Show" : "Hide";
  });
  const paint = (): void =>
    states.forEach((state, index) => {
      items[index].dataset.state = state;
      badges[index].textContent = STEP_LABEL[state];
    });
  paint();
  return {
    element: h(
      "div",
      { class: "card steps-card", id: "purchase-steps" },
      h(
        "div",
        { class: "row" },
        h("span", {}, h("strong", {}, "Purchase steps"), h("br"), summary),
        toggle,
      ),
      body,
      caption,
    ),
    set: (step, state) => {
      states[step] = state;
      summary.textContent = `${stages[step].title} · ${STEP_LABEL[state]}`;
      paint();
    },
    note: (text) => {
      caption.textContent = text;
    },
    reset: () => {
      states.fill("idle");
      paint();
    },
  };
}

/** "Latest Status" / "Latest Purchase" / "📋 Copy Message". */
export function latestActivity(title: string): Pick<
  WorkScreen,
  "status" | "purchase"
> & {
  element: HTMLElement;
  /** Why the newest read failed, on a line of its own so that it hides no purchase error; "" once a read works. */
  readProblem: (problem: string) => void;
} {
  const text = h("p", { id: "latest-status", class: "mono", role: "status" });
  const readError = h("p", {
    id: "read-problem",
    class: "mono",
    role: "status",
    "data-tone": "error",
  });
  const latest = h("div", { id: "latest-purchase" });
  const copy = button("📋 Copy Message", { class: "outline" }, () => {
    navigator.clipboard
      .writeText(
        [text.textContent, readError.textContent].filter(Boolean).join("\n"),
      )
      .then(() => (copy.textContent = "Copied"))
      .catch(() => (copy.textContent = "Copy failed"));
  });
  const element = h(
    "div",
    { class: "result-card", hidden: "" },
    h("h3", {}, title),
    text,
    readError,
    latest,
    copy,
  );
  return {
    element,
    status: (value, tone) => {
      element.hidden = false;
      text.textContent = value;
      text.dataset.tone = tone ?? "";
      copy.textContent = "📋 Copy Message";
    },
    readProblem: (problem) => {
      readError.textContent = problem;
      element.hidden =
        !problem && !text.textContent && !latest.childElementCount;
    },
    purchase: (purchase) => {
      element.hidden = false;
      latest.replaceChildren(
        h("small", { class: "muted" }, "Latest Purchase"),
        purchaseRow(purchase),
      );
    },
  };
}

/** Web checkout comes back to the screen with ?attempt=; only the server decides what happened. Returns how to pick the attempt up, again after an end that did not settle it. */
export function takeReturningAttempt(
  app: App,
): ((onProcessing: () => void) => Promise<PurchaseOutcome>) | null {
  const { returning } = app;
  const resume = app.shop.resume?.bind(app.shop);
  if (!returning || !resume || app.flow.running) return null;
  app.returning = null;
  return (onProcessing) =>
    resumeReturned(
      () => resume(returning.attemptId, onProcessing, returning.left),
      // Until the attempt settles, the parameters stay so that a reload resumes it.
      () =>
        history.replaceState(
          null,
          "",
          `/?account=${encodeURIComponent(app.accountId)}${location.hash}`,
        ),
      () => (app.returning = returning),
    );
}

// ---- Settings ----

/** Receipt verification, as the framework examples' picker names it, kept across launches. */
function verificationPicker(app: App): HTMLElement {
  const methods = availableMethods(app.iapkit.config);
  const select = h(
    "select",
    { id: "verification-method" },
    ...methods.map((method) =>
      h("option", { value: method }, METHOD_LABEL[method]),
    ),
  );
  select.selectedIndex = methods.indexOf(app.method);
  select.addEventListener("change", () => {
    app.method = methods[select.selectedIndex];
    saveMethod(app.method);
  });
  return h(
    "label",
    { class: "row picker" },
    h("span", {}, "Receipt verification"),
    select,
  );
}

/** Hosted checkout only: the sample server's development account, which owns the purchases. */
function accountField(app: App): HTMLElement {
  const input = h("input", {
    id: "account",
    value: app.accountId,
    autocomplete: "off",
    spellcheck: "false",
  });
  input.addEventListener("input", () => input.setCustomValidity(""));
  const form = h(
    "form",
    { class: "row picker" },
    h("label", { for: "account" }, "App account"),
    input,
    h("button", { type: "submit" }, "Switch"),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const next = input.value.trim();
    if (!isAccountId(next)) {
      input.setCustomValidity(ACCOUNT_RULE);
      input.reportValidity();
    } else if (next !== app.accountId)
      location.assign(`/?account=${encodeURIComponent(next)}${location.hash}`);
  });
  return form;
}

/** The framework examples' "Purchase confirmation" context, then the account and the receipt verification picker. */
export function confirmationSettings(app: App): HTMLElement {
  return h(
    "div",
    { class: "card settings", id: "purchase-confirmation" },
    h("small", { class: "muted" }, "Purchase confirmation"),
    h("strong", {}, app.hosted ? "Your app backend" : "Receipt checks"),
    h(
      "p",
      { class: "muted small" },
      app.hosted
        ? "The sample server confirms every checkout with the provider and decides app access; receipt verification checks it again."
        : "This example has no app backend for the Store: receipt verification is the only check, and your app still decides what to unlock.",
    ),
    app.hosted && accountField(app),
    verificationPicker(app),
    // A refused IAPKit setting shows here instead of turning verification off silently.
    app.iapkit.problem &&
      h(
        "p",
        { class: "error-text", role: "alert" },
        `IAPKit settings unavailable (${app.iapkit.problem}); receipt verification is off.`,
      ),
  );
}
