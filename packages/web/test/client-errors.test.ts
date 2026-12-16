import { describe, expect, it } from "vitest";

import { toPurchaseError } from "../src/clients/web/shell-bridge.ts";
import {
  HostedCheckoutClient,
  isOpenableUrl,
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
      serverUrl: "http://server.test",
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

describe("URLs the server asks the app to open", () => {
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
      serverUrl: "http://server.test",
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

  it("opens an https checkout", async () => {
    const { client, opened } = serving({
      id: "pa_1",
      status: "pending",
      checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_1",
    });
    await client.requestPurchase("p");
    expect(opened).toEqual(["https://checkout.stripe.com/c/pay/cs_test_1"]);
  });
});
