import { describe, expect, it } from "vitest";

import { CheckoutServer, devAccountHeader } from "../src/server/app.ts";
import { SAMPLE_CATALOG } from "../src/server/catalog.ts";
import { fileLedgerStore } from "../src/server/ledger.ts";
import { WebhookSignatureError } from "../src/server/provider.ts";
import {
  PaddleCheckoutProvider,
  paddleSignature,
} from "../src/server/providers/paddle.ts";
import { MONTHLY, PRODUCT, YEARLY, newDataDir } from "./harness.ts";

const API = "https://sandbox-api.paddle.com";
const KEY = "pdl_sdbx_apikey_unit";
const SECRET = "pdl_ntfset_unit";
const TOKEN = "test_unit";
const CHECKOUT_URL = "http://localhost:8787/paddle/checkout";
const options = {
  apiKey: KEY,
  webhookSecret: SECRET,
  clientToken: TOKEN,
  checkoutUrl: CHECKOUT_URL,
  catalog: SAMPLE_CATALOG,
};

type Call = {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
};

function paddleWith(
  reply: (url: string, method: string) => unknown,
  calls: Call[] = [],
  status = 200,
): PaddleCheckoutProvider {
  return new PaddleCheckoutProvider({
    ...options,
    fetch: async (input, init = {}) => {
      const method = init.method ?? "GET";
      calls.push({
        method,
        url: String(input),
        headers: init.headers as Record<string, string>,
        body: init.body
          ? (JSON.parse(String(init.body)) as Call["body"])
          : null,
      });
      const data = reply(String(input), method);
      return new Response(
        JSON.stringify(status === 200 ? { data } : { error: data }),
        { status },
      );
    },
  });
}

function signed(event: Record<string, unknown>): {
  body: string;
  headers: Record<string, string>;
} {
  const body = JSON.stringify(event);
  return {
    body,
    headers: {
      "paddle-signature": paddleSignature.sign(
        SECRET,
        body,
        Math.floor(Date.now() / 1000),
      ),
    },
  };
}

const sessionRequest = {
  attemptId: "pa_1",
  accountId: "account-a",
  successUrl:
    "http://localhost:8787/checkout/return?attempt=pa_1&result=success",
  cancelUrl: "http://localhost:8787/checkout/return?attempt=pa_1&result=cancel",
};

const PERIOD_END = new Date(Date.now() + 200 * 86_400_000).toISOString();

function item(product: typeof PRODUCT): Record<string, unknown> {
  return {
    quantity: 1,
    price: {
      id: "pri_1",
      custom_data: { productId: product.id },
      billing_cycle: product.subscriptionPeriod
        ? { interval: product.subscriptionPeriod, frequency: 1 }
        : null,
    },
  };
}

function transactionObject(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: "txn_1",
    status: "ready",
    subscription_id: null,
    currency_code: "USD",
    custom_data: {
      attemptId: "pa_1",
      accountId: "account-a",
      productId: PRODUCT.id,
    },
    items: [item(PRODUCT)],
    details: { totals: { total: "499", currency_code: "USD" } },
    payments: [],
    ...overrides,
  };
}

function subscriptionObject(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: "sub_1",
    status: "active",
    customer_id: "ctm_1",
    custom_data: {
      attemptId: "pa_2",
      accountId: "account-a",
      productId: MONTHLY.id,
    },
    started_at: "2026-11-01T00:00:00Z",
    next_billed_at: PERIOD_END,
    canceled_at: null,
    current_billing_period: {
      starts_at: "2026-11-01T00:00:00Z",
      ends_at: PERIOD_END,
    },
    scheduled_change: null,
    items: [item(MONTHLY)],
    ...overrides,
  };
}

/** The yearly plan with a change to monthly waiting for the renewal, as `changeSubscription(..., "renewal")` leaves it. */
function heldSubscription(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return subscriptionObject({
    custom_data: {
      accountId: "account-a",
      productId: MONTHLY.id,
      heldProductId: YEARLY.id,
      heldUntil: PERIOD_END,
    },
    items: [item(MONTHLY)],
    ...overrides,
  });
}

/** Keeps a subscription and applies each update to it; `fails` names the updates Paddle answers with 503, applied ("lost") or not ("refused"). */
function paddleHolding(
  subscription: Record<string, unknown>,
  fails: (body: Record<string, unknown>) => "lost" | "refused" | false,
  catalog = SAMPLE_CATALOG,
) {
  const state = { subscription };
  const calls: Call[] = [];
  const provider = new PaddleCheckoutProvider({
    ...options,
    catalog,
    fetch: async (input, init = {}) => {
      const body = init.body
        ? (JSON.parse(String(init.body)) as Record<string, unknown>)
        : null;
      const method = init.method ?? "GET";
      calls.push({ method, url: String(input), headers: {}, body });
      // As the sandbox answers it.
      if (body && "scheduled_change" in body && Object.keys(body).length > 1)
        return new Response("{}", { status: 400 });
      const failure = body && fails(body);
      if (body && failure !== "refused")
        state.subscription = { ...state.subscription, ...body };
      return failure
        ? new Response("{}", { status: 503 })
        : new Response(JSON.stringify({ data: state.subscription }));
    },
  });
  return { provider, state, calls };
}

function patches(calls: Call[]): Call[] {
  return calls.filter((call) => call.method === "PATCH");
}

describe("Paddle signature", () => {
  const now = 1_800_000_000;
  it("signs ts:body and accepts it inside the tolerance", () => {
    const header = paddleSignature.sign("s", "{}", now);
    // HMAC-SHA256 of `1800000000:{}` with key `s`, computed outside this package.
    expect(header).toBe(
      "ts=1800000000;h1=d46c0bf1cb6911b0a7d89d4ee64bbb5051df87dd901ffa54b5b87e16777fe3b9",
    );
    expect(paddleSignature.isValid(header, "{}", "s", now + 299)).toBe(true);
  });
  it("accepts a second h1 while a secret rotates", () => {
    const old = paddleSignature.sign("old", "{}", now).split(";")[1];
    expect(
      paddleSignature.isValid(
        `${paddleSignature.sign("s", "{}", now)};${old}`,
        "{}",
        "old",
        now,
      ),
    ).toBe(true);
  });
  it("rejects a wrong secret, a changed body, a stale timestamp, and a missing header", () => {
    const header = paddleSignature.sign("s", "{}", now);
    expect(
      paddleSignature.isValid(
        paddleSignature.sign("x", "{}", now),
        "{}",
        "s",
        now,
      ),
    ).toBe(false);
    expect(paddleSignature.isValid(header, "{ }", "s", now)).toBe(false);
    expect(paddleSignature.isValid(header, "{}", "s", now + 301)).toBe(false);
    expect(paddleSignature.isValid(undefined, "{}", "s", now)).toBe(false);
    expect(paddleSignature.isValid("h1=00", "{}", "s", now)).toBe(false);
  });
});

describe("PaddleCheckoutProvider", () => {
  it("refuses live and legacy keys, a malformed webhook secret, and a live client token", () => {
    for (const apiKey of [
      "pdl_live_apikey_x",
      "da3f01dbed7a549cf0d8eb454bf5fded90d021f9975eba5cae",
    ]) {
      expect(() => new PaddleCheckoutProvider({ ...options, apiKey })).toThrow(
        /sandbox key/,
      );
    }
    expect(
      () => new PaddleCheckoutProvider({ ...options, webhookSecret: "x" }),
    ).toThrow(/pdl_ntfset_/);
    expect(
      () => new PaddleCheckoutProvider({ ...options, clientToken: "live_x" }),
    ).toThrow(/test_/);
  });

  it("sends every call to the sandbox API with the key as a bearer token, and keeps the key out of errors", async () => {
    const calls: Call[] = [];
    await paddleWith(() => subscriptionObject(), calls).retrieveSubscription(
      "sub_1",
    );
    expect(calls[0]).toMatchObject({
      method: "GET",
      url: `${API}/subscriptions/sub_1`,
      headers: { authorization: `Bearer ${KEY}`, "paddle-version": "1" },
    });

    const failure = paddleWith(
      () => ({
        type: "request_error",
        code: "forbidden",
        detail: "not allowed",
      }),
      [],
      403,
    ).retrieveSubscription("sub_1");
    await expect(failure).rejects.toThrow(
      "Paddle GET /subscriptions/sub_1 failed: 403 request_error forbidden not allowed",
    );
    await expect(failure).rejects.not.toThrow(KEY);
  });

  it("names the status, method, and path of an answer that is not JSON", async () => {
    for (const status of [502, 200])
      await expect(
        new PaddleCheckoutProvider({
          ...options,
          fetch: async () => new Response("<html>Bad gateway", { status }),
        }).retrieveSubscription("sub_1"),
      ).rejects.toThrow(`Paddle GET /subscriptions/sub_1 failed: ${status}`);
  });

  it("creates a one-time transaction bound to the attempt, account, and product", async () => {
    const calls: Call[] = [];
    const session = await paddleWith(
      () => transactionObject(),
      calls,
    ).createSession({ ...sessionRequest, product: PRODUCT });

    const url = new URL(session.url);
    expect(session.sessionId).toBe("txn_1");
    expect(`${url.origin}${url.pathname}`).toBe(CHECKOUT_URL);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      _ptxn: "txn_1",
      success: sessionRequest.successUrl,
      cancel: sessionRequest.cancelUrl,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: `${API}/transactions`,
      headers: { "content-type": "application/json" },
      body: {
        currency_code: "USD",
        collection_mode: "automatic",
        custom_data: {
          attemptId: "pa_1",
          accountId: "account-a",
          productId: PRODUCT.id,
        },
        items: [
          {
            quantity: 1,
            price: {
              description: PRODUCT.id,
              name: PRODUCT.title,
              unit_price: {
                amount: String(PRODUCT.priceMinor),
                currency_code: "USD",
              },
              tax_mode: "internal",
              billing_cycle: null,
              quantity: { minimum: 1, maximum: 1 },
              custom_data: { productId: PRODUCT.id },
              product: { name: PRODUCT.title, tax_category: "standard" },
            },
          },
        ],
      },
    });
  });

  it("creates a recurring transaction for a subscription product", async () => {
    const calls: Call[] = [];
    await paddleWith(() => transactionObject(), calls).createSession({
      ...sessionRequest,
      product: YEARLY,
    });
    expect(calls[0].body).toMatchObject({
      custom_data: { accountId: "account-a", productId: YEARLY.id },
      items: [
        {
          price: {
            billing_cycle: { interval: "year", frequency: 1 },
            unit_price: { amount: String(YEARLY.priceMinor) },
            custom_data: { productId: YEARLY.id },
          },
        },
      ],
    });
  });

  it("serves a checkout page that opens the transaction in sandbox mode with the client token", () => {
    const page = paddleWith(() => ({})).checkoutPage();
    expect(page.contentType).toMatch(/^text\/html/);
    expect(page.body).toContain("https://cdn.paddle.com/paddle/v2/paddle.js");
    expect(page.body).toContain('Paddle.Environment.set("sandbox")');
    expect(page.body).toContain(`token: "${TOKEN}"`);
    // Paddle.js opens `_ptxn` on Initialize; opening it again stacks a second overlay without the return URL.
    expect(page.body).not.toContain("Paddle.Checkout.open(");
    expect(page.body).not.toContain(KEY);
    expect(page.body).not.toContain(SECRET);
  });

  it("maps transaction states to evidence", async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ status: "draft" }, "open"],
      [{ status: "ready", payments: [{ status: "error" }] }, "open"],
      [{ status: "ready", payments: [{ status: "action_required" }] }, "open"],
      [
        {
          status: "ready",
          payments: [{ status: "pending_no_action_required" }],
        },
        "processing",
      ],
      [{ status: "ready", payments: [{ status: "authorized" }] }, "processing"],
      [{ status: "paid", payments: [{ status: "captured" }] }, "paid"],
      [{ status: "completed", payments: [{ status: "captured" }] }, "paid"],
      [{ status: "canceled" }, "expired"],
      [{ status: "past_due" }, "failed"],
    ];
    for (const [fields, expected] of cases) {
      const evidence = await paddleWith((url) =>
        url.includes("/adjustments") ? [] : transactionObject(fields),
      ).retrieveSession("txn_1");
      expect(evidence).toEqual({
        sessionId: "txn_1",
        attemptId: "pa_1",
        accountId: "account-a",
        productId: PRODUCT.id,
        amountMinor: 499,
        currency: "USD",
        paymentStatus: expected,
        subscription: null,
        reversal: "none",
      });
    }
  });

  it("reports a payment that was already taken back with the paid transaction", async () => {
    for (const [action, reversal] of [
      ["refund", "refunded"],
      ["chargeback", "disputed"],
    ]) {
      const evidence = await paddleWith((url) =>
        url.includes("/adjustments")
          ? [{ id: "adj_1", action, type: "full", status: "approved" }]
          : transactionObject({ status: "completed" }),
      ).retrieveSession("txn_1");
      expect(evidence).toMatchObject({ paymentStatus: "paid", reversal });
    }
  });

  it("names no product or attempt for a transaction this adapter did not bind", async () => {
    const edited = await paddleWith(() =>
      transactionObject({ status: "completed", items: [item(MONTHLY)] }),
    ).retrieveSession("txn_1");
    expect(edited.productId).toBeNull();
    const doubled = await paddleWith(() =>
      transactionObject({
        items: [{ ...item(PRODUCT), quantity: 2 }],
        details: { totals: { total: "998", currency_code: "USD" } },
      }),
    ).retrieveSession("txn_1");
    expect(doubled).toMatchObject({ productId: null, amountMinor: 998 });
    const heldByBuyer = await paddleWith(() =>
      transactionObject({
        custom_data: {
          attemptId: "pa_1",
          accountId: "account-a",
          productId: PRODUCT.id,
          heldUntil: "2099-01-01T00:00:00Z",
        },
      }),
    ).retrieveSession("txn_1");
    expect(heldByBuyer.productId).toBeNull();
    const foreign = await paddleWith(() =>
      transactionObject({ custom_data: null }),
    ).retrieveSession("txn_1");
    expect(foreign).toMatchObject({
      attemptId: null,
      accountId: null,
      productId: null,
    });
  });

  it("waits for the subscription of a paid recurring transaction, then carries its evidence", async () => {
    const recurring = {
      status: "paid",
      custom_data: {
        attemptId: "pa_2",
        accountId: "account-a",
        productId: MONTHLY.id,
      },
      items: [item(MONTHLY)],
    };
    const waiting = await paddleWith(() =>
      transactionObject(recurring),
    ).retrieveSession("txn_1");
    expect(waiting).toMatchObject({
      paymentStatus: "processing",
      subscription: null,
    });

    const calls: Call[] = [];
    const paid = await paddleWith(
      (url) =>
        url.includes("/subscriptions/")
          ? subscriptionObject()
          : url.includes("/adjustments")
            ? []
            : transactionObject({
                ...recurring,
                status: "completed",
                subscription_id: "sub_1",
              }),
      calls,
    ).retrieveSession("txn_1");
    expect(calls.map((call) => call.url)).toEqual([
      `${API}/transactions/txn_1`,
      `${API}/subscriptions/sub_1`,
      `${API}/adjustments?transaction_id=txn_1&per_page=50`,
    ]);
    expect(paid).toMatchObject({
      attemptId: "pa_2",
      productId: MONTHLY.id,
      paymentStatus: "paid",
      subscription: {
        subscriptionId: "sub_1",
        accountId: "account-a",
        productId: MONTHLY.id,
        status: "active",
      },
    });
  });

  it("reads a subscription, its period end, and a scheduled cancel", async () => {
    const evidence = await paddleWith(() =>
      subscriptionObject({
        next_billed_at: null,
        scheduled_change: { action: "cancel", effective_at: PERIOD_END },
      }),
    ).retrieveSubscription("sub_1");
    expect(evidence).toEqual({
      subscriptionId: "sub_1",
      customerId: "ctm_1",
      accountId: "account-a",
      productId: MONTHLY.id,
      status: "active",
      startedAt: Date.parse("2026-11-01T00:00:00Z"),
      currentPeriodEnd: Date.parse(PERIOD_END),
      cancelAtPeriodEnd: true,
      pendingProductId: null,
      pendingAt: null,
    });

    const paused = await paddleWith(() =>
      subscriptionObject({
        scheduled_change: { action: "pause", effective_at: PERIOD_END },
      }),
    ).retrieveSubscription("sub_1");
    expect(paused.cancelAtPeriodEnd).toBe(false);

    const ended = await paddleWith(() =>
      subscriptionObject({
        status: "canceled",
        current_billing_period: null,
        next_billed_at: null,
        canceled_at: "2026-11-20T00:00:00Z",
        items: [{ quantity: 1, price: { id: "pri_x", custom_data: null } }],
      }),
    ).retrieveSubscription("sub_1");
    expect(ended).toMatchObject({
      status: "canceled",
      productId: null,
      currentPeriodEnd: Date.parse("2026-11-20T00:00:00Z"),
    });
  });

  it("reports a change waiting for the renewal as pending until the paid-through date", async () => {
    const waiting = await paddleWith(() =>
      heldSubscription(),
    ).retrieveSubscription("sub_1");
    expect(waiting).toMatchObject({
      productId: YEARLY.id,
      pendingProductId: MONTHLY.id,
      pendingAt: Date.parse(PERIOD_END),
      currentPeriodEnd: Date.parse(PERIOD_END),
    });

    const renewed = await paddleWith(() =>
      heldSubscription({
        custom_data: {
          accountId: "account-a",
          heldProductId: YEARLY.id,
          heldUntil: "2026-01-01T00:00:00Z",
        },
      }),
    ).retrieveSubscription("sub_1");
    expect(renewed).toMatchObject({
      productId: MONTHLY.id,
      pendingProductId: null,
      pendingAt: null,
    });
  });

  it("upgrades now with a prorated charge", async () => {
    const calls: Call[] = [];
    await paddleWith(() => subscriptionObject(), calls).changeSubscription(
      "sub_1",
      YEARLY,
      "now",
    );
    expect(patches(calls)).toHaveLength(1);
    expect(patches(calls)[0]).toMatchObject({
      url: `${API}/subscriptions/sub_1`,
      body: {
        proration_billing_mode: "prorated_immediately",
        custom_data: { accountId: "account-a", productId: YEARLY.id },
        items: [
          {
            quantity: 1,
            price: {
              billing_cycle: { interval: "year", frequency: 1 },
              unit_price: { amount: String(YEARLY.priceMinor) },
              custom_data: { productId: YEARLY.id },
            },
          },
        ],
      },
    });
    expect(patches(calls)[0].body).not.toHaveProperty("next_billed_at");
  });

  it("holds a downgrade for the renewal: no charge now, the paid-through date kept", async () => {
    const yearly = subscriptionObject({
      custom_data: { accountId: "account-a", productId: YEARLY.id },
      items: [item(YEARLY)],
    });
    const kept: Call[] = [];
    await paddleWith(() => yearly, kept).changeSubscription(
      "sub_1",
      MONTHLY,
      "renewal",
    );
    expect(patches(kept)).toHaveLength(1);
    expect(patches(kept)[0].body).toMatchObject({
      proration_billing_mode: "do_not_bill",
      next_billed_at: PERIOD_END,
      custom_data: {
        accountId: "account-a",
        productId: MONTHLY.id,
        heldProductId: YEARLY.id,
        heldUntil: PERIOD_END,
      },
      items: [
        {
          price: {
            billing_cycle: { interval: "month", frequency: 1 },
            custom_data: { productId: MONTHLY.id },
          },
        },
      ],
    });

    // Paddle restarted the period for the new interval: the date is sent again on its own.
    const moved: Call[] = [];
    await paddleWith(
      (_url, method) =>
        method === "PATCH"
          ? { ...yearly, next_billed_at: "2026-12-31T00:00:00Z" }
          : yearly,
      moved,
    ).changeSubscription("sub_1", MONTHLY, "renewal");
    expect(patches(moved)).toHaveLength(2);
    expect(patches(moved)[1].body).toEqual({
      next_billed_at: PERIOD_END,
      proration_billing_mode: "do_not_bill",
    });
  });

  it("drops a waiting change when the current plan is chosen again, and replaces it before another switch", async () => {
    const restoring = (_url: string, method: string): unknown =>
      method === "PATCH"
        ? subscriptionObject({ items: [item(YEARLY)] })
        : heldSubscription();
    const dropped: Call[] = [];
    await paddleWith(restoring, dropped).changeSubscription(
      "sub_1",
      YEARLY,
      "renewal",
    );
    expect(patches(dropped)).toHaveLength(1);
    expect(patches(dropped)[0].body).toMatchObject({
      proration_billing_mode: "do_not_bill",
      next_billed_at: PERIOD_END,
      custom_data: {
        productId: YEARLY.id,
        heldProductId: null,
        heldUntil: PERIOD_END,
      },
      items: [{ price: { custom_data: { productId: YEARLY.id } } }],
    });

    const same: Call[] = [];
    await paddleWith(() => heldSubscription(), same).changeSubscription(
      "sub_1",
      MONTHLY,
      "renewal",
    );
    expect(patches(same)).toHaveLength(0);

    const switched: Call[] = [];
    await paddleWith(restoring, switched).changeSubscription(
      "sub_1",
      MONTHLY,
      "now",
    );
    expect(
      patches(switched).map((call) => [
        call.body?.proration_billing_mode,
        call.body?.items,
      ]),
    ).toMatchObject([
      ["do_not_bill", [{ price: { custom_data: { productId: YEARLY.id } } }]],
      [
        "prorated_immediately",
        [{ price: { custom_data: { productId: MONTHLY.id } } }],
      ],
    ]);
  });

  it("puts another plan in a waiting one's place with a single update", async () => {
    const other = { ...MONTHLY, id: "dev.hyo.martie.weekly" };
    const calls: Call[] = [];
    await new PaddleCheckoutProvider({
      ...options,
      catalog: [...SAMPLE_CATALOG, other],
      fetch: async (input, init = {}) => {
        const method = init.method ?? "GET";
        const body = init.body ? JSON.parse(String(init.body)) : null;
        calls.push({ method, url: String(input), headers: {}, body });
        return new Response(JSON.stringify({ data: heldSubscription() }));
      },
    }).changeSubscription("sub_1", other, "renewal");
    expect(patches(calls).map((call) => call.body)).toMatchObject([
      {
        proration_billing_mode: "do_not_bill",
        next_billed_at: PERIOD_END,
        custom_data: { productId: other.id, heldProductId: YEARLY.id },
        items: [{ price: { custom_data: { productId: other.id } } }],
      },
    ]);
  });

  it("puts a waiting downgrade back when the switch that replaces it is refused, but not when it went through", async () => {
    const upgrade = { ...YEARLY, id: "dev.hyo.martie.lifetime" };
    for (const [wentThrough, plan] of [
      [false, MONTHLY.id],
      [true, upgrade.id],
    ] as const) {
      let state = heldSubscription();
      const provider = new PaddleCheckoutProvider({
        ...options,
        catalog: [...SAMPLE_CATALOG, upgrade],
        fetch: async (_input, init = {}) => {
          const body = init.body ? JSON.parse(String(init.body)) : null;
          const charged =
            body?.proration_billing_mode === "prorated_immediately";
          if (body && (!charged || wentThrough)) state = { ...state, ...body };
          return charged
            ? new Response("{}", { status: 502 })
            : new Response(JSON.stringify({ data: state }));
        },
      });
      await expect(
        provider.changeSubscription("sub_1", upgrade, "now"),
      ).rejects.toThrow(/502/);
      expect(state).toMatchObject({
        items: [{ price: { custom_data: { productId: plan } } }],
      });
      expect(await provider.retrieveSubscription("sub_1")).toMatchObject(
        wentThrough
          ? { productId: upgrade.id, pendingProductId: null }
          : { productId: YEARLY.id, pendingProductId: MONTHLY.id },
      );
    }
  });

  it("puts a waiting downgrade back when only the answer to the restore before an upgrade was lost", async () => {
    const upgrade = { ...YEARLY, id: "dev.hyo.martie.lifetime" };
    let failures = 1;
    const { provider, calls } = paddleHolding(
      heldSubscription(),
      (body) => (body.items && failures-- > 0 ? "lost" : false),
      [...SAMPLE_CATALOG, upgrade],
    );
    await expect(
      provider.changeSubscription("sub_1", upgrade, "now"),
    ).rejects.toThrow(/503/);
    expect(await provider.retrieveSubscription("sub_1")).toMatchObject({
      productId: YEARLY.id,
      pendingProductId: MONTHLY.id,
    });
    // Nothing was charged on the way.
    for (const { body } of patches(calls))
      expect(body?.proration_billing_mode).toBe("do_not_bill");
  });

  it("puts the paid-through date back when the second update failed, at once or on the next change, without changing the plan again", async () => {
    const RESTARTED = new Date(Date.now() + 30 * 86_400_000).toISOString();
    /** Paddle restarts the period for a new interval, and refuses the next `failures` updates that carry only a date. */
    const paddleThatMoves = (
      subscription: Record<string, unknown>,
      failures = 2,
    ) => {
      const state = { subscription, failures };
      const calls: Call[] = [];
      const provider = new PaddleCheckoutProvider({
        ...options,
        fetch: async (input, init = {}) => {
          const body = init.body
            ? (JSON.parse(String(init.body)) as Record<string, unknown>)
            : null;
          const method = init.method ?? "GET";
          calls.push({ method, url: String(input), headers: {}, body });
          if (method === "PATCH" && body) {
            if (!body.items && state.failures > 0) {
              state.failures -= 1;
              return new Response("{}", { status: 503 });
            }
            const date = body.items ? RESTARTED : String(body.next_billed_at);
            state.subscription = {
              ...state.subscription,
              ...(body.items
                ? { items: body.items, custom_data: body.custom_data }
                : {}),
              next_billed_at: date,
              current_billing_period: {
                starts_at: "2026-11-01T00:00:00Z",
                ends_at: date,
              },
            };
          }
          return new Response(JSON.stringify({ data: state.subscription }));
        },
      });
      return { provider, state, calls };
    };
    const yearly = subscriptionObject({
      custom_data: { accountId: "account-a", productId: YEARLY.id },
      items: [item(YEARLY)],
    });

    const hiccup = paddleThatMoves(yearly, 1);
    await hiccup.provider.changeSubscription("sub_1", MONTHLY, "renewal");
    expect(hiccup.state.subscription.next_billed_at).toBe(PERIOD_END);

    // Scheduling a downgrade, and dropping one again, fail the same way and recover the same way.
    for (const [start, to, plan] of [
      [yearly, MONTHLY, MONTHLY.id],
      [heldSubscription(), YEARLY, YEARLY.id],
    ] as const) {
      const { provider, state, calls } = paddleThatMoves(start);
      const change = () => provider.changeSubscription("sub_1", to, "renewal");
      await expect(change()).rejects.toThrow(/503/);
      expect(state.subscription.next_billed_at).toBe(RESTARTED);
      await change();
      expect(state.subscription.next_billed_at).toBe(PERIOD_END);
      expect(patches(calls).filter((call) => call.body?.items)).toHaveLength(1);
      expect(state.subscription).toMatchObject({
        items: [{ price: { custom_data: { productId: plan } } }],
      });
    }

    // A cancel after such a failure ends the subscription at the paid-through date, not at the moved one.
    const cancelled = paddleThatMoves(yearly);
    await expect(
      cancelled.provider.changeSubscription("sub_1", MONTHLY, "renewal"),
    ).rejects.toThrow(/503/);
    await cancelled.provider.setWillRenew("sub_1", false);
    expect(cancelled.state.subscription.next_billed_at).toBe(PERIOD_END);
  });

  it("refuses any plan change next to a scheduled cancel, and to change a subscription with no period", async () => {
    for (const when of ["now", "renewal"] as const) {
      const cancelling: Call[] = [];
      await expect(
        paddleWith(
          () =>
            subscriptionObject({
              scheduled_change: { action: "cancel", effective_at: PERIOD_END },
            }),
          cancelling,
        ).changeSubscription("sub_1", YEARLY, when),
      ).rejects.toThrow(/scheduled cancel/);
      expect(patches(cancelling)).toHaveLength(0);
    }
    await expect(
      paddleWith(() =>
        subscriptionObject({ current_billing_period: null }),
      ).changeSubscription("sub_1", YEARLY, "renewal"),
    ).rejects.toThrow(/no current period/);
  });

  it("cancels at the period end, takes that back, and does neither twice", async () => {
    const cancelling = subscriptionObject({
      scheduled_change: { action: "cancel", effective_at: PERIOD_END },
    });
    const off: Call[] = [];
    await paddleWith(() => subscriptionObject(), off).setWillRenew(
      "sub_1",
      false,
    );
    expect(off[1]).toMatchObject({
      method: "POST",
      url: `${API}/subscriptions/sub_1/cancel`,
      body: { effective_from: "next_billing_period" },
    });

    const on: Call[] = [];
    await paddleWith(() => cancelling, on).setWillRenew("sub_1", true);
    expect(on[1]).toMatchObject({
      method: "PATCH",
      url: `${API}/subscriptions/sub_1`,
      body: { scheduled_change: null },
    });

    const again: Call[] = [];
    await paddleWith(() => cancelling, again).setWillRenew("sub_1", false);
    await paddleWith(() => subscriptionObject(), again).setWillRenew(
      "sub_1",
      true,
    );
    expect(again.map((call) => call.method)).toEqual(["GET", "GET"]);
  });

  it("keeps a waiting downgrade until Paddle took the cancel, and drops it when renewal is turned back on", async () => {
    const calls: Call[] = [];
    await paddleWith(() => heldSubscription(), calls).setWillRenew(
      "sub_1",
      false,
    );
    expect(calls.map((call) => call.method)).toEqual(["GET", "POST"]);
    expect(calls[1]).toMatchObject({
      url: `${API}/subscriptions/sub_1/cancel`,
      body: { effective_from: "next_billing_period" },
    });

    const on: Call[] = [];
    await paddleWith(
      (_url, method) =>
        heldSubscription(
          method === "GET"
            ? {
                scheduled_change: {
                  action: "cancel",
                  effective_at: PERIOD_END,
                },
              }
            : {},
        ),
      on,
    ).setWillRenew("sub_1", true);
    expect(patches(on).map((call) => call.body)).toMatchObject([
      { custom_data: { heldProductId: YEARLY.id, droppingHeld: true } },
      { scheduled_change: null },
      {
        proration_billing_mode: "do_not_bill",
        next_billed_at: PERIOD_END,
        custom_data: {
          productId: YEARLY.id,
          heldProductId: null,
          droppingHeld: null,
        },
        items: [{ price: { custom_data: { productId: YEARLY.id } } }],
      },
    ]);

    // Cancelled in Paddle's portal with the change still held: no renewal plan is reported.
    const portal = await paddleWith(() =>
      heldSubscription({
        scheduled_change: { action: "cancel", effective_at: PERIOD_END },
      }),
    ).retrieveSubscription("sub_1");
    expect(portal).toMatchObject({
      productId: YEARLY.id,
      cancelAtPeriodEnd: true,
      pendingProductId: null,
      pendingAt: null,
    });
  });

  it("drops the waiting downgrade on a retry when turning renewal back on failed halfway, and leaves one chosen later alone", async () => {
    let failures = 1;
    const { provider, calls } = paddleHolding(
      heldSubscription({
        scheduled_change: { action: "cancel", effective_at: PERIOD_END },
      }),
      (body) => (body.items && failures-- > 0 ? "refused" : false),
    );
    await expect(provider.setWillRenew("sub_1", true)).rejects.toThrow(/503/);
    expect(await provider.retrieveSubscription("sub_1")).toMatchObject({
      cancelAtPeriodEnd: false,
      pendingProductId: MONTHLY.id,
    });
    await provider.setWillRenew("sub_1", true);
    expect(await provider.retrieveSubscription("sub_1")).toMatchObject({
      productId: YEARLY.id,
      pendingProductId: null,
    });

    await provider.changeSubscription("sub_1", MONTHLY, "renewal");
    const updates = patches(calls).length;
    await provider.setWillRenew("sub_1", true);
    expect(patches(calls)).toHaveLength(updates);
    expect(await provider.retrieveSubscription("sub_1")).toMatchObject({
      productId: YEARLY.id,
      pendingProductId: MONTHLY.id,
    });
  });

  it("keeps a waiting downgrade chosen again after dropping it failed halfway", async () => {
    let failures = 1;
    const { provider } = paddleHolding(
      heldSubscription({
        scheduled_change: { action: "cancel", effective_at: PERIOD_END },
      }),
      (body) => (body.items && failures-- > 0 ? "refused" : false),
    );
    await expect(provider.setWillRenew("sub_1", true)).rejects.toThrow(/503/);
    await provider.changeSubscription("sub_1", MONTHLY, "renewal");
    await provider.setWillRenew("sub_1", true);
    expect(await provider.retrieveSubscription("sub_1")).toMatchObject({
      productId: YEARLY.id,
      pendingProductId: MONTHLY.id,
    });
  });

  it("ends a subscription now, and leaves an ended one alone", async () => {
    const calls: Call[] = [];
    await paddleWith(() => subscriptionObject(), calls).cancelSubscription(
      "sub_1",
    );
    expect(calls[1]).toMatchObject({
      method: "POST",
      url: `${API}/subscriptions/sub_1/cancel`,
      body: { effective_from: "immediately" },
    });

    const ended: Call[] = [];
    await paddleWith(
      () => subscriptionObject({ status: "canceled" }),
      ended,
    ).cancelSubscription("sub_1");
    expect(ended.map((call) => call.method)).toEqual(["GET"]);
  });

  it("cancels an unpaid transaction by sending only its status, and passes on Paddle's refusal", async () => {
    const calls: Call[] = [];
    await paddleWith(() => ({}), calls).cancelSession("txn_1");
    expect(calls).toMatchObject([
      {
        method: "PATCH",
        url: `${API}/transactions/txn_1`,
        body: { status: "canceled" },
      },
    ]);
    expect(Object.keys(calls[0]?.body ?? {})).toEqual(["status"]);
    await expect(
      paddleWith(
        () => ({ code: "transaction_cannot_be_canceled" }),
        [],
        400,
      ).cancelSession("txn_1"),
    ).rejects.toThrow();
  });

  it("opens the customer portal for the customer", async () => {
    const calls: Call[] = [];
    const url = await paddleWith(
      () => ({
        urls: { general: { overview: "https://sandbox-portal.example/x" } },
      }),
      calls,
    ).createManagementUrl("ctm_1", "http://localhost:8787/");
    expect(url).toBe("https://sandbox-portal.example/x");
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: `${API}/customers/ctm_1/portal-sessions`,
    });
  });

  it("maps refunds and chargebacks of a one-time payment", async () => {
    const adjustment = (
      action: string,
      status: string,
      type = "full",
      total?: string,
      createdAt?: string,
    ): Record<string, unknown> => ({
      id: "adj_1",
      action,
      status,
      type,
      ...(total ? { totals: { total } } : {}),
      ...(createdAt ? { created_at: createdAt } : {}),
    });
    const cases: Array<[Array<Record<string, unknown>>, string]> = [
      // Seen in the sandbox: refunding the whole $4.99 in Paddle's dashboard makes a `partial` adjustment.
      [[adjustment("refund", "approved", "partial", "499")], "refunded"],
      [[adjustment("refund", "pending_approval", "partial", "499")], "none"],
      [[adjustment("refund", "approved", "partial", "498")], "none"],
      [
        [
          adjustment("refund", "approved", "partial", "200"),
          adjustment("refund", "approved", "partial", "299"),
        ],
        "refunded",
      ],
      [[], "none"],
      [[adjustment("refund", "approved")], "refunded"],
      [[adjustment("refund", "pending_approval")], "none"],
      [[adjustment("refund", "rejected")], "none"],
      [[adjustment("refund", "approved", "partial")], "none"],
      [[adjustment("credit", "approved")], "none"],
      [[adjustment("chargeback", "approved")], "disputed"],
      [[adjustment("chargeback_warning", "approved")], "disputed"],
      // A chargeback won back: the chargeback marked reversed, or an approved chargeback_reverse beside it.
      [[adjustment("chargeback", "reversed")], "none"],
      [
        [
          adjustment("chargeback", "reversed"),
          adjustment("chargeback_reverse", "approved"),
        ],
        "none",
      ],
      [
        [
          adjustment("chargeback", "approved"),
          adjustment("chargeback_reverse", "approved"),
        ],
        "none",
      ],
      [
        [
          adjustment("chargeback", "approved"),
          adjustment("chargeback_reverse", "pending_approval"),
        ],
        "disputed",
      ],
      [
        [
          adjustment("chargeback", "approved"),
          adjustment("refund", "approved"),
        ],
        "refunded",
      ],
      // A warning won back has its own reversal action.
      [
        [
          adjustment("chargeback_warning", "approved"),
          adjustment("chargeback_warning_reverse", "approved"),
        ],
        "none",
      ],
    ];
    const dated = (action: string, day: string, status = "approved") =>
      adjustment(action, status, "full", "499", `2026-12-${day}T00:00:00Z`);
    // The newest decision counts, in whatever order Paddle lists them.
    for (const [adjustments, expected] of [
      [
        [
          dated("chargeback", "03"),
          dated("chargeback_reverse", "02"),
          dated("chargeback", "01", "reversed"),
        ],
        "disputed",
      ],
      [[dated("chargeback_reverse", "03"), dated("chargeback", "02")], "none"],
    ] as const) {
      cases.push([[...adjustments], expected]);
      cases.push([[...adjustments].reverse(), expected]);
    }
    for (const [adjustments, expected] of cases) {
      const calls: Call[] = [];
      const evidence = await paddleWith(
        (url) =>
          url.includes("/adjustments")
            ? adjustments
            : transactionObject({ status: "completed" }),
        calls,
      ).retrievePayment("txn_1");
      expect(evidence).toEqual({
        sessionId: "txn_1",
        subscriptionId: null,
        reversal: expected,
      });
      expect(calls.map((call) => call.url)).toEqual([
        `${API}/transactions/txn_1`,
        `${API}/adjustments?transaction_id=txn_1&per_page=50`,
      ]);
    }
  });

  it("sums refunds over every page of adjustments", async () => {
    const refund = (id: string) => ({
      id,
      action: "refund",
      type: "partial",
      status: "approved",
      totals: { total: "250" },
    });
    const urls: string[] = [];
    const paddle = new PaddleCheckoutProvider({
      ...options,
      fetch: async (input) => {
        const url = String(input);
        urls.push(url.replace(API, ""));
        const body = !url.includes("/adjustments")
          ? { data: transactionObject({ status: "completed" }) }
          : url.includes("after=adj_1")
            ? {
                data: [refund("adj_2")],
                meta: { pagination: { has_more: false } },
              }
            : {
                data: [refund("adj_1")],
                meta: { pagination: { has_more: true } },
              };
        return new Response(JSON.stringify(body));
      },
    });
    expect((await paddle.retrievePayment("txn_1")).reversal).toBe("refunded");
    expect(urls).toEqual([
      "/transactions/txn_1",
      "/adjustments?transaction_id=txn_1&per_page=50",
      "/adjustments?transaction_id=txn_1&per_page=50&after=adj_1",
    ]);
  });

  it("names the subscription only for its latest billed transaction", async () => {
    const reply =
      (latest: string) =>
      (url: string): unknown => {
        if (url.includes("/adjustments"))
          return [
            { id: "adj_1", action: "refund", type: "full", status: "approved" },
          ];
        if (url.includes("/transactions?")) return [{ id: latest }];
        return transactionObject({
          status: "completed",
          subscription_id: "sub_1",
        });
      };
    const calls: Call[] = [];
    const current = await paddleWith(reply("txn_1"), calls).retrievePayment(
      "txn_1",
    );
    expect(current).toEqual({
      sessionId: null,
      subscriptionId: "sub_1",
      reversal: "refunded",
    });
    const list = new URL(calls[2].url);
    expect(list.pathname).toBe("/transactions");
    expect(Object.fromEntries(list.searchParams)).toEqual({
      subscription_id: "sub_1",
      status: "billed,paid,completed,past_due",
      // Not subscription_charge: an extra the seller billed is not the plan's payment.
      origin: "api,web,subscription_recurring,subscription_update",
      order_by: "billed_at[DESC]",
      per_page: "1",
    });

    const earlier = await paddleWith(reply("txn_2")).retrievePayment("txn_1");
    expect(earlier).toEqual({
      sessionId: null,
      subscriptionId: null,
      reversal: "refunded",
    });
  });

  it("verifies Paddle-Signature and returns only the event and the id to re-read", () => {
    const paddle = paddleWith(() => ({}));
    const checkout = signed({
      event_id: "evt_1",
      event_type: "transaction.completed",
      data: {
        id: "txn_1",
        origin: "api",
        subscription_id: "sub_1",
        custom_data: { accountId: "ignored" },
      },
    });
    expect(paddle.parseWebhook(checkout.body, checkout.headers)).toEqual({
      eventId: "evt_1",
      sessionId: "txn_1",
    });

    const renewal = signed({
      event_id: "evt_2",
      event_type: "transaction.completed",
      data: {
        id: "txn_2",
        origin: "subscription_recurring",
        subscription_id: "sub_1",
      },
    });
    expect(paddle.parseWebhook(renewal.body, renewal.headers)).toEqual({
      eventId: "evt_2",
      subscriptionId: "sub_1",
    });

    const updated = signed({
      event_id: "evt_3",
      event_type: "subscription.updated",
      data: { id: "sub_1" },
    });
    expect(paddle.parseWebhook(updated.body, updated.headers)).toEqual({
      eventId: "evt_3",
      subscriptionId: "sub_1",
    });

    for (const type of ["adjustment.created", "adjustment.updated"]) {
      const adjustment = signed({
        event_id: "evt_4",
        event_type: type,
        data: { id: "adj_1", action: "refund", transaction_id: "txn_1" },
      });
      expect(paddle.parseWebhook(adjustment.body, adjustment.headers)).toEqual({
        eventId: "evt_4",
        paymentId: "txn_1",
      });
    }
  });

  it("rejects a wrong secret, a stale timestamp, and a missing signature", () => {
    const paddle = paddleWith(() => ({}));
    const body = JSON.stringify({
      event_id: "evt_1",
      event_type: "transaction.completed",
      data: { id: "txn_1", origin: "api" },
    });
    const now = Math.floor(Date.now() / 1000);
    for (const header of [
      paddleSignature.sign("pdl_ntfset_other", body, now),
      paddleSignature.sign(SECRET, body, now - 301),
      undefined,
    ]) {
      expect(() =>
        paddle.parseWebhook(body, { "paddle-signature": header }),
      ).toThrow(WebhookSignatureError);
    }
  });

  it("ignores events it has no use for", () => {
    const paddle = paddleWith(() => ({}));
    const ignored: Array<Record<string, unknown>> = [
      { event_type: "transaction.updated", data: { id: "txn_1" } },
      { event_type: "transaction.created", data: { id: "txn_1" } },
      { event_type: "customer.created", data: { id: "ctm_1" } },
      {
        event_type: "transaction.paid",
        data: { id: "txn_3", origin: "subscription_charge" },
      },
      { event_type: "adjustment.created", data: { id: "adj_1" } },
    ];
    for (const event of ignored) {
      const delivery = signed({ event_id: "evt_9", ...event });
      expect(paddle.parseWebhook(delivery.body, delivery.headers)).toBeNull();
    }
  });
});

/** A Paddle that keeps what the adapter sent, so the server's own rules read the adapter's evidence. */
function serverWithFakePaddle() {
  const state = {
    transaction: {} as Record<string, unknown>,
    subscription: null as Record<string, unknown> | null,
    adjustments: [] as Array<Record<string, unknown>>,
    total: null as string | null,
    cancels: 0,
  };
  const catalog = [...SAMPLE_CATALOG];
  const provider = new PaddleCheckoutProvider({
    ...options,
    catalog,
    fetch: async (input, init = {}) => {
      const url = String(input);
      let data: unknown = state.transaction;
      if (init.method === "POST" && url.endsWith("/transactions")) {
        const sent = JSON.parse(String(init.body)) as {
          custom_data: Record<string, unknown>;
          items: Array<{
            quantity: number;
            price: {
              unit_price: { amount: string; currency_code: string };
              custom_data: Record<string, unknown>;
              billing_cycle: object | null;
            };
          }>;
        };
        const [{ quantity, price }] = sent.items;
        state.total = price.unit_price.amount;
        state.transaction = {
          id: "txn_1",
          status: "ready",
          subscription_id: null,
          currency_code: price.unit_price.currency_code,
          custom_data: sent.custom_data,
          items: [
            {
              quantity,
              price: {
                id: "pri_1",
                custom_data: price.custom_data,
                billing_cycle: price.billing_cycle,
              },
            },
          ],
          payments: [],
        };
        data = state.transaction;
      } else if (url.includes("/adjustments")) data = state.adjustments;
      else if (url.includes("/transactions?")) data = [{ id: "txn_1" }];
      else if (url.includes("/subscriptions/")) {
        if (init.method === "POST") {
          state.cancels += 1;
          state.subscription = { ...state.subscription, status: "canceled" };
        }
        data = state.subscription;
      }
      if (data === state.transaction)
        data = {
          ...state.transaction,
          details: { totals: { total: state.total, currency_code: "USD" } },
        };
      return new Response(JSON.stringify({ data }), { status: 200 });
    },
  });
  const app = new CheckoutServer({
    publicUrl: "http://localhost:8787",
    store: fileLedgerStore(newDataDir()),
    catalog,
    provider,
    authenticate: devAccountHeader,
  });
  const call = async (
    method: string,
    path: string,
    headers: Record<string, string>,
    body = "",
  ): Promise<Record<string, unknown>> => {
    const result = await app.handle(
      method,
      new URL(path, "http://localhost:8787"),
      headers,
      body,
    );
    return JSON.parse(result.body ?? "{}") as Record<string, unknown>;
  };
  const account = {
    "x-openiap-account": "account-a",
    "content-type": "application/json",
  };
  return {
    app,
    state,
    catalog,
    buy: (product: typeof PRODUCT) =>
      call(
        "POST",
        "/v1/purchase-attempts",
        account,
        JSON.stringify({ productId: product.id }),
      ),
    read: (path: string) => call("GET", path, account),
    deliver: (event: Record<string, unknown>) => {
      const delivery = signed(event);
      return call(
        "POST",
        "/v1/webhooks/paddle",
        delivery.headers,
        delivery.body,
      );
    },
  };
}

describe("PaddleCheckoutProvider behind the server", () => {
  const completed = {
    event_type: "transaction.completed",
    data: { id: "txn_1", origin: "api" },
  };

  it("grants a paid one-time transaction once, then revokes it on a full refund", async () => {
    const paddle = serverWithFakePaddle();
    const attempt = await paddle.buy(PRODUCT);
    expect(attempt).toMatchObject({ storeId: "paddle", status: "pending" });
    expect(String(attempt.checkoutUrl)).toContain("_ptxn=txn_1");

    paddle.state.transaction.status = "completed";
    expect(await paddle.deliver({ event_id: "evt_1", ...completed })).toEqual({
      received: true,
    });
    // Read from the ledger, since a GET would confirm the attempt itself.
    expect(paddle.app.ledger.attempt(String(attempt.id))?.status).toBe(
      "succeeded",
    );
    expect(paddle.app.ledger.ownedProducts("account-a")).toEqual([PRODUCT.id]);
    expect(await paddle.deliver({ event_id: "evt_1", ...completed })).toEqual({
      duplicate: true,
    });
    expect(paddle.app.ledger.ownedProducts("account-a")).toEqual([PRODUCT.id]);

    paddle.state.adjustments.push({
      id: "adj_1",
      action: "refund",
      type: "full",
      status: "approved",
    });
    await paddle.deliver({
      event_id: "evt_2",
      event_type: "adjustment.updated",
      data: { id: "adj_1", transaction_id: "txn_1" },
    });
    expect(paddle.app.ledger.ownedProducts("account-a")).toEqual([]);
    expect(paddle.app.ledger.purchases("account-a")[0]).toMatchObject({
      revocation: "refunded",
    });
  });

  it("grants nothing when the amount charged is not the catalog price", async () => {
    const paddle = serverWithFakePaddle();
    await paddle.buy(PRODUCT);
    paddle.state.transaction.status = "completed";
    paddle.state.total = "1";
    expect(await paddle.deliver({ event_id: "evt_1", ...completed })).toEqual({
      rejected: "amount or currency mismatch",
    });
    expect(paddle.app.ledger.ownedProducts("account-a")).toEqual([]);
  });

  it.each([
    ["a plan that left the catalog", MONTHLY],
    ["a plan edited in the browser", MONTHLY],
    ["a one-time product edited into a plan", PRODUCT],
  ])(
    "ends the subscription Paddle creates after the payment for %s, once and without a webhook",
    async (sold, product) => {
      const paddle = serverWithFakePaddle();
      const { state } = paddle;
      const attempt = await paddle.buy(product);
      const path = `/v1/purchase-attempts/${String(attempt.id)}`;
      if (sold === "a plan that left the catalog") paddle.catalog.length = 0;
      else {
        const billing_cycle = { interval: "month", frequency: 1 };
        const price = { id: "pri_2", custom_data: null, billing_cycle };
        state.transaction.items = [{ quantity: 1, price }];
      }

      state.transaction.status = "paid";
      expect(await paddle.read(path)).toMatchObject({ status: "processing" });

      state.subscription = subscriptionObject({
        custom_data: state.transaction.custom_data,
        items: state.transaction.items,
      });
      state.transaction.subscription_id = "sub_1";
      state.transaction.status = "completed";
      expect(await paddle.read(path)).toMatchObject({ status: "failed" });
      expect(state.subscription?.status).toBe("canceled");

      await paddle.read(path);
      await paddle.deliver({ event_id: "evt_1", ...completed });
      expect(state.cancels).toBe(1);
      expect(paddle.app.ledger.subscriptions("account-a")).toEqual([]);
    },
  );

  it("starts a subscription once Paddle created it, and ends it when its payment is charged back", async () => {
    const paddle = serverWithFakePaddle();
    const attempt = await paddle.buy(MONTHLY);
    paddle.state.transaction.status = "paid";
    expect(
      await paddle.deliver({
        event_id: "evt_1",
        event_type: "transaction.paid",
        data: { id: "txn_1", origin: "api" },
      }),
    ).toEqual({ received: true });
    expect(paddle.app.ledger.attempt(String(attempt.id))?.status).toBe(
      "processing",
    );

    paddle.state.subscription = subscriptionObject({
      custom_data: paddle.state.transaction.custom_data,
    });
    paddle.state.transaction.subscription_id = "sub_1";
    paddle.state.transaction.status = "completed";
    await paddle.deliver({ event_id: "evt_2", ...completed });
    expect(await paddle.read("/v1/subscriptions")).toMatchObject([
      { productId: MONTHLY.id, isActive: true, willRenewWeb: true },
    ]);

    paddle.state.adjustments.push({
      id: "adj_1",
      action: "chargeback",
      type: "full",
      status: "approved",
    });
    await paddle.deliver({
      event_id: "evt_3",
      event_type: "adjustment.created",
      data: { id: "adj_1", transaction_id: "txn_1" },
    });
    expect(paddle.state.subscription?.status).toBe("canceled");
    expect(paddle.app.ledger.subscriptions("account-a")[0]).toMatchObject({
      revocation: "disputed",
    });
    expect(await paddle.read("/v1/subscriptions")).toEqual([]);
  });
});
