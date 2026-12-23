// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";

import { api } from "../_generated/api";
import schema from "../schema";
import { HarmonizedPurchaseState } from "./purchaseState";

// Vite keys this directory's files as "./x.ts"; convex-test needs one root.
const modules = Object.fromEntries(
  Object.entries(import.meta.glob("../**/*.ts")).map(([path, load]) => [
    path.startsWith("./") ? `../purchases/${path.slice(2)}` : path,
    load,
  ]),
);
const { ENTITLED, EXPIRED } = HarmonizedPurchaseState;
const IP = "203.0.113.7";

async function setup() {
  const t = convexTest({ schema, modules });
  const userId = await t.run((ctx) =>
    ctx.db.insert("users", { name: "Owner", email: "owner@example.invalid" }),
  );
  const owner = t.withIdentity({ subject: `${userId}|browser` });
  const { organizationId } = await owner.mutation(
    api.organizations.mutation.createOrganization,
    { name: "Example" },
  );
  const { projectId } = await owner.mutation(
    api.projects.mutation.createProject,
    { organizationId, name: "App" },
  );
  await t.run(async (ctx) => {
    for (const [productId, store, isValid] of [
      ["first", "apple", true],
      ["second", "google", false],
      ["third", "apple", true],
    ] as const) {
      await ctx.db.insert("purchases", {
        projectId,
        applicationId: "com.example",
        remoteId: productId,
        productId,
        store,
        isValid,
        state: isValid ? ENTITLED : EXPIRED,
        requestIp: IP,
        remoteResponse: "{}",
        requestData:
          store === "apple"
            ? { store, jws: "jws" }
            : { store, purchaseToken: "token" },
      });
    }
  });
  return async (args: object) => {
    const { page } = await owner.query(
      api.purchases.query.getReceiptsByProject,
      { projectId, paginationOpts: { numItems: 10, cursor: null }, ...args },
    );
    return page.map((row) => row.productId);
  };
}

describe("getReceiptsByProject", () => {
  it("applies the other filters to an IP search", async () => {
    const list = await setup();
    expect(await list({ requestIpQuery: IP, store: "google" })).toEqual([
      "second",
    ]);
    expect(await list({ requestIpQuery: IP, state: EXPIRED })).toEqual([
      "second",
    ]);
    expect(await list({ requestIpQuery: IP, isValid: true })).toHaveLength(2);
  });

  it("follows the requested direction under every filter", async () => {
    const list = await setup();
    for (const filter of [
      { store: "apple" },
      { state: ENTITLED },
      { isValid: true },
    ]) {
      expect(await list({ ...filter, sortDirection: "asc" })).toEqual([
        "first",
        "third",
      ]);
      expect(await list(filter)).toEqual(["third", "first"]);
    }
  });
});
