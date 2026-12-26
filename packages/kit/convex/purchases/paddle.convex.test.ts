// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, expect, it, vi } from "vitest";

import { api } from "../_generated/api";
import schema from "../schema";
import { withVerificationSource } from "./verificationSource";

// Vite keys this directory's files as "./x.ts"; convex-test needs one root.
const modules = Object.fromEntries(
  Object.entries(import.meta.glob("../**/*.ts")).map(([path, load]) => [
    path.startsWith("./") ? `../purchases/${path.slice(2)}` : path,
    load,
  ]),
);
const API_KEY = "openiap-kit_pk_paddle";
const OLDER = `txn_${"d".repeat(26)}`;
const NEWER = `txn_${"e".repeat(26)}`;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("an older Paddle transaction leaves the stored row revoked after a newer chargeback", async () => {
  const t = convexTest({ schema, modules });
  const projectId = await t.run(async (ctx) => {
    const now = Date.now();
    const organizationId = await ctx.db.insert("organizations", {
      name: "Org",
      slug: "org",
      createdAt: now,
      updatedAt: now,
    });
    return ctx.db.insert("projects", {
      organizationId,
      name: "Project",
      slug: "project",
      apiKey: API_KEY,
      createdAt: now,
      updatedAt: now,
    });
  });
  vi.stubEnv("IAPKIT_VERIFICATION_SOURCE_SECRET", "a".repeat(64));
  vi.stubEnv(
    "IAPKIT_DIRECT_STORES_CONFIG",
    JSON.stringify({
      projects: [
        {
          projectId,
          paddle: {
            environment: "sandbox",
            apiKey: "pdl_fixture",
            apiBase: "https://paddle.test",
          },
        },
      ],
    }),
  );

  let latest = OLDER;
  const items = [
    { price: { custom_data: { productId: "premium" } }, quantity: 1 },
  ];
  const bill = (id: string) => ({
    id,
    status: "completed",
    custom_data: null,
    subscription_id: "sub_fixture",
    items,
  });
  const answer = (url: URL) => {
    if (url.pathname === "/transactions") return [bill(latest)];
    if (url.pathname === "/adjustments")
      return url.searchParams.get("transaction_id") === NEWER
        ? [{ action: "chargeback", type: "full", status: "approved" }]
        : [];
    if (url.pathname === "/subscriptions/sub_fixture")
      return {
        id: "sub_fixture",
        status: "active",
        current_billing_period: {
          ends_at: new Date(Date.now() + 86_400_000).toISOString(),
        },
        items,
      };
    return bill(url.pathname.split("/")[2] ?? "");
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async (input: string | URL | Request) =>
        new Response(
          JSON.stringify({
            data: answer(new URL(input instanceof Request ? input.url : input)),
          }),
        ),
    ),
  );
  const verify = async (transactionId: string) => {
    await t.action(
      api.purchases.paddle.verifyPaddleReceiptInternalV1,
      withVerificationSource("paddle", { apiKey: API_KEY, transactionId }),
    );
    const rows = await t.run((ctx) => ctx.db.query("purchases").collect());
    return rows.map(({ _id, remoteId, state, isValid }) => ({
      _id,
      remoteId,
      state,
      isValid,
    }));
  };

  const [paid, ...others] = await verify(OLDER);
  expect(others).toEqual([]);
  expect(paid).toMatchObject({
    remoteId: "sub_fixture",
    state: "ENTITLED",
    isValid: true,
  });
  latest = NEWER;
  const revoked = [{ ...paid, state: "CANCELED", isValid: false }];
  expect(await verify(NEWER)).toEqual(revoked);
  expect(await verify(OLDER)).toEqual(revoked);
});
