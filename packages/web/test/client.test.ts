import { afterEach, describe, expect, it, vi } from "vitest";

import {
  HostedCheckoutClient,
  Wake,
} from "../src/core/hosted-checkout-client.ts";
import { devAccountHeaders } from "../src/core/example-flows.ts";
import { PurchaseError } from "../src/core/types.ts";
import {
  clientFor,
  grantCount,
  MONTHLY,
  PRODUCT,
  YEARLY,
  sessionOf,
  startServer,
  type Running,
} from "./harness.ts";

let running: Running | undefined;
afterEach(async () => {
  await running?.close();
  running = undefined;
});

async function start(dataDir?: string): Promise<Running> {
  running = await startServer(dataDir);
  return running;
}

describe("destructured calls", () => {
  it("keep working without the client object", async () => {
    const { getActiveSubscriptions, hasActiveSubscriptions } =
      new HostedCheckoutClient({
        serverUrl: "https://server.test",
        headers: () => ({}),
        channel: "web",
        storeId: "stripe",
        openUrl: () => {},
        fetch: () =>
          Promise.resolve(Response.json([{ productId: "p", isActive: true }])),
      });
    expect(await hasActiveSubscriptions()).toBe(true);
    expect(await getActiveSubscriptions(["other"])).toEqual([]);
  });
});

const PENDING = { id: "pa_1", status: "pending" };

/** Never answers, and fails like fetch does once the request is aborted. */
const stalled: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    const signal = init?.signal;
    if (signal?.aborted) reject(signal.reason);
    signal?.addEventListener("abort", () => reject(signal.reason));
  });

/** Sends the headers, then neither the body nor an end. */
const stalledBodyOf =
  (status: number): typeof fetch =>
  async (_input, init) => {
    init?.signal?.throwIfAborted();
    return new Response(
      new ReadableStream({
        start: (controller) =>
          init?.signal?.addEventListener("abort", () =>
            controller.error(init.signal?.reason),
          ),
      }),
      { status },
    );
  };
const STALLS = [
  ["request", stalled],
  ["body", stalledBodyOf(200)],
  ["error body", stalledBodyOf(503)],
] as const;

const answer: typeof fetch = async () => new Response(JSON.stringify(PENDING));

/** A client whose requests are answered by `steps` in turn, the last one repeating. */
function clientOf(...steps: Array<typeof fetch>): HostedCheckoutClient {
  let calls = 0;
  return new HostedCheckoutClient({
    serverUrl: "https://server.test",
    headers: () => ({}),
    channel: "web",
    storeId: "stripe",
    openUrl: () => {},
    fetch: (input, init) =>
      steps[Math.min(calls++, steps.length - 1)]!(input, init),
  });
}

describe("waitForAttempt with a server that stops answering", () => {
  it.each(STALLS)(
    "ends a stalled first %s at the timeout or the signal",
    async (_part, stall) => {
      await expect(
        clientOf(stall).waitForAttempt("pa_1", { timeoutMs: 20 }),
      ).rejects.toMatchObject({
        code: "network-error",
        message: expect.stringContaining("did not answer in time"),
      });
      const left = new AbortController();
      const waiting = clientOf(stall).waitForAttempt("pa_1", {
        signal: left.signal,
      });
      setTimeout(() => left.abort(), 20);
      await expect(waiting).rejects.toMatchObject({ code: "network-error" });
    },
  );

  it.each(STALLS)(
    "returns the latest attempt when a later %s stalls",
    async (_part, stall) => {
      await expect(
        clientOf(answer, stall).waitForAttempt("pa_1", {
          initialDelayMs: 1,
          timeoutMs: 50,
        }),
      ).resolves.toEqual(PENDING);
      const left = new AbortController();
      await expect(
        clientOf(answer, (input, init) => {
          setTimeout(() => left.abort(), 20);
          return stall(input, init);
        }).waitForAttempt("pa_1", { initialDelayMs: 1, signal: left.signal }),
      ).resolves.toEqual(PENDING);
    },
  );

  it("does not read at all for a buyer who already left", async () => {
    const sent = vi.fn(answer);
    await expect(
      clientOf(sent).waitForAttempt("pa_1", { signal: AbortSignal.abort() }),
    ).rejects.toMatchObject({ code: "network-error" });
    expect(sent).not.toHaveBeenCalled();
  });

  it("ends with the server's own failure when no read ever succeeded", async () => {
    await expect(
      clientOf(async () => new Response("{}", { status: 503 })).waitForAttempt(
        "pa_1",
        { initialDelayMs: 1, timeoutMs: 50 },
      ),
    ).rejects.toEqual(new PurchaseError("service-error", "HTTP 503"));
  });

  it("ends at once on a refusal without a known code, such as a proxy's 401", async () => {
    const refused = vi.fn<typeof fetch>(
      async () => new Response("<h1>Sign in</h1>", { status: 401 }),
    );
    await expect(
      clientOf(refused).waitForAttempt("pa_1", { initialDelayMs: 1 }),
    ).rejects.toEqual(new PurchaseError("service-error", "HTTP 401"));
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it.each([408, 425, 429])("reads again after a %i", async (status) => {
    const failed = { ...PENDING, status: "failed" };
    await expect(
      clientOf(
        async () => new Response("{}", { status }),
        async () => new Response(JSON.stringify(failed)),
      ).waitForAttempt("pa_1", { initialDelayMs: 1 }),
    ).resolves.toEqual(failed);
  });

  it("backs off from an initial delay of 0 as well", async () => {
    vi.useFakeTimers();
    try {
      const sent = vi.fn(answer);
      const left = new AbortController();
      const waiting = clientOf(sent).waitForAttempt("pa_1", {
        initialDelayMs: 0,
        signal: left.signal,
      });
      await vi.advanceTimersByTimeAsync(1_000);
      // 0, 2, 4, ... 512 ms apart, instead of a read whenever the last one ended.
      expect(sent.mock.calls.length).toBeLessThan(15);
      left.abort();
      await waiting;
    } finally {
      vi.useRealTimers();
    }
  });

  it("ends a wait whose session headers never arrive, keeping the latest attempt", async () => {
    let stuck = false;
    const sent = vi.fn(answer);
    const client = new HostedCheckoutClient({
      serverUrl: "https://server.test",
      headers: () => (stuck ? new Promise(() => {}) : {}),
      channel: "web",
      storeId: "stripe",
      openUrl: () => {},
      fetch: sent,
    });
    await expect(
      client.waitForAttempt("pa_1", {
        initialDelayMs: 1,
        timeoutMs: 50,
        onUpdate: () => (stuck = true),
      }),
    ).resolves.toEqual(PENDING);
    expect(sent).toHaveBeenCalledTimes(1);
    await expect(
      client.waitForAttempt("pa_1", { timeoutMs: 20 }),
    ).rejects.toMatchObject({ code: "network-error" });
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it("does not read the session headers for a buyer who already left", async () => {
    const headers = vi.fn(() => ({}));
    const client = new HostedCheckoutClient({
      serverUrl: "https://server.test",
      headers,
      channel: "web",
      storeId: "stripe",
      openUrl: () => {},
      fetch: answer,
    });
    await expect(
      client.getAttempt("pa_1", { signal: AbortSignal.abort() }),
    ).rejects.toMatchObject({ code: "network-error" });
    expect(headers).not.toHaveBeenCalled();
  });

  it("ends a request whose headers callback left the checkout and never answers", async () => {
    const left = new AbortController();
    const client = new HostedCheckoutClient({
      serverUrl: "https://server.test",
      headers: () => {
        left.abort();
        return new Promise(() => {});
      },
      channel: "web",
      storeId: "stripe",
      openUrl: () => {},
      fetch: answer,
    });
    await expect(
      client.getAttempt("pa_1", { signal: left.signal }),
    ).rejects.toMatchObject({ code: "network-error" });
  });

  it("fails a wait at once when the headers callback throws, instead of retrying it", async () => {
    const sent = vi.fn(answer);
    const client = new HostedCheckoutClient({
      serverUrl: "https://server.test",
      headers: () => {
        throw new Error("session expired");
      },
      channel: "web",
      storeId: "stripe",
      openUrl: () => {},
      fetch: sent,
    });
    await expect(
      client.waitForAttempt("pa_1", { initialDelayMs: 1, timeoutMs: 5_000 }),
    ).rejects.toMatchObject({ code: "developer-error" });
    expect(sent).not.toHaveBeenCalled();
  });

  it("does not wait at all on an aborted signal", async () => {
    const started = Date.now();
    await new Wake().wait(10_000, AbortSignal.abort());
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it("waits with a timeout longer than a timer can hold", async () => {
    const succeeded: typeof fetch = async () =>
      new Response(JSON.stringify({ ...PENDING, status: "succeeded" }));
    await expect(
      clientOf(answer, succeeded).waitForAttempt("pa_1", {
        initialDelayMs: 10,
        timeoutMs: Infinity,
      }),
    ).resolves.toMatchObject({ status: "succeeded" });
  });

  it("returns a failed attempt rather than throwing", async () => {
    const failed = { ...PENDING, status: "failed" };
    await expect(
      clientOf(async () => new Response(JSON.stringify(failed))).waitForAttempt(
        "pa_1",
      ),
    ).resolves.toEqual(failed);
  });
});

describe("a request to a server that stops answering", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(STALLS)(
    "ends a stalled %s after three minutes",
    async (_part, stall) => {
      vi.useFakeTimers();
      const client = clientOf(stall);
      const ended = Promise.all(
        [
          client.requestPurchase("p"),
          client.cancelAttempt("pa_1"),
          client.finishTransaction({ purchase: { id: "pa_1" } }),
          client.changeSubscription("p"),
        ].map((request) => request.catch((error: unknown) => error)),
      );
      const settled = vi.fn();
      void ended.then(settled);
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      expect(settled).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(settled).toHaveBeenCalled();
      for (const error of await ended)
        expect(error).toMatchObject({
          code: "network-error",
          message: expect.stringContaining("did not answer in time"),
        });
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("gives a sandbox renewal the ten minutes the server may take", async () => {
    vi.useFakeTimers();
    const renewed = clientOf(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve(new Response(JSON.stringify({ subscription: null }))),
            10 * 60_000,
          ),
        ),
    ).renewNow();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    await expect(renewed).resolves.toEqual({ subscription: null });

    const stuck = clientOf(stalled)
      .renewNow()
      .catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(12 * 60_000);
    expect(await stuck).toMatchObject({ code: "network-error" });
  });
});

describe("hosted checkout client against the sample server", () => {
  it("opens the checkout URL and sees the grant once the provider reports paid", async () => {
    const server = await start();
    const { client, opened } = clientFor(server);
    const attempt = await client.requestPurchase(PRODUCT.id);
    expect(opened).toEqual([attempt.checkoutUrl]);
    expect(attempt.status).toBe("pending");

    server.provider.setStatus(sessionOf(server, attempt.id), "paid");
    expect((await client.getAttempt(attempt.id)).status).toBe("succeeded");
    expect(await client.getEntitlements()).toEqual([PRODUCT.id]);
  });

  it("takes the Client Protocol arguments for the spec-named operations", async () => {
    const server = await start();
    const { client } = clientFor(server);
    const ids = (products: { id: string }[]) => products.map(({ id }) => id);
    expect(ids(await client.fetchProducts({ skus: [PRODUCT.id] }))).toEqual([
      PRODUCT.id,
    ]);
    // An unset type is the protocol's default, in-app: a subscription's sku then finds nothing.
    expect(await client.fetchProducts({ skus: [MONTHLY.id] })).toEqual([]);
    expect(
      ids(await client.fetchProducts({ skus: [MONTHLY.id], type: "subs" })),
    ).toEqual([MONTHLY.id]);
    expect(
      ids(await client.fetchProducts({ skus: [MONTHLY.id], type: "all" })),
    ).toEqual([MONTHLY.id]);
    const subscriptions = ids(
      await client.fetchProducts({ skus: [], type: "subs" }),
    );
    expect(subscriptions).toEqual(
      expect.arrayContaining([MONTHLY.id, YEARLY.id]),
    );
    expect(subscriptions).not.toContain(PRODUCT.id);
    // No skus lists the server's catalog of that type.
    const inApp = ids(await client.fetchProducts());
    expect(inApp).toContain(PRODUCT.id);
    expect(inApp).not.toContain(MONTHLY.id);
    expect(
      ids(await client.fetchProducts({ skus: [], type: "all" })).sort(),
    ).toEqual([...inApp, ...subscriptions].sort());

    expect(await client.hasActiveSubscriptions()).toBe(false);
    const attempt = await client.requestPurchase(MONTHLY.id);
    server.provider.setStatus(sessionOf(server, attempt.id), "paid");
    expect((await client.getAttempt(attempt.id)).status).toBe("succeeded");
    expect(await client.hasActiveSubscriptions([MONTHLY.id])).toBe(true);
    expect(await client.hasActiveSubscriptions([YEARLY.id])).toBe(false);
    expect(await client.getActiveSubscriptions([YEARLY.id])).toEqual([]);
    expect(
      (await client.getActiveSubscriptions()).map((sub) => sub.productId),
    ).toEqual([MONTHLY.id]);

    await expect(client.restorePurchases()).resolves.toBeUndefined();
    const [purchase] = await client.getAvailablePurchases();
    const finished = await client.finishTransaction({
      purchase: purchase!,
      isConsumable: false,
    });
    expect(finished.isFinishedWeb).toBe(true);
  });

  it("records an expired checkout as cancelled without granting", async () => {
    const server = await start();
    const { client } = clientFor(server);
    const attempt = await client.requestPurchase(PRODUCT.id);
    server.provider.setStatus(sessionOf(server, attempt.id), "expired");

    expect((await client.getAttempt(attempt.id)).status).toBe("cancelled");
    expect(await client.getEntitlements()).toEqual([]);
  });

  it("waits through a delayed confirmation with backoff and a wake signal", async () => {
    const server = await start();
    const { client } = clientFor(server);
    const attempt = await client.requestPurchase(PRODUCT.id);
    const sessionId = sessionOf(server, attempt.id);
    server.provider.setStatus(sessionId, "processing");

    const wake = new Wake();
    const seen: string[] = [];
    let firstRead: () => void = () => {};
    const polled = new Promise<void>((resolve) => (firstRead = resolve));
    const waiting = client.waitForAttempt(attempt.id, {
      wake,
      initialDelayMs: 60_000,
      timeoutMs: 120_000,
      onUpdate: (update) => {
        seen.push(update.status);
        firstRead();
      },
    });
    await polled;
    expect(await client.getEntitlements()).toEqual([]);

    server.provider.setStatus(sessionId, "paid");
    wake.wake();

    expect((await waiting).status).toBe("succeeded");
    expect(seen).toEqual(["processing", "succeeded"]);
    expect(await client.getEntitlements()).toEqual([PRODUCT.id]);
  });

  it("gives concurrent requests that share an idempotency key one attempt at the server", async () => {
    const server = await start();
    const { client, opened } = clientFor(server);
    const [first, second] = await Promise.all([
      client.requestPurchase(PRODUCT.id, { idempotencyKey: "same" }),
      client.requestPurchase(PRODUCT.id, { idempotencyKey: "same" }),
    ]);

    expect(second.id).toBe(first.id);
    expect(second.checkoutUrl).toBe(first.checkoutUrl);
    expect(server.app.ledger.openAttempts("account-a", PRODUCT)).toHaveLength(
      1,
    );
    // Each call opens the page it was asked to open, and both lead to the one checkout.
    expect(opened).toEqual([first.checkoutUrl, first.checkoutUrl]);
  });

  it("closes the checkout the buyer left, and reports a payment that got in first instead", async () => {
    const server = await start();
    const { client } = clientFor(server);
    const left = await client.requestPurchase(PRODUCT.id);
    await expect(client.cancelAttempt(left.id)).resolves.toMatchObject({
      id: left.id,
      status: "cancelled",
    });

    const paid = await client.requestPurchase(PRODUCT.id);
    expect(paid.id).not.toBe(left.id);
    server.provider.setStatus(sessionOf(server, paid.id), "paid");
    await expect(client.cancelAttempt(paid.id)).resolves.toMatchObject({
      status: "succeeded",
    });
    expect(await client.getEntitlements()).toEqual([PRODUCT.id]);

    await expect(
      clientFor(server, "account-b").client.cancelAttempt(paid.id),
    ).rejects.toMatchObject({ code: "developer-error" });
  });

  it("keeps polling through a transient server error", async () => {
    const server = await start();
    const { client } = clientFor(server);
    const attempt = await client.requestPurchase(PRODUCT.id);
    server.provider.setStatus(sessionOf(server, attempt.id), "paid");
    let failures = 1;
    const flaky = new HostedCheckoutClient({
      serverUrl: server.url,
      headers: devAccountHeaders("account-a"),
      channel: "web",
      storeId: server.provider.storeId,
      openUrl: () => {},
      fetch: async (input, init) =>
        failures-- > 0
          ? new Response("{}", { status: 503 })
          : fetch(input, init),
    });

    await expect(
      flaky.waitForAttempt(attempt.id, { initialDelayMs: 1 }),
    ).resolves.toMatchObject({ status: "succeeded" });
  });

  it("returns the same attempt for a retried request and refuses a second purchase", async () => {
    const server = await start();
    const { client } = clientFor(server);
    const first = await client.requestPurchase(PRODUCT.id, {
      idempotencyKey: "retry-1",
    });
    const retry = await client.requestPurchase(PRODUCT.id, {
      idempotencyKey: "retry-1",
    });
    expect(retry.id).toBe(first.id);

    server.provider.setStatus(sessionOf(server, first.id), "paid");
    await expect(
      client.requestPurchase(PRODUCT.id, { idempotencyKey: "retry-1" }),
    ).resolves.toMatchObject({ id: first.id, status: "succeeded" });
    await expect(client.requestPurchase(PRODUCT.id)).rejects.toMatchObject({
      code: "already-owned",
    });
    expect(grantCount(server, "account-a")).toBe(1);
  });

  it("refuses a new attempt while a payment is still being confirmed", async () => {
    const server = await start();
    const { client } = clientFor(server);
    const attempt = await client.requestPurchase(PRODUCT.id);
    server.provider.setStatus(sessionOf(server, attempt.id), "processing");

    await expect(client.requestPurchase(PRODUCT.id)).rejects.toMatchObject({
      code: "purchase-in-progress",
    });
  });

  it("routes the success URL back to the app without granting", async () => {
    running = await startServer(undefined, undefined, {
      allowLoopbackReturn: true,
    });
    const server = running;
    const { client } = clientFor(server);
    const attempt = await client.requestPurchase(PRODUCT.id, {
      returnUrl: "http://127.0.0.1:9/return",
    });

    const response = await fetch(
      `${server.url}/checkout/return?attempt=${attempt.id}&result=success`,
      { redirect: "manual" },
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      `http://127.0.0.1:9/return?attempt=${attempt.id}&result=success`,
    );
    expect((await client.getAttempt(attempt.id)).status).toBe("pending");
    expect(await client.getEntitlements()).toEqual([]);
  });

  it("hides one account's attempt from another account", async () => {
    const server = await start();
    const attempt = await clientFor(server, "account-a").client.requestPurchase(
      PRODUCT.id,
    );
    const other = clientFor(server, "account-b").client;

    const refusal = await other.getAttempt(attempt.id).catch((error) => error);
    expect(refusal).toBeInstanceOf(PurchaseError);
    expect(refusal).toMatchObject({
      code: "developer-error",
      message: "unknown purchase attempt",
    });
  });

  it("re-reads grants after the server and the client restart", async () => {
    const server = await start();
    const attempt = await clientFor(server).client.requestPurchase(PRODUCT.id);
    server.provider.setStatus(sessionOf(server, attempt.id), "paid");
    await clientFor(server).client.getAttempt(attempt.id);
    const { dataDir } = server;
    await server.close();
    running = undefined;

    const restarted = await start(dataDir);
    expect(await clientFor(restarted).client.getEntitlements()).toEqual([
      PRODUCT.id,
    ]);
    expect(
      await clientFor(restarted, "account-b").client.getEntitlements(),
    ).toEqual([]);
  });

  it("rejects return URLs outside the server origin, and loopback ones unless the server allows them", async () => {
    const server = await start();
    for (const returnUrl of [
      "https://evil.example/return",
      "http://127.0.0.1:9/return",
    ]) {
      await expect(
        clientFor(server).client.requestPurchase(PRODUCT.id, { returnUrl }),
      ).rejects.toMatchObject({ code: "developer-error" });
    }
  });
});
