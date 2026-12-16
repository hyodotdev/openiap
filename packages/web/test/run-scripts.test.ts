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
    // The whole argument up to its delimiter, so a list cut or extended by a stray character fails.
    const argument = script.endsWith(".ps1")
      ? /'--events', '([^']*)'/g
      : /--events (\S+) \\\r?\n/g;
    const lists = [...source.matchAll(argument)].map(([, list]) => list);
    expect(lists).toEqual([STRIPE_WEBHOOK_EVENTS.join(",")]);
  });

  it("refuses an occupied port instead of stopping whatever listens on it", () => {
    expect(source).not.toMatch(/Stop-Process|fuser|lsof/);
    expect(source).toMatch(/Port \$port is in use/);
  });

  it("takes the port from .env.local and gives the server the same one", () => {
    expect(source).not.toMatch(/port ?= ?\d/);
    expect(source).toContain("process.env.PORT || 8787");
    expect(source).toMatch(/PUBLIC_URL ?= ?"http:\/\/localhost:\$port"/);
  });
});
