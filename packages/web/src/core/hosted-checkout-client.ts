import {
  CommerceError,
  TERMINAL_STATUSES,
  isCommerceErrorCode,
  type ActiveSubscription,
  type AdapterDescriptor,
  type CheckoutProduct,
  type DistributionChannel,
  type EntitlementsResult,
  type PurchaseAttempt,
  type PurchaseWeb,
} from "./types.ts";

export interface HostedCheckoutClientOptions {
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

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** A URL the client may hand to a browser: https, or http on a loopback host such as the sample server's own Paddle checkout page. */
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
  throw new CommerceError(
    "service-error",
    "the server sent a page URL that is not https (or http on a loopback host); it was not opened",
  );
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

  async fetchProducts(): Promise<CheckoutProduct[]> {
    return (await this.#catalog()).products;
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

  getAttempt(attemptId: string): Promise<PurchaseAttempt> {
    return this.#request<PurchaseAttempt>(
      `/v1/purchase-attempts/${encodeURIComponent(attemptId)}`,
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

  /** Consumes a consumable or acknowledges anything else; the server records it. */
  finishTransaction(purchase: Pick<PurchaseWeb, "id">): Promise<PurchaseWeb> {
    return this.#request<PurchaseWeb>(
      `/v1/purchases/${encodeURIComponent(purchase.id)}/finish`,
      { method: "POST" },
    );
  }

  getActiveSubscriptions(): Promise<ActiveSubscription[]> {
    return this.#request<ActiveSubscription[]>("/v1/subscriptions");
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
    return this.#request<RenewalResult>("/v1/subscriptions/renew-now", {
      method: "POST",
    });
  }

  /** deepLinkToSubscriptions: opens the provider's management page. */
  async deepLinkToSubscriptions(returnUrl?: string): Promise<void> {
    const { url } = await this.#request<{ url: string }>(
      "/v1/subscriptions/manage",
      { method: "POST", body: JSON.stringify({ returnUrl }) },
    );
    await this.#options.openUrl(requireOpenableUrl(url));
  }

  /** Re-queries the server with backoff until the attempt is terminal; never trusts a return URL. */
  async waitForAttempt(
    attemptId: string,
    options: WaitOptions = {},
  ): Promise<PurchaseAttempt> {
    const wake = options.wake ?? new Wake();
    const deadline = Date.now() + (options.timeoutMs ?? 5 * 60_000);
    const maxDelay = options.maxDelayMs ?? 10_000;
    let delay = options.initialDelayMs ?? 1_000;
    let last: PurchaseAttempt | null = null;
    for (;;) {
      try {
        const attempt = await this.getAttempt(attemptId);
        if (attempt.status !== last?.status) options.onUpdate?.(attempt);
        last = attempt;
        if (TERMINAL_STATUSES.has(attempt.status)) return attempt;
      } catch (error) {
        // Network and server hiccups are retried; anything else (e.g. a foreign attempt) is final.
        const transient =
          error instanceof CommerceError &&
          (error.code === "network-error" || error.code === "service-error");
        const stopping = options.signal?.aborted || Date.now() >= deadline;
        if (!transient || (stopping && !last)) throw error;
      }
      if (last && (options.signal?.aborted || Date.now() >= deadline)) {
        return last;
      }
      await wake.wait(
        Math.min(delay, Math.max(0, deadline - Date.now())),
        options.signal,
      );
      delay = Math.min(delay * 2, maxDelay);
    }
  }

  async #request<T>(path: string, init: RequestInit = {}): Promise<T> {
    let response: Response;
    try {
      response = await this.#fetch(new URL(path, this.#options.serverUrl), {
        ...init,
        headers: {
          "content-type": "application/json",
          ...(await this.#options.headers()),
          ...init.headers,
        },
      });
    } catch (error) {
      throw new CommerceError("network-error", String(error));
    }
    const body: unknown = await response.json().catch(() => null);
    if (response.ok) return body as T;
    const failure = (body ?? {}) as { code?: unknown; message?: unknown };
    const message =
      typeof failure.message === "string"
        ? failure.message
        : `HTTP ${response.status}`;
    // A code this client does not know is reported as a service error, keeping the server's code in the message.
    throw isCommerceErrorCode(failure.code)
      ? new CommerceError(failure.code, message)
      : new CommerceError(
          "service-error",
          typeof failure.code === "string"
            ? `${failure.code}: ${message}`
            : message,
        );
  }
}
