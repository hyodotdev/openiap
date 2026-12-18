import {
  devAccountHeaders,
  kindOf,
  periodOf,
  type ProductKind,
} from "../../core/example-flows.ts";
import {
  HostedCheckoutClient,
  Wake,
  type HostedCheckoutClientOptions,
} from "../../core/hosted-checkout-client.ts";
import {
  PurchaseError,
  type ActiveSubscription,
  type AdapterDescriptor,
  type CheckoutProduct,
  type DistributionChannel,
  type PurchaseAttempt,
  type PurchaseWeb,
  type SubscriptionState,
} from "../../core/types.ts";
import type { IapkitEvidence } from "./iapkit.ts";
import { ShellBridge, toPurchaseError } from "./shell-bridge.ts";
import {
  FulfillmentLog,
  STORE_ID,
  appOwnershipOf,
  isLiveLicense,
  licensePurchase,
  productOf,
  sessionPurchase,
  shopProduct,
  shopPurchase,
  shopSubscription,
  subscriptionOf,
  unfulfilledPurchase,
  type AppOwnership,
  type BridgeLicense,
  type BridgeProduct,
  type BridgeUnfulfilled,
  type StoreProduct,
} from "./store-view.ts";

// The screens' own view of a shop: hosted checkout and the Microsoft Store both map their Client Protocol values onto it.

export interface ShopProduct {
  id: string;
  title: string;
  description: string;
  type: ProductKind;
  displayPrice: string;
  currency: string;
  /** Subscriptions only: the billing period and the tier that orders upgrades. */
  subscriptionPeriod?: string;
  subscriptionTier?: number;
}

export interface ShopPurchase {
  id: string;
  productId: string;
  productType: ProductKind;
  /** The storeId that took the payment. */
  store: string;
  transactionDate: number;
  purchaseState: string;
  quantity: number;
  isFinished: boolean;
  isAutoRenewing: boolean;
  /** Hosted checkout only: the provider's checkout reference IAPKit reads the payment from. */
  purchaseToken?: string;
}

export interface ShopSubscription {
  productId: string;
  active: boolean;
  willRenew?: boolean;
  expiresAt?: number;
  /** The purchase that started it. */
  transactionId: string;
  environment: string;
  /** A downgrade that takes over at `expiresAt`. */
  pendingProductId?: string;
  /** Hosted checkout only: the server's Commerce Protocol state, such as InGracePeriod after a failed renewal payment. */
  state?: SubscriptionState;
}

/** How one purchase ended, as the screens report it. */
export type PurchaseOutcome =
  | {
      kind: "purchased";
      purchase: ShopPurchase;
      /** "server": the sample server confirmed with the provider; "store": only the Store reported it (IAPKit may verify it next). */
      verifiedBy: "server" | "store";
    }
  | { kind: "cancelled" }
  | { kind: "pending" }
  /** The web page left for hosted checkout; it resumes on return. */
  | { kind: "redirected" };

/** One purchase path behind the shared screens: web, the shell's direct build, or the shell's Store build. */
export interface Shop {
  /** A hosted shop names its payment provider once the catalog has loaded. */
  readonly descriptor: AdapterDescriptor;
  /** Loads the catalog once; a failed load is tried again on the next call. */
  loadProducts(): Promise<ShopProduct[]>;
  /** Who owns the purchases: the server's app account, or the Store's signed-in account. */
  readonly owner: string;
  howTo(): string[];
  /** Product ids this owner may use now. */
  owned(): Promise<string[]>;
  availablePurchases(): Promise<ShopPurchase[]>;
  /** Paid but not finished: the server's unfinished purchases, or the Store's unfulfilled consumables. */
  unfinishedPurchases(): Promise<ShopPurchase[]>;
  activeSubscriptions(): Promise<ShopSubscription[]>;
  purchase(
    productId: string,
    onStatus: (status: string) => void,
  ): Promise<PurchaseOutcome>;
  /** Web only: picks up an attempt after checkout returns to the page; `left` when the buyer backed out of it. */
  resume?(
    attemptId: string,
    onStatus: (status: string) => void,
    left: boolean,
  ): Promise<PurchaseOutcome>;
  /** finishTransaction: consumes a consumable, acknowledges anything else. */
  finish(purchase: ShopPurchase): Promise<void>;
  /** Upgrades now, downgrades at the renewal date; absent on the Microsoft Store, which has no plan change for an app. */
  changeSubscription?(productId: string): Promise<ShopSubscription>;
  /** false cancels at the period end, true reactivates; absent where only the Microsoft account page can. */
  setAutoRenew?(willRenew: boolean): Promise<ShopSubscription>;
  /** deepLinkToSubscriptions. */
  manageSubscriptions(): Promise<void>;
  /** Sandbox only: runs the renewal now; the subscription is null once it ended. */
  readonly renewNow?: () => Promise<{ subscription: ShopSubscription | null }>;
  /** Store only: the app's own license. */
  appLicense?(): Promise<AppOwnership>;
  /** Store only: opens the Store's page for redeeming a code. */
  redeemCode?(): Promise<void>;
  /** What IAPKit needs to verify this purchase; `tickets` fetches IAPKit's Microsoft Store service tickets. Throws feature-not-supported when IAPKit cannot verify it. */
  iapkitEvidence(
    purchase: ShopPurchase,
    tickets: () => Promise<{
      collectionsTicket: string;
      purchaseTicket: string;
    }>,
  ): Promise<IapkitEvidence>;
}

/** "Stripe", "Paddle", or a generic name for another provider. */
export function providerName(storeId: string): string {
  return storeId === "stripe"
    ? "Stripe"
    : storeId === "paddle"
      ? "Paddle"
      : "the provider";
}

function testCardStep(provider: string): string {
  return `Pay with ${provider}'s test card 4242 4242 4242 4242 (any future date, any CVC), use 4000 0000 0000 0002 to see a decline, or go back to cancel.`;
}

/** Runs `load` once; a failure is forgotten so the next call tries again. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () =>
    (pending ??= load().catch((error: unknown) => {
      pending = null;
      throw error;
    }));
}

/** Picks the shop for where the page runs: a browser, or the Tauri shell on either channel. */
export async function openShop(accountId: string): Promise<Shop> {
  const shell = ShellBridge.detect();
  if (!shell) return webShop(accountId);
  const channel = await shell.invoke<DistributionChannel>("channel");
  return channel === "microsoft-store"
    ? storeShop(shell)
    : directShop(shell, accountId);
}

/** The hosted-checkout client's Client Protocol values as the screens' view. */
class HostedView {
  readonly #products: CheckoutProduct[];

  constructor(products: CheckoutProduct[]) {
    this.#products = products;
  }

  products(): ShopProduct[] {
    return this.#products.map((product) => ({
      id: product.id,
      title: product.title,
      description: product.description,
      type: kindOf(product),
      displayPrice: product.displayPrice,
      currency: product.currency,
      ...(product.type === "subs"
        ? {
            subscriptionPeriod: periodOf(product),
            subscriptionTier: product.subscriptionTierWeb ?? undefined,
          }
        : {}),
    }));
  }

  purchase = (purchase: PurchaseWeb): ShopPurchase => {
    const product = this.#products.find(
      (entry) => entry.id === purchase.productId,
    );
    return {
      id: purchase.id,
      productId: purchase.productId,
      // A product the catalog dropped can only be something already owned.
      productType: product ? kindOf(product) : "non-consumable",
      store: purchase.storeId,
      transactionDate: purchase.transactionDate,
      purchaseState: purchase.purchaseState,
      quantity: purchase.quantity,
      isFinished: purchase.isFinishedWeb,
      isAutoRenewing: purchase.isAutoRenewing,
      ...(purchase.purchaseToken
        ? { purchaseToken: purchase.purchaseToken }
        : {}),
    };
  };

  subscription = (subscription: ActiveSubscription): ShopSubscription => ({
    productId: subscription.productId,
    active: subscription.isActive,
    willRenew: subscription.willRenewWeb ?? undefined,
    expiresAt: subscription.expirationDateWeb ?? undefined,
    transactionId: subscription.transactionId,
    environment: subscription.environmentWeb ?? "unknown",
    pendingProductId: subscription.pendingProductIdWeb ?? undefined,
  });
}

interface Connected {
  client: HostedCheckoutClient;
  view: HostedView;
}

/** A settled attempt as the screens report it; the purchase comes from the server, never from the page. */
async function outcomeOf(
  { client, view }: Connected,
  attempt: PurchaseAttempt,
): Promise<PurchaseOutcome> {
  switch (attempt.status) {
    case "succeeded": {
      const purchase = (await client.getAvailablePurchases()).find(
        (entry) => entry.id === attempt.id,
      );
      if (!purchase) {
        // Finished, refunded, or ended since: the attempt is settled, and there is nothing left to hand over.
        throw new PurchaseError(
          "item-not-owned",
          "the payment was confirmed, but its purchase is no longer listed: it was finished, refunded, or ended",
        );
      }
      return {
        kind: "purchased",
        purchase: view.purchase(purchase),
        verifiedBy: "server",
      };
    }
    case "cancelled":
      return { kind: "cancelled" };
    case "failed":
      throw new PurchaseError("purchase-error", "the payment failed");
    default:
      return { kind: "pending" };
  }
}

/** Closes the checkout the buyer left; a payment still being confirmed stays pending and the next re-query picks it up. */
async function cancelOutcome(
  connected: Connected,
  attemptId: string,
): Promise<PurchaseOutcome> {
  try {
    return await outcomeOf(
      connected,
      await connected.client.cancelAttempt(attemptId),
    );
  } catch (error) {
    if (error instanceof PurchaseError && error.code === "purchase-in-progress")
      return { kind: "pending" };
    throw error;
  }
}

/** What differs between the web page and the direct desktop build. */
interface HostedFlow {
  howTo(provider: string): string[];
  purchase(
    connected: Connected,
    productId: string,
    onStatus: (status: string) => void,
  ): Promise<PurchaseOutcome>;
  resume?(
    connected: Connected,
    attemptId: string,
    onStatus: (status: string) => void,
    left: boolean,
  ): Promise<PurchaseOutcome>;
  manageSubscriptions(connected: Connected): Promise<void>;
}

/** The web and direct desktop shops: the sample server's hosted checkout, connected on first use. */
function hostedShop(
  accountId: string,
  options: Omit<HostedCheckoutClientOptions, "storeId" | "sandboxRenewal">,
  flow: HostedFlow,
): Shop {
  let connected: Connected | null = null;
  const connect = once(async () => {
    const { client, products } = await HostedCheckoutClient.connect(options);
    connected = { client, view: new HostedView(products) };
    return connected;
  });
  const unconnected = new HostedCheckoutClient({
    ...options,
    storeId: "unknown",
  }).descriptor;
  const resume = flow.resume?.bind(flow);
  const purchases = async (): Promise<ShopPurchase[]> => {
    const { client, view } = await connect();
    return (await client.getAvailablePurchases()).map(view.purchase);
  };
  return {
    get descriptor() {
      return connected?.client.descriptor ?? unconnected;
    },
    loadProducts: async () => (await connect()).view.products(),
    owner: `account ${accountId}`,
    howTo: () =>
      flow.howTo(providerName(connected?.client.descriptor.storeId ?? "")),
    owned: async () => (await connect()).client.getEntitlements(),
    availablePurchases: purchases,
    unfinishedPurchases: async () =>
      (await purchases()).filter((purchase) => !purchase.isFinished),
    activeSubscriptions: async () => {
      const { client, view } = await connect();
      const [subscriptions, entitlements] = await Promise.all([
        client.getActiveSubscriptions(),
        client.entitlements(),
      ]);
      return subscriptions.map((subscription) => {
        const state = entitlements.subscriptions.find(
          (snapshot) => snapshot.productId === subscription.productId,
        )?.state;
        return { ...view.subscription(subscription), ...(state && { state }) };
      });
    },
    purchase: async (productId, onStatus) =>
      flow.purchase(await connect(), productId, onStatus),
    ...(resume
      ? {
          resume: async (
            attemptId: string,
            onStatus: (status: string) => void,
            left: boolean,
          ) => resume(await connect(), attemptId, onStatus, left),
        }
      : {}),
    finish: async (purchase) => {
      await (await connect()).client.finishTransaction({ purchase });
    },
    iapkitEvidence: (purchase) => {
      const token = purchase.purchaseToken;
      if (
        !token ||
        (purchase.store !== "stripe" && purchase.store !== "paddle")
      )
        return Promise.reject(
          new PurchaseError(
            "feature-not-supported",
            `IAPKit verifies Stripe and Paddle checkouts, not ${purchase.store}; the server's confirmation stands`,
          ),
        );
      return Promise.resolve(
        purchase.store === "stripe"
          ? { stripe: { checkoutSessionId: token } }
          : { paddle: { transactionId: token } },
      );
    },
    changeSubscription: async (productId) => {
      const { client, view } = await connect();
      return view.subscription(await client.changeSubscription(productId));
    },
    setAutoRenew: async (willRenew) => {
      const { client, view } = await connect();
      return view.subscription(await client.setAutoRenew(willRenew));
    },
    manageSubscriptions: async () => flow.manageSubscriptions(await connect()),
    get renewNow() {
      const current = connected;
      if (!current?.client.sandboxRenewal) return undefined;
      return async () => {
        const { subscription } = await current.client.renewNow();
        return {
          subscription: subscription && current.view.subscription(subscription),
        };
      };
    },
  };
}

function webShop(accountId: string): Shop {
  // Checkout returns to the screen that started it.
  const returnUrl = (): string =>
    new URL(
      `/?account=${encodeURIComponent(accountId)}${location.hash}`,
      location.origin,
    ).href;
  return hostedShop(
    accountId,
    {
      serverUrl: location.origin,
      headers: devAccountHeaders(accountId),
      channel: "web",
      openUrl: (url) => location.assign(url),
    },
    {
      howTo: (provider) => [
        `Press Purchase; ${provider}'s sandbox checkout opens.`,
        testCardStep(provider),
        "Back here, the app re-queries the server until the attempt settles.",
        "The server verified the payment; the app then finishes the transaction.",
        "Reload: purchases come back from the server, not from this page.",
      ],
      purchase: async (connected, productId) => {
        const attempt = await connected.client.requestPurchase(productId, {
          returnUrl: returnUrl(),
          idempotencyKey: crypto.randomUUID(),
        });
        return attempt.status === "pending"
          ? { kind: "redirected" }
          : outcomeOf(connected, attempt);
      },
      // The `result` parameter is never trusted: it only picks between asking the server to close the checkout and re-querying it.
      resume: async (connected, attemptId, onStatus, left) =>
        left
          ? cancelOutcome(connected, attemptId)
          : outcomeOf(
              connected,
              await connected.client.waitForAttempt(attemptId, {
                initialDelayMs: 500,
                onUpdate: (attempt) => onStatus(attempt.status),
              }),
            ),
      manageSubscriptions: ({ client }) =>
        client.deepLinkToSubscriptions({ returnUrl: returnUrl() }),
    },
  );
}

/** What the shells emit when the browser hits a `checkout_return_url` listener. */
interface CheckoutReturn {
  /** The URL that command gave out; it tells one checkout's return from another's. */
  returnUrl: string;
  result: "success" | "cancel";
}

/** Direct download build: checkout in the system browser, a loopback return only wakes the re-query. */
function directShop(shell: ShellBridge, accountId: string): Shop {
  return hostedShop(
    accountId,
    {
      serverUrl: location.origin,
      headers: devAccountHeaders(accountId),
      channel: "desktop-direct",
      openUrl: (url) => shell.invoke<void>("open_external", { url }),
    },
    {
      howTo: (provider) => [
        `Press Purchase; ${provider}'s sandbox checkout opens in the system browser.`,
        testCardStep(provider),
        "The browser returns to a loopback page; this window re-queries the server until the attempt settles.",
        "The server verified the payment; the app then finishes the transaction.",
        "Restart the app: purchases come back from the server.",
      ],
      purchase: async (connected, productId, onStatus) => {
        const { client } = connected;
        const wake = new Wake();
        const left = new AbortController();
        const returnUrl = await shell.invoke<string>("checkout_return_url");
        let unlisten = (): void => {};
        try {
          unlisten = await shell.listen<CheckoutReturn>(
            "checkout-return",
            (event) => {
              // An earlier checkout's listener can still report its own return.
              if (event.returnUrl !== returnUrl) return;
              if (event.result === "cancel") left.abort();
              wake.wake();
            },
          );
          const attempt = await client.requestPurchase(productId, {
            returnUrl,
            idempotencyKey: crypto.randomUUID(),
          });
          onStatus(attempt.status);
          const waited = await client
            .waitForAttempt(attempt.id, {
              wake,
              signal: left.signal,
              timeoutMs: 30 * 60_000,
              onUpdate: (update) => onStatus(update.status),
            })
            .catch((error: unknown) => {
              // The buyer can leave before the first read succeeds; the cancel request below still goes out.
              if (left.signal.aborted) return attempt;
              throw error;
            });
          // The server closes the checkout the buyer left, or answers with the payment if one got in first.
          return left.signal.aborted
            ? await cancelOutcome(connected, attempt.id)
            : await outcomeOf(connected, waited);
        } catch (error) {
          // No return is coming; after a payment the browser may still be on its way, so only a failure closes the listener.
          await shell
            .invoke<void>("close_checkout_return", { returnUrl })
            .catch(() => {});
          throw error;
        } finally {
          unlisten();
        }
      },
      manageSubscriptions: ({ client }) => client.deepLinkToSubscriptions(),
    },
  );
}

interface StorePurchase {
  status: "succeeded" | "cancelled" | "failed";
  error: unknown;
}

interface StoreCatalog {
  products: StoreProduct[];
  managedBy: Map<string, BridgeProduct["consumableManagedBy"]>;
}

/** MSIX build: the Store's own sheet and licenses through the `microsoft-store` crate; no server grant yet. */
function storeShop(shell: ShellBridge): Shop {
  const fulfillment = new FulfillmentLog(localStorage);
  const catalog = once(async (): Promise<StoreCatalog> => {
    const bridge = await shell.invoke<BridgeProduct[]>("store_products");
    return {
      products: bridge.map(productOf),
      managedBy: new Map(
        bridge.map((product) => [product.id, product.consumableManagedBy]),
      ),
    };
  });
  const find = async (productId: string): Promise<StoreProduct> => {
    const product = (await catalog()).products.find(
      (entry) => entry.id === productId,
    );
    if (!product)
      throw new PurchaseError("item-unavailable", `${productId} is not listed`);
    return product;
  };
  const isConsumable = (product: StoreProduct): boolean =>
    product.type === "in-app" && product.isConsumableWindows;
  const licenses = async (): Promise<BridgeLicense[]> => {
    const now = Date.now();
    return (await shell.invoke<BridgeLicense[]>("store_ownership")).filter(
      (license) => isLiveLicense(license, now),
    );
  };
  // Consumables come from store_unfulfilled; a license lists only durables and subscriptions here.
  const owned = async (): Promise<Array<[StoreProduct, BridgeLicense]>> => {
    const { products } = await catalog();
    return (await licenses()).flatMap((license) => {
      const product = products.find((entry) => entry.id === license.productId);
      return product && !isConsumable(product)
        ? [[product, license] as [StoreProduct, BridgeLicense]]
        : [];
    });
  };
  const unfinished = async (): Promise<ShopPurchase[]> => {
    const { products } = await catalog();
    const pending =
      await shell.invoke<BridgeUnfulfilled[]>("store_unfulfilled");
    return pending.flatMap((entry) => {
      const product = products.find((item) => item.id === entry.productId);
      return product && entry.quantity > 0
        ? [
            shopPurchase(
              product,
              unfulfilledPurchase(
                product,
                entry,
                fulfillment.forUnfulfilled(product.storeProductIdWindows),
              ),
            ),
          ]
        : [];
    });
  };
  /** What the Store still holds unfulfilled of a consumable. */
  const balanceOf = async (productId: string): Promise<number> =>
    (await shell.invoke<BridgeUnfulfilled[]>("store_unfulfilled")).find(
      (entry) => entry.productId === productId,
    )?.quantity ?? 0;
  // A Store-managed consumable can sell several units at once; the sheet does not say how many, the balance does.
  const boughtQuantity = async (productId: string): Promise<number> =>
    (await catalog()).managedBy.get(productId) === "store"
      ? (await balanceOf(productId)) || 1
      : 1;
  /** Written down before it goes out, so a report whose answer is lost can be repeated as it was sent. */
  const report = async (
    storeId: string,
    trackingId: string,
    quantity: number,
  ): Promise<void> => {
    fulfillment.send(storeId, trackingId, quantity);
    await shell.invoke<void>("store_fulfill", {
      storeId,
      quantity,
      trackingId,
    });
  };
  return {
    descriptor: {
      storeId: STORE_ID,
      channel: "microsoft-store",
      billingRoute: "store",
      capabilities: {
        nonConsumable: "supported",
        consumable: "supported",
        subscription: "supported",
        subscriptionChange: "unsupported",
        offerCode: "unsupported",
        alternativeBilling: "unsupported",
        appOwnership: "supported",
        restore: "store-ownership",
        clientReceipt: "unsupported",
        purchaseUi: "store-sheet",
      },
    },
    loadProducts: async () => (await catalog()).products.map(shopProduct),
    owner: "the signed-in Microsoft Store account",
    howTo: () => [
      "Press Purchase; the Microsoft Store sheet opens over this window.",
      "The Store has no sandbox: only a published (hidden) listing's free or test-priced add-on can be bought.",
      "A consumable is reported as fulfilled when the transaction finishes, so the Store sells it again; an unfulfilled one is finished when a purchase screen opens.",
      "Restart the app: purchases come back from the Store's licenses, not from this page.",
    ],
    owned: async () => (await owned()).map(([product]) => product.id),
    availablePurchases: async () => [
      ...(await owned()).map(([product, license]) =>
        shopPurchase(product, licensePurchase(product, license)),
      ),
      ...(await unfinished()),
    ],
    unfinishedPurchases: unfinished,
    activeSubscriptions: async () =>
      (await owned()).flatMap(([product, license]) =>
        product.type === "subs"
          ? [shopSubscription(subscriptionOf(license))]
          : [],
      ),
    purchase: async (productId, onStatus) => {
      const product = await find(productId);
      const result = await shell.invoke<StorePurchase>("store_purchase", {
        storeId: product.storeProductIdWindows,
      });
      onStatus(result.status);
      if (result.status === "failed") throw toPurchaseError(result.error);
      if (result.status === "cancelled") return { kind: "cancelled" };
      // A consumable is identified by its tracking id, anything else by the add-on's Store ID, as licensePurchase reads it back after a restart.
      const id = isConsumable(product)
        ? fulfillment.forNewPurchase(product.storeProductIdWindows)
        : product.storeProductIdWindows;
      return {
        kind: "purchased",
        purchase: shopPurchase(
          product,
          sessionPurchase(
            product,
            id,
            Date.now(),
            // 0 is a balance not read yet; finish reads it again before reporting anything.
            await boughtQuantity(productId).catch(() => 0),
          ),
        ),
        verifiedBy: "store",
      };
    },
    finish: async (purchase) => {
      const product = await find(purchase.productId);
      if (!isConsumable(product)) return;
      const storeId = product.storeProductIdWindows;
      const quantity = purchase.quantity || (await boughtQuantity(product.id));
      const outstanding = fulfillment.outstanding(storeId);
      if (!outstanding) {
        await report(storeId, purchase.id, quantity);
        fulfillment.done(storeId);
        return;
      }
      // The Store answers a tracking id it already fulfilled with success, whatever it sold since: repeat that report as it was sent, whichever row asked, then report what is left under a new id.
      let refusal: unknown = null;
      try {
        await report(
          storeId,
          outstanding.trackingId,
          outstanding.quantity ?? quantity,
        );
      } catch (error) {
        // item-not-owned: nothing was fulfilled under that id, and the balance changed since.
        if (
          !(error instanceof PurchaseError && error.code === "item-not-owned")
        )
          throw error;
        refusal = error;
      }
      // The repeated report stays written down until the balance is read: without it, the next try would take a Store success for the units still left.
      const left = await balanceOf(product.id);
      if (left)
        await report(storeId, fulfillment.forNewPurchase(storeId), left);
      else if (refusal) throw refusal;
      fulfillment.done(storeId);
    },
    // Each subscription add-on is a separate Store subscription; the Microsoft account page cancels or renews it, as the Store has no plan-change API for an app.
    manageSubscriptions: () =>
      shell.invoke<void>("open_external", {
        url: "https://account.microsoft.com/services",
      }),
    appLicense: async () =>
      appOwnershipOf(await shell.invoke<string>("store_app_license")),
    redeemCode: () =>
      shell.invoke<void>("open_external", {
        url: "https://www.microsoft.com/redeem",
      }),
    // The device turns IAPKit's tickets into the signed-in account's Store ID keys.
    iapkitEvidence: async (purchase, tickets) => {
      const product = await find(purchase.productId);
      if (
        isConsumable(product) &&
        (await catalog()).managedBy.get(product.id) === "store"
      ) {
        throw new PurchaseError(
          "feature-not-supported",
          "IAPKit reports ready-to-consume only for developer-managed consumables, and this add-on is Store-managed",
        );
      }
      const { collectionsTicket, purchaseTicket } = await tickets();
      // IAPKit needs the purchase key only for a subscription's recurrence.
      const keys = await shell.invoke<{
        collectionsKey: string;
        purchaseKey?: string;
      }>("store_id_keys", {
        collectionsTicket,
        ...(product.type === "subs" ? { purchaseTicket } : {}),
      });
      return {
        microsoft: {
          productId: product.id,
          storeProductId: product.storeProductIdWindows,
          ...keys,
        },
      };
    },
  };
}
