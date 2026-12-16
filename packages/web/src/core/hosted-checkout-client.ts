import type { ProductRequest } from "@hyodotdev/openiap-client-protocol";

import {
  PurchaseError,
  TERMINAL_STATUSES,
  isPurchaseErrorCode,
  type ActiveSubscription,
  type AdapterDescriptor,
  type CheckoutProduct,
  type DistributionChannel,
  type EntitlementsResult,
  type PurchaseAttempt,
  type PurchaseWeb,
} from "./types.ts";

export interface HostedCheckoutClientOptions {
  /** The server's origin: https, or http on a loopback host. */
  serverUrl: string;
  /** The app's own session credentials, read for every request; the server names the account from them. */
  headers: () => Record<string, string> | Promise<Record<string, string>>;
  channel: Exclude<DistributionChannel, "microsoft-store">;
  /** The server's payment provider id, from `GET /v1/products`. */
  storeId: string;
  /** The server can run a sandbox renewal now, from `GET /v1/products`. */
  sandboxRenewal?: boolean;
  /** Opens the hosted checkout: the page itself on web, the system browser on desktop. */
  openUrl: (url: string) => void | Promise<void>;
  fetch?: typeof fetch;
}

export interface WaitOptions {
  /** Resolves early when the app gets a return signal (loopback hit, focus, route). */
  wake?: Wake;
  signal?: AbortSignal;
  timeoutMs?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  onUpdate?: (attempt: PurchaseAttempt) => void;
}

/** `wake()` cuts the current backoff wait short, or the next one if no wait is running. */
export class Wake {
  #resolve: (() => void) | null = null;
  #pending = false;

  wait(ms: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.resolve();
    if (this.#pending) {
      this.#pending = false;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const done = (): void => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", done);
        this.#resolve = null;
        resolve();
      };
      const timer = setTimeout(done, ms);
      signal?.addEventListener("abort", done);
      this.#resolve = done;
    });
  }

  wake(): void {
    if (this.#resolve) this.#resolve();
    else this.#pending = true;
  }
}

/** `setTimeout` fires a longer delay at once. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/** One request, headers callback and answer included; the server may make several provider calls of up to 30 s each for it. */
const REQUEST_TIMEOUT_MS = 3 * 60_000;
/** The server waits up to ten minutes for the provider to run a sandbox renewal. */
const RENEWAL_TIMEOUT_MS = 12 * 60_000;

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** https, or http on a loopback host such as the sample server's: a URL the client may hand to a browser, or send credentials to. */
export function isOpenableUrl(candidate: string): boolean {
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  return (
    url.protocol === "https:" ||
    (url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname))
  );
}

/** Throws unless `url` is openable, so a server cannot make the app open a file, a script, or a plain-http page. */
export function requireOpenableUrl(url: unknown): string {
  if (typeof url === "string" && isOpenableUrl(url)) return url;
  throw new PurchaseError(
    "service-error",
    "the server sent a page URL that is not https (or http on a loopback host); it was not opened",
  );
}

/** Settles as `work` does, or rejects once `signal` aborts, so a callback that never settles cannot hold a request. */
async function abortable<T>(
  work: T | Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  let abort = (): void => {};
  const aborted = new Promise<never>((_resolve, reject) => {
    abort = () => reject(signal.reason);
    // The call that made `work` may have aborted it already.
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort);
  });
  try {
    return await Promise.race([aborted, work]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

/** The subscription after a sandbox renewal; null once it ended. */
export interface RenewalResult {
  subscription: ActiveSubscription | null;
}

/** Shared web and direct-distribution desktop adapter; the server owns every grant. */
export class HostedCheckoutClient {
  readonly descriptor: AdapterDescriptor;
  readonly sandboxRenewal: boolean;
  readonly #options: HostedCheckoutClientOptions;
  readonly #fetch: typeof fetch;

  constructor(options: HostedCheckoutClientOptions) {
    this.#options = options;
    this.#fetch = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.sandboxRenewal = options.sandboxRenewal ?? false;
    this.descriptor = {
      storeId: options.storeId,
      channel: options.channel,
      billingRoute: "direct",
      capabilities: {
        nonConsumable: "supported",
        consumable: "supported",
        subscription: "supported",
        subscriptionChange: "supported",
        offerCode: "unsupported",
        alternativeBilling: "unsupported",
        appOwnership: "unsupported",
        restore: "server-requery",
        clientReceipt: "unsupported",
        purchaseUi: "hosted-checkout",
      },
    };
  }

  /** Reads the catalog and the server's provider id, then returns a client for it. */
  static async connect(
    options: Omit<HostedCheckoutClientOptions, "storeId">,
  ): Promise<{ client: HostedCheckoutClient; products: CheckoutProduct[] }> {
    const probe = new HostedCheckoutClient({ ...options, storeId: "unknown" });
    const catalog = await probe.#catalog();
    return {
      client: new HostedCheckoutClient({
        ...options,
        storeId: catalog.storeId,
        sandboxRenewal: catalog.sandboxRenewal ?? false,
      }),
      products: catalog.products,
    };
  }

  /** The server's catalog, narrowed to `request.skus` and `request.type` when given. */
  async fetchProducts(
    request?: ProductRequest | null,
  ): Promise<CheckoutProduct[]> {
    const { products } = await this.#catalog();
    const skus = request?.skus?.length ? new Set(request.skus) : null;
    const type = request?.type;
    return products.filter(
      (product) =>
        (!skus || skus.has(product.id)) &&
        (!type || type === "all" || product.type === type),
    );
  }

  #catalog(): Promise<{
    storeId: string;
    products: CheckoutProduct[];
    sandboxRenewal?: boolean;
  }> {
    return this.#request("/v1/products");
  }

  /** Creates a server-side attempt bound to this account, then opens its checkout. */
  async requestPurchase(
    productId: string,
    options: { returnUrl?: string; idempotencyKey?: string } = {},
  ): Promise<PurchaseAttempt> {
    const attempt = await this.#request<PurchaseAttempt>(
      "/v1/purchase-attempts",
      {
        method: "POST",
        body: JSON.stringify({ productId, returnUrl: options.returnUrl }),
        headers: options.idempotencyKey
          ? { "idempotency-key": options.idempotencyKey }
          : {},
      },
    );
    // An idempotent replay can return a finished attempt; only an open one has a checkout to show.
    if (attempt.status === "pending") {
      await this.#options.openUrl(requireOpenableUrl(attempt.checkoutUrl));
    }
    return attempt;
  }

  getAttempt(
    attemptId: string,
    options: { signal?: AbortSignal } = {},
  ): Promise<PurchaseAttempt> {
    return this.#request<PurchaseAttempt>(
      `/v1/purchase-attempts/${encodeURIComponent(attemptId)}`,
      { signal: options.signal },
    );
  }

  /** Closes an unpaid checkout the buyer left; answers with the confirmed attempt instead if it was paid after all. */
  cancelAttempt(attemptId: string): Promise<PurchaseAttempt> {
    return this.#request<PurchaseAttempt>(
      `/v1/purchase-attempts/${encodeURIComponent(attemptId)}/cancel`,
      { method: "POST" },
    );
  }

  async getEntitlements(): Promise<string[]> {
    return (await this.entitlements()).productIds;
  }

  /** The Commerce Protocol `EntitlementsResult`, with each subscription's state, such as InGracePeriod. */
  entitlements(): Promise<EntitlementsResult> {
    return this.#request<EntitlementsResult>("/v1/entitlements");
  }

  /** Owned non-consumables, unfinished consumables, and the purchases of live subscriptions. */
  getAvailablePurchases(): Promise<PurchaseWeb[]> {
    return this.#request<PurchaseWeb[]>("/v1/purchases");
  }

  /** Server-requery restore: re-reads the account's purchases from the server, which holds them all. */
  async restorePurchases(): Promise<void> {
    await this.getAvailablePurchases();
  }

  /**
   * Consumes a consumable or acknowledges anything else; the server records it.
   * The server knows each product's type, so `isConsumable` is not needed.
   */
  finishTransaction({
    purchase,
  }: {
    purchase: Pick<PurchaseWeb, "id">;
    isConsumable?: boolean | null;
  }): Promise<PurchaseWeb> {
    return this.#request<PurchaseWeb>(
      `/v1/purchases/${encodeURIComponent(purchase.id)}/finish`,
      { method: "POST" },
    );
  }

  /** The account's subscriptions, narrowed to `subscriptionIds` when given. */
  async getActiveSubscriptions(
    subscriptionIds?: string[] | null,
  ): Promise<ActiveSubscription[]> {
    const all = await this.#request<ActiveSubscription[]>("/v1/subscriptions");
    const ids = subscriptionIds?.length ? new Set(subscriptionIds) : null;
    return ids ? all.filter((sub) => ids.has(sub.productId)) : all;
  }

  async hasActiveSubscriptions(
    subscriptionIds?: string[] | null,
  ): Promise<boolean> {
    return (await this.getActiveSubscriptions(subscriptionIds)).some(
      (sub) => sub.isActive,
    );
  }

  /** Upgrades switch now with a prorated charge; downgrades are scheduled for the renewal date. */
  changeSubscription(productId: string): Promise<ActiveSubscription> {
    return this.#request<ActiveSubscription>("/v1/subscriptions/change", {
      method: "POST",
      body: JSON.stringify({ productId }),
    });
  }

  /** false cancels at the period end; true reactivates. */
  setAutoRenew(willRenew: boolean): Promise<ActiveSubscription> {
    return this.#request<ActiveSubscription>("/v1/subscriptions/auto-renew", {
      method: "POST",
      body: JSON.stringify({ willRenew }),
    });
  }

  /** Sandbox only: the provider renews now, on a scheduled plan if any, or ends a cancelled subscription. */
  renewNow(): Promise<RenewalResult> {
    return this.#request<RenewalResult>(
      "/v1/subscriptions/renew-now",
      { method: "POST" },
      RENEWAL_TIMEOUT_MS,
    );
  }

  /** Opens the provider's management page; `returnUrl` is where it sends the buyer back. */
  async deepLinkToSubscriptions(
    options?: { returnUrl?: string | null } | null,
  ): Promise<void> {
    const returnUrl = options?.returnUrl ?? undefined;
    const { url } = await this.#request<{ url: string }>(
      "/v1/subscriptions/manage",
      { method: "POST", body: JSON.stringify({ returnUrl }) },
    );
    await this.#options.openUrl(requireOpenableUrl(url));
  }

  /**
   * Re-queries the server with backoff until the attempt is terminal; never trusts a return URL.
   * A failed or cancelled attempt is returned, not thrown. `timeoutMs` and `signal` also stop the request in flight:
   * the latest attempt read is then returned, or a `network-error` thrown when there is none.
   */
  async waitForAttempt(
    attemptId: string,
    options: WaitOptions = {},
  ): Promise<PurchaseAttempt> {
    const { signal } = options;
    const wake = options.wake ?? new Wake();
    const maxDelay = options.maxDelayMs ?? 10_000;
    let delay = options.initialDelayMs ?? 1_000;
    let last: PurchaseAttempt | null = null;
    const stop = new AbortController();
    const leave = (): void => stop.abort(signal?.reason);
    const deadline = setTimeout(
      () => stop.abort(new Error("the server did not answer in time")),
      Math.min(options.timeoutMs ?? 5 * 60_000, MAX_TIMER_MS),
    );
    signal?.addEventListener("abort", leave);
    if (signal?.aborted) leave();
    try {
      for (;;) {
        try {
          const attempt = await this.getAttempt(attemptId, {
            signal: stop.signal,
          });
          if (attempt.status !== last?.status) options.onUpdate?.(attempt);
          last = attempt;
          if (TERMINAL_STATUSES.has(attempt.status)) return attempt;
        } catch (error) {
          // Network and server hiccups are retried; anything else (e.g. a foreign attempt) is final.
          const transient =
            error instanceof PurchaseError &&
            (error.code === "network-error" || error.code === "service-error");
          if (!transient || (stop.signal.aborted && !last)) throw error;
        }
        if (last && stop.signal.aborted) return last;
        await wake.wait(delay, stop.signal);
        delay = Math.min(delay * 2, maxDelay);
      }
    } finally {
      clearTimeout(deadline);
      signal?.removeEventListener("abort", leave);
    }
  }

  /** Ends as `network-error` at the timeout or the caller's signal; the server may still have done the work, so read its state again. */
  async #request<T>(
    path: string,
    init: RequestInit = {},
    timeoutMs = REQUEST_TIMEOUT_MS,
  ): Promise<T> {
    const { serverUrl } = this.#options;
    if (!isOpenableUrl(serverUrl)) {
      throw new PurchaseError(
        "developer-error",
        "serverUrl must be https, or http on a loopback host: requests carry the session",
      );
    }
    const deadline = new AbortController();
    const timer = setTimeout(
      () => deadline.abort(new Error("the server did not answer in time")),
      timeoutMs,
    );
    const signal = init.signal
      ? AbortSignal.any([init.signal, deadline.signal])
      : deadline.signal;
    try {
      return await this.#send<T>(new URL(path, serverUrl), { ...init, signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async #send<T>(
    url: URL,
    init: RequestInit & { signal: AbortSignal },
  ): Promise<T> {
    let response: Response;
    try {
      init.signal.throwIfAborted();
      const session = await abortable(this.#options.headers(), init.signal);
      response = await this.#fetch(url, {
        ...init,
        // A redirect could carry the session to another host.
        redirect: "error",
        headers: {
          "content-type": "application/json",
          ...session,
          ...init.headers,
        },
      });
    } catch (error) {
      throw new PurchaseError("network-error", String(error));
    }
    const body: unknown = await response.json().catch((error: unknown) => {
      // Only an error answer may come without a JSON body, and only once it ended.
      if (response.ok || init.signal.aborted)
        throw new PurchaseError("network-error", String(error));
      return null;
    });
    if (response.ok) return body as T;
    const failure = (body ?? {}) as { code?: unknown; message?: unknown };
    const message =
      typeof failure.message === "string"
        ? failure.message
        : `HTTP ${response.status}`;
    // A code this client does not know is reported as a service error, keeping the server's code in the message.
    throw isPurchaseErrorCode(failure.code)
      ? new PurchaseError(failure.code, message)
      : new PurchaseError(
          "service-error",
          typeof failure.code === "string"
            ? `${failure.code}: ${message}`
            : message,
        );
  }
}
