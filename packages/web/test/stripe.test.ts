import { describe, expect, it, vi } from "vitest";

import { CheckoutServer, devAccountHeader } from "../src/server/app.ts";
import { SAMPLE_CATALOG } from "../src/server/catalog.ts";
import { fileLedgerStore } from "../src/server/ledger.ts";
import { WebhookSignatureError } from "../src/server/provider.ts";
import {
  STRIPE_WEBHOOK_EVENTS,
  StripeCheckoutProvider,
  stripeProductId,
} from "../src/server/providers/stripe.ts";
import { stripeSignature } from "../src/server/signature.ts";
import { MONTHLY, PRODUCT, YEARLY, newDataDir } from "./harness.ts";

const KEY = "sk_test_unit";
const WHSEC = "whsec_unit";

type Call = { method: string; url: string; form: Record<string, string> };

function stripeWith(
  reply: (url: string, method: string) => unknown,
  calls: Call[] = [],
): StripeCheckoutProvider {
  return new StripeCheckoutProvider({
    secretKey: KEY,
    webhookSecret: WHSEC,
    catalog: SAMPLE_CATALOG,
    fetch: async (input, init = {}) => {
      const method = init.method ?? "GET";
      calls.push({
        method,
        url: String(input),
        form: Object.fromEntries(new URLSearchParams(String(init.body ?? ""))),
      });
      return new Response(JSON.stringify(reply(String(input), method)), {
        status: 200,
      });
    },
  });
}

function signed(event: Record<string, unknown>): {
  body: string;
  headers: Record<string, string>;
} {
  const body = JSON.stringify({ livemode: false, ...event });
  return {
    body,
    headers: {
      "stripe-signature": stripeSignature.sign(
        WHSEC,
        body,
        Math.floor(Date.now() / 1000),
      ),
    },
  };
}

const sessionRequest = {
  attemptId: "pa_1",
  accountId: "account-a",
  successUrl: "http://localhost/s",
  cancelUrl: "http://localhost/c",
};

/** The expanded price a schedule phase holds for `product`. */
const scheduledPrice = (product: (typeof SAMPLE_CATALOG)[number]) => ({
  id: "price_scheduled",
  product: stripeProductId(product.id),
  currency: product.currency.toLowerCase(),
  unit_amount: product.priceMinor,
  recurring: { interval: product.subscriptionPeriod },
});
function subscriptionObject(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: "sub_1",
    livemode: false,
    status: "active",
    customer: "cus_1",
    start_date: 1_800_000_000,
    cancel_at_period_end: false,
    metadata: { accountId: "account-a", productId: MONTHLY.id },
    items: {
      data: [
        {
          id: "si_1",
          price: { id: "price_m", product: stripeProductId(MONTHLY.id) },
          current_period_end: 1_802_592_000,
        },
      ],
    },
    schedule: null,
    ...overrides,
  };
}

describe("signature", () => {
  const now = 1_800_000_000;
  const { sign, isValid } = stripeSignature;
  it("accepts its own signature inside the tolerance", () => {
    expect(sign("s", "{}", now)).toMatch(/^t=1800000000,v1=[0-9a-f]{64}$/);
    expect(isValid(sign("s", "{}", now), "{}", "s", now + 299)).toBe(true);
  });
  it("rejects a wrong secret, a changed body, a stale timestamp, and a missing header", () => {
    const header = sign("s", "{}", now);
    expect(isValid(sign("x", "{}", now), "{}", "s", now)).toBe(false);
    expect(isValid(header, "{ }", "s", now)).toBe(false);
    expect(isValid(header, "{}", "s", now + 301)).toBe(false);
    expect(isValid(undefined, "{}", "s", now)).toBe(false);
  });
});

describe("StripeCheckoutProvider", () => {
  it("refuses live keys and malformed webhook secrets", () => {
    expect(
      () =>
        new StripeCheckoutProvider({
          secretKey: "sk_live_x",
          webhookSecret: WHSEC,
          catalog: SAMPLE_CATALOG,
        }),
    ).toThrow(/test-mode/);
    expect(
      () =>
        new StripeCheckoutProvider({
          secretKey: KEY,
          webhookSecret: "x",
          catalog: SAMPLE_CATALOG,
        }),
    ).toThrow(/whsec_/);
  });

  it("maps catalog ids to Stripe product ids", () => {
    expect(stripeProductId("dev.hyo.martie.premium_year")).toBe(
      "dev_hyo_martie_premium_year",
    );
  });

  it("refuses a catalog in which two ids map to one Stripe product", () => {
    const catalog = ["app.gold", "app_gold"].map((id) => ({ ...PRODUCT, id }));
    expect(
      () =>
        new StripeCheckoutProvider({
          secretKey: KEY,
          webhookSecret: WHSEC,
          catalog,
        }),
    ).toThrow(/app\.gold and app_gold/);
  });

  it("creates a payment-mode session bound to the attempt, account, and product", async () => {
    const calls: Call[] = [];
    const stripe = stripeWith(
      () => ({
        id: "cs_test_1",
        url: "https://checkout.stripe.com/c/pay/cs_test_1",
      }),
      calls,
    );
    const session = await stripe.createSession({
      ...sessionRequest,
      product: PRODUCT,
    });

    expect(session).toEqual({
      sessionId: "cs_test_1",
      url: "https://checkout.stripe.com/c/pay/cs_test_1",
    });
    expect(calls[0]).toMatchObject({
      method: "GET",
      url: `https://api.stripe.com/v1/products/${stripeProductId(PRODUCT.id)}`,
    });
    const create = calls.find((c) => c.url.endsWith("/checkout/sessions"));
    expect(create?.form).toMatchObject({
      mode: "payment",
      client_reference_id: "pa_1",
      "metadata[accountId]": "account-a",
      "metadata[productId]": PRODUCT.id,
      "payment_intent_data[metadata][attemptId]": "pa_1",
      "line_items[0][price_data][unit_amount]": String(PRODUCT.priceMinor),
      "line_items[0][price_data][currency]": "usd",
      "line_items[0][price_data][product]": stripeProductId(PRODUCT.id),
    });
    expect(create?.form).not.toHaveProperty(
      "line_items[0][price_data][recurring][interval]",
    );
  });

  it("creates a subscription-mode session whose subscription carries the binding", async () => {
    const calls: Call[] = [];
    await stripeWith(
      () => ({ id: "cs_test_2", url: "https://checkout.stripe.com/x" }),
      calls,
    ).createSession({ ...sessionRequest, product: YEARLY });
    const create = calls.find((c) => c.url.endsWith("/checkout/sessions"));
    expect(create?.form).toMatchObject({
      mode: "subscription",
      "subscription_data[metadata][accountId]": "account-a",
      "subscription_data[metadata][productId]": YEARLY.id,
      "line_items[0][price_data][recurring][interval]": "year",
    });
    expect(create?.form).not.toHaveProperty(
      "payment_intent_data[metadata][attemptId]",
    );
  });

  it("maps session states to evidence and ignores an unmatched client_reference_id", async () => {
    const base = {
      id: "cs_test_1",
      livemode: false,
      amount_total: 499,
      currency: "usd",
      client_reference_id: "pa_1",
      subscription: null,
      metadata: {
        attemptId: "pa_1",
        accountId: "account-a",
        productId: PRODUCT.id,
      },
    };
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ status: "open", payment_status: "unpaid" }, "open"],
      [{ status: "complete", payment_status: "paid" }, "paid"],
      [
        {
          status: "complete",
          payment_status: "unpaid",
          payment_intent: { status: "processing" },
        },
        "processing",
      ],
      [
        {
          status: "complete",
          payment_status: "unpaid",
          payment_intent: { status: "canceled" },
        },
        "failed",
      ],
      [{ status: "expired", payment_status: "unpaid" }, "expired"],
    ];
    for (const [fields, expected] of cases) {
      const evidence = await stripeWith(() => ({
        ...base,
        ...fields,
      })).retrieveSession("cs_test_1");
      expect(evidence).toMatchObject({
        attemptId: "pa_1",
        accountId: "account-a",
        paymentStatus: expected,
        subscription: null,
      });
    }
    // A subscription checkout has no payment intent: its first invoice and the subscription decide.
    const subscriptionCases: Array<[Record<string, unknown>, string]> = [
      [{ latest_invoice: { id: "in_1", status: "open" } }, "processing"],
      [{ latest_invoice: { id: "in_1", status: "paid" } }, "paid"],
      [{ latest_invoice: { id: "in_1", status: "void" } }, "failed"],
      [
        {
          status: "incomplete_expired",
          latest_invoice: { id: "in_1", status: "open" },
        },
        "failed",
      ],
      [{ status: "incomplete", latest_invoice: "in_1" }, "processing"],
      [{ status: "trialing", latest_invoice: null }, "paid"],
    ];
    for (const [subscription, expected] of subscriptionCases) {
      const calls: Call[] = [];
      const evidence = await stripeWith(
        () => ({
          ...base,
          // What the paid invoice's payment lookup answers: none, as for a free first period.
          data: [],
          mode: "subscription",
          status: "complete",
          payment_status: "unpaid",
          payment_intent: null,
          subscription: subscriptionObject({
            status: "incomplete",
            ...subscription,
          }),
        }),
        calls,
      ).retrieveSession("cs_test_1");
      expect([subscription, evidence.paymentStatus]).toEqual([
        subscription,
        expected,
      ]);
      expect(calls[0]?.url).toContain("expand[]=subscription.latest_invoice");
    }

    const forged = await stripeWith(() => ({
      ...base,
      client_reference_id: "pa_other",
      status: "complete",
      payment_status: "paid",
    })).retrieveSession("cs_test_1");
    expect(forged.attemptId).toBeNull();
    await expect(
      stripeWith(() => ({ ...base, livemode: true })).retrieveSession(
        "cs_test_1",
      ),
    ).rejects.toThrow(/live-mode/);
  });

  it("grants a one-time checkout that had nothing to pay, though it names no payment", async () => {
    const free = { ...PRODUCT, priceMinor: 0 };
    let session: Record<string, unknown> = {};
    const provider = new StripeCheckoutProvider({
      secretKey: KEY,
      webhookSecret: WHSEC,
      catalog: [free],
      fetch: async (input, init = {}) => {
        if (init.method === "POST") {
          const form = new URLSearchParams(String(init.body));
          session = {
            id: "cs_test_free",
            url: "https://checkout.stripe.com/x",
            livemode: false,
            mode: "payment",
            status: "complete",
            payment_status: "no_payment_required",
            payment_intent: null,
            subscription: null,
            amount_total: 0,
            currency: "usd",
            client_reference_id: form.get("client_reference_id"),
            metadata: {
              attemptId: form.get("metadata[attemptId]"),
              accountId: form.get("metadata[accountId]"),
              productId: form.get("metadata[productId]"),
            },
          };
        }
        return new Response(
          JSON.stringify(String(input).includes("/products/") ? {} : session),
        );
      },
    });
    const app = new CheckoutServer({
      publicUrl: "http://localhost:8787",
      store: fileLedgerStore(newDataDir()),
      catalog: [free],
      provider,
      authenticate: devAccountHeader,
    });
    const headers = {
      "x-openiap-account": "account-a",
      "content-type": "application/json",
    };
    const call = async (method: string, path: string, body = "") => {
      const url = new URL(path, "http://localhost:8787");
      const result = await app.handle(method, url, headers, body);
      return JSON.parse(result.body ?? "{}") as Record<string, unknown>;
    };
    const attempt = await call(
      "POST",
      "/v1/purchase-attempts",
      JSON.stringify({ productId: free.id }),
    );
    expect(await provider.retrieveSession("cs_test_free")).toMatchObject({
      paymentStatus: "paid",
      amountMinor: 0,
      reversal: null,
    });
    expect(
      await call("GET", `/v1/purchase-attempts/${String(attempt.id)}`),
    ).toMatchObject({ status: "succeeded" });
    expect(await call("GET", "/v1/entitlements")).toMatchObject({
      productIds: [free.id],
    });
  });

  it("reports a payment that was already taken back with the paid session", async () => {
    const charge = (fields: object) => ({
      id: "pi_1",
      livemode: false,
      status: "succeeded",
      latest_charge: { refunded: false, disputed: false, ...fields },
    });
    const session = {
      id: "cs_test_1",
      livemode: false,
      status: "complete",
      payment_status: "paid",
      metadata: {},
    };
    const read = async (fields: object, intent: object) => {
      const calls: Call[] = [];
      const evidence = await stripeWith((url) => {
        if (url.includes("/disputes")) return { data: [{ status: "lost" }] };
        if (url.includes("/invoice_payments"))
          return { data: [{ payment: { payment_intent: intent } }] };
        return { ...session, ...fields };
      }, calls).retrieveSession("cs_test_1");
      return { reversal: evidence.reversal, calls };
    };
    for (const [fields, reversal] of [
      [{}, "none"],
      [{ refunded: true }, "refunded"],
      [{ disputed: true }, "disputed"],
    ] as const) {
      const intent = charge(fields);
      const once = await read({ payment_intent: intent }, {});
      expect(once.reversal).toBe(reversal);
      expect(once.calls[0]?.url).toContain(
        "expand[]=payment_intent.latest_charge",
      );
      const recurring = await read(
        {
          mode: "subscription",
          payment_intent: null,
          subscription: subscriptionObject({
            latest_invoice: { id: "in_1", status: "paid" },
          }),
        },
        intent,
      );
      expect(recurring.reversal).toBe(reversal);
      expect(recurring.calls[1]?.url).toContain(
        "/invoice_payments?invoice=in_1&status=paid",
      );
    }
  });

  it("does not read a paid session without its payment or charge as one never taken back", async () => {
    const session = {
      id: "cs_test_1",
      livemode: false,
      status: "complete",
      payment_status: "paid",
      metadata: {},
    };
    const intent = { id: "pi_1", livemode: false, latest_charge: null };
    for (const [payment_intent, reversal] of [
      [null, null],
      ["pi_1", null],
      [intent, null],
      [{ ...intent, latest_charge: "ch_1" }, null],
      [
        { ...intent, latest_charge: { refunded: false, disputed: false } },
        "none",
      ],
    ])
      expect(
        (
          await stripeWith(() => ({
            ...session,
            payment_intent,
          })).retrieveSession("cs_test_1")
        ).reversal,
      ).toBe(reversal);
  });

  it("reads a subscription, its period end, and a scheduled plan change", async () => {
    const future = Math.floor(Date.now() / 1000) + 86_400;
    const evidence = await stripeWith(() =>
      subscriptionObject({
        cancel_at_period_end: true,
        schedule: {
          id: "sub_sched_1",
          status: "active",
          phases: [
            { start_date: 1, end_date: future, items: [{ price: "price_m" }] },
            {
              start_date: future,
              end_date: null,
              items: [
                {
                  price: {
                    id: "price_y",
                    product: stripeProductId(YEARLY.id),
                  },
                },
              ],
            },
          ],
        },
      }),
    ).retrieveSubscription("sub_1");
    expect(evidence).toEqual({
      subscriptionId: "sub_1",
      customerId: "cus_1",
      accountId: "account-a",
      productId: MONTHLY.id,
      status: "active",
      startedAt: 1_800_000_000_000,
      currentPeriodEnd: 1_802_592_000_000,
      cancelAtPeriodEnd: true,
      pendingProductId: YEARLY.id,
      pendingAt: future * 1000,
    });
  });

  /** The two ways Stripe holds a cancel at the period end; the second is a flexible-billing portal cancel. */
  const cancels = [
    { cancel_at_period_end: true, cancel_at: 1_802_592_000 },
    { cancel_at_period_end: false, cancel_at: 1_802_592_000 },
  ];

  it("reads a cancel from either field, but not one set for a later period", async () => {
    for (const cancel of cancels) {
      const evidence = await stripeWith(() =>
        subscriptionObject(cancel),
      ).retrieveSubscription("sub_1");
      expect(evidence.cancelAtPeriodEnd).toBe(true);
    }
    const later = await stripeWith(() =>
      subscriptionObject({ cancel_at: 1_802_592_001 }),
    ).retrieveSubscription("sub_1");
    expect(later.cancelAtPeriodEnd).toBe(false);
  });

  it("turns renewal on and off, and sends nothing when the state is already right", async () => {
    const posts = async (
      subscription: Record<string, unknown>,
      willRenew: boolean,
    ) => {
      const calls: Call[] = [];
      await stripeWith(() => subscription, calls).setWillRenew(
        "sub_1",
        willRenew,
      );
      return calls
        .filter((call) => call.method === "POST")
        .map((call) => call.form);
    };
    for (const cancel of cancels) {
      const cancelling = subscriptionObject(cancel);
      expect(await posts(cancelling, true)).toEqual([
        { cancel_at_period_end: "false" },
      ]);
      expect(await posts(cancelling, false)).toEqual([]);
    }
    expect(await posts(subscriptionObject(), false)).toEqual([
      { cancel_at_period_end: "true" },
    ]);
    // A waiting downgrade stays as it is.
    const schedule = { id: "sub_sched_1", status: "active", phases: [] };
    expect(await posts(subscriptionObject({ schedule }), true)).toEqual([]);
  });

  it("refuses a plan change on a subscription set to cancel, before it writes anything", async () => {
    for (const cancel of cancels) {
      for (const when of ["now", "renewal"] as const) {
        const calls: Call[] = [];
        await expect(
          stripeWith(
            () => subscriptionObject(cancel),
            calls,
          ).changeSubscription("sub_1", YEARLY, when),
        ).rejects.toThrow(/scheduled cancel/);
        expect(calls.map((call) => call.method)).toEqual(["GET"]);
      }
    }
  });

  it("upgrades now with proration and schedules a downgrade for the renewal", async () => {
    const upgrade: Call[] = [];
    await stripeWith(() => subscriptionObject(), upgrade).changeSubscription(
      "sub_1",
      YEARLY,
      "now",
    );
    const update = upgrade.find(
      (c) => c.method === "POST" && c.url.endsWith("/subscriptions/sub_1"),
    );
    expect(update?.form).toMatchObject({
      "items[0][id]": "si_1",
      "items[0][price_data][recurring][interval]": "year",
      proration_behavior: "always_invoice",
      // A declined proration charge must refuse the switch, not leave it applied and unpaid.
      payment_behavior: "error_if_incomplete",
    });

    const downgrade: Call[] = [];
    await stripeWith((url, method) => {
      if (method === "POST" && url.endsWith("/subscription_schedules"))
        return {
          id: "sub_sched_2",
          status: "active",
          phases: [{ start_date: 10, end_date: 20, items: [] }],
        };
      return subscriptionObject({
        items: {
          data: [
            {
              id: "si_1",
              price: { id: "price_y", product: stripeProductId(YEARLY.id) },
            },
          ],
        },
      });
    }, downgrade).changeSubscription("sub_1", MONTHLY, "renewal");
    const phases = downgrade.find((c) =>
      c.url.endsWith("/subscription_schedules/sub_sched_2"),
    );
    expect(phases?.form).toMatchObject({
      end_behavior: "release",
      "phases[0][items][0][price]": "price_y",
      "phases[0][end_date]": "20",
      "phases[1][items][0][price_data][recurring][interval]": "month",
      "phases[1][duration][interval]": "month",
    });
    expect(phases?.form).not.toHaveProperty("phases[1][iterations]");
  });

  it("replaces a scheduled change in its own schedule, and drops it only after an upgrade went through", async () => {
    const scheduled = (product: typeof MONTHLY) =>
      subscriptionObject({
        items: {
          data: [
            {
              id: "si_1",
              price: { id: "price_now", product: stripeProductId(product.id) },
            },
          ],
        },
        schedule: {
          id: "sub_sched_1",
          status: "active",
          current_phase: { start_date: 10, end_date: 20 },
          phases: [
            { start_date: 1, end_date: 10, items: [] },
            { start_date: 10, end_date: 20, items: [] },
            { start_date: 20, end_date: null, items: [] },
          ],
        },
      });
    const posts = (calls: Call[]) =>
      calls
        .filter((call) => call.method === "POST")
        .map((call) => call.url.replace("https://api.stripe.com/v1", ""));

    const replaced: Call[] = [];
    await stripeWith(() => scheduled(YEARLY), replaced).changeSubscription(
      "sub_1",
      MONTHLY,
      "renewal",
    );
    expect(posts(replaced)).toEqual(["/subscription_schedules/sub_sched_1"]);
    expect(replaced.at(-1)?.form).toMatchObject({
      "phases[0][start_date]": "10",
      "phases[0][end_date]": "20",
      "phases[1][items][0][price_data][product]": stripeProductId(MONTHLY.id),
    });

    const upgraded: Call[] = [];
    await stripeWith(() => scheduled(MONTHLY), upgraded).changeSubscription(
      "sub_1",
      YEARLY,
      "now",
    );
    expect(posts(upgraded)).toEqual([
      "/subscriptions/sub_1",
      "/subscription_schedules/sub_sched_1/release",
    ]);

    const dropped: Call[] = [];
    await stripeWith(() => scheduled(YEARLY), dropped).changeSubscription(
      "sub_1",
      YEARLY,
      "renewal",
    );
    expect(posts(dropped)).toEqual([
      "/subscription_schedules/sub_sched_1/release",
    ]);
  });

  it("renews now by ending the period, switching to the scheduled plan, and collecting the renewal invoice", async () => {
    const future = Math.floor(Date.now() / 1000) + 86_400;
    const scheduled = subscriptionObject({
      schedule: {
        id: "sub_sched_1",
        status: "active",
        current_phase: { start_date: 1, end_date: future },
        phases: [
          { start_date: 1, end_date: future, items: [{ price: "price_m" }] },
          {
            start_date: future,
            end_date: null,
            items: [
              {
                price: scheduledPrice(YEARLY),
              },
            ],
            metadata: { productId: YEARLY.id },
          },
        ],
      },
    });
    const calls: Call[] = [];
    let polls = 0;
    const renewing = new StripeCheckoutProvider({
      secretKey: KEY,
      webhookSecret: WHSEC,
      catalog: SAMPLE_CATALOG,
      sandboxRenewal: true,
      pollMs: 0,
      fetch: async (input, init = {}) => {
        const url = String(input);
        const method = init.method ?? "GET";
        calls.push({
          method,
          url,
          form: Object.fromEntries(
            new URLSearchParams(String(init.body ?? "")),
          ),
        });
        const polled = url.includes("expand[]=latest_invoice");
        if (polled) polls += 1;
        const body = polled
          ? subscriptionObject({
              latest_invoice: {
                // The first read still shows the previous period's invoice.
                id: polls === 1 ? "in_old" : "in_cycle",
                status: "draft",
                billing_reason: "subscription_cycle",
                created: polls === 1 ? 1 : future,
              },
            })
          : url.includes("/invoices/")
            ? {}
            : scheduled;
        return new Response(JSON.stringify(body), { status: 200 });
      },
    });
    expect(stripeWith(() => ({})).renewNow).toBeUndefined();
    await renewing.renewNow?.("sub_1");

    const update = calls.find(
      (c) => c.method === "POST" && c.url.endsWith("/subscriptions/sub_1"),
    );
    expect(update?.form).toMatchObject({
      proration_behavior: "none",
      "items[0][id]": "si_1",
      "items[0][price_data][recurring][interval]": "year",
      "metadata[productId]": YEARLY.id,
    });
    expect(Number(update?.form.trial_end)).toBeGreaterThan(Date.now() / 1000);
    expect(calls.filter((c) => c.method === "POST").map((c) => c.url)).toEqual([
      "https://api.stripe.com/v1/subscription_schedules/sub_sched_1/release",
      "https://api.stripe.com/v1/subscriptions/sub_1",
      "https://api.stripe.com/v1/invoices/in_cycle/finalize",
      "https://api.stripe.com/v1/invoices/in_cycle/pay",
    ]);
  });

  it.each([1234, 0])(
    "puts a waiting change priced %i back as the schedule held it, though the catalog dropped its plan, and keeps a running trial",
    async (unitAmount) => {
      const future = Math.floor(Date.now() / 1000) + 86_400;
      const phase = {
        start_date: 1,
        end_date: future,
        trial_end: future,
        items: [],
      };
      const schedule = {
        id: "sub_sched_1",
        status: "active",
        current_phase: phase,
        phases: [
          phase,
          {
            start_date: future,
            end_date: null,
            items: [
              { price: { ...scheduledPrice(YEARLY), unit_amount: unitAmount } },
            ],
            metadata: { productId: YEARLY.id },
          },
        ],
      };
      let state = subscriptionObject({
        status: "trialing",
        trial_end: future,
        schedule,
      });
      const restored: Array<Record<string, string>> = [];
      const stripe = new StripeCheckoutProvider({
        secretKey: KEY,
        webhookSecret: WHSEC,
        catalog: SAMPLE_CATALOG.filter((product) => product.id !== YEARLY.id),
        fetch: async (input, init = {}) => {
          const path = new URL(String(input)).pathname;
          if (init.method !== "POST")
            return new Response(JSON.stringify(state));
          if (path.endsWith("/subscriptions/sub_1"))
            return new Response("{}", { status: 500 });
          if (path.endsWith("/release")) state = { ...state, schedule: null };
          if (path.endsWith("/sched_2"))
            restored.push(
              Object.fromEntries(new URLSearchParams(String(init.body))),
            );
          return new Response(JSON.stringify({ ...schedule, id: "sched_2" }));
        },
      });
      await expect(stripe.setWillRenew("sub_1", false)).rejects.toThrow(/500$/);
      expect(restored).toHaveLength(1);
      expect(restored[0]).toMatchObject({
        "phases[0][trial_end]": String(future),
        "phases[1][items][0][price_data][product]": stripeProductId(YEARLY.id),
        "phases[1][items][0][price_data][unit_amount]": String(unitAmount),
        "phases[1][items][0][price_data][recurring][interval]": "year",
        "phases[1][metadata][productId]": YEARLY.id,
      });
    },
  );

  it("makes a released schedule again when the release's answer is lost or what it was released for fails", async () => {
    const future = Math.floor(Date.now() / 1000) + 86_400;
    const phase = { start_date: 1, end_date: future, items: [] };
    const schedule = {
      id: "sub_sched_1",
      status: "active",
      current_phase: phase,
      phases: [
        phase,
        {
          start_date: future,
          end_date: null,
          items: [{ price: scheduledPrice(YEARLY) }],
        },
      ],
    };
    for (const [run, release, wentThrough] of [
      ["cancel", "answered", false],
      ["cancel", "answered", true],
      ["renew", "answered", false],
      ["renew", "answered", true],
      ["cancel", "lost", false],
      ["renew", "lost", false],
      ["cancel", "refused", false],
    ] as const) {
      let state = subscriptionObject({ schedule });
      const posts: string[] = [];
      const stripe = new StripeCheckoutProvider({
        secretKey: KEY,
        webhookSecret: WHSEC,
        catalog: SAMPLE_CATALOG,
        sandboxRenewal: true,
        fetch: async (input, init = {}) => {
          const path = new URL(String(input)).pathname.replace("/v1", "");
          if (init.method !== "POST")
            return new Response(JSON.stringify(state));
          posts.push(path);
          if (path === "/subscriptions/sub_1") {
            if (wentThrough)
              state = {
                ...state,
                ...(run === "cancel"
                  ? { cancel_at_period_end: true }
                  : { trial_end: future }),
              };
            return new Response("{}", { status: 500 });
          }
          if (path.endsWith("/release")) {
            if (release !== "refused") state = { ...state, schedule: null };
            if (release !== "answered")
              return new Response("{}", { status: 500 });
          }
          return new Response(JSON.stringify({ ...schedule, id: "sched_2" }));
        },
      });
      await expect(
        run === "cancel"
          ? stripe.setWillRenew("sub_1", false)
          : stripe.renewNow?.("sub_1"),
      ).rejects.toThrow(/500/);
      expect([run, release, wentThrough, posts]).toEqual([
        run,
        release,
        wentThrough,
        [
          "/subscription_schedules/sub_sched_1/release",
          ...(release === "answered" ? ["/subscriptions/sub_1"] : []),
          ...(wentThrough || release === "refused"
            ? []
            : ["/subscription_schedules", "/subscription_schedules/sched_2"]),
        ],
      ]);
    }
  });

  it("creates a product only when Stripe answers 404, whatever the product is called", async () => {
    const product = { ...PRODUCT, id: "app.404" };
    for (const [status, methods] of [
      [500, ["GET"]],
      [404, ["GET", "POST", "POST"]],
    ] as const) {
      const sent: string[] = [];
      const created = new StripeCheckoutProvider({
        secretKey: KEY,
        webhookSecret: WHSEC,
        catalog: [product],
        fetch: async (_input, init = {}) => {
          const method = init.method ?? "GET";
          sent.push(method);
          return method === "GET"
            ? new Response("{}", { status })
            : new Response(JSON.stringify({ id: "cs_1", url: "https://x" }));
        },
      }).createSession({ ...sessionRequest, product });
      if (status === 500) await expect(created).rejects.toThrow(/500/);
      else await created;
      expect(sent).toEqual(methods);
    }
  });

  it("names the status, method, and path of an answer that is not JSON", async () => {
    for (const status of [502, 200])
      await expect(
        new StripeCheckoutProvider({
          secretKey: KEY,
          webhookSecret: WHSEC,
          catalog: SAMPLE_CATALOG,
          fetch: async () => new Response("<html>Bad gateway", { status }),
        }).retrieveSubscription("sub_1"),
      ).rejects.toThrow(`Stripe GET /subscriptions/sub_1 failed: ${status}`);
  });

  it("gives every request a time limit", async () => {
    const limit = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(AbortSignal.abort(new Error("too slow")));
    try {
      const stripe = new StripeCheckoutProvider({
        secretKey: KEY,
        webhookSecret: WHSEC,
        catalog: SAMPLE_CATALOG,
        fetch: async (_input, init) => {
          init?.signal?.throwIfAborted();
          return new Response("{}");
        },
      });
      await expect(stripe.retrieveSubscription("sub_1")).rejects.toThrow(
        "too slow",
      );
    } finally {
      limit.mockRestore();
    }
  });

  it("verifies Stripe-Signature and returns only the event and the id to re-read", () => {
    const stripe = stripeWith(() => ({}));
    const session = signed({
      id: "evt_1",
      type: "checkout.session.completed",
      data: { object: { id: "cs_test_1", metadata: { accountId: "ignored" } } },
    });
    expect(stripe.parseWebhook(session.body, session.headers)).toEqual({
      eventId: "evt_1",
      sessionId: "cs_test_1",
    });
    expect(() =>
      stripe.parseWebhook(session.body, {
        "stripe-signature": stripeSignature.sign(
          "whsec_other",
          session.body,
          Math.floor(Date.now() / 1000),
        ),
      }),
    ).toThrow(WebhookSignatureError);

    const updated = signed({
      id: "evt_2",
      type: "customer.subscription.updated",
      data: { object: { id: "sub_1" } },
    });
    expect(stripe.parseWebhook(updated.body, updated.headers)).toEqual({
      eventId: "evt_2",
      subscriptionId: "sub_1",
    });
    const invoice = signed({
      id: "evt_3",
      type: "invoice.paid",
      data: {
        object: {
          id: "in_1",
          parent: { subscription_details: { subscription: "sub_1" } },
        },
      },
    });
    expect(stripe.parseWebhook(invoice.body, invoice.headers)).toEqual({
      eventId: "evt_3",
      subscriptionId: "sub_1",
    });

    // A released schedule names its subscription only as the one it released.
    const released = signed({
      id: "evt_5",
      type: "subscription_schedule.released",
      data: {
        object: {
          id: "sub_sched_1",
          subscription: null,
          released_subscription: "sub_1",
        },
      },
    });
    expect(stripe.parseWebhook(released.body, released.headers)).toEqual({
      eventId: "evt_5",
      subscriptionId: "sub_1",
    });

    const other = signed({
      id: "evt_4",
      type: "charge.updated",
      data: { object: { id: "ch_1" } },
    });
    expect(stripe.parseWebhook(other.body, other.headers)).toBeNull();
  });

  it("ignores a live-mode event of every type it handles", () => {
    const stripe = stripeWith(() => ({}));
    for (const type of STRIPE_WEBHOOK_EVENTS) {
      const object = { id: "obj_1", payment_intent: "pi_1", subscription: "s" };
      const test = signed({ id: "evt_1", type, data: { object } });
      const live = signed({ ...JSON.parse(test.body), livemode: true });
      expect([type, stripe.parseWebhook(test.body, test.headers)]).not.toEqual([
        type,
        null,
      ]);
      expect([type, stripe.parseWebhook(live.body, live.headers)]).toEqual([
        type,
        null,
      ]);
    }
  });

  it("refuses a live-mode subscription, read on its own or inside a session", async () => {
    const live = subscriptionObject({ livemode: true });
    await expect(
      stripeWith(() => live).retrieveSubscription("sub_1"),
    ).rejects.toThrow(/live-mode/);
    await expect(
      stripeWith(() => ({
        id: "cs_test_1",
        livemode: false,
        status: "complete",
        payment_status: "paid",
        amount_total: MONTHLY.priceMinor,
        currency: "usd",
        client_reference_id: "pa_1",
        metadata: { attemptId: "pa_1" },
        subscription: live,
      })).retrieveSession("cs_test_1"),
    ).rejects.toThrow(/live-mode/);
  });

  it("expires a checkout session to cancel it, and passes on Stripe's refusal of a paid one", async () => {
    const calls: Call[] = [];
    await stripeWith(() => ({}), calls).cancelSession("cs_test_1");
    expect(calls.map(({ method, url }) => [method, url])).toEqual([
      ["POST", "https://api.stripe.com/v1/checkout/sessions/cs_test_1/expire"],
    ]);

    const refusing = new StripeCheckoutProvider({
      secretKey: KEY,
      webhookSecret: WHSEC,
      catalog: SAMPLE_CATALOG,
      fetch: async () =>
        new Response(
          JSON.stringify({ error: { type: "invalid_request_error" } }),
          { status: 400 },
        ),
    });
    await expect(refusing.cancelSession("cs_test_1")).rejects.toThrow(/400/);
  });

  it("names the decimals of the currencies Stripe counts against ISO 4217", () => {
    const stripe = stripeWith(() => ({}));
    expect(stripe.minorDigits("isk")).toBe(2);
    expect(stripe.minorDigits("UGX")).toBe(2);
    expect(stripe.minorDigits("MGA")).toBe(0);
    expect(stripe.minorDigits("USD")).toBeUndefined();
    expect(stripe.minorDigits("JPY")).toBeUndefined();
  });
});

describe("StripeCheckoutProvider reversals", () => {
  const intent = (charge: {
    refunded: boolean;
    disputed: boolean;
    amount?: number;
    amount_refunded?: number;
  }) => ({
    id: "pi_1",
    livemode: false,
    latest_charge: charge,
  });
  /** Replies per path; a missing path is a test error. */
  function routed(
    routes: Record<string, unknown>,
    calls: Call[] = [],
  ): StripeCheckoutProvider {
    return stripeWith((url) => {
      const path = new URL(url).pathname.replace("/v1", "");
      if (!(path in routes)) throw new Error(`unexpected call ${path}`);
      return routes[path];
    }, calls);
  }

  it("names the session of a refunded one-time payment", async () => {
    const calls: Call[] = [];
    const stripe = routed(
      {
        "/payment_intents/pi_1": intent({ refunded: true, disputed: false }),
        "/invoice_payments": { data: [] },
        "/checkout/sessions": { data: [{ id: "cs_test_1" }] },
      },
      calls,
    );

    expect(await stripe.retrievePayment("pi_1")).toEqual({
      sessionId: "cs_test_1",
      subscriptionId: null,
      reversal: "refunded",
    });
    expect(calls[1]?.url).toContain(
      "/invoice_payments?payment[type]=payment_intent&payment[payment_intent]=pi_1",
    );
  });

  it("reports no reversal for a partial refund or a settled charge", async () => {
    for (const amount_refunded of [100, 0]) {
      const stripe = routed({
        "/payment_intents/pi_1": intent({
          refunded: false,
          disputed: false,
          amount: 499,
          amount_refunded,
        }),
        "/invoice_payments": { data: [] },
        "/checkout/sessions": { data: [{ id: "cs_test_1" }] },
      });
      expect((await stripe.retrievePayment("pi_1")).reversal).toBe("none");
    }
  });

  it("fails a payment read without a charge, so the notice is sent again", async () => {
    const stripe = routed({
      "/payment_intents/pi_1": {
        id: "pi_1",
        livemode: false,
        latest_charge: null,
      },
    });
    await expect(stripe.retrievePayment("pi_1")).rejects.toThrow(/no charge/);
  });

  it("refuses a live-mode payment", async () => {
    const stripe = routed({
      "/payment_intents/pi_1": {
        ...intent({ refunded: true, disputed: false }),
        livemode: true,
      },
    });
    await expect(stripe.retrievePayment("pi_1")).rejects.toThrow(/live-mode/);
  });

  it("holds an open or lost dispute, also behind a newer one the merchant won, and drops it once all are won", async () => {
    const disputed = (...statuses: string[]) =>
      routed({
        "/payment_intents/pi_1": intent({ refunded: false, disputed: true }),
        "/disputes": { data: statuses.map((status) => ({ status })) },
        "/invoice_payments": { data: [] },
        "/checkout/sessions": { data: [{ id: "cs_test_1" }] },
      }).retrievePayment("pi_1");

    expect((await disputed()).reversal).toBe("disputed");
    expect((await disputed("won", "lost")).reversal).toBe("disputed");
    expect((await disputed("won", "needs_response")).reversal).toBe("disputed");
    expect((await disputed("won", "warning_closed")).reversal).toBe("none");
    expect((await disputed("needs_response")).reversal).toBe("disputed");
    expect((await disputed("lost")).reversal).toBe("disputed");
    expect((await disputed("won")).reversal).toBe("none");
    expect((await disputed("warning_closed")).reversal).toBe("none");
  });

  it("trusts the charge's dispute flag when the key cannot read disputes", async () => {
    const stripe = new StripeCheckoutProvider({
      secretKey: KEY,
      webhookSecret: WHSEC,
      catalog: SAMPLE_CATALOG,
      fetch: async (input) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith("/disputes")) {
          return new Response(
            JSON.stringify({ error: { type: "invalid_request_error" } }),
            { status: 403 },
          );
        }
        const body = path.includes("/payment_intents/")
          ? intent({ refunded: false, disputed: true })
          : { data: [] };
        return new Response(JSON.stringify(body), { status: 200 });
      },
    });
    expect((await stripe.retrievePayment("pi_1")).reversal).toBe("disputed");
  });

  it("names the subscription only when the payment settled the newest invoice of its plan", async () => {
    const billing = (...newestFirst: Array<[string, string]>) =>
      routed({
        "/payment_intents/pi_1": intent({ refunded: true, disputed: false }),
        "/invoice_payments": { data: [{ invoice: "in_1" }] },
        "/invoices/in_1": {
          id: "in_1",
          parent: { subscription_details: { subscription: "sub_1" } },
        },
        "/invoices": {
          data: newestFirst.map(([id, billing_reason]) => ({
            id,
            billing_reason,
          })),
        },
      }).retrievePayment("pi_1");
    const ended = {
      sessionId: null,
      subscriptionId: "sub_1",
      reversal: "refunded",
    };
    const kept = { ...ended, subscriptionId: null };

    expect(await billing(["in_1", "subscription_create"])).toEqual(ended);
    // An earlier period's refund must not end the subscription.
    expect(
      await billing(
        ["in_2", "subscription_cycle"],
        ["in_1", "subscription_create"],
      ),
    ).toEqual(kept);
    // Nor must the refund of an extra billed by hand, which must not hide the plan's own refund either.
    expect(
      await billing(["in_1", "manual"], ["in_0", "subscription_create"]),
    ).toEqual(kept);
    expect(
      await billing(["in_2", "manual"], ["in_1", "subscription_create"]),
    ).toEqual(ended);
  });

  it("cancels a subscription once and leaves a cancelled one alone", async () => {
    const calls: Call[] = [];
    await routed(
      { "/subscriptions/sub_1": subscriptionObject() },
      calls,
    ).cancelSubscription("sub_1");
    expect(calls.map((call) => call.method)).toEqual(["GET", "DELETE"]);

    const again: Call[] = [];
    await routed(
      { "/subscriptions/sub_1": subscriptionObject({ status: "canceled" }) },
      again,
    ).cancelSubscription("sub_1");
    expect(again.map((call) => call.method)).toEqual(["GET"]);
  });

  it("turns refund and dispute events into a payment to re-read", () => {
    const stripe = stripeWith(() => ({}));
    for (const type of [
      "charge.refunded",
      "charge.dispute.created",
      "charge.dispute.closed",
    ]) {
      const event = signed({
        id: `evt_${type}`,
        type,
        data: { object: { id: "ch_1", payment_intent: "pi_1" } },
      });
      expect(stripe.parseWebhook(event.body, event.headers)).toEqual({
        eventId: `evt_${type}`,
        paymentId: "pi_1",
      });
    }
    const orphan = signed({
      id: "evt_orphan",
      type: "charge.refunded",
      data: { object: { id: "ch_2" } },
    });
    expect(stripe.parseWebhook(orphan.body, orphan.headers)).toBeNull();
  });
});
