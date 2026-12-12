import { afterEach, describe, expect, it } from "vitest";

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
    expect(ids(await client.fetchProducts({ skus: [], type: "subs" }))).toEqual(
      expect.arrayContaining([MONTHLY.id, YEARLY.id]),
    );
    expect(
      ids(await client.fetchProducts({ skus: [], type: "subs" })),
    ).not.toContain(PRODUCT.id);
    expect((await client.fetchProducts()).length).toBeGreaterThan(2);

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
    const waiting = client.waitForAttempt(attempt.id, {
      wake,
      initialDelayMs: 60_000,
      timeoutMs: 120_000,
      onUpdate: (update) => seen.push(update.status),
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await client.getEntitlements()).toEqual([]);

    server.provider.setStatus(sessionId, "paid");
    wake.wake();

    expect((await waiting).status).toBe("succeeded");
    expect(seen).toEqual(["processing", "succeeded"]);
    expect(await client.getEntitlements()).toEqual([PRODUCT.id]);
  });

  it("opens one checkout for concurrent requests that share an idempotency key", async () => {
    const server = await start();
    const { client, opened } = clientFor(server);
    const [first, second] = await Promise.all([
      client.requestPurchase(PRODUCT.id, { idempotencyKey: "same" }),
      client.requestPurchase(PRODUCT.id, { idempotencyKey: "same" }),
    ]);

    expect(second.id).toBe(first.id);
    expect(server.app.ledger.openAttempts("account-a", PRODUCT)).toHaveLength(
      1,
    );
    expect(new Set(opened).size).toBe(1);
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
