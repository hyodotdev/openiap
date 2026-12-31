import { describe, expect, it, vi } from "vitest";

import { verifyPurchaseWithProvider } from "../src/core/iapkit-verification.ts";
import { PurchaseError } from "../src/core/types.ts";

function stubFetch(status: number, body: unknown) {
  return vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );
}

function sent(fetchMock: ReturnType<typeof stubFetch>) {
  const [url, init] = fetchMock.mock.calls[0];
  return {
    url: String(url),
    headers: init?.headers as Record<string, string>,
    body: JSON.parse(init?.body as string) as Record<string, unknown>,
  };
}

describe("verifyPurchaseWithProvider", () => {
  it("posts a Stripe checkout to IAPKit and reads the verdict", async () => {
    const fetchMock = stubFetch(200, {
      store: "stripe",
      isValid: true,
      state: "ENTITLED",
      productId: "dev.hyo.martie.certified",
      environment: "Sandbox",
    });

    const result = await verifyPurchaseWithProvider(
      {
        provider: "iapkit",
        iapkit: {
          apiKey: " openiap-kit_pk_test ",
          baseUrl: "http://localhost:3000/",
          stripe: { checkoutSessionId: "cs_test_1" },
        },
      },
      { fetch: fetchMock },
    );

    expect(sent(fetchMock)).toEqual({
      url: "http://localhost:3000/v1/purchase/verify",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer openiap-kit_pk_test",
      },
      body: { store: "stripe", checkoutSessionId: "cs_test_1" },
    });
    expect(fetchMock.mock.lastCall?.[1]?.redirect).toBe("error");
    expect(result).toEqual({
      provider: "iapkit",
      iapkit: {
        isValid: true,
        state: "entitled",
        store: "stripe",
        storeId: "stripe",
        productId: "dev.hyo.martie.certified",
        environment: "Sandbox",
      },
    });
  });

  it("sends Paddle and Microsoft payloads as IAPKit's REST body", async () => {
    const paddle = stubFetch(200, {
      store: "paddle",
      isValid: false,
      state: "SOMETHING_NEW",
    });
    const result = await verifyPurchaseWithProvider(
      {
        provider: "iapkit",
        iapkit: {
          paddle: { transactionId: "txn_1", expectedProductId: "pro" },
        },
      },
      { fetch: paddle },
    );
    expect(sent(paddle).url).toBe("https://kit.openiap.dev/v1/purchase/verify");
    expect(sent(paddle).body).toEqual({
      store: "paddle",
      transactionId: "txn_1",
      expectedProductId: "pro",
    });
    expect(result.iapkit).toMatchObject({ isValid: false, state: "unknown" });

    const microsoft = stubFetch(200, {
      store: "microsoft",
      isValid: true,
      state: "READY_TO_CONSUME",
      productId: "dev.hyo.martie.10bulbs",
    });
    await verifyPurchaseWithProvider(
      {
        provider: "iapkit",
        iapkit: {
          microsoft: {
            productId: "dev.hyo.martie.10bulbs",
            storeProductId: "9TESTFIXTURE",
            collectionsKey: "collections-key",
          },
        },
      },
      { fetch: microsoft },
    );
    expect(sent(microsoft).body).toEqual({
      store: "microsoft",
      productId: "dev.hyo.martie.10bulbs",
      storeProductId: "9TESTFIXTURE",
      collectionsKey: "collections-key",
    });
  });

  it.each([
    [{ stripe: { checkoutSessionId: "cs_1" }, paddle: { transactionId: "t" } }],
    [{ google: { purchaseToken: "token" } }],
    [{}],
  ])("refuses anything but one direct-store payload", async (iapkit) => {
    const fetchMock = stubFetch(200, {});
    await expect(
      verifyPurchaseWithProvider(
        { provider: "iapkit", iapkit },
        { fetch: fetchMock },
      ),
    ).rejects.toMatchObject({ code: "developer-error" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    "ftp://kit.test",
    "https://kit.test/path",
    "https://kit.test?x=1",
    "https://kit.test/?",
    "https://kit.test/#",
    "https://user:pass@kit.test",
    "http://kit.test",
    "not a url",
  ])("refuses the base URL %s", async (baseUrl) => {
    const fetchMock = stubFetch(200, {});
    await expect(
      verifyPurchaseWithProvider(
        {
          provider: "iapkit",
          iapkit: { baseUrl, stripe: { checkoutSessionId: "cs_1" } },
        },
        { fetch: fetchMock },
      ),
    ).rejects.toMatchObject({ code: "developer-error" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["https://kit.test:443", "https://kit.test"],
    [" HTTPS://Kit.Test/ ", "https://kit.test"],
    ["http://[::1]:3000", "http://[::1]:3000"],
  ])("sends to the origin of the base URL %s", async (baseUrl, origin) => {
    const fetchMock = stubFetch(200, {
      store: "stripe",
      isValid: true,
      state: "ENTITLED",
    });
    await verifyPurchaseWithProvider(
      {
        provider: "iapkit",
        iapkit: { baseUrl, stripe: { checkoutSessionId: "cs_1" } },
      },
      { fetch: fetchMock },
    );
    expect(sent(fetchMock).url).toBe(`${origin}/v1/purchase/verify`);
  });

  it("reports IAPKit's error and a mismatched answer as verification failures", async () => {
    const props = {
      provider: "iapkit" as const,
      iapkit: { stripe: { checkoutSessionId: "cs_1" } },
    };
    await expect(
      verifyPurchaseWithProvider(props, {
        fetch: stubFetch(422, {
          errors: [
            { code: "STRIPE_SESSION_NOT_FOUND", message: "no such session" },
          ],
        }),
      }),
    ).rejects.toEqual(
      new PurchaseError("purchase-verification-failed", "no such session"),
    );
    await expect(
      verifyPurchaseWithProvider(props, {
        fetch: stubFetch(200, {
          store: "paddle",
          isValid: true,
          state: "ENTITLED",
        }),
      }),
    ).rejects.toMatchObject({ code: "purchase-verification-failed" });
  });

  it.each([
    [401, "developer-error"],
    [403, "developer-error"],
    [429, "service-error"],
    [500, "service-error"],
    [503, "service-error"],
    [404, "purchase-verification-failed"],
  ] as const)(
    "reports IAPKit's HTTP %i as %s, so a refused key or an outage does not read as a failed purchase",
    async (status, code) => {
      await expect(
        verifyPurchaseWithProvider(
          {
            provider: "iapkit",
            iapkit: { stripe: { checkoutSessionId: "cs_1" } },
          },
          {
            fetch: stubFetch(status, {
              errors: [{ code: "SOME_CODE", message: "why" }],
            }),
          },
        ),
      ).rejects.toEqual(new PurchaseError(code, "why"));
    },
  );

  it("returns the client payload IAPKit sends, and none otherwise", async () => {
    const clientPayload = {
      body: "{}",
      format: "json",
      updatedAt: 1,
      version: 2,
    };
    const verify = (body: Record<string, unknown>) =>
      verifyPurchaseWithProvider(
        {
          provider: "iapkit",
          iapkit: {
            includeClientPayload: true,
            stripe: { checkoutSessionId: "cs_1" },
          },
        },
        {
          fetch: stubFetch(200, {
            store: "stripe",
            isValid: true,
            state: "ENTITLED",
            ...body,
          }),
        },
      );
    expect((await verify({ clientPayload })).iapkit?.clientPayload).toEqual(
      clientPayload,
    );
    expect((await verify({})).iapkit).not.toHaveProperty("clientPayload");
    for (const malformed of [
      "no",
      [],
      {},
      { ...clientPayload, body: 1 },
      { ...clientPayload, version: "2" },
    ])
      expect(
        (await verify({ clientPayload: malformed })).iapkit,
      ).not.toHaveProperty("clientPayload");
  });

  it("refuses a secret key before sending anything", async () => {
    const fetchMock = stubFetch(200, {});
    await expect(
      verifyPurchaseWithProvider(
        {
          provider: "iapkit",
          iapkit: {
            apiKey: "openiap-kit_sk_live",
            stripe: { checkoutSessionId: "cs_1" },
          },
        },
        { fetch: fetchMock },
      ),
    ).rejects.toMatchObject({ code: "developer-error" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends none of a caller's extra Microsoft fields", async () => {
    const fetchMock = stubFetch(200, {
      store: "microsoft",
      isValid: true,
      state: "ENTITLED",
    });
    const microsoft = {
      productId: "dev.hyo.martie.premium",
      storeProductId: "9TESTFIXTURE",
      collectionsKey: "collections-key",
      purchaseKey: "purchase-key",
    };
    await verifyPurchaseWithProvider(
      {
        provider: "iapkit",
        iapkit: {
          microsoft: { ...microsoft, ...{ store: "stripe", note: 1 } },
        },
      },
      { fetch: fetchMock },
    );
    expect(sent(fetchMock).body).toEqual({ store: "microsoft", ...microsoft });
  });

  it("leaves null and missing fields out of the request body", async () => {
    const fetchMock = stubFetch(200, {
      store: "microsoft",
      isValid: true,
      state: "ENTITLED",
      productId: "dev.hyo.martie.premium",
    });
    await verifyPurchaseWithProvider(
      {
        provider: "iapkit",
        iapkit: {
          microsoft: {
            productId: "dev.hyo.martie.premium",
            storeProductId: "9TESTFIXTURE",
            collectionsKey: "collections-key",
            purchaseKey: null,
          },
        },
      },
      { fetch: fetchMock },
    );
    expect(sent(fetchMock).body).toEqual({
      store: "microsoft",
      productId: "dev.hyo.martie.premium",
      storeProductId: "9TESTFIXTURE",
      collectionsKey: "collections-key",
    });
  });

  it("reports a failed request as a network error", async () => {
    await expect(
      verifyPurchaseWithProvider(
        {
          provider: "iapkit",
          iapkit: { stripe: { checkoutSessionId: "cs_1" } },
        },
        { fetch: () => Promise.reject(new TypeError("offline")) },
      ),
    ).rejects.toMatchObject({ code: "network-error" });
  });
});
