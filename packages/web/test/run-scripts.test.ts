import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { STRIPE_WEBHOOK_EVENTS } from "../src/server/providers/stripe.ts";

// The run scripts start `stripe listen` with an event list of their own; it must be the one the Stripe provider handles.

const root = path.resolve(import.meta.dirname, "..");

describe.each([
  "scripts/run-example.ps1",
  "scripts/run-example.sh",
  "../win/scripts/run-example.ps1",
  "../linux/scripts/run-example.sh",
])("%s", (script) => {
  const source = readFileSync(path.resolve(root, script), "utf8");

  it("forwards exactly the webhook events the Stripe provider handles", () => {
    const lists = [...source.matchAll(/--events'?,?\s+'?([a-z0-9_.,]+)/g)].map(
      ([, list]) => list,
    );
    expect(lists).toEqual([STRIPE_WEBHOOK_EVENTS.join(",")]);
  });
});
