import { describe, expect, it, vi } from "vitest";

import { toPurchaseError } from "../src/clients/web/shell-bridge.ts";
import {
  HostedCheckoutClient,
  isOpenableUrl,
  requireOpenableUrl,
} from "../src/core/hosted-checkout-client.ts";
import { PurchaseError } from "../src/core/types.ts";

describe("bridge errors", () => {
  it("reads { code, message, hresult } and shows the HRESULT in hex", () => {
    expect(
      toPurchaseError({
        code: "purchase-in-progress",
        message: "a Store purchase is already open",
      }),
    ).toEqual(
      new PurchaseError(
        "purchase-in-progress",
        "a Store purchase is already open",
      ),
    );
    expect(
      toPurchaseError({
        code: "network-error",
        message: "the Store refused the request",
        hresult: -2147024891,
      }),
    ).toMatchObject({
      code: "network-error",
      message: "the Store refused the request (HRESULT 0x80070005)",
    });
  });

  it("keeps an unknown code and a Tauri refusal as service errors", () => {
    expect(toPurchaseError({ code: "new-code", message: "x" })).toEqual(
      new PurchaseError("service-error", "new-code: x"),
    );
    expect(
      toPurchaseError("iapkit_config not allowed. Command not found"),
    ).toEqual(
      new PurchaseError(
        "service-error",
        "iapkit_config not allowed. Command not found",
      ),
    );
  });
});

describe("server errors", () => {
  const client = (status: number, body: unknown) =>
    new HostedCheckoutClient({
      serverUrl: "https://server.test",
      headers: () => ({}),
      channel: "web",
      storeId: "stripe",
      openUrl: () => {},
      fetch: () =>
        Promise.resolve(new Response(JSON.stringify(body), { status })),
    });

  it("keeps a known code and reports an unknown one as a service error", async () => {
    await expect(
      client(409, {
        code: "already-owned",
        message: "already owned",
      }).getEntitlements(),
    ).rejects.toEqual(new PurchaseError("already-owned", "already owned"));
    await expect(
      client(400, { code: "brand-new", message: "nope" }).getEntitlements(),
    ).rejects.toEqual(new PurchaseError("service-error", "brand-new: nope"));
    await expect(client(502, null).getEntitlements()).rejects.toEqual(
      new PurchaseError("service-error", "HTTP 502"),
    );
  });
});

describe("where the session goes", () => {
  const clientOf = (serverUrl: string) => {
    const headers = vi.fn(() => ({ authorization: "Bearer session" }));
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response("[]")),
    );
    const client = new HostedCheckoutClient({
      serverUrl,
      headers,
      channel: "web",
      storeId: "stripe",
      openUrl: () => {},
      fetch: fetchMock,
    });
    return { client, headers, fetchMock };
  };

  it.each([
    "http://shop.example",
    "http://localhost.evil.example",
    "https://user:pass@shop.example",
    "/api",
    // A path would be dropped when a route is resolved, so the session would go elsewhere on the host.
    "https://api.example.com/iap/",
    "https://shop.example/?tenant=1",
    "https://shop.example/#",
  ])("refuses the server %s before reading it", async (serverUrl) => {
    const { client, headers, fetchMock } = clientOf(serverUrl);
    await expect(client.getAvailablePurchases()).rejects.toMatchObject({
      code: "developer-error",
    });
    expect(headers).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    "https://shop.example",
    "https://shop.example/",
    "http://localhost:8787",
  ])("sends it to %s and follows no redirect", async (serverUrl) => {
    const { client, fetchMock } = clientOf(serverUrl);
    await client.getAvailablePurchases();
    expect(String(fetchMock.mock.lastCall?.[0])).toBe(
      `${new URL(serverUrl).origin}/v1/purchases`,
    );
    expect(fetchMock.mock.lastCall?.[1]).toMatchObject({
      redirect: "error",
      headers: { authorization: "Bearer session" },
    });
  });
});

describe("answers that are not what the contract says", () => {
  const answering = (body: unknown) =>
    new HostedCheckoutClient({
      serverUrl: "https://server.test",
      headers: () => ({}),
      channel: "web",
      storeId: "stripe",
      openUrl: () => {},
      fetch: () => Promise.resolve(new Response(JSON.stringify(body))),
    });

  it.each([
    [{}],
    [null],
    [[]],
    [{ storeId: "stripe" }],
    [{ storeId: "stripe", products: [{ title: "no id" }] }],
  ])("reports the catalog %j as a service error", async (body) => {
    await expect(answering(body).fetchProducts()).rejects.toEqual(
      new PurchaseError("service-error", "the server sent a malformed catalog"),
    );
  });

  it.each([[{}], [null], [{ id: "pa_1" }], [{ id: "pa_1", status: "paid" }]])(
    "reports the attempt %j as a service error and opens nothing",
    async (body) => {
      const malformed = new PurchaseError(
        "service-error",
        "the server sent a malformed purchase attempt",
      );
      const client = answering(body);
      await expect(client.requestPurchase("p")).rejects.toEqual(malformed);
      await expect(client.getAttempt("pa_1")).rejects.toEqual(malformed);
      await expect(client.cancelAttempt("pa_1")).rejects.toEqual(malformed);
    },
  );
});

describe("a 200 that cannot be used", () => {
  const answering = (body: BodyInit) =>
    new HostedCheckoutClient({
      serverUrl: "https://server.test",
      headers: () => ({}),
      channel: "web",
      storeId: "stripe",
      openUrl: () => {},
      fetch: () => Promise.resolve(new Response(body)),
    });

  type Call = (client: HostedCheckoutClient) => Promise<unknown>;
  it.each<[string, Call, unknown[]]>([
    ["getEntitlements", (c) => c.getEntitlements(), [null, [], {}]],
    ["getAvailablePurchases", (c) => c.getAvailablePurchases(), [null, {}]],
    ["hasActiveSubscriptions", (c) => c.hasActiveSubscriptions(), [null, {}]],
    ["getActiveSubscriptions", (c) => c.getActiveSubscriptions(), [[null]]],
    [
      "finishTransaction",
      (c) => c.finishTransaction({ purchase: { id: "pa_1" } }),
      [null, []],
    ],
    ["changeSubscription", (c) => c.changeSubscription("p"), [null, []]],
    ["setAutoRenew", (c) => c.setAutoRenew(true), [null, []]],
    // Without an explicit null, the subscription did not end.
    ["renewNow", (c) => c.renewNow(), [null, {}]],
    ["deepLinkToSubscriptions", (c) => c.deepLinkToSubscriptions(), [null]],
  ])(
    "%s reports the wrong shape as a service error",
    async (_name, call, bodies) => {
      for (const body of bodies)
        await expect(
          call(answering(JSON.stringify(body))),
        ).rejects.toMatchObject({
          code: "service-error",
          message: expect.stringContaining("the server sent a malformed"),
        });
    },
  );

  it("reports a page instead of JSON as a service error, and a cut connection as a network error", async () => {
    await expect(
      answering("<!doctype html>").getAvailablePurchases(),
    ).rejects.toEqual(
      new PurchaseError(
        "service-error",
        "the server sent a malformed answer: it is not JSON",
      ),
    );
    const cut = new ReadableStream({
      start: (controller) => controller.error(new TypeError("terminated")),
    });
    await expect(answering(cut).getAvailablePurchases()).rejects.toMatchObject({
      code: "network-error",
    });
  });
});

describe("URLs the server asks the app to open", () => {
  it.each([
    ["\thttps://checkout.example/pay ", "https://checkout.example/pay"],
    ["https://checko\nut.example/pay", "https://checkout.example/pay"],
    [
      'https://checkout.example/a b" c',
      "https://checkout.example/a%20b%22%20c",
    ],
  ])("hands an opener %j as the parser reads it", (given, opened) => {
    expect(requireOpenableUrl(given)).toBe(opened);
  });

  it.each([
    "https://checkout.stripe.com/c/pay/cs_test_1",
    "http://localhost:8787/paddle/checkout?_ptxn=txn_1",
    "http://127.0.0.1:8787/paddle/checkout",
    "http://[::1]:8787/paddle/checkout",
  ])("opens %s", (url) => {
    expect(isOpenableUrl(url)).toBe(true);
  });

  it.each([
    "http://checkout.example/pay",
    "http://localhost.evil.example/pay",
    "file:///C:/Windows/System32/calc.exe",
    "javascript:alert(1)",
    "ms-settings:privacy",
    "https://user:pass@checkout.example/",
    "C:\\Windows\\System32\\calc.exe",
    "not a url",
  ])("refuses %s", (url) => {
    expect(isOpenableUrl(url)).toBe(false);
  });

  const serving = (body: unknown) => {
    const opened: string[] = [];
    const client = new HostedCheckoutClient({
      serverUrl: "https://server.test",
      headers: () => ({}),
      channel: "desktop-direct",
      storeId: "stripe",
      openUrl: (url) => void opened.push(url),
      fetch: () =>
        Promise.resolve(new Response(JSON.stringify(body), { status: 200 })),
    });
    return { client, opened };
  };

  it("refuses a checkout or management URL that is not https before opening it", async () => {
    const attempt = serving({
      id: "pa_1",
      status: "pending",
      checkoutUrl: "file:///C:/Windows/System32/calc.exe",
    });
    await expect(attempt.client.requestPurchase("p")).rejects.toMatchObject({
      code: "service-error",
    });
    const manage = serving({ url: "http://billing.example/portal" });
    await expect(manage.client.deepLinkToSubscriptions()).rejects.toMatchObject(
      { code: "service-error" },
    );
    const missing = serving({ id: "pa_2", status: "pending" });
    await expect(missing.client.requestPurchase("p")).rejects.toMatchObject({
      code: "service-error",
    });
    expect([...attempt.opened, ...manage.opened, ...missing.opened]).toEqual(
      [],
    );
  });
});
