import { Buffer } from "node:buffer";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { classifyVerificationError } from "../purchaseIssues/shared";
import { testableFunction } from "../test.setup";
import {
  directStoreCredentials,
  providerFailure,
  ProviderHttpError,
} from "./directStores";
import { ReceiptVerificationError } from "./errors";
import {
  clearMicrosoftTokenCache,
  collectionVerdict,
  issueMicrosoftServiceTicketsInternalV1,
  microsoftVerdict,
  recurrenceVerdict,
  storeKeyUserId,
  verifyMicrosoftReceiptInternalV1,
  type CollectionItem,
  type Recurrence,
} from "./microsoft";
import {
  paddleVerdict,
  verifyPaddleReceiptInternalV1,
  type PaddleSubscription,
  type PaddleTransaction,
} from "./paddle";
import {
  stripeVerdict,
  verifyStripeReceiptInternalV1,
  type StripeSession,
} from "./stripe";
import { withVerificationSource } from "./verificationSource";

const NOW = Date.UTC(2026, 11, 8);
const DAY = 86_400_000;

describe("stripeVerdict", () => {
  const session = (overrides: Partial<StripeSession> = {}): StripeSession => ({
    id: "cs_test_fixture0001",
    livemode: false,
    mode: "payment",
    status: "complete",
    payment_status: "paid",
    metadata: { productId: "dev.hyo.martie.10bulbs" },
    payment_intent: {
      id: "pi_fixture",
      status: "succeeded",
      latest_charge: { id: "ch_fixture", refunded: false },
    },
    subscription: null,
    ...overrides,
  });

  test("a paid one-time checkout is entitled to its PaymentIntent", () => {
    expect(stripeVerdict(session(), [], NOW)).toEqual({
      state: "ENTITLED",
      environment: "Sandbox",
      productId: "dev.hyo.martie.10bulbs",
      transactionId: "pi_fixture",
    });
  });

  test.each([
    [{ status: "expired" }, "CANCELED"],
    [{ status: "open", payment_status: "unpaid" }, "PENDING"],
    [{ mode: "setup" }, "INAUTHENTIC"],
    [
      {
        payment_intent: {
          id: "pi_fixture",
          status: "succeeded",
          latest_charge: { id: "ch", refunded: true },
        },
      },
      "CANCELED",
    ],
    [{ payment_intent: { id: "pi_fixture", status: "processing" } }, "PENDING"],
    // A charge that was not expanded cannot rule out a refund.
    [
      {
        payment_intent: {
          id: "pi_fixture",
          status: "succeeded",
          latest_charge: "ch_fixture",
        },
      },
      "UNKNOWN",
    ],
  ] as const)("%o maps to %s", (overrides, state) => {
    expect(stripeVerdict(session(overrides), [], NOW).state).toBe(state);
  });

  test.each(["paid", "no_payment_required"])(
    "a free order, which has no PaymentIntent, is entitled when its payment is %s",
    (payment_status) => {
      const free = { payment_status, payment_intent: null };
      expect(
        stripeVerdict(session({ ...free, amount_total: 0 }), [], NOW),
      ).toEqual({
        state: "ENTITLED",
        environment: "Sandbox",
        productId: "dev.hyo.martie.10bulbs",
        transactionId: "cs_test_fixture0001",
      });
      expect(
        stripeVerdict(session({ ...free, amount_total: 499 }), [], NOW).state,
      ).toBe("UNKNOWN");
    },
  );

  test("a session's own mode is its environment", () => {
    expect(
      stripeVerdict(session({ livemode: true }), [], NOW).environment,
    ).toBe("Production");
  });

  test("a lost dispute revokes the payment; an open or won one keeps it", () => {
    const dispute = (status: string) => [{ id: "du_fixture", status }];
    expect(stripeVerdict(session(), dispute("lost"), NOW).state).toBe(
      "CANCELED",
    );
    for (const status of ["needs_response", "under_review", "won"])
      expect(stripeVerdict(session(), dispute(status), NOW).state).toBe(
        "ENTITLED",
      );
  });

  test("answers the account the session was created for", () => {
    expect(
      stripeVerdict(
        session({
          client_reference_id: "account-1",
          metadata: { accountId: "account-2" },
        }),
        [],
        NOW,
      ).appAccountToken,
    ).toBe("account-2");
    expect(
      stripeVerdict(session({ client_reference_id: "account-1" }), [], NOW)
        .appAccountToken,
    ).toBe("account-1");
    expect(stripeVerdict(session(), [], NOW)).not.toHaveProperty(
      "appAccountToken",
    );
  });

  test("a subscription takes the plan from the subscription and ends at its period", () => {
    const verdict = stripeVerdict(
      session({
        mode: "subscription",
        payment_intent: null,
        subscription: {
          id: "sub_fixture",
          status: "active",
          current_period_end: (NOW + DAY) / 1000,
          metadata: { productId: "dev.hyo.martie.premium_year" },
        },
      }),
      [],
      NOW,
    );
    expect(verdict).toEqual({
      state: "ENTITLED",
      environment: "Sandbox",
      productId: "dev.hyo.martie.premium_year",
      transactionId: "cs_test_fixture0001",
      originalTransactionId: "sub_fixture",
      expiresAt: NOW + DAY,
      recoverable: true,
    });
  });

  test.each([
    ["past_due", NOW + DAY, "PENDING"],
    ["canceled", NOW + DAY, "EXPIRED"],
    ["active", NOW - DAY, "EXPIRED"],
  ] as const)("a %s subscription ending %d is %s", (status, end, state) => {
    const verdict = stripeVerdict(
      session({
        mode: "subscription",
        subscription: {
          id: "sub_fixture",
          status,
          current_period_end: end / 1000,
          metadata: null,
        },
      }),
      [],
      NOW,
    );
    expect(verdict.state).toBe(state);
  });
});

describe("paddleVerdict", () => {
  const priced = (productId: string, quantity = 1) => [
    { price: { custom_data: { productId } }, quantity },
  ];
  const transaction = (
    overrides: Partial<PaddleTransaction> = {},
  ): PaddleTransaction => ({
    id: `txn_${"a".repeat(26)}`,
    status: "completed",
    custom_data: { productId: "dev.hyo.martie.certified" },
    subscription_id: null,
    items: priced("dev.hyo.martie.certified"),
    ...overrides,
  });
  const subscription = (
    overrides: Partial<PaddleSubscription> = {},
  ): PaddleSubscription => ({
    id: "sub_fixture",
    status: "active",
    current_billing_period: { ends_at: new Date(NOW + DAY).toISOString() },
    items: priced("dev.hyo.martie.premium"),
    ...overrides,
  });

  test("the product comes from the catalog price, not the buyer-editable custom_data", () => {
    expect(
      paddleVerdict(
        transaction({ custom_data: null }),
        [],
        null,
        "Sandbox",
        NOW,
      ).productId,
    ).toBe("dev.hyo.martie.certified");
    expect(
      paddleVerdict(
        transaction({ custom_data: { productId: "dev.hyo.martie.premium" } }),
        [],
        null,
        "Sandbox",
        NOW,
      ),
    ).toEqual({
      state: "INAUTHENTIC",
      environment: "Sandbox",
      transactionId: `txn_${"a".repeat(26)}`,
    });
  });

  test("custom_data naming another product is a forgery at checkout, but only an old copy on a later payment", () => {
    const state = (origin: string) =>
      paddleVerdict(
        transaction({
          origin,
          subscription_id: "sub_fixture",
          items: priced("dev.hyo.martie.premium"),
        }),
        [],
        subscription(),
        "Sandbox",
        NOW,
      ).state;
    expect(state("web")).toBe("INAUTHENTIC");
    expect(state("api")).toBe("INAUTHENTIC");
    expect(state("subscription_recurring")).toBe("ENTITLED");
    expect(state("subscription_update")).toBe("ENTITLED");
  });

  test.each(["paid", "completed"])(
    "a %s plan waits for the subscription Paddle creates after the payment",
    (status) => {
      const [item] = priced("dev.hyo.martie.certified");
      const plan = transaction({
        status,
        items: [
          {
            ...item,
            price: { ...item.price, billing_cycle: { interval: "month" } },
          },
        ],
      });
      const refund = [{ action: "refund", type: "full", status: "approved" }];
      const state = (adjustments: typeof refund) =>
        paddleVerdict(plan, adjustments, null, "Sandbox", NOW).state;
      expect(state([])).toBe("PENDING");
      expect(state(refund)).toBe("CANCELED");
    },
  );

  test.each([
    ["no items", []],
    [
      "two items",
      [
        ...priced("dev.hyo.martie.certified"),
        ...priced("dev.hyo.martie.premium"),
      ],
    ],
    ["a quantity of 2", priced("dev.hyo.martie.certified", 2)],
    ["a price without a product", [{ price: { custom_data: null } }]],
  ])("a transaction with %s names no product", (_name, items) => {
    expect(
      paddleVerdict(
        transaction({ custom_data: null, items }),
        [],
        null,
        "Sandbox",
        NOW,
      ).productId,
    ).toBeUndefined();
  });

  test("a completed one-time transaction is entitled", () => {
    expect(paddleVerdict(transaction(), [], null, "Sandbox", NOW)).toEqual({
      state: "ENTITLED",
      environment: "Sandbox",
      productId: "dev.hyo.martie.certified",
      transactionId: `txn_${"a".repeat(26)}`,
    });
  });

  test("a full approved refund cancels it; a partial one does not", () => {
    const full = [{ action: "refund", type: "full", status: "approved" }];
    const partial = [{ action: "refund", type: "partial", status: "approved" }];
    expect(paddleVerdict(transaction(), full, null, "Sandbox", NOW).state).toBe(
      "CANCELED",
    );
    expect(
      paddleVerdict(transaction(), partial, null, "Sandbox", NOW).state,
    ).toBe("ENTITLED");
  });

  test("partial refunds that return the whole payment cancel it, as a full refund in Paddle's dashboard is typed partial", () => {
    const paid = transaction({ details: { totals: { total: "499" } } });
    const refunds = (...totals: string[]) =>
      totals.map((total) => ({
        action: "refund",
        type: "partial",
        status: "approved",
        totals: { total },
      }));
    const state = (adjustments: ReturnType<typeof refunds>) =>
      paddleVerdict(paid, adjustments, null, "Sandbox", NOW).state;
    expect(state(refunds("499"))).toBe("CANCELED");
    expect(state(refunds("200", "299"))).toBe("CANCELED");
    expect(state(refunds("498"))).toBe("ENTITLED");
    expect(
      state(
        refunds("499").map((refund) => ({
          ...refund,
          status: "pending_approval",
        })),
      ),
    ).toBe("ENTITLED");
  });

  test("an approved chargeback revokes it until a later reversal", () => {
    const at = (offset: number) => new Date(NOW + offset).toISOString();
    const adjustment = (
      action: string,
      offset: number,
      status = "approved",
    ) => ({
      action,
      type: "full",
      status,
      created_at: at(offset),
    });
    const state = (adjustments: ReturnType<typeof adjustment>[]) =>
      paddleVerdict(transaction(), adjustments, null, "Sandbox", NOW).state;
    expect(state([adjustment("chargeback", 0)])).toBe("CANCELED");
    expect(
      state([
        adjustment("chargeback", 0),
        adjustment("chargeback_reverse", 1_000),
      ]),
    ).toBe("ENTITLED");
    // A reversal listed first but made earlier does not undo a later chargeback.
    expect(
      state([
        adjustment("chargeback_reverse", 0),
        adjustment("chargeback", 1_000),
      ]),
    ).toBe("CANCELED");
    expect(state([adjustment("chargeback", 0, "pending_approval")])).toBe(
      "ENTITLED",
    );
    // Paddle returns the money on a warning too.
    expect(state([adjustment("chargeback_warning", 0)])).toBe("CANCELED");
    expect(
      state([
        adjustment("chargeback_warning", 0),
        adjustment("chargeback_warning_reverse", 1_000),
      ]),
    ).toBe("ENTITLED");
    expect(
      paddleVerdict(
        transaction({ subscription_id: "sub_fixture" }),
        [adjustment("chargeback", 0)],
        subscription(),
        "Sandbox",
        NOW,
      ).state,
    ).toBe("CANCELED");
  });

  test("answers the buyer-editable account from custom_data", () => {
    expect(
      paddleVerdict(
        transaction({
          custom_data: {
            productId: "dev.hyo.martie.certified",
            accountId: "account-1",
          },
        }),
        [],
        null,
        "Sandbox",
        NOW,
      ).appAccountToken,
    ).toBe("account-1");
    expect(
      paddleVerdict(
        transaction({ subscription_id: "sub_fixture", custom_data: null }),
        [],
        subscription({ custom_data: { accountId: "account-2" } }),
        "Sandbox",
        NOW,
      ).appAccountToken,
    ).toBe("account-2");
    expect(
      paddleVerdict(
        transaction({ custom_data: { accountId: 7 } }),
        [],
        null,
        "Sandbox",
        NOW,
      ),
    ).not.toHaveProperty("appAccountToken");
  });

  test.each([
    ["canceled", "CANCELED"],
    ["ready", "PENDING"],
    ["billed", "PENDING"],
  ])("a %s transaction is %s", (status, state) => {
    expect(
      paddleVerdict(transaction({ status }), [], null, "Sandbox", NOW).state,
    ).toBe(state);
  });

  test("a held plan stays until its renewal, but never one the latest payment did not buy", () => {
    const heldUntil = new Date(NOW + DAY).toISOString();
    const productId = (
      custom_data: Record<string, unknown>,
      paid = "dev.hyo.martie.certified",
      credited: ReturnType<typeof priced> = [],
    ) => {
      const first = transaction({ subscription_id: "sub_fixture" });
      return paddleVerdict(
        first,
        [],
        subscription({ custom_data }),
        "Sandbox",
        NOW,
        { ...first, items: [...priced(paid), ...credited] },
      ).productId;
    };
    const held = { heldProductId: "dev.hyo.martie.certified", heldUntil };
    const next = "dev.hyo.martie.premium";
    expect(productId(held)).toBe("dev.hyo.martie.certified");
    expect(
      productId({ ...held, heldUntil: new Date(NOW - 1).toISOString() }),
    ).toBe(next);
    // The buyer can write these markers at checkout.
    expect(productId({ ...held, heldProductId: "dev.hyo.martie.max" })).toBe(
      next,
    );
    expect(productId(held, next)).toBe(next);
    // A prorated upgrade paid for it, with a line that credits the earlier plan.
    const credit = priced(next).map((item) => ({ ...item, quantity: -1 }));
    expect(productId(held, held.heldProductId, credit)).toBe(
      "dev.hyo.martie.certified",
    );
  });

  test("a subscription keeps the subscription's plan and billing period", () => {
    const verdict = paddleVerdict(
      transaction({ subscription_id: "sub_fixture" }),
      [],
      subscription(),
      "Production",
      NOW,
    );
    expect(verdict).toMatchObject({
      state: "ENTITLED",
      environment: "Production",
      productId: "dev.hyo.martie.premium",
      originalTransactionId: "sub_fixture",
      expiresAt: NOW + DAY,
      recoverable: true,
    });
  });

  test.each([
    ["past_due", NOW + DAY, "PENDING"],
    ["canceled", NOW + DAY, "EXPIRED"],
    ["active", NOW - DAY, "EXPIRED"],
  ] as const)("a %s subscription ending %d is %s", (status, end, state) => {
    const verdict = paddleVerdict(
      transaction({ subscription_id: "sub_fixture" }),
      [],
      subscription({
        status,
        current_billing_period: { ends_at: new Date(end).toISOString() },
      }),
      "Sandbox",
      NOW,
    );
    expect(verdict.state).toBe(state);
  });
});

describe("collectionVerdict", () => {
  const item = (overrides: Partial<CollectionItem> = {}): CollectionItem => ({
    itemId: "item-1",
    productId: "9TESTFIXTURE",
    productType: "Durable",
    inAppOfferToken: "dev.hyo.martie.certified",
    status: "Active",
    modifiedDate: new Date(NOW).toISOString(),
    endDate: "9999-12-31T23:59:59.9999999Z",
    orderId: "order-1",
    transactionId: "tx-1",
    ...overrides,
  });

  test("an active durable is entitled under its item id, with no expiry", () => {
    expect(collectionVerdict([item()], "9TESTFIXTURE", NOW)).toEqual({
      state: "ENTITLED",
      productId: "dev.hyo.martie.certified",
      environment: "Production",
      transactionId: "tx-1",
      originalTransactionId: "item-1",
    });
  });

  test("an active consumable is ready to consume and keys on its transaction", () => {
    const verdict = collectionVerdict(
      [item({ productType: "UnmanagedConsumable" })],
      "9TESTFIXTURE",
      NOW,
    );
    expect(verdict?.state).toBe("READY_TO_CONSUME");
    expect(verdict?.originalTransactionId).toBeUndefined();
  });

  test.each([
    ["Expired", "EXPIRED"],
    ["Revoked", "CANCELED"],
    ["Banned", "INAUTHENTIC"],
  ])("a %s item is %s", (status, state) => {
    expect(
      collectionVerdict([item({ status })], "9TESTFIXTURE", NOW)?.state,
    ).toBe(state);
  });

  test("an Active item past its end date is expired", () => {
    const verdict = collectionVerdict(
      [item({ endDate: new Date(NOW - DAY).toISOString() })],
      "9TESTFIXTURE",
      NOW,
    );
    expect(verdict).toMatchObject({ state: "EXPIRED", expiresAt: NOW - DAY });
  });

  test("matches by Store ID, prefers an active entry, and ignores other add-ons", () => {
    const items = [
      item({ itemId: "old", status: "Revoked" }),
      item({ itemId: "new" }),
      item({
        itemId: "other",
        productId: "9OTHERFIXTUR",
        inAppOfferToken: "dev.hyo.martie.certified",
      }),
    ];
    expect(
      collectionVerdict(items, "9TESTFIXTURE", NOW)?.originalTransactionId,
    ).toBe("new");
    expect(collectionVerdict(items, "9UNKNOWNFIXT", NOW)).toBeUndefined();
  });

  test("reports the Store's product id, not the one the app claimed", () => {
    // Another app of the same publisher can reuse a product id.
    const items = [
      item({ productId: "9OTHERFIXTUR", inAppOfferToken: "dev.hyo.martie.x" }),
      item({ inAppOfferToken: "dev.hyo.martie.cheap" }),
    ];
    expect(collectionVerdict(items, "9TESTFIXTURE", NOW)?.productId).toBe(
      "dev.hyo.martie.cheap",
    );
    expect(
      collectionVerdict([item({ inAppOfferToken: null })], "9TESTFIXTURE", NOW)
        ?.productId,
    ).toBeUndefined();
  });
});

describe("microsoftVerdict", () => {
  const item: CollectionItem = {
    itemId: "item-1",
    productId: "9TESTFIXTURE",
    productType: "Durable",
    inAppOfferToken: "dev.hyo.martie.premium",
    status: "Active",
    modifiedDate: new Date(NOW).toISOString(),
    endDate: new Date(NOW + DAY).toISOString(),
  };
  const recurrence: Recurrence = {
    id: "rec-1",
    productId: "9TESTFIXTURE",
    recurrenceState: "Canceled",
    expirationTime: new Date(NOW + DAY).toISOString(),
  };

  test("a subscription answers from its recurrence with the collection's product id", () => {
    expect(
      microsoftVerdict([item], [recurrence], "9TESTFIXTURE", NOW),
    ).toMatchObject({
      state: "CANCELED",
      productId: "dev.hyo.martie.premium",
      transactionId: "rec-1",
    });
  });

  test("a recurrence the collection does not list names no product", () => {
    const verdict = microsoftVerdict([], [recurrence], "9TESTFIXTURE", NOW);
    expect(verdict?.state).toBe("CANCELED");
    expect(verdict?.productId).toBeUndefined();
  });

  test("without a recurrence the collection answers", () => {
    expect(microsoftVerdict([item], [], "9TESTFIXTURE", NOW)).toMatchObject({
      state: "ENTITLED",
      productId: "dev.hyo.martie.premium",
      originalTransactionId: "item-1",
    });
    expect(
      microsoftVerdict([item], undefined, "9TESTFIXTURE", NOW)?.state,
    ).toBe("ENTITLED");
  });
});

const USER_ID_CLAIM =
  "http://schemas.microsoft.com/marketplace/2015/08/claims/key/userId";
const storeKeyFor = (claims: Record<string, unknown>) =>
  [
    Buffer.from('{"alg":"RS256"}').toString("base64url"),
    Buffer.from(JSON.stringify(claims)).toString("base64url"),
    "c2ln",
  ].join(".");

describe("storeKeyUserId", () => {
  test("reads the publisherUserId the app passed", () => {
    expect(storeKeyUserId(storeKeyFor({ [USER_ID_CLAIM]: "account-1" }))).toBe(
      "account-1",
    );
  });

  test.each([
    ["no claim", storeKeyFor({})],
    ["an empty claim", storeKeyFor({ [USER_ID_CLAIM]: "" })],
    ["a non-string claim", storeKeyFor({ [USER_ID_CLAIM]: 7 })],
    ["an opaque key", "not-a-jwt"],
    ["an unreadable payload", "a.%%%.c"],
  ])("answers nothing for %s", (_name, key) => {
    expect(storeKeyUserId(key)).toBeUndefined();
  });
});

describe("recurrenceVerdict", () => {
  const recurrence = (overrides: Partial<Recurrence> = {}): Recurrence => ({
    id: "rec-1",
    productId: "9TESTFIXTURE",
    recurrenceState: "Active",
    expirationTime: new Date(NOW + DAY).toISOString(),
    expirationTimeWithGrace: new Date(NOW + 2 * DAY).toISOString(),
    lastModified: new Date(NOW).toISOString(),
    ...overrides,
  });

  test("an active subscription is entitled until it expires", () => {
    expect(recurrenceVerdict([recurrence()], "9TESTFIXTURE", NOW)).toEqual({
      state: "ENTITLED",
      environment: "Production",
      transactionId: "rec-1",
      originalTransactionId: "rec-1",
      expiresAt: NOW + DAY,
    });
  });

  test.each([
    [{ expirationTimeWithGrace: new Date(NOW - DAY).toISOString() }, "EXPIRED"],
    [{ recurrenceState: "InDunning" }, "ENTITLED"],
    [
      {
        recurrenceState: "InDunning",
        expirationTimeWithGrace: new Date(NOW - 1).toISOString(),
      },
      "PENDING",
    ],
    // Without a grace period, access ends with the period that was paid.
    [
      {
        recurrenceState: "InDunning",
        expirationTime: new Date(NOW - 1).toISOString(),
        expirationTimeWithGrace: null,
      },
      "PENDING",
    ],
    [{ recurrenceState: "Canceled" }, "CANCELED"],
    [{ recurrenceState: "Failed" }, "EXPIRED"],
  ] as const)("%o maps to %s", (overrides, state) => {
    expect(
      recurrenceVerdict([recurrence(overrides)], "9TESTFIXTURE", NOW)?.state,
    ).toBe(state);
  });

  test.each(["Active", "InDunning"])(
    "%s in its grace window ends with the window, not with the period behind it",
    (recurrenceState) => {
      const verdict = recurrenceVerdict(
        [
          recurrence({
            recurrenceState,
            expirationTime: new Date(NOW - DAY).toISOString(),
            expirationTimeWithGrace: new Date(NOW + 2 * DAY).toISOString(),
          }),
        ],
        "9TESTFIXTURE",
        NOW,
      );
      expect(verdict?.state).toBe("ENTITLED");
      expect(verdict?.expiresAt).toBe(NOW + 2 * DAY);
    },
  );

  test("another add-on's subscription is not this one", () => {
    expect(
      recurrenceVerdict([recurrence()], "9OTHERFIXTUR", NOW),
    ).toBeUndefined();
  });
});

describe("directStoreCredentials", () => {
  const config = JSON.stringify({
    projects: [
      {
        projectId: "project_a",
        stripe: { apiKey: "sk_test_fixture" },
      },
    ],
  });

  test("returns the project's credentials for that store", () => {
    expect(directStoreCredentials("project_a", "stripe", config)).toEqual({
      apiKey: "sk_test_fixture",
    });
  });

  test("still reads a Stripe config that names an environment", () => {
    const older = config.replace(
      '"apiKey"',
      '"environment":"sandbox","apiKey"',
    );
    expect(directStoreCredentials("project_a", "stripe", older)).toEqual({
      apiKey: "sk_test_fixture",
    });
  });

  test.each([
    ["no config", "project_a", "stripe", undefined, "STRIPE_NOT_CONFIGURED"],
    ["another project", "project_b", "stripe", config, "STRIPE_NOT_CONFIGURED"],
    ["another store", "project_a", "paddle", config, "PADDLE_NOT_CONFIGURED"],
    ["malformed JSON", "project_a", "stripe", "{", "STRIPE_NOT_CONFIGURED"],
    [
      "an invalid key",
      "project_a",
      "stripe",
      config.replace("sk_test_fixture", "pk_test_fixture"),
      "STRIPE_NOT_CONFIGURED",
    ],
  ] as const)(
    "%s reads as not configured",
    (_name, project, store, raw, code) => {
      let error: unknown;
      try {
        directStoreCredentials(project, store, raw);
      } catch (caught) {
        error = caught;
      }
      expect(error).toBeInstanceOf(ReceiptVerificationError);
      expect((error as ReceiptVerificationError).errorCode).toBe(code);
      expect((error as Error).message).not.toContain("sk_test_fixture");
    },
  );

  test("a malformed entry is skipped alone, and the log names its field but no key", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const mixed = JSON.stringify({
      projects: [
        { projectId: "project_b", stripe: { apiKey: "pk_test_wrong" } },
        ...(JSON.parse(config) as { projects: unknown[] }).projects,
      ],
    });
    expect(directStoreCredentials("project_a", "stripe", mixed)).toEqual({
      apiKey: "sk_test_fixture",
    });
    expect(() => directStoreCredentials("project_b", "stripe", mixed)).toThrow(
      ReceiptVerificationError,
    );
    const lines = log.mock.calls.flat().join("\n");
    expect(lines).toContain("projects[0] is skipped; check stripe.apiKey");
    expect(lines).not.toContain("pk_test_wrong");
    log.mockRestore();
  });

  test.each([
    ["https://stripe.example", true],
    ["http://localhost:8787", true],
    ["http://127.0.0.1:8787/stub", true],
    ["http://[::1]:8787", true],
    ["http://stripe.example", false],
    ["http://localhost.example", false],
    ["http://localhost:80@stripe.example", false],
  ])("a base URL of %s is accepted: %s", (apiBase, accepted) => {
    const read = () =>
      directStoreCredentials(
        "project_a",
        "stripe",
        JSON.stringify({
          projects: [
            {
              projectId: "project_a",
              stripe: { apiKey: "sk_test_fixture", apiBase },
            },
          ],
        }),
      );
    if (accepted) expect(read()).toMatchObject({ apiBase });
    else expect(read).toThrow(ReceiptVerificationError);
  });
});

describe("providerFailure", () => {
  test("a 5xx or 429 is a retryable outage", () => {
    const failure = providerFailure("paddle", new ProviderHttpError(503));
    expect(failure.errorCode).toBe("PADDLE_VERIFICATION_ERROR");
    expect(failure.retryAfterSec).toBeGreaterThan(0);
    expect(classifyVerificationError(failure)?.cause).toBe("STORE_UNAVAILABLE");
  });

  test("a rejected key is a credentials problem, not an outage", () => {
    const failure = providerFailure("stripe", new ProviderHttpError(401));
    expect(failure.retryAfterSec).toBeUndefined();
    expect(classifyVerificationError(failure)?.cause).toBe(
      "CREDENTIALS_REJECTED",
    );
  });
});

const PROJECT = { _id: "project_direct" };
const API_KEY = "openiap-kit_pk_direct";
const STORE_KEY = `${"a".repeat(40)}.${"b".repeat(80)}.${"c".repeat(40)}`;

function makeContext() {
  return {
    runQuery: vi.fn(async (_function: unknown, _args: unknown) => PROJECT),
    runMutation: vi.fn(
      async (
        _function: unknown,
        _args: Record<string, unknown>,
      ): Promise<string | null> => "purchase_direct",
    ),
    scheduler: { runAfter: vi.fn() },
  };
}

function savedReceipt(ctx: ReturnType<typeof makeContext>) {
  return ctx.runMutation.mock.calls
    .map((call) => call[1])
    .find((args) => args && "requestData" in args);
}

const urlOf = (input: string | URL | Request | undefined) =>
  typeof input === "string"
    ? input
    : input instanceof URL
      ? input.href
      : (input?.url ?? "");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

describe("direct store verification actions", () => {
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    clearMicrosoftTokenCache();
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("IAPKIT_VERIFICATION_SOURCE_SECRET", "a".repeat(64));
    vi.stubEnv(
      "IAPKIT_DIRECT_STORES_CONFIG",
      JSON.stringify({
        projects: [
          {
            projectId: PROJECT._id,
            stripe: {
              apiKey: "sk_test_fixture",
              apiBase: "https://stripe.test",
            },
            paddle: {
              environment: "sandbox",
              apiKey: "pdl_fixture",
              apiBase: "https://paddle.test",
            },
            microsoft: {
              tenantId: "tenant",
              clientId: "client-id",
              clientSecret: "client-secret",
              loginBase: "https://login.test",
              collectionsBase: "https://collections.test",
              purchaseBase: "https://purchase.test",
            },
          },
        ],
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  test("Stripe reads the session with the project's key and saves it once", async () => {
    fetchMock.mockResolvedValue(
      json({
        id: "cs_test_fixture0001",
        livemode: false,
        mode: "payment",
        status: "complete",
        payment_status: "paid",
        metadata: { productId: "dev.hyo.martie.10bulbs" },
        payment_intent: {
          id: "pi_fixture",
          status: "succeeded",
          latest_charge: {
            id: "ch_fixture",
            refunded: false,
          },
        },
        subscription: null,
      }),
    );
    const ctx = makeContext();
    const result = await testableFunction(
      verifyStripeReceiptInternalV1,
    )._handler(
      ctx,
      withVerificationSource("stripe", {
        apiKey: API_KEY,
        checkoutSessionId: "cs_test_fixture0001",
        expectedProductId: "dev.hyo.martie.10bulbs",
      }),
    );
    expect(result).toMatchObject({
      isValid: true,
      state: "ENTITLED",
      productId: "dev.hyo.martie.10bulbs",
      environment: "Sandbox",
    });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(urlOf(url)).toMatch(
      /^https:\/\/stripe\.test\/v1\/checkout\/sessions\/cs_test_fixture0001\?/,
    );
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer sk_test_fixture",
    });
    // A redirect would replay the key to another host.
    expect(init?.redirect).toBe("error");
    expect(savedReceipt(ctx)).toMatchObject({
      projectId: PROJECT._id,
      store: "stripe",
      remoteId: "cs_test_fixture0001",
      requestData: {
        store: "stripe",
        checkoutSessionId: "cs_test_fixture0001",
      },
      isValid: true,
      environment: "Sandbox",
      providerRead: {
        startedAt: expect.any(Number),
        endedAt: expect.any(Number),
      },
    });
  });

  describe("when another verification saved a different answer meanwhile", () => {
    const PAID = {
      id: "cs_test_fixture0001",
      livemode: false,
      mode: "payment",
      status: "complete",
      payment_status: "paid",
      payment_intent: {
        id: "pi_fixture",
        status: "succeeded",
        latest_charge: {
          id: "ch_fixture",
          refunded: false,
        },
      },
    };
    const verify = (ctx: ReturnType<typeof makeContext>) =>
      testableFunction(verifyStripeReceiptInternalV1)._handler(
        ctx,
        withVerificationSource("stripe", {
          apiKey: API_KEY,
          checkoutSessionId: PAID.id,
        }),
      );
    const saves = (ctx: ReturnType<typeof makeContext>) =>
      ctx.runMutation.mock.calls
        .map(([, args]) => args)
        .filter((args) => args && "requestData" in args);

    test("reads the store again and answers with what it says now", async () => {
      let refunded = false;
      fetchMock.mockImplementation(async () =>
        json(
          refunded
            ? {
                ...PAID,
                payment_intent: {
                  ...PAID.payment_intent,
                  latest_charge: {
                    id: "ch_1",
                    refunded: true,
                  },
                },
              }
            : PAID,
        ),
      );
      const ctx = makeContext();
      ctx.runMutation.mockImplementation(async (_function, args) => {
        if (!args || !("requestData" in args) || refunded) return "purchase";
        refunded = true;
        return null;
      });
      expect(await verify(ctx)).toMatchObject({
        isValid: false,
        state: "CANCELED",
      });
      const [first, second] = saves(ctx) as {
        state: string;
        providerRead: { startedAt: number; endedAt: number };
      }[];
      expect([first?.state, second?.state]).toEqual(["ENTITLED", "CANCELED"]);
      expect(second?.providerRead.startedAt).toBeGreaterThanOrEqual(
        first?.providerRead.endedAt ?? Infinity,
      );
    });

    test("asks to try again when the answers never settle", async () => {
      fetchMock.mockImplementation(async () => json(PAID));
      const ctx = makeContext();
      ctx.runMutation.mockResolvedValue(null);
      await expect(verify(ctx)).rejects.toMatchObject({
        errorCode: "STRIPE_VERIFICATION_ERROR",
        retryAfterSec: expect.any(Number),
      });
      expect(saves(ctx)).toHaveLength(4);
    });
  });

  test("Stripe answers another product than expected as inauthentic", async () => {
    fetchMock.mockResolvedValue(
      json({
        id: "cs_test_fixture0001",
        livemode: false,
        mode: "payment",
        status: "complete",
        payment_status: "paid",
        metadata: { productId: "dev.hyo.martie.10bulbs" },
        payment_intent: {
          id: "pi_fixture",
          status: "succeeded",
          latest_charge: {
            id: "ch_fixture",
            refunded: false,
          },
        },
      }),
    );
    const result = await testableFunction(
      verifyStripeReceiptInternalV1,
    )._handler(
      makeContext(),
      withVerificationSource("stripe", {
        apiKey: API_KEY,
        checkoutSessionId: "cs_test_fixture0001",
        expectedProductId: "dev.hyo.martie.30bulbs",
      }),
    );
    expect(result).toMatchObject({ isValid: false, state: "INAUTHENTIC" });
  });

  test("Stripe answers a checkout that names no product as inauthentic when one is expected", async () => {
    fetchMock.mockImplementation(async () =>
      json({
        id: "cs_test_fixture0001",
        livemode: false,
        mode: "payment",
        status: "complete",
        payment_status: "paid",
        metadata: null,
        payment_intent: {
          id: "pi_fixture",
          status: "succeeded",
          latest_charge: {
            id: "ch_fixture",
            refunded: false,
          },
        },
      }),
    );
    const verify = (expectedProductId?: string) =>
      testableFunction(verifyStripeReceiptInternalV1)._handler(
        makeContext(),
        withVerificationSource("stripe", {
          apiKey: API_KEY,
          checkoutSessionId: "cs_test_fixture0001",
          ...(expectedProductId ? { expectedProductId } : {}),
        }),
      );
    expect(await verify("dev.hyo.martie.10bulbs")).toMatchObject({
      isValid: false,
      state: "INAUTHENTIC",
    });
    expect(await verify()).toMatchObject({ isValid: true, state: "ENTITLED" });
  });

  test.each([
    [404, "STRIPE_PURCHASE_NOT_FOUND"],
    [401, "STRIPE_VERIFICATION_ERROR"],
  ])("Stripe %i is %s", async (status, code) => {
    fetchMock.mockResolvedValue(json({ error: {} }, status));
    await expect(
      testableFunction(verifyStripeReceiptInternalV1)._handler(
        makeContext(),
        withVerificationSource("stripe", {
          apiKey: API_KEY,
          checkoutSessionId: "cs_test_fixture0001",
        }),
      ),
    ).rejects.toMatchObject({ errorCode: code });
  });

  test("Paddle reads the transaction and its refunds", async () => {
    const transactionId = `txn_${"b".repeat(26)}`;
    fetchMock.mockImplementation(async (input) => {
      const url = urlOf(input);
      if (url.includes("/adjustments")) return json({ data: [] });
      return json({
        data: {
          id: transactionId,
          status: "completed",
          custom_data: { productId: "dev.hyo.martie.certified" },
          subscription_id: null,
          items: [
            {
              price: { custom_data: { productId: "dev.hyo.martie.certified" } },
              quantity: 1,
            },
          ],
        },
      });
    });
    const ctx = makeContext();
    const result = await testableFunction(
      verifyPaddleReceiptInternalV1,
    )._handler(
      ctx,
      withVerificationSource("paddle", { apiKey: API_KEY, transactionId }),
    );
    expect(result).toMatchObject({
      isValid: true,
      state: "ENTITLED",
      productId: "dev.hyo.martie.certified",
    });
    expect(
      fetchMock.mock.calls.map(([input]) => new URL(urlOf(input)).pathname),
    ).toEqual(
      expect.arrayContaining([
        `/transactions/${transactionId}`,
        "/adjustments",
      ]),
    );
    expect(savedReceipt(ctx)).toMatchObject({
      store: "paddle",
      remoteId: transactionId,
      providerRead: {
        startedAt: expect.any(Number),
        endedAt: expect.any(Number),
      },
    });
  });

  test("Microsoft reads the collection with the device's Store ID key", async () => {
    fetchMock.mockImplementation(async (input, init) => {
      const url = urlOf(input);
      if (url.startsWith("https://login.test/"))
        return json({ access_token: "aad-token", expires_on: "1999999999" });
      expect(init?.headers).toMatchObject({
        Authorization: "Bearer aad-token",
      });
      return json({
        items: [
          {
            itemId: "item-1",
            productId: "9TESTFIXTURE",
            productType: "UnmanagedConsumable",
            inAppOfferToken: "dev.hyo.martie.10bulbs",
            status: "Active",
            transactionId: "tx-1",
          },
        ],
      });
    });
    const ctx = makeContext();
    const collectionsKey = `${"a".repeat(40)}.${"b".repeat(80)}.${"c".repeat(40)}`;
    const result = await testableFunction(
      verifyMicrosoftReceiptInternalV1,
    )._handler(
      ctx,
      withVerificationSource("microsoft", {
        apiKey: API_KEY,
        productId: "dev.hyo.martie.10bulbs",
        storeProductId: "9TESTFIXTURE",
        collectionsKey,
      }),
    );
    expect(result).toMatchObject({
      isValid: true,
      state: "READY_TO_CONSUME",
      productId: "dev.hyo.martie.10bulbs",
      environment: "Production",
    });
    const query = fetchMock.mock.calls.find(([input]) =>
      urlOf(input).startsWith("https://collections.test/"),
    );
    expect(JSON.parse(query?.[1]?.body as string)).toMatchObject({
      beneficiaries: [{ identityType: "b2b", identityValue: collectionsKey }],
    });
    // The key is evidence only; IAPKit never stores it.
    expect(JSON.stringify(savedReceipt(ctx))).not.toContain(collectionsKey);
    expect(savedReceipt(ctx)).toMatchObject({
      providerRead: {
        startedAt: expect.any(Number),
        endedAt: expect.any(Number),
      },
    });
  });

  test("Microsoft answers a rejected Store ID key as malformed evidence", async () => {
    fetchMock.mockImplementation(async (input) =>
      urlOf(input).startsWith("https://login.test/")
        ? json({ access_token: "aad-token" })
        : json({}, 401),
    );
    const error = await testableFunction(verifyMicrosoftReceiptInternalV1)
      ._handler(
        makeContext(),
        withVerificationSource("microsoft", {
          apiKey: API_KEY,
          productId: "dev.hyo.martie.10bulbs",
          storeProductId: "9TESTFIXTURE",
          collectionsKey: STORE_KEY,
        }),
      )
      .catch((caught: unknown) => caught);
    expect(error).toMatchObject({ errorCode: "MICROSOFT_STORE_KEY_REJECTED" });
    expect(classifyVerificationError(error)?.cause).toBe("MALFORMED_EVIDENCE");
  });

  // Answers Entra, the collection and the recurrences from fixtures.
  const microsoftStore = (
    items: unknown[],
    recurrences: () => Response = () => json({ items: [] }),
  ) =>
    fetchMock.mockImplementation(async (input) => {
      const url = urlOf(input);
      if (url.startsWith("https://login.test/"))
        return json({
          access_token: "aad-token",
          expires_on: String(Math.floor(Date.now() / 1000) + 3600),
        });
      if (url.startsWith("https://purchase.test/")) return recurrences();
      return json({ items });
    });
  const durable = {
    itemId: "item-1",
    productId: "9TESTFIXTURE",
    productType: "Durable",
    inAppOfferToken: "dev.hyo.martie.cheap",
    status: "Active",
    transactionId: "tx-1",
  };
  const verifyMicrosoft = (
    ctx: ReturnType<typeof makeContext>,
    productId: string,
    extra: { purchaseKey?: string } = {},
  ) =>
    testableFunction(verifyMicrosoftReceiptInternalV1)._handler(
      ctx,
      withVerificationSource("microsoft", {
        apiKey: API_KEY,
        productId,
        storeProductId: "9TESTFIXTURE",
        collectionsKey: STORE_KEY,
        ...extra,
      }),
    );

  test("Microsoft answers an add-on other than the claimed one as inauthentic", async () => {
    microsoftStore([durable]);
    const ctx = makeContext();
    const result = await verifyMicrosoft(ctx, "dev.hyo.martie.expensive");
    expect(result).toMatchObject({
      isValid: false,
      state: "INAUTHENTIC",
      productId: "dev.hyo.martie.cheap",
    });
    expect(
      JSON.parse(String(savedReceipt(ctx)?.remoteResponse)).productId,
    ).toBe("dev.hyo.martie.cheap");
  });

  test("Microsoft answers a collection entry that names no product as inauthentic", async () => {
    microsoftStore([{ ...durable, inAppOfferToken: null }]);
    expect(
      await verifyMicrosoft(makeContext(), "dev.hyo.martie.cheap", {
        purchaseKey: STORE_KEY,
      }),
    ).toMatchObject({ isValid: false, state: "INAUTHENTIC" });
  });

  test("Microsoft fails a subscription lookup that ends before its last page", async () => {
    const page = (productId: string) => () =>
      json({
        items: [{ id: "rec-1", productId, recurrenceState: "Active" }],
        continuationToken: "more",
      });
    microsoftStore([], page("9OTHERFIXTUR"));
    await expect(
      verifyMicrosoft(makeContext(), "dev.hyo.martie.sub", {
        purchaseKey: STORE_KEY,
      }),
    ).rejects.toMatchObject({
      errorCode: "MICROSOFT_STORE_VERIFICATION_ERROR",
    });
    microsoftStore([], page("9TESTFIXTURE"));
    expect(
      await verifyMicrosoft(makeContext(), "dev.hyo.martie.sub", {
        purchaseKey: STORE_KEY,
      }),
    ).toMatchObject({ isValid: true, state: "ENTITLED" });
  });

  test("Microsoft does not answer a revocation or a cancellation from a cut-off list", async () => {
    const endless = (body: Record<string, unknown>) => () =>
      json({ ...body, continuationToken: "more" });
    fetchMock.mockImplementation(async (input) =>
      urlOf(input).startsWith("https://login.test/")
        ? json({ access_token: "aad-token" })
        : endless({ items: [{ ...durable, status: "Revoked" }] })(),
    );
    await expect(
      verifyMicrosoft(makeContext(), "dev.hyo.martie.cheap"),
    ).rejects.toMatchObject({
      errorCode: "MICROSOFT_STORE_VERIFICATION_ERROR",
    });
    microsoftStore(
      [],
      endless({
        items: [
          {
            id: "rec-1",
            productId: "9TESTFIXTURE",
            recurrenceState: "Canceled",
          },
        ],
      }),
    );
    await expect(
      verifyMicrosoft(makeContext(), "dev.hyo.martie.sub", {
        purchaseKey: STORE_KEY,
      }),
    ).rejects.toMatchObject({
      errorCode: "MICROSOFT_STORE_VERIFICATION_ERROR",
    });
  });

  test("Microsoft never settles a rejection the user can buy past, but settles a product mismatch", async () => {
    microsoftStore([{ ...durable, status: "Expired" }]);
    expect(
      await verifyMicrosoft(makeContext(), "dev.hyo.martie.cheap"),
    ).toMatchObject({ state: "EXPIRED", stableRejection: false });
    expect(
      await verifyMicrosoft(makeContext(), "dev.hyo.martie.expensive"),
    ).not.toHaveProperty("stableRejection");
  });

  test("Microsoft does not take another app's add-on with the same product id", async () => {
    microsoftStore([
      { ...durable, productId: "9OTHERFIXTUR", inAppOfferToken: "shared" },
    ]);
    await expect(
      verifyMicrosoft(makeContext(), "shared"),
    ).rejects.toMatchObject({
      errorCode: "MICROSOFT_STORE_PURCHASE_NOT_FOUND",
    });
  });

  test("Microsoft verifies a subscription on its Store ID alone, as the real Store lists it only in recurrences", async () => {
    microsoftStore([], () =>
      json({
        items: [
          {
            id: "rec-1",
            productId: "9TESTFIXTURE",
            recurrenceState: "Active",
          },
        ],
      }),
    );
    const result = await verifyMicrosoft(makeContext(), "dev.hyo.martie.sub", {
      purchaseKey: STORE_KEY,
    });
    expect(result).toMatchObject({ isValid: true, state: "ENTITLED" });
    expect(result).not.toHaveProperty("productId");
  });

  test("Microsoft falls back to the collection when the recurrences query fails", async () => {
    microsoftStore([durable], () => json({}, 401));
    const result = await verifyMicrosoft(
      makeContext(),
      "dev.hyo.martie.cheap",
      {
        purchaseKey: STORE_KEY,
      },
    );
    expect(result).toMatchObject({ isValid: true, state: "ENTITLED" });
  });

  test("Microsoft reports the recurrences failure when the collection has nothing", async () => {
    microsoftStore([], () => json({}, 401));
    await expect(
      verifyMicrosoft(makeContext(), "dev.hyo.martie.cheap", {
        purchaseKey: STORE_KEY,
      }),
    ).rejects.toMatchObject({ errorCode: "MICROSOFT_STORE_KEY_REJECTED" });
  });

  test("Microsoft reuses an Entra token until it nears expiry", async () => {
    microsoftStore([durable]);
    await verifyMicrosoft(makeContext(), "dev.hyo.martie.cheap");
    await verifyMicrosoft(makeContext(), "dev.hyo.martie.cheap");
    await testableFunction(issueMicrosoftServiceTicketsInternalV1)._handler(
      makeContext(),
      withVerificationSource("microsoft", { apiKey: API_KEY }),
    );
    await testableFunction(issueMicrosoftServiceTicketsInternalV1)._handler(
      makeContext(),
      withVerificationSource("microsoft", { apiKey: API_KEY }),
    );
    const logins = fetchMock.mock.calls
      .filter(([input]) => urlOf(input).startsWith("https://login.test/"))
      .map(([, init]) =>
        new URLSearchParams(
          typeof init?.body === "string" ? init.body : "",
        ).get("resource"),
      );
    // One token per audience: the API and the two ticket audiences.
    expect(logins.sort()).toEqual([
      "https://onestore.microsoft.com",
      "https://onestore.microsoft.com/b2b/keys/create/collections",
      "https://onestore.microsoft.com/b2b/keys/create/purchase",
    ]);
  });

  test("Microsoft service tickets spend their own bucket, not verification admission", async () => {
    microsoftStore([durable]);
    const ctx = makeContext();
    await testableFunction(issueMicrosoftServiceTicketsInternalV1)._handler(
      ctx,
      withVerificationSource("microsoft", { apiKey: API_KEY }),
    );
    expect(ctx.runMutation.mock.calls.map((call) => call[1])).toEqual([
      { projectId: PROJECT._id, bucket: "microsoftServiceTickets" },
    ]);
  });

  test("Microsoft answers the account named in the Store ID keys", async () => {
    microsoftStore([durable]);
    const key = (userId: string) => storeKeyFor({ [USER_ID_CLAIM]: userId });
    const verify = (extra: { purchaseKey?: string }) =>
      testableFunction(verifyMicrosoftReceiptInternalV1)._handler(
        makeContext(),
        withVerificationSource("microsoft", {
          apiKey: API_KEY,
          productId: "dev.hyo.martie.cheap",
          storeProductId: "9TESTFIXTURE",
          collectionsKey: key("account-1"),
          ...extra,
        }),
      );
    expect((await verify({})).transactionDetails).toMatchObject({
      appAccountToken: "account-1",
    });
    expect(
      (await verify({ purchaseKey: key("account-1") })).transactionDetails,
    ).toMatchObject({ appAccountToken: "account-1" });
    // Keys of two users name no account.
    expect(
      (await verify({ purchaseKey: key("account-2") })).transactionDetails,
    ).not.toHaveProperty("appAccountToken");
  });

  const stripeSessionBody = {
    id: "cs_test_fixture0001",
    livemode: false,
    mode: "payment",
    status: "complete",
    payment_status: "paid",
    client_reference_id: "account-1",
    metadata: { productId: "dev.hyo.martie.10bulbs" },
    payment_intent: {
      id: "pi_fixture",
      status: "succeeded",
      latest_charge: {
        id: "ch_fixture",
        refunded: false,
        disputed: true,
      },
    },
  };

  test.each([
    ["lost", false, "CANCELED"],
    ["needs_response", true, "ENTITLED"],
  ])(
    "Stripe reads a disputed charge's disputes: %s",
    async (status, isValid, state) => {
      fetchMock.mockImplementation(async (input) =>
        new URL(urlOf(input)).pathname === "/v1/disputes"
          ? json({ data: [{ id: "du_fixture", status }] })
          : json(stripeSessionBody),
      );
      const result = await testableFunction(
        verifyStripeReceiptInternalV1,
      )._handler(
        makeContext(),
        withVerificationSource("stripe", {
          apiKey: API_KEY,
          checkoutSessionId: "cs_test_fixture0001",
        }),
      );
      expect(result).toMatchObject({
        isValid,
        state,
        transactionDetails: { appAccountToken: "account-1" },
      });
      const disputes = fetchMock.mock.calls
        .map(([input]) => new URL(urlOf(input)))
        .find((url) => url.pathname === "/v1/disputes");
      expect(disputes?.searchParams.get("charge")).toBe("ch_fixture");
    },
  );

  test.each([
    ["a full refund", { refunded: true }, "", "CANCELED"],
    [
      "a partial refund",
      { refunded: false, amount_refunded: 100 },
      "",
      "ENTITLED",
    ],
    ["a lost dispute", { refunded: false, disputed: true }, "lost", "CANCELED"],
    [
      "an open dispute",
      { refunded: false, disputed: true },
      "under_review",
      "ENTITLED",
    ],
    ["no charge, as in a trial", null, "", "ENTITLED"],
  ])(
    "Stripe answers an active subscription whose latest paid invoice has %s",
    async (_name, charge, status, state) => {
      fetchMock.mockImplementation(async (input) => {
        const { pathname } = new URL(urlOf(input));
        if (pathname === "/v1/invoices")
          return json({
            data: [{ charge: charge && { id: "ch_renewal", ...charge } }],
          });
        if (pathname === "/v1/disputes")
          return json({ data: [{ id: "du_fixture", status }] });
        return json({
          ...stripeSessionBody,
          mode: "subscription",
          payment_intent: null,
          subscription: {
            id: "sub_fixture",
            status: "active",
            current_period_end: Date.now() / 1000 + 3600,
            metadata: { productId: "dev.hyo.martie.premium_year" },
          },
        });
      });
      const result = await testableFunction(
        verifyStripeReceiptInternalV1,
      )._handler(
        makeContext(),
        withVerificationSource("stripe", {
          apiKey: API_KEY,
          checkoutSessionId: "cs_test_fixture0001",
        }),
      );
      expect(result).toMatchObject({ state });
      const urls = fetchMock.mock.calls.map(([input]) => new URL(urlOf(input)));
      const invoices = urls.find((url) => url.pathname === "/v1/invoices");
      expect(Object.fromEntries(invoices?.searchParams ?? [])).toEqual({
        subscription: "sub_fixture",
        status: "paid",
        limit: "100",
        "expand[]": "data.charge",
      });
      const disputes = urls.find((url) => url.pathname === "/v1/disputes");
      expect(disputes?.searchParams.get("charge")).toBe(
        status ? "ch_renewal" : undefined,
      );
    },
  );

  test.each([
    ["a downgrade's credit hides no refund", "subscription_update", "CANCELED"],
    [
      "a renewal paid from credit ends an older refund",
      "subscription_cycle",
      "ENTITLED",
    ],
  ])("Stripe: %s", async (_name, billing_reason, state) => {
    fetchMock.mockImplementation(async (input) =>
      new URL(urlOf(input)).pathname === "/v1/invoices"
        ? json({
            data: [
              { billing_reason, charge: null },
              {
                billing_reason: "subscription_create",
                charge: { id: "ch_first", refunded: true },
              },
            ],
          })
        : json({
            ...stripeSessionBody,
            mode: "subscription",
            payment_intent: null,
            subscription: { id: "sub_fixture", status: "active" },
          }),
    );
    const result = await testableFunction(
      verifyStripeReceiptInternalV1,
    )._handler(
      makeContext(),
      withVerificationSource("stripe", {
        apiKey: API_KEY,
        checkoutSessionId: "cs_test_fixture0001",
      }),
    );
    expect(result).toMatchObject({ state });
  });

  test.each([
    ["the refund of an extra billed by hand", true, false, "ENTITLED"],
    ["a paid extra in front of a refunded plan", false, true, "CANCELED"],
  ])(
    "Stripe judges the plan's payment, not %s",
    async (_name, extra, plan, state) => {
      fetchMock.mockImplementation(async (input) =>
        new URL(urlOf(input)).pathname === "/v1/invoices"
          ? json({
              data: [
                {
                  billing_reason: "manual",
                  charge: { id: "ch_extra", refunded: extra },
                },
                {
                  billing_reason: "subscription_create",
                  charge: { id: "ch_plan", refunded: plan },
                },
              ],
            })
          : json({
              ...stripeSessionBody,
              mode: "subscription",
              payment_intent: null,
              subscription: { id: "sub_fixture", status: "active" },
            }),
      );
      const result = await testableFunction(
        verifyStripeReceiptInternalV1,
      )._handler(
        makeContext(),
        withVerificationSource("stripe", {
          apiKey: API_KEY,
          checkoutSessionId: "cs_test_fixture0001",
        }),
      );
      expect(result).toMatchObject({ state });
    },
  );

  test.each([
    ["unpaid", false],
    ["canceled", undefined],
  ])(
    "Stripe answers an %s subscription with stableRejection %s",
    async (status, stableRejection) => {
      fetchMock.mockImplementation(async (input) =>
        new URL(urlOf(input)).pathname === "/v1/invoices"
          ? json({ data: [] })
          : json({
              ...stripeSessionBody,
              mode: "subscription",
              payment_intent: null,
              subscription: { id: "sub_fixture", status },
            }),
      );
      const result = await testableFunction(
        verifyStripeReceiptInternalV1,
      )._handler(
        makeContext(),
        withVerificationSource("stripe", {
          apiKey: API_KEY,
          checkoutSessionId: "cs_test_fixture0001",
        }),
      );
      expect(result.state).toBe("EXPIRED");
      expect(result.stableRejection).toBe(stableRejection);
    },
  );

  test("Stripe skips the disputes read for an undisputed charge", async () => {
    fetchMock.mockResolvedValue(
      json({
        ...stripeSessionBody,
        payment_intent: {
          ...stripeSessionBody.payment_intent,
          latest_charge: {
            ...stripeSessionBody.payment_intent.latest_charge,
            disputed: false,
          },
        },
      }),
    );
    await testableFunction(verifyStripeReceiptInternalV1)._handler(
      makeContext(),
      withVerificationSource("stripe", {
        apiKey: API_KEY,
        checkoutSessionId: "cs_test_fixture0001",
      }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("Stripe reads every page of a charge's disputes", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(urlOf(input));
      if (url.pathname !== "/v1/disputes") return json(stripeSessionBody);
      return url.searchParams.get("starting_after") === "du_1"
        ? json({ data: [{ id: "du_2", status: "lost" }], has_more: false })
        : json({
            data: [{ id: "du_1", status: "won" }],
            has_more: true,
          });
    });
    const result = await testableFunction(
      verifyStripeReceiptInternalV1,
    )._handler(
      makeContext(),
      withVerificationSource("stripe", {
        apiKey: API_KEY,
        checkoutSessionId: "cs_test_fixture0001",
      }),
    );
    expect(result).toMatchObject({ isValid: false, state: "CANCELED" });
    const pages = fetchMock.mock.calls
      .map(([input]) => new URL(urlOf(input)))
      .filter((url) => url.pathname === "/v1/disputes");
    expect(pages.map((url) => url.searchParams.get("starting_after"))).toEqual([
      null,
      "du_1",
    ]);
  });

  test("Stripe names a session id mismatch without the response body", async () => {
    fetchMock.mockResolvedValue(
      json({ ...stripeSessionBody, id: "cs_test_other0001" }),
    );
    const error = await testableFunction(verifyStripeReceiptInternalV1)
      ._handler(
        makeContext(),
        withVerificationSource("stripe", {
          apiKey: API_KEY,
          checkoutSessionId: "cs_test_fixture0001",
        }),
      )
      .catch((caught: unknown) => caught);
    expect(error).toMatchObject({ errorCode: "STRIPE_VERIFICATION_ERROR" });
    const message = (error as ReceiptVerificationError).errorMessage;
    expect(message).toContain("another Checkout Session");
    expect(message).not.toContain("cs_test_other0001");
  });

  test.each(["subscription_payment_method_change", "subscription_charge"])(
    "Paddle names the plan's payment for a %s transaction, so it grants no second period",
    (origin) => {
      const items = [
        {
          price: { custom_data: { productId: "dev.hyo.martie.premium" } },
          quantity: 1,
        },
      ];
      const subscription = {
        id: "sub_fixture",
        status: "active",
        current_billing_period: {
          ends_at: new Date(Date.now() + DAY).toISOString(),
        },
        items,
      };
      const plan = {
        id: "txn_plan",
        status: "completed",
        custom_data: null,
        subscription_id: "sub_fixture",
        origin: "subscription_recurring",
        items,
      };
      const verdict = paddleVerdict(
        { ...plan, id: "txn_other", origin },
        [],
        subscription,
        "Sandbox",
        Date.now(),
        plan,
      );
      expect(verdict).toMatchObject({
        state: "ENTITLED",
        transactionId: "txn_plan",
        originalTransactionId: "sub_fixture",
      });
      // A renewal is a payment of its own.
      expect(
        paddleVerdict(plan, [], subscription, "Sandbox", Date.now(), plan)
          .transactionId,
      ).toBe("txn_plan");
    },
  );

  test("Paddle answers every transaction of a subscription from its latest payment", async () => {
    const older = `txn_${"d".repeat(26)}`;
    const newer = `txn_${"e".repeat(26)}`;
    const items = [
      {
        price: { custom_data: { productId: "dev.hyo.martie.premium" } },
        quantity: 1,
      },
    ];
    const bill = (id: string) => ({
      id,
      status: "completed",
      custom_data: null,
      subscription_id: "sub_fixture",
      origin: id === newer ? "subscription_recurring" : "api",
      items,
    });
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(urlOf(input));
      if (url.pathname === "/transactions")
        return json({ data: [bill(newer)] });
      if (url.pathname === "/adjustments")
        return json({
          data:
            url.searchParams.get("transaction_id") === newer
              ? [{ action: "chargeback", type: "full", status: "approved" }]
              : [],
        });
      if (url.pathname.startsWith("/subscriptions/"))
        return json({
          data: {
            id: "sub_fixture",
            status: "active",
            current_billing_period: {
              ends_at: new Date(Date.now() + DAY).toISOString(),
            },
            items,
          },
        });
      return json({ data: bill(url.pathname.split("/")[2] ?? "") });
    });
    for (const transactionId of [newer, older]) {
      const ctx = makeContext();
      const result = await testableFunction(
        verifyPaddleReceiptInternalV1,
      )._handler(
        ctx,
        withVerificationSource("paddle", { apiKey: API_KEY, transactionId }),
      );
      expect(result).toMatchObject({ isValid: false, state: "CANCELED" });
      expect(savedReceipt(ctx)).toMatchObject({
        remoteId: "sub_fixture",
        earlyRemoteId: transactionId,
        state: "CANCELED",
      });
      expect(savedReceipt(ctx)?.laterPayment).toBe(
        transactionId === newer ? true : undefined,
      );
    }
    const latest = fetchMock.mock.calls
      .map(([input]) => new URL(urlOf(input)))
      .find((url) => url.pathname === "/transactions");
    expect(Object.fromEntries(latest?.searchParams ?? [])).toMatchObject({
      subscription_id: "sub_fixture",
      order_by: "billed_at[DESC]",
      per_page: "30",
    });
  });

  test.each([
    ["a downgrade's credit hides no refund", "subscription_update", "CANCELED"],
    [
      "a renewal paid from credit ends an older refund",
      "subscription_recurring",
      "ENTITLED",
    ],
  ])("Paddle: %s", async (_name, origin, state) => {
    const first = `txn_${"d".repeat(26)}`;
    const plan = (productId: string) => [
      { price: { custom_data: { productId } }, quantity: 1 },
    ];
    const paid = {
      id: first,
      status: "completed",
      subscription_id: "sub_fixture",
      origin: "web",
      items: plan("dev.hyo.martie.premium_year"),
      details: { totals: { total: "4999" } },
    };
    const zeroBill = {
      ...paid,
      id: `txn_${"e".repeat(26)}`,
      origin,
      items: plan("dev.hyo.martie.premium"),
      details: { totals: { total: "-4500" } },
    };
    const inOneDay = new Date(Date.now() + DAY).toISOString();
    fetchMock.mockImplementation(async (input) => {
      const { pathname, searchParams } = new URL(urlOf(input));
      if (pathname === "/transactions") return json({ data: [zeroBill, paid] });
      if (pathname === "/adjustments")
        return json({
          data:
            searchParams.get("transaction_id") === first
              ? [{ action: "refund", type: "full", status: "approved" }]
              : [],
        });
      if (pathname.startsWith("/subscriptions/"))
        return json({
          data: {
            id: "sub_fixture",
            status: "active",
            // Markers a buyer wrote for the plan before the downgrade.
            custom_data: {
              heldProductId: "dev.hyo.martie.premium_year",
              heldUntil: inOneDay,
            },
            current_billing_period: { ends_at: inOneDay },
            items: plan("dev.hyo.martie.premium"),
          },
        });
      return json({ data: paid });
    });
    const result = await testableFunction(
      verifyPaddleReceiptInternalV1,
    )._handler(
      makeContext(),
      withVerificationSource("paddle", {
        apiKey: API_KEY,
        transactionId: first,
      }),
    );
    expect(result).toMatchObject({
      state,
      productId: "dev.hyo.martie.premium",
    });
  });

  const paddleTransactionId = `txn_${"c".repeat(26)}`;
  const paddleStore = (adjustments: unknown) =>
    fetchMock.mockImplementation(async (input) =>
      urlOf(input).includes("/adjustments")
        ? json(adjustments)
        : json({
            data: {
              id: paddleTransactionId,
              status: "completed",
              custom_data: { accountId: "account-1" },
              subscription_id: null,
              items: [
                {
                  price: {
                    custom_data: { productId: "dev.hyo.martie.certified" },
                  },
                  quantity: 1,
                },
              ],
            },
          }),
    );
  test.each([
    ["chargeback", false],
    ["refund", undefined],
  ])(
    "Paddle answers a standing %s with stableRejection %s",
    async (action, stableRejection) => {
      paddleStore({ data: [{ action, type: "full", status: "approved" }] });
      const result = await verifyPaddle();
      expect(result.state).toBe("CANCELED");
      expect(result.stableRejection).toBe(stableRejection);
    },
  );

  const verifyPaddle = () =>
    testableFunction(verifyPaddleReceiptInternalV1)._handler(
      makeContext(),
      withVerificationSource("paddle", {
        apiKey: API_KEY,
        transactionId: paddleTransactionId,
      }),
    );

  test("Paddle reads every adjustment and revokes a standing chargeback", async () => {
    paddleStore({
      data: [
        {
          action: "chargeback",
          type: "full",
          status: "approved",
          created_at: new Date(NOW).toISOString(),
        },
      ],
    });
    expect(await verifyPaddle()).toMatchObject({
      isValid: false,
      state: "CANCELED",
      transactionDetails: { appAccountToken: "account-1" },
    });
    const adjustments = fetchMock.mock.calls
      .map(([input]) => new URL(urlOf(input)))
      .find((url) => url.pathname === "/adjustments");
    expect(adjustments?.searchParams.get("transaction_id")).toBe(
      paddleTransactionId,
    );
    expect(adjustments?.searchParams.has("action")).toBe(false);
  });

  test("Paddle refuses to answer from a cut-off adjustment list", async () => {
    paddleStore({ data: [], meta: { pagination: { has_more: true } } });
    await expect(verifyPaddle()).rejects.toMatchObject({
      errorCode: "PADDLE_VERIFICATION_ERROR",
    });
  });

  test("Paddle pages through adjustments on its own host with the next link's cursor", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(urlOf(input));
      if (url.pathname !== "/adjustments")
        return json({
          data: {
            id: paddleTransactionId,
            status: "completed",
            custom_data: null,
            subscription_id: null,
            items: [
              {
                price: {
                  custom_data: { productId: "dev.hyo.martie.certified" },
                },
                quantity: 1,
              },
            ],
          },
        });
      return url.searchParams.get("after") === "adj_1"
        ? json({
            data: [{ action: "chargeback", type: "full", status: "approved" }],
            meta: { pagination: { has_more: false } },
          })
        : json({
            data: [{ action: "credit", status: "approved" }],
            meta: {
              pagination: {
                has_more: true,
                next: `https://elsewhere.example/adjustments?after=adj_1&transaction_id=${paddleTransactionId}`,
              },
            },
          });
    });
    expect(await verifyPaddle()).toMatchObject({
      isValid: false,
      state: "CANCELED",
    });
    const pages = fetchMock.mock.calls
      .map(([input]) => new URL(urlOf(input)))
      .filter((url) => url.pathname === "/adjustments");
    expect(
      pages.map((url) => [url.host, url.searchParams.get("after")]),
    ).toEqual([
      ["paddle.test", null],
      ["paddle.test", "adj_1"],
    ]);
  });
});
