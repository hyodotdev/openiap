import {
  BILLING_ROUTE_LABEL,
  EXAMPLE_FLOWS,
  isAccountId,
  unsupportedReason,
  type ExampleFlow,
} from "../../core/example-flows.ts";
import {
  METHOD_LABEL,
  availableMethods,
  loadIapkitConfig,
  saveMethod,
  savedMethod,
  type VerificationMethod,
} from "./iapkit.ts";
import {
  PurchaseFlow,
  SubscriptionChange,
  errorText,
  isCode,
  newestRead,
  resumeReturned,
  type Progress,
  type Report,
  type StepState,
} from "./purchase-flow.ts";
import { ShellBridge } from "./shell-bridge.ts";
import {
  openShop,
  providerName,
  type PurchaseOutcome,
  type ShopProduct,
  type ShopPurchase,
  type ShopSubscription,
} from "./shops.ts";

// Web example: the same flow menu and screens as the framework example apps (libraries/expo-iap/example); in the Windows and Linux example apps it buys through their native bridge.
const params = new URLSearchParams(location.search);
const accountId = params.get("account") ?? "dev-account";
let returningAttempt = params.get("attempt");
const leftCheckout = params.get("result") === "cancel";
const screen = document.getElementById("screen")!;
const ACCOUNT_RULE =
  "An app account is 1 to 64 letters, digits, dots, hyphens or underscores.";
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
const iapkitConfig = iapkit.config;
let verificationMethod = savedMethod(iapkitConfig);
const VERIFIED = "Purchase verified. Access granted.";
const STOREFRONT = hosted
  ? {
      short: "the provider picks the country at checkout",
      long: "Hosted checkout picks the buyer's country on the provider's page, so the app has no storefront to read.",
    }
  : {
      short: "the Store bridge does not read the market",
      long: "The Windows example's Store bridge does not read the signed-in account's market.",
    };

let products: ShopProduct[] = [];
/** The catalog for a screen; the shop loads it once and tries again after a failure. */
async function loadProducts(): Promise<ShopProduct[]> {
  products = await shop.loadProducts();
  return products;
}
const oneTimeProducts = (): ShopProduct[] =>
  products.filter((p) => p.type !== "subscription");
const subscriptionProducts = (): ShopProduct[] =>
  products.filter((p) => p.type === "subscription");

/** Verify, finish, recovery, and the one-purchase-at-a-time lock, shared by every screen. */
const flow = new PurchaseFlow({
  shop,
  hosted,
  iapkitConfig,
  method: () => verificationMethod,
  titleOf,
});

/** The running subscription change and where its result shows: the screen open when it ends, not the one that started it. */
const subscriptionChange = new SubscriptionChange();
let reportSubscription: Report = () => {};

type Child = Node | string | null | false | undefined;

function h(
  tag: string,
  attributes: Record<string, string> = {},
  ...children: Child[]
): HTMLElement {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes))
    element.setAttribute(key, value);
  for (const child of children) if (child) element.append(child);
  return element;
}

function button(
  label: string,
  attributes: Record<string, string>,
  onClick: () => void,
): HTMLButtonElement {
  const element = h("button", attributes, label) as HTMLButtonElement;
  element.addEventListener("click", onClick);
  return element;
}

function formatDate(ms: number | undefined): string {
  return ms === undefined ? "—" : new Date(ms).toLocaleDateString();
}

function titleOf(productId: string): string {
  return products.find((p) => p.id === productId)?.title ?? productId;
}

function kindLabel(product: ShopProduct): string {
  return product.type === "consumable"
    ? "Consumable product"
    : product.type === "non-consumable"
      ? "Non-consumable product"
      : "Subscription";
}

function header(
  title: string,
  subtitle: string,
  ...extra: Child[]
): HTMLElement {
  return h(
    "header",
    { class: "header" },
    h("a", { class: "back", href: "#/" }, "‹ Choose a flow"),
    h("h1", {}, title),
    h("p", { class: "subtitle" }, subtitle),
    ...extra,
  );
}

function section(title: string, ...children: Child[]): HTMLElement {
  return h("section", { class: "section" }, h("h2", {}, title), ...children);
}

function connection(): HTMLElement {
  return h(
    "p",
    { class: "connection" },
    h(
      "span",
      { class: "muted" },
      hosted ? "Payment provider connection: " : "Store Connection: ",
    ),
    h("strong", { class: "ok" }, "✅ Connected"),
    h(
      "span",
      { class: "muted" },
      ` · ${shop.descriptor.storeId} · ${shop.descriptor.channel}`,
    ),
  );
}

/** "Storefront:" as the framework examples show it, with why this channel has none. */
function storefrontRow(): HTMLElement {
  return h(
    "div",
    { class: "storefront", id: "storefront" },
    h(
      "p",
      {},
      h("span", { class: "muted" }, "Storefront: "),
      h("strong", {}, "Unavailable"),
    ),
    h("p", { class: "muted small" }, STOREFRONT.long),
  );
}

/** "Product loading failed: …" inside the screen, with a retry, like the framework examples. */
function productError(error: unknown, retry: () => void): HTMLElement {
  return h(
    "div",
    { class: "error-box", id: "product-error", role: "alert" },
    h("p", {}, `Product loading failed: ${errorText(error)}`),
    button("Retry", { class: "outline" }, retry),
  );
}

// ---- Dialogs (Details modals and confirmations) ----

function rows(entries: Array<[string, string]>): HTMLElement {
  return h(
    "dl",
    { class: "rows" },
    ...entries.flatMap(([label, value]) => [
      h("dt", {}, label),
      h("dd", {}, value),
    ]),
  );
}

function showDialog(title: string, ...body: Child[]): void {
  const dialog = h("dialog", { class: "modal" }) as HTMLDialogElement;
  dialog.append(
    h(
      "div",
      { class: "modal-header" },
      h("h3", {}, title),
      button("✕", { class: "close", "aria-label": "Close" }, () =>
        dialog.close(),
      ),
    ),
    ...body.filter((child): child is Node | string => Boolean(child)),
  );
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

function confirmDialog(
  title: string,
  message: string,
  confirmLabel: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = h("dialog", { class: "modal" }) as HTMLDialogElement;
    let confirmed = false;
    dialog.append(
      h("h3", {}, title),
      h("p", { class: "pre" }, message),
      h(
        "div",
        { class: "actions" },
        button("Cancel", { id: "confirm-cancel" }, () => dialog.close()),
        button(confirmLabel, { id: "confirm-ok", class: "primary" }, () => {
          confirmed = true;
          dialog.close();
        }),
      ),
    );
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(confirmed);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

function productDetails(product: ShopProduct): void {
  showDialog(
    "Product Details",
    rows([
      ["Product ID:", product.id],
      ["Title:", product.title],
      ["Description:", product.description],
      ["Price:", product.displayPrice],
      ["Currency:", product.currency],
      ["Type:", product.type],
      ...(product.subscriptionPeriod
        ? ([["Period:", product.subscriptionPeriod]] as Array<[string, string]>)
        : []),
    ]),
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

function subscriptionDetails(subscription: ShopSubscription): void {
  showDialog(
    "Subscription Details",
    rows([
      ["Product ID", subscription.productId],
      ["Transaction ID", subscription.transactionId],
      ["Active", String(subscription.active)],
      ["Auto Renew", String(subscription.willRenew ?? "unknown")],
      ["Environment", subscription.environment],
      ["Expires", formatDate(subscription.expiresAt)],
      ...(subscription.state
        ? ([["State", subscription.state]] as Array<[string, string]>)
        : []),
      ...(subscription.pendingProductId
        ? ([
            [
              "Will renew as",
              `${subscription.pendingProductId} on ${formatDate(subscription.expiresAt)}`,
            ],
          ] as Array<[string, string]>)
        : []),
    ]),
    h("pre", { class: "json" }, JSON.stringify(subscription, null, 2)),
  );
}

// ---- Shared pieces ----

function productCard(
  product: ShopProduct,
  ...actions: HTMLElement[]
): HTMLElement {
  return h(
    "div",
    { class: "product-card", "data-product": product.id },
    h("span", { class: "kind" }, kindLabel(product)),
    h("strong", { class: "product-title" }, product.title),
    product.description && h("p", { class: "muted" }, product.description),
    h(
      "span",
      { class: "price" },
      product.subscriptionPeriod
        ? `${product.displayPrice} per ${product.subscriptionPeriod}`
        : product.displayPrice,
    ),
    h("div", { class: "actions" }, ...actions),
  );
}

function detailsButton(product: ShopProduct): HTMLButtonElement {
  return button("Details", { "data-action": "details" }, () =>
    productDetails(product),
  );
}

/** A Store license is already finished, so its receipt is verified again from the row; the server confirms hosted purchases itself. */
const canVerifyOwned =
  !hosted && availableMethods(iapkitConfig).some((m) => m !== "ignore");

/** A purchase row; an unfinished one also gets "Finish", which verifies and finishes it again, and an owned Store add-on "Verify". */
function purchaseRow(
  purchase: ShopPurchase,
  onRetry?: (purchase: ShopPurchase) => Promise<void>,
): HTMLElement {
  const row = h(
    "button",
    { class: "purchase-row", "data-purchase-product": purchase.productId },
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
  if (!onRetry || (purchase.isFinished && !canVerifyOwned)) return row;
  const [label, running, action] = purchase.isFinished
    ? ["Verify", "Verifying...", "verify"]
    : ["Finish", "Finishing...", "finish"];
  const retry = button(
    label,
    { class: "outline", "data-action": action },
    () => {
      retry.disabled = true;
      retry.textContent = running;
      void onRetry(purchase).finally(() => {
        retry.disabled = false;
        retry.textContent = label;
      });
    },
  );
  return h("div", { class: "purchase-entry" }, row, retry);
}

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

const STEP_LABEL: Record<StepState, string> = {
  idle: "Not observed",
  running: "Running",
  done: "Completed",
  waiting: "Waiting",
  failed: "Needs retry",
  skipped: "Skipped",
};

/** The "Purchase steps" card: who handles each step, highlighted only when the app observes it. */
function purchaseSteps(): Progress & {
  element: HTMLElement;
  reset: () => void;
} {
  const stages = [
    {
      owner: hosted ? "CHECKOUT" : "STORE",
      title: hosted ? "Hosted checkout" : "Store purchase",
      detail: hosted
        ? "The provider's checkout page takes the payment. Returning to the app is not proof of payment."
        : "The Store sheet returns a purchase. A Store-reported purchase is not server verification.",
    },
    {
      owner: hosted ? "YOUR SERVER + IAPKIT" : "APP + IAPKIT",
      title: hosted ? "Backend decision" : "Verify the receipt",
      detail: hosted
        ? "The server re-reads the payment from the provider, checks the account binding and grants once. With IAPKit selected, IAPKit also re-reads the checkout."
        : "IAPKit reads the purchase from the Microsoft Store with the account's Store ID keys. With None (Skip), nothing verifies it.",
    },
    {
      owner: hosted ? "SERVER" : "SDK → STORE",
      title: "Finish transaction",
      detail: hosted
        ? "The app finishes the verified purchase: a consumable is consumed, anything else acknowledged."
        : "A consumable is reported as fulfilled so the Store sells it again.",
    },
  ];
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
function latestActivity(title: string): {
  element: HTMLElement;
  status: Report;
  purchase: (purchase: ShopPurchase) => void;
} {
  const text = h("p", { id: "latest-status", class: "mono", role: "status" });
  const latest = h("div", { id: "latest-purchase" });
  const copy = button("📋 Copy Message", { class: "outline" }, () => {
    navigator.clipboard
      .writeText(text.textContent ?? "")
      .then(() => (copy.textContent = "Copied"))
      .catch(() => (copy.textContent = "Copy failed"));
  });
  const element = h(
    "div",
    { class: "result-card", hidden: "" },
    h("h3", {}, title),
    text,
    latest,
    copy,
  );
  const status: Report = (value, tone) => {
    element.hidden = false;
    text.textContent = value;
    text.dataset.tone = tone ?? "";
    copy.textContent = "📋 Copy Message";
  };
  // A refused IAPKit setting is logged here instead of turning verification off silently.
  if (iapkit.problem)
    status(
      `IAPKit settings unavailable: ${iapkit.problem}. Receipt verification is off.`,
      "error",
    );
  return {
    element,
    status,
    purchase: (purchase) => {
      element.hidden = false;
      latest.replaceChildren(
        h("small", { class: "muted" }, "Latest Purchase"),
        purchaseRow(purchase),
      );
    },
  };
}

function howToTest(): HTMLElement {
  return h(
    "div",
    { class: "instructions" },
    h("h3", {}, "How to test:"),
    h("ol", {}, ...shop.howTo().map((step) => h("li", {}, step))),
  );
}

/** Runs a purchase on either billing route, then verify and finish, reporting each step; the caller holds the purchase lock. */
async function runPurchase(
  productId: string,
  steps: ReturnType<typeof purchaseSteps>,
  activity: ReturnType<typeof latestActivity>,
  start: (onStatus: (status: string) => void) => Promise<PurchaseOutcome>,
  verifiedMessage: string,
): Promise<void> {
  steps.reset();
  steps.set(0, "running");
  steps.note(
    hosted
      ? "Waiting for checkout. Opening the checkout page does not confirm payment."
      : "Waiting for the store. Opening its sheet does not confirm payment.",
  );
  activity.status(
    productId.length
      ? `Processing ${hosted ? "checkout" : "purchase"} for ${titleOf(productId)}...`
      : "Processing purchase...",
  );
  let outcome: PurchaseOutcome;
  try {
    outcome = await start((status) => {
      if (status === "processing") steps.set(0, "waiting");
    });
  } catch (error) {
    if (isCode(error, "purchase-in-progress")) {
      steps.set(0, "waiting");
      steps.note("Another purchase is still in progress.");
      activity.status(`Purchase not started: ${errorText(error)}`, "error");
      return;
    }
    steps.set(0, "failed");
    steps.note(
      hosted
        ? "The checkout server reported a purchase error."
        : "The store reported a purchase error.",
    );
    activity.status(`Purchase failed: ${errorText(error)}`, "error");
    // An owned consumable is one the app never finished: finish it, then it sells again.
    const recovered = await flow.recoverAlreadyOwned(
      error,
      products.find((p) => p.id === productId)?.type,
    );
    if (recovered) {
      const { lines, failed } = recovered;
      activity.status(
        [
          `${titleOf(productId)} is already owned and unfinished.`,
          ...lines,
          failed ? "" : "Try the purchase again.",
        ]
          .filter(Boolean)
          .join("\n"),
        failed ? "error" : "ok",
      );
    }
    return;
  }
  switch (outcome.kind) {
    case "redirected":
      activity.status("Opening hosted checkout...");
      return;
    case "cancelled":
      steps.set(0, "skipped");
      steps.note("Purchase cancelled. No new payment was confirmed.");
      activity.status("Purchase cancelled by user");
      return;
    case "pending": {
      // The Store build keeps the framework examples' wording.
      const pending = `Payment is pending at the ${hosted ? "payment provider" : "store"}.`;
      steps.set(0, "waiting");
      steps.note(pending);
      activity.status(pending);
      return;
    }
  }
  const { purchase } = outcome;
  steps.set(0, "done");
  activity.purchase(purchase);
  const settled = await flow.verifyAndFinish(
    purchase,
    outcome.verifiedBy === "server",
    steps,
  );
  if (!settled.finished) {
    activity.status(settled.message, "error");
    return;
  }
  activity.purchase({ ...purchase, isFinished: true });
  if (settled.verified) {
    steps.note("Transaction settled. Your app still owns the access decision.");
    activity.status(verifiedMessage, "ok");
  } else {
    steps.note(
      settled.skipped ??
        "Store-reported purchase finished. No server verified it.",
    );
    activity.status(
      `The Store reported the purchase and the transaction is finished. No server verified it.${settled.skipped ? ` ${settled.skipped}` : ""}`,
      "ok",
    );
  }
}

/** Takes the purchase lock for a screen's purchase; a refusal is reported on that screen. */
async function guardedPurchase(
  activity: ReturnType<typeof latestActivity>,
  run: () => Promise<void>,
): Promise<void> {
  try {
    await flow.exclusive(run);
  } catch (error) {
    activity.status(`Purchase not started: ${errorText(error)}`, "error");
  }
}

/** Receipt verification, as the framework examples' picker names it, kept across launches. */
function verificationPicker(): HTMLElement {
  const select = h(
    "select",
    { id: "verification-method" },
    ...availableMethods(iapkitConfig).map((method) =>
      h(
        "option",
        method === verificationMethod
          ? { value: method, selected: "" }
          : { value: method },
        METHOD_LABEL[method],
      ),
    ),
  ) as HTMLSelectElement;
  select.addEventListener("change", () => {
    verificationMethod = select.value as VerificationMethod;
    saveMethod(verificationMethod);
  });
  return h(
    "label",
    { class: "row picker" },
    h("span", {}, "Receipt verification"),
    select,
  );
}

/** Hosted checkout only: the sample server's development account, which owns the purchases. */
function accountField(): HTMLElement {
  const input = h("input", {
    id: "account",
    value: accountId,
    autocomplete: "off",
    spellcheck: "false",
  }) as HTMLInputElement;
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
    } else if (next !== accountId)
      location.assign(`/?account=${encodeURIComponent(next)}${location.hash}`);
  });
  return form;
}

/** The framework examples' "Purchase confirmation" context, then the account and the receipt verification picker. */
function confirmationSettings(): HTMLElement {
  return h(
    "div",
    { class: "card settings", id: "purchase-confirmation" },
    h("small", { class: "muted" }, "Purchase confirmation"),
    h("strong", {}, hosted ? "Your app backend" : "Receipt checks"),
    h(
      "p",
      { class: "muted small" },
      hosted
        ? "The sample server confirms every checkout with the provider and decides app access; receipt verification checks it again."
        : "This example has no app backend for the Store: receipt verification is the only check, and your app still decides what to unlock.",
    ),
    hosted && accountField(),
    verificationPicker(),
    iapkit.problem &&
      h(
        "p",
        { class: "error-text", role: "alert" },
        `IAPKit settings unavailable (${iapkit.problem}); receipt verification is off.`,
      ),
  );
}

/** Web checkout comes back to the screen with ?attempt=; only the server decides what happened. Returns how to pick the attempt up, again after an end that did not settle it. */
function takeReturningAttempt():
  | ((onStatus: (status: string) => void) => Promise<PurchaseOutcome>)
  | null {
  const attemptId = returningAttempt;
  const resume = shop.resume?.bind(shop);
  if (!attemptId || !resume || flow.running) return null;
  returningAttempt = null;
  return (onStatus) =>
    resumeReturned(
      () => resume(attemptId, onStatus, leftCheckout),
      // Until the attempt settles, the parameters stay so that a reload resumes it.
      () =>
        history.replaceState(
          null,
          "",
          `/?account=${encodeURIComponent(accountId)}${location.hash}`,
        ),
      () => (returningAttempt = attemptId),
    );
}

// ---- Screens ----

function home(): HTMLElement[] {
  const subtitle = h("p", { class: "subtitle" });
  const paint = (failure?: unknown): void => {
    const { storeId, channel, billingRoute } = shop.descriptor;
    subtitle.textContent = [
      "Start with the catalog or try a purchase.",
      `Provider: ${storeId === "unknown" ? "…" : storeId}.`,
      `Channel: ${channel}.`,
      `Billing: ${BILLING_ROUTE_LABEL[billingRoute]}.`,
      `Purchases belong to ${shop.owner}.`,
      `Storefront: unavailable (${STOREFRONT.short}).`,
      failure ? `Product loading failed: ${errorText(failure)}` : "",
    ]
      .filter(Boolean)
      .join(" ");
  };
  paint();
  loadProducts().then(() => paint(), paint);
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

function allProducts(): HTMLElement[] {
  const catalog = h(
    "div",
    {},
    h("p", { class: "muted" }, "Loading products..."),
  );
  const load = (): void => {
    loadProducts().then(
      () => {
        const oneTime = oneTimeProducts();
        const subscriptions = subscriptionProducts();
        catalog.replaceChildren(
          section(
            "Products (In-App)",
            h(
              "p",
              { class: "muted" },
              oneTime.length
                ? `${oneTime.length} product(s) loaded`
                : "No products",
            ),
            ...oneTime.map((p) => productCard(p, detailsButton(p))),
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
            ...subscriptions.map((p) => productCard(p, detailsButton(p))),
          ),
        );
      },
      (error: unknown) =>
        catalog.replaceChildren(
          productError(error, () => {
            catalog.replaceChildren(
              h("p", { class: "muted" }, "Loading products..."),
            );
            load();
          }),
        ),
    );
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
      connection(),
      catalog,
    ),
  ];
}

function purchaseFlow(): HTMLElement[] {
  const steps = purchaseSteps();
  const activity = latestActivity("Latest Status");
  const productList = h("div", { id: "available-products" });
  const productCount = h("p", { class: "muted" });
  const purchaseList = h("div", { id: "available-purchases" });
  const purchaseCount = h("p", { class: "muted" });
  let busy = false;
  let loaded = false;
  let loadError: unknown = null;
  let owned = new Set<string>();

  const loadCatalog = async (): Promise<void> => {
    try {
      await loadProducts();
      loaded = true;
      loadError = null;
    } catch (error) {
      loadError = error;
    }
  };

  const renderProducts = (): void => {
    if (loadError) {
      productCount.textContent = "";
      productList.replaceChildren(
        productError(loadError, () => {
          loadError = null;
          renderProducts();
          void loadCatalog().then(refresh);
        }),
      );
      return;
    }
    if (!loaded) {
      productCount.textContent = "Loading products...";
      productList.replaceChildren();
      return;
    }
    const all = oneTimeProducts();
    const visible = all.filter(
      (p) => !(p.type === "non-consumable" && owned.has(p.id)),
    );
    const hidden = visible.length < all.length;
    productCount.textContent = visible.length
      ? `${visible.length} product(s) available`
      : hidden
        ? "All non-consumable products already purchased"
        : "No products";
    productList.replaceChildren(
      ...(visible.length
        ? visible.map((product) => {
            const buy = button(
              busy ? "Processing..." : "Purchase",
              { class: "primary", "data-action": "purchase" },
              () => void purchase(product),
            );
            buy.disabled = busy;
            return productCard(product, buy, detailsButton(product));
          })
        : [
            h(
              "p",
              { class: "empty" },
              hidden
                ? "All available non-consumable products have already been purchased."
                : hosted
                  ? "No products available. Check the checkout server's catalog."
                  : "No products available. Please check your app store configuration.",
            ),
          ]),
    );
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
      owned = new Set(ids);
      const oneTime = purchases.filter((p) => p.productType !== "subscription");
      purchaseCount.textContent = oneTime.length
        ? `${oneTime.length} stored purchase(s)`
        : "Purchase a non-consumable to view it here";
      purchaseList.replaceChildren(
        ...(oneTime.length
          ? oneTime.map((p) =>
              purchaseRow(p, (entry) =>
                flow.retry(entry, activity.status).then(refresh),
              ),
            )
          : [
              h(
                "p",
                { class: "empty" },
                "No saved purchases yet. Complete a non-consumable purchase to see it listed here.",
              ),
            ]),
      );
    } catch (error) {
      if (!isNewest()) return;
      activity.status(`Refresh failed: ${errorText(error)}`, "error");
    }
    renderProducts();
  };

  const settle = async (
    productId: string,
    start: (onStatus: (status: string) => void) => Promise<PurchaseOutcome>,
  ): Promise<void> => {
    busy = true;
    renderProducts();
    await guardedPurchase(activity, () =>
      runPurchase(productId, steps, activity, start, VERIFIED),
    );
    busy = false;
    await refresh();
  };

  const purchase = (product: ShopProduct): Promise<void> =>
    settle(product.id, (onStatus) => shop.purchase(product.id, onStatus));

  const refreshButton = button(
    "Refresh available purchases",
    { class: "outline block", id: "refresh-purchases" },
    () => void (resumeReturn() ?? refresh()),
  );

  /** Asks again about a checkout that came back unsettled; null when there is none. */
  const resumeReturn = (): Promise<void> | null => {
    const returning = takeReturningAttempt();
    return returning && settle("", returning);
  };
  renderProducts();
  void loadCatalog().then(
    () =>
      resumeReturn() ?? flow.recoverUnfinished(activity.status).then(refresh),
  );

  return [
    header(
      "Pay, verify, finish",
      "Buy a one-time product, verify the payment, then finish the transaction.",
    ),
    h(
      "div",
      { class: "content" },
      steps.element,
      confirmationSettings(),
      connection(),
      h("h2", {}, "Available Products"),
      productCount,
      productList,
      storefrontRow(),
      h("h2", {}, "Available Purchases"),
      purchaseCount,
      purchaseList,
      refreshButton,
      activity.element,
      howToTest(),
    ),
  ];
}

function subscriptionFlow(): HTMLElement[] {
  const steps = purchaseSteps();
  const activity = latestActivity("Latest Activity");
  reportSubscription = activity.status;
  // A change reports to the screen open when it ends; this screen's own reads and recovery stay on it.
  const show: Report = (text, tone) => reportSubscription(text, tone);
  const status = h("div", { id: "subscription-status" });
  const list = h("div", { id: "available-subscriptions" });
  const listHeader = h(
    "div",
    { class: "row section-header" },
    h("h2", {}, "Available Subscriptions"),
  );
  const canChange = Boolean(shop.changeSubscription);
  if (subscriptionChange.running)
    activity.status("A subscription change is still running...");
  let loaded = false;
  let loadError: unknown = null;
  let active: ShopSubscription[] = [];

  const tierOf = (productId: string): number =>
    products.find((p) => p.id === productId)?.subscriptionTier ?? 0;

  const headerRefresh = button(
    "🔄",
    {
      class: "icon-button",
      id: "header-refresh",
      "aria-label": "Refresh subscription status",
    },
    () => void (resumeReturn() ?? refresh()),
  );

  const statusRow = (label: string, value: Child): HTMLElement =>
    h("div", { class: "status-row" }, h("span", {}, label), value);

  const renderStatus = (): void => {
    if (!active.length) {
      status.replaceChildren();
      return;
    }
    const current = active[0];
    const mutation = (control: HTMLButtonElement): HTMLButtonElement => {
      control.disabled = subscriptionChange.running;
      return control;
    };
    const setAutoRenew = shop.setAutoRenew;
    status.replaceChildren(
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
          ...active.flatMap((sub) => {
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
                    id: "auto-renew",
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
                    `Will renew as ${titleOf(sub.pendingProductId)} on ${formatDate(sub.expiresAt)}`,
                  ),
                ),
            ];
          }),
        ),
        h(
          "div",
          { class: "actions" },
          button(
            "🔄 Refresh Status",
            { class: "outline", id: "refresh-status" },
            () => void (resumeReturn() ?? refresh()),
          ),
          button(
            "⚙️ Manage Subscription",
            { class: "manage", id: "manage-subscription" },
            () => {
              shop
                .manageSubscriptions()
                .then(() =>
                  activity.status(
                    hosted
                      ? "Opened the provider's subscription page."
                      : "Opened the Microsoft account subscriptions page.",
                  ),
                )
                .catch((error: unknown) =>
                  activity.status(
                    `Failed to open subscription management: ${errorText(error)}`,
                    "error",
                  ),
                );
            },
          ),
          setAutoRenew &&
            current.willRenew === true &&
            mutation(
              button(
                "⏹️ Cancel Auto-Renew",
                { class: "outline", id: "cancel-subscription" },
                () => void cancel(setAutoRenew, current),
              ),
            ),
        ),
        shop.renewNow &&
          h(
            "div",
            { class: "renewal-box sandbox-renewal" },
            h("strong", {}, "🧪 Sandbox renewal"),
            h(
              "p",
              { class: "muted" },
              `Moves the renewal date to now. ${providerName(shop.descriptor.storeId)} then runs it within a few minutes: a real renewal invoice, a scheduled plan change taking effect, or a cancelled subscription ending.`,
            ),
            mutation(
              button(
                "⏩ Renew Now",
                { class: "outline", id: "renew-now" },
                () => void renew(),
              ),
            ),
          ),
      ),
    );
  };

  const cancel = async (
    setAutoRenew: (willRenew: boolean) => Promise<ShopSubscription>,
    current: ShopSubscription,
  ): Promise<void> => {
    if (
      !(await confirmDialog(
        "Cancel Subscription",
        `Turn off auto-renew for ${titleOf(current.productId)}?\n\nAccess stays until ${formatDate(current.expiresAt)}; you can reactivate before then.`,
        "Cancel Auto-Renew",
      ))
    )
      return;
    await subscriptionChange.run(async () => {
      try {
        const updated = await setAutoRenew(false);
        show(
          `Subscription cancelled. Access lasts until ${formatDate(updated.expiresAt)}.`,
          "ok",
        );
      } catch (error) {
        show(`Cancellation failed: ${errorText(error)}`, "error");
      }
    });
  };

  const renew = async (): Promise<void> => {
    const renewNow = shop.renewNow;
    if (!renewNow) return;
    const before = active[0];
    await subscriptionChange.run(async () => {
      show(
        `Waiting for ${providerName(shop.descriptor.storeId)} to renew (up to a few minutes)...`,
      );
      try {
        const { subscription } = await renewNow();
        show(
          !subscription
            ? "The cancelled subscription ended. Access removed."
            : before?.pendingProductId === subscription.productId
              ? `Renewed as ${titleOf(subscription.productId)}. The scheduled change is now active.`
              : `Renewed ${titleOf(subscription.productId)}. Next renewal ${formatDate(subscription.expiresAt)}.`,
          "ok",
        );
      } catch (error) {
        show(`Renewal failed: ${errorText(error)}`, "error");
      }
    });
  };

  const retryLoad = (): void => {
    loadError = null;
    loaded = false;
    renderList();
    void loadCatalog().then(refresh);
  };

  const renderList = (): void => {
    listHeader.replaceChildren(
      h("h2", {}, "Available Subscriptions"),
      ...(loaded && !active.length
        ? [
            button(
              "Check Status",
              { class: "link", id: "check-status" },
              () => void (resumeReturn() ?? refresh()),
            ),
          ]
        : []),
    );
    if (loadError) {
      list.replaceChildren(productError(loadError, retryLoad));
      return;
    }
    if (!loaded) {
      list.replaceChildren(h("p", { class: "muted" }, "Loading products..."));
      return;
    }
    const plans = subscriptionProducts();
    const current = active[0];
    list.replaceChildren(
      ...(plans.length
        ? plans.map((product) => {
            const subscribed = active.some((s) => s.productId === product.id);
            const cancelled =
              subscribed &&
              active.some(
                (s) => s.productId === product.id && s.willRenew === false,
              );
            const pending = active.some(
              (s) => s.pendingProductId === product.id,
            );
            const tier = tierOf(product.id);
            const currentTier = current ? tierOf(current.productId) : 0;
            const change =
              current && !subscribed && canChange && current.willRenew !== false
                ? tier > currentTier
                  ? "upgrade"
                  : "downgrade"
                : null;
            let label = "Subscribe";
            let tone = "subscribe";
            let disabled = subscriptionChange.running;
            let badge: string | null = null;
            if (subscriptionChange.running) label = "Processing...";
            else if (pending) {
              label = "⏳ Scheduled";
              tone = "scheduled";
              disabled = true;
              badge = "This change will activate on your next renewal date";
            } else if (subscribed && !cancelled) {
              label = "✅ Subscribed";
              tone = "subscribed";
              disabled = true;
            } else if (subscribed && cancelled) {
              label = "🔄 Reactivate";
              tone = "reactivate";
              disabled = !shop.setAutoRenew;
            } else if (change === "upgrade") {
              label = "⬆️ Upgrade";
              tone = "upgrade";
              badge = "Upgrade available";
            } else if (change === "downgrade") {
              label = "⬇️ Downgrade";
              tone = "downgrade";
              badge = "Downgrade option";
            } else if (current && current.willRenew === false && canChange) {
              disabled = true;
              badge =
                "Reactivate current subscription or wait until it expires";
            } else if (current && !canChange) {
              // Each Store subscription add-on is its own subscription, so another plan stays purchasable.
              badge =
                "A separate Store subscription; cancel the other one on your Microsoft account page.";
            }
            const action = button(
              label,
              { class: `sub-button ${tone}`, "data-action": "subscribe" },
              () => void onPress(product, subscribed, cancelled, change),
            );
            action.disabled = disabled;
            return h(
              "div",
              { class: "subscription-card", "data-subscription": product.id },
              h(
                "div",
                { class: "subscription-info" },
                h("strong", {}, product.title),
                h("p", { class: "muted" }, product.description),
                h(
                  "p",
                  {},
                  h("span", { class: "sub-price" }, product.displayPrice),
                  " ",
                  h(
                    "small",
                    { class: "muted" },
                    `per ${product.subscriptionPeriod ?? "period"}`,
                  ),
                ),
                badge && h("span", { class: "pill upgrade-pill" }, badge),
                cancelled &&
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
                  {
                    class: "info",
                    "aria-label": `Details for ${product.title}`,
                  },
                  () => {
                    const sub = active.find((s) => s.productId === product.id);
                    if (sub) subscriptionDetails(sub);
                    else productDetails(product);
                  },
                ),
                action,
              ),
            );
          })
        : [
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
          ]),
    );
  };

  const loadCatalog = async (): Promise<void> => {
    try {
      await loadProducts();
      loaded = true;
      loadError = null;
    } catch (error) {
      loadError = error;
    }
  };

  const beginRead = newestRead();
  // A read started before a change must not hide it, so every call reads again and only the newest answer counts.
  const refresh = async (): Promise<void> => {
    const isNewest = beginRead();
    headerRefresh.disabled = true;
    headerRefresh.textContent = "…";
    try {
      const subscriptions = await shop.activeSubscriptions();
      if (!isNewest()) return;
      active = subscriptions;
    } catch (error) {
      if (!isNewest()) return;
      activity.status(
        `Subscription status check failed: ${errorText(error)}`,
        "error",
      );
    }
    headerRefresh.disabled = false;
    headerRefresh.textContent = "🔄";
    renderStatus();
    renderList();
  };

  // Every control that starts a change is disabled while one runs; its end re-reads the state.
  subscriptionChange.watch(() => {
    if (!subscriptionChange.running) return refresh();
    renderStatus();
    renderList();
  });

  const subscribe = (
    productId: string,
    start: (onStatus: (status: string) => void) => Promise<PurchaseOutcome>,
  ): Promise<void> =>
    subscriptionChange.run(() => {
      const forwarded = { ...activity, status: show };
      return guardedPurchase(forwarded, () =>
        runPurchase(
          productId,
          steps,
          forwarded,
          start,
          "Subscription verified. Access granted.",
        ),
      );
    });

  const onPress = async (
    product: ShopProduct,
    subscribed: boolean,
    cancelled: boolean,
    change: "upgrade" | "downgrade" | null,
  ): Promise<void> => {
    const setAutoRenew = shop.setAutoRenew;
    const changeSubscription = shop.changeSubscription;
    const currentTitle = active[0]
      ? titleOf(active[0].productId)
      : "current plan";
    if (subscribed && cancelled && setAutoRenew) {
      if (
        !(await confirmDialog(
          "Reactivate Subscription",
          "This subscription is cancelled but still active until expiry. Do you want to reactivate it?",
          "Reactivate",
        ))
      )
        return;
      await subscriptionChange.run(async () => {
        try {
          await setAutoRenew(true);
          show("Subscription reactivated. Auto-renew is on.", "ok");
        } catch (error) {
          show(`Reactivation failed: ${errorText(error)}`, "error");
        }
      });
      return;
    }
    if (change && changeSubscription) {
      const upgrade = change === "upgrade";
      const ok = await confirmDialog(
        upgrade ? "Upgrade Subscription" : "Downgrade Subscription",
        upgrade
          ? `Upgrade from ${currentTitle} to ${product.title}?\n\n✅ Takes effect immediately\n💰 The prorated difference is charged now`
          : `Downgrade from ${currentTitle} to ${product.title}?\n\n⏰ Takes effect at next renewal date\n📅 Current subscription continues until then`,
        upgrade ? "Upgrade Now" : "Downgrade",
      );
      if (!ok) return;
      await subscriptionChange.run(async () => {
        try {
          const updated = await changeSubscription(product.id);
          show(
            updated.pendingProductId
              ? `Downgrade to ${titleOf(updated.pendingProductId)} scheduled for ${formatDate(updated.expiresAt)}.`
              : `Upgraded to ${titleOf(updated.productId)}. The prorated difference was charged now.`,
            "ok",
          );
        } catch (error) {
          show(`Plan change failed: ${errorText(error)}`, "error");
        }
      });
      return;
    }
    await subscribe(product.id, (onStatus) =>
      shop.purchase(product.id, onStatus),
    );
  };

  /** Asks again about a checkout that came back unsettled; null while another change runs or when there is none. */
  const resumeReturn = (): Promise<void> | null => {
    const returning = subscriptionChange.running
      ? null
      : takeReturningAttempt();
    return returning && subscribe("", returning);
  };
  renderList();
  void loadCatalog().then(
    () =>
      resumeReturn() ?? flow.recoverUnfinished(activity.status).then(refresh),
  );

  const features = hosted
    ? [
        "Server-confirmed subscription purchases (never the return page)",
        "Upgrade now with proration, downgrade at the renewal date",
        "Cancel at period end and reactivate",
        "Client Protocol ActiveSubscription state and expiry",
        "Subscription management deep link",
      ]
    : [
        "Subscription purchases through the Microsoft Store sheet",
        "Each plan is a separate Store subscription; no in-app plan change",
        "Cancel and renewal settings on the Microsoft account page",
        "Expiry read from the Store license",
        "Subscription management deep link",
      ];

  return [
    header(
      "Subscription Flow",
      hosted
        ? "Hosted-checkout billing with a payment provider. App-account access is handled by your backend."
        : "Store billing and offers. App-account access is handled by your backend.",
      headerRefresh,
      connection(),
    ),
    h(
      "div",
      { class: "content" },
      steps.element,
      confirmationSettings(),
      status,
      listHeader,
      list,
      activity.element,
      h(
        "div",
        { class: "info-section" },
        h("h3", {}, "🔄 Key Features Demonstrated"),
        h("ul", {}, ...features.map((item) => h("li", {}, item))),
      ),
    ),
  ];
}

function availablePurchases(): HTMLElement[] {
  const activeSection = h("div", { id: "active-subscriptions" });
  const purchasesSection = h("div", { id: "available-list" });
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

  const beginRead = newestRead();
  const load = async (): Promise<void> => {
    const isNewest = beginRead();
    const [subscriptions, purchases] = await Promise.all([
      shop.activeSubscriptions(),
      shop.availablePurchases(),
    ]).catch((error: unknown) => {
      if (isNewest())
        loadStatus.textContent = `Failed to load purchase data: ${errorText(error)}`;
      throw error;
    });
    if (!isNewest()) return;
    loadStatus.textContent = "";
    const shown = latestPerProduct(purchases);
    const now = Date.now();
    activeSection.replaceChildren(
      ...(subscriptions.length
        ? [
            section(
              "🔄 Active Subscriptions",
              h(
                "p",
                { class: "muted" },
                "Currently active subscription services",
              ),
              ...subscriptions.map((sub) => {
                const daysLeft =
                  sub.expiresAt === undefined
                    ? null
                    : Math.max(
                        0,
                        Math.ceil((sub.expiresAt - now) / 86_400_000),
                      );
                const card = h(
                  "button",
                  {
                    class: "active-subscription",
                    "data-subscription": sub.productId,
                  },
                  h(
                    "span",
                    { class: "row" },
                    h("strong", {}, sub.productId),
                    h("span", { class: "pill ok-pill" }, "✅ Active"),
                  ),
                  rows([
                    [
                      "Expires:",
                      `${formatDate(sub.expiresAt)}${daysLeft !== null && daysLeft <= 7 ? " (Soon)" : ""}`,
                    ],
                    ["Environment:", sub.environment],
                    ...(daysLeft === null
                      ? []
                      : ([["Days Left:", `${daysLeft} days`]] as Array<
                          [string, string]
                        >)),
                  ]),
                );
                card.addEventListener("click", () => subscriptionDetails(sub));
                return card;
              }),
            ),
          ]
        : []),
    );
    purchasesSection.replaceChildren(
      ...(shown.length
        ? [
            section(
              "💰 Available Purchases",
              h(
                "p",
                { class: "muted" },
                "Non-consumed purchases and active transactions (deduplicated)",
              ),
              ...shown.map((purchase) =>
                purchaseRow(purchase, (entry) =>
                  flow.retry(entry, report).then(refresh),
                ),
              ),
            ),
          ]
        : []),
    );
    empty.replaceChildren(
      ...(subscriptions.length || shown.length
        ? []
        : [
            section(
              "📋 Purchase Status",
              h(
                "p",
                { class: "empty" },
                "No purchases or active subscriptions found",
              ),
            ),
          ]),
    );
  };

  // A failed load reports itself.
  const refresh = (): void => void load().catch(() => {});

  const restore = button(
    "Restore Purchases",
    { class: "primary", id: "restore" },
    () => {
      restore.disabled = true;
      restoreStatus.textContent = "Restoring purchases...";
      // Restore re-queries the owner of the purchases (the server, or the Store's licenses) and finishes what is unfinished.
      flow
        .recoverUnfinished(report)
        .then(async (recovery) => {
          await load();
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
        .finally(() => (restore.disabled = false));
    },
  );
  const actions = h(
    "div",
    { class: "stack" },
    button(
      "🔄 Refresh Purchases",
      { class: "primary", id: "refresh" },
      refresh,
    ),
    loadStatus,
    restore,
    restoreStatus,
    recoveryStatus,
  );
  // Product titles name the recovered purchases; a failed catalog load only leaves ids.
  void loadProducts()
    .catch(() => [])
    .then(() => flow.recoverUnfinished(report))
    .then(refresh);
  return [
    header(
      "Available Purchases",
      `What belongs to ${shop.owner}.`,
      connection(),
    ),
    h(
      "div",
      { class: "content" },
      activeSection,
      purchasesSection,
      empty,
      actions,
      section(
        "🛠️ Tools",
        storefrontRow(),
        button(
          "🔗 Manage Subscriptions",
          { class: "primary block", id: "manage-subscriptions" },
          () => {
            shop
              .manageSubscriptions()
              .then(() => (manageStatus.textContent = "Opened."))
              .catch((error: unknown) => {
                manageStatus.textContent = errorText(error);
              });
          },
        ),
        manageStatus,
      ),
    ),
  ];
}

function appOwnership(): HTMLElement[] {
  const result = h("p", { id: "app-ownership-result", class: "mono" });
  const check = button(
    "Check app ownership",
    { class: "primary block", id: "check-ownership" },
    () => {
      const appLicense = shop.appLicense?.bind(shop);
      if (!appLicense) return;
      check.disabled = true;
      check.textContent = "Checking app ownership…";
      result.textContent = "";
      appLicense()
        .then((ownership) => {
          result.textContent = [
            `Status: ${ownership.status}`,
            `Store ID: ${ownership.storeId}`,
            `Reason: ${ownership.reason ?? "none"}`,
          ].join("\n");
        })
        .catch((error: unknown) => {
          result.textContent = errorText(error);
        })
        .finally(() => {
          check.disabled = false;
          check.textContent = "Check app ownership";
        });
    },
  );
  return [
    header("App Ownership", "Check the app came from its store."),
    h(
      "div",
      { class: "content" },
      h(
        "div",
        { class: "card" },
        h(
          "p",
          {},
          "The Microsoft Store reports this app's own license; a trial counts as licensed. Unknown is inconclusive; send evidence to your backend for verification.",
        ),
        check,
        result,
      ),
    ),
  ];
}

function unsupported(flow: ExampleFlow, reason: string): HTMLElement[] {
  const redeemCode = flow.id === "offer-code" ? shop.redeemCode : undefined;
  const redeemStatus = h("p", { class: "muted" });
  return [
    header(flow.title, flow.subtitle),
    h(
      "div",
      { class: "content" },
      h(
        "div",
        { class: "card", "data-unsupported": flow.id },
        h("strong", {}, `Not supported on ${shop.descriptor.channel}`),
        h("p", { class: "muted" }, reason),
        redeemCode &&
          button(
            "Open Store redemption",
            { class: "primary block", id: "open-redemption" },
            () => {
              redeemCode()
                .then(() => (redeemStatus.textContent = "Opened."))
                .catch((error: unknown) => {
                  redeemStatus.textContent = errorText(error);
                });
            },
          ),
        redeemCode && redeemStatus,
      ),
    ),
  ];
}

// The hash only selects among these fixed screens; it never names the function to call (#/constructor shows home).
function screenFor(id: string): HTMLElement[] {
  switch (id) {
    case "all-products":
      return allProducts();
    case "purchase-flow":
      return purchaseFlow();
    case "subscription-flow":
      return subscriptionFlow();
    case "available-purchases":
      return availablePurchases();
    case "app-ownership":
      return appOwnership();
    default:
      return home();
  }
}

function render(): void {
  const id = location.hash.replace(/^#\/?/, "");
  const flow = EXAMPLE_FLOWS.find((entry) => entry.id === id);
  const reason = flow ? unsupportedReason(flow, shop.descriptor) : null;
  screen.replaceChildren(
    ...(flow && reason ? unsupported(flow, reason) : screenFor(id)),
  );
  scrollTo(0, 0);
}

addEventListener("hashchange", render);
render();
