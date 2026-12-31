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
  type PurchaseAttemptStatus,
  type PurchaseWeb,
} from "./types.ts";

export interface HostedCheckoutClientOptions {
  /** The server's bare origin, with no path: https, or http on a loopback host. */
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

/** This computer's names, as `URL.hostname` gives them. */
export const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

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
    (url.protocol === "http:" && LOOPBACK_HOSTS.includes(url.hostname))
  );
}

/** The origin of an openable URL that is nothing but an origin; null for one with a path, a query, or a fragment. */
export function bareOrigin(candidate: string): string | null {
  if (!isOpenableUrl(candidate)) return null;
  const { href, origin } = new URL(candidate);
  // A path, a query or a fragment, even an empty one, shows in the parsed href.
  return href === `${origin}/` ? origin : null;
}

/** The URL as the parser reads it, so an opener gets no stray whitespace, line break, or quote. Throws unless it is openable, so a server cannot make the app open a file, a script, or a plain-http page. */
export function requireOpenableUrl(url: unknown): string {
  if (typeof url === "string" && isOpenableUrl(url)) return new URL(url).href;
  throw new PurchaseError(
    "service-error",
    "the server sent a page URL that is not https (or http on a loopback host); it was not opened",
  );
}

const ATTEMPT_STATUSES: ReadonlySet<string> = new Set([
  "pending",
  "processing",
  "succeeded",
  "cancelled",
  "failed",
] satisfies PurchaseAttemptStatus[]);

function malformed(what: string): PurchaseError {
  return new PurchaseError(
    "service-error",
    `the server sent a malformed ${what}`,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface Catalog {
  storeId: string;
  products: CheckoutProduct[];
  sandboxRenewal?: boolean;
}

/** Checks only what this client reads before it acts: the provider id and a list of products with ids. */
function isCatalog(body: unknown): body is Catalog {
  return (
    isRecord(body) &&
    typeof body.storeId === "string" &&
    Array.isArray(body.products) &&
    body.products.every(
      (product) => isRecord(product) && typeof product.id === "string",
    )
  );
}

function catalogOf(body: unknown): Catalog {
  if (!isCatalog(body)) throw malformed("catalog");
  return body;
}

/** Checks only what this client reads before it acts: the id and a status it knows. */
function isAttempt(body: unknown): body is PurchaseAttempt {
  return (
    isRecord(body) &&
    typeof body.id === "string" &&
    typeof body.status === "string" &&
    ATTEMPT_STATUSES.has(body.status)
  );
}

function attemptOf(body: unknown): PurchaseAttempt {
  if (!isAttempt(body)) throw malformed("purchase attempt");
  return body;
}

function recordOf<T>(body: unknown, what: string): T {
  if (!isRecord(body)) throw malformed(what);
  return body as T;
}

function listOf<T>(body: unknown, what: string): T[] {
  if (!Array.isArray(body) || !body.every(isRecord)) throw malformed(what);
  return body as T[];
}

/** 4xx answers that a later try can get past: a timeout, a request sent too early, a rate limit. */
const RETRYABLE_REFUSALS = new Set([408, 425, 429]);

/** Errors made from a 4xx that asking again would only repeat; the code alone cannot say so. */
const refusals = new WeakSet<PurchaseError>();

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
    // Bound, so `const { requestPurchase } = client` works.
    for (const name of Object.getOwnPropertyNames(
      HostedCheckoutClient.prototype,
    )) {
      const method: unknown = Reflect.get(this, name);
      if (name === "constructor" || typeof method !== "function") continue;
      Object.defineProperty(this, name, {
        value: method.bind(this),
        configurable: true,
        writable: true,
      });
    }
  }

  /** Reads the catalog and the server's provider id, then returns a client for it. */
  static async connect(
    options: Omit<HostedCheckoutClientOptions, "storeId" | "sandboxRenewal">,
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

  /** The server's catalog of `request.type`, in-app products when unset as in the Client Protocol and everything for `all`, narrowed to `request.skus` when it names any. */
  async fetchProducts(
    request?: ProductRequest | null,
  ): Promise<CheckoutProduct[]> {
    const { products } = await this.#catalog();
    const skus = request?.skus?.length ? new Set(request.skus) : null;
    const type = request?.type ?? "in-app";
    return products.filter(
      (product) =>
        (!skus || skus.has(product.id)) &&
        (type === "all" || product.type === type),
    );
  }

  async #catalog(): Promise<Catalog> {
    return catalogOf(await this.#request("/v1/products"));
  }

  /** Creates an account-bound attempt and opens its checkout; resolves with the attempt, whose purchase comes later from `getAvailablePurchases`, and a left checkout ends `cancelled` instead of throwing. */
  async requestPurchase(
    productId: string,
    options: { returnUrl?: string; idempotencyKey?: string } = {},
  ): Promise<PurchaseAttempt> {
    const attempt = attemptOf(
      await this.#request("/v1/purchase-attempts", {
        method: "POST",
        body: JSON.stringify({ productId, returnUrl: options.returnUrl }),
        headers: options.idempotencyKey
          ? { "idempotency-key": options.idempotencyKey }
          : {},
      }),
    );
    // An idempotent replay can return a finished attempt; only an open one has a checkout to show.
    if (attempt.status === "pending") {
      await this.#options.openUrl(requireOpenableUrl(attempt.checkoutUrl));
    }
    return attempt;
  }

  async getAttempt(
    attemptId: string,
    options: { signal?: AbortSignal } = {},
  ): Promise<PurchaseAttempt> {
    return attemptOf(
      await this.#request(
        `/v1/purchase-attempts/${encodeURIComponent(attemptId)}`,
        { signal: options.signal },
      ),
    );
  }

  /** Closes an unpaid checkout the buyer left; answers with the confirmed attempt instead if it was paid after all. */
  async cancelAttempt(attemptId: string): Promise<PurchaseAttempt> {
    return attemptOf(
      await this.#request(
        `/v1/purchase-attempts/${encodeURIComponent(attemptId)}/cancel`,
        { method: "POST" },
      ),
    );
  }

  async getEntitlements(): Promise<string[]> {
    return (await this.entitlements()).productIds;
  }

  /** The Commerce Protocol `EntitlementsResult`, with each subscription's state, such as InGracePeriod. */
  async entitlements(): Promise<EntitlementsResult> {
    const body = recordOf<EntitlementsResult>(
      await this.#request("/v1/entitlements"),
      "entitlements answer",
    );
    if (!Array.isArray(body.productIds)) throw malformed("entitlements answer");
    return body;
  }

  /** Owned non-consumables, unfinished consumables, and the purchases of live subscriptions. */
  async getAvailablePurchases(): Promise<PurchaseWeb[]> {
    return listOf(await this.#request("/v1/purchases"), "purchase list");
  }

  /** Server-requery restore: re-reads the account's purchases from the server, which holds them all. */
  async restorePurchases(): Promise<void> {
    await this.getAvailablePurchases();
  }

  /** Consumes a consumable or acknowledges anything else; the server knows each product's type, so `isConsumable` is not needed. */
  async finishTransaction({
    purchase,
  }: {
    purchase: Pick<PurchaseWeb, "id">;
    isConsumable?: boolean | null;
  }): Promise<PurchaseWeb> {
    return recordOf(
      await this.#request(
        `/v1/purchases/${encodeURIComponent(purchase.id)}/finish`,
        { method: "POST" },
      ),
      "purchase",
    );
  }

  /** The account's subscriptions, narrowed to `subscriptionIds` when given. */
  async getActiveSubscriptions(
    subscriptionIds?: string[] | null,
  ): Promise<ActiveSubscription[]> {
    const all = listOf<ActiveSubscription>(
      await this.#request("/v1/subscriptions"),
      "subscription list",
    );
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
  async changeSubscription(productId: string): Promise<ActiveSubscription> {
    return recordOf(
      await this.#request("/v1/subscriptions/change", {
        method: "POST",
        body: JSON.stringify({ productId }),
      }),
      "subscription",
    );
  }

  /** false cancels at the period end; true reactivates. */
  async setAutoRenew(willRenew: boolean): Promise<ActiveSubscription> {
    return recordOf(
      await this.#request("/v1/subscriptions/auto-renew", {
        method: "POST",
        body: JSON.stringify({ willRenew }),
      }),
      "subscription",
    );
  }

  /** Sandbox only: the provider renews now, on a scheduled plan if any, or ends a cancelled subscription. */
  async renewNow(): Promise<RenewalResult> {
    const body = recordOf<RenewalResult>(
      await this.#request(
        "/v1/subscriptions/renew-now",
        { method: "POST" },
        RENEWAL_TIMEOUT_MS,
      ),
      "renewal",
    );
    // Only an explicit null means that the subscription ended.
    if (body.subscription !== null && !isRecord(body.subscription))
      throw malformed("renewal");
    return body;
  }

  /** Opens the provider's management page; `returnUrl` is where it sends the buyer back. */
  async deepLinkToSubscriptions(
    options?: { returnUrl?: string | null } | null,
  ): Promise<void> {
    const returnUrl = options?.returnUrl ?? undefined;
    const { url } = recordOf<{ url: unknown }>(
      await this.#request("/v1/subscriptions/manage", {
        method: "POST",
        body: JSON.stringify({ returnUrl }),
      }),
      "management page",
    );
    await this.#options.openUrl(requireOpenableUrl(url));
  }

  /** Re-reads the attempt with backoff until it is terminal and returns it, failed or cancelled included; at the timeout or abort it returns the latest read, or throws if there is none: the last failure, or `network-error` when the server never answered. */
  async waitForAttempt(
    attemptId: string,
    options: WaitOptions = {},
  ): Promise<PurchaseAttempt> {
    const { signal } = options;
    const wake = options.wake ?? new Wake();
    const maxDelay = options.maxDelayMs ?? 10_000;
    let delay = options.initialDelayMs ?? 1_000;
    let last: PurchaseAttempt | null = null;
    let failure: PurchaseError | null = null;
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
            (error.code === "network-error" ||
              error.code === "service-error") &&
            !refusals.has(error);
          if (!transient) throw error;
          if (stop.signal.aborted && !last) throw failure ?? error;
          failure = error;
        }
        if (last && stop.signal.aborted) return last;
        await wake.wait(delay, stop.signal);
        delay = Math.min(Math.max(delay, 1) * 2, maxDelay);
      }
    } finally {
      clearTimeout(deadline);
      signal?.removeEventListener("abort", leave);
    }
  }

  /** Ends as `network-error` at the timeout or the caller's signal; the server may still have done the work, so read its state again. */
  async #request(
    path: string,
    init: RequestInit = {},
    timeoutMs = REQUEST_TIMEOUT_MS,
  ): Promise<unknown> {
    // A path would be dropped when the route is resolved, sending the session somewhere else on that host.
    const serverUrl = bareOrigin(this.#options.serverUrl);
    if (!serverUrl) {
      throw new PurchaseError(
        "developer-error",
        "serverUrl must be a bare https origin, or an http one on a loopback host, with no path: requests carry the session",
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
      return await this.#send(new URL(path, serverUrl), { ...init, signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async #send(
    url: URL,
    init: RequestInit & { signal: AbortSignal },
  ): Promise<unknown> {
    let session: Record<string, string>;
    try {
      init.signal.throwIfAborted();
      session = await abortable(this.#options.headers(), init.signal);
    } catch (error) {
      // A failing headers callback would fail again on a retry, so only a timeout or an abort is a network error.
      throw init.signal.aborted
        ? new PurchaseError("network-error", String(error))
        : new PurchaseError(
            "developer-error",
            `the headers callback failed: ${String(error)}`,
          );
    }
    let response: Response;
    try {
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
      // A body that arrived but is not JSON fails to parse; a cut connection or an abort fails otherwise.
      const arrived = error instanceof SyntaxError && !init.signal.aborted;
      if (response.ok && arrived) throw malformed("answer: it is not JSON");
      if (response.ok || init.signal.aborted)
        throw new PurchaseError("network-error", String(error));
      return null;
    });
    if (response.ok) return body;
    const failure = (body ?? {}) as { code?: unknown; message?: unknown };
    const message =
      typeof failure.message === "string"
        ? failure.message
        : `HTTP ${response.status}`;
    // A code this client does not know is reported as a service error, keeping the server's code in the message.
    if (isPurchaseErrorCode(failure.code))
      throw new PurchaseError(failure.code, message);
    const error = new PurchaseError(
      "service-error",
      typeof failure.code === "string"
        ? `${failure.code}: ${message}`
        : message,
    );
    if (response.status < 500 && !RETRYABLE_REFUSALS.has(response.status))
      refusals.add(error);
    throw error;
  }
}
