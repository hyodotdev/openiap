import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { API_CHECK_SOURCES, API_COVERAGE } from "./api-coverage.mjs";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const schemaDir = path.join(repoRoot, "specs/client/schema");

function schemaOperations() {
  const operations = new Set();
  for (const file of fs.readdirSync(schemaDir)) {
    const schema = fs
      .readFileSync(path.join(schemaDir, file), "utf8")
      .replace(/"""[\s\S]*?"""/g, "")
      .replace(/#.*/g, "");
    for (const [, body] of schema.matchAll(
      /type (?:Query|Mutation|Subscription) \{([\s\S]*?)\n\}/g,
    ))
      for (const [, name] of body.matchAll(/^ {2}(\w+)\s*[(:]/gm))
        if (name !== "_placeholder") operations.add(name);
  }
  return [...operations].sort();
}

// Method names differ only in case, underscores, and the suffix a single-platform package drops.
const normalize = (text) => text.toLowerCase().replaceAll("_", "");

test("every public operation says how a device run covers it", () => {
  assert.deepEqual(Object.keys(API_COVERAGE).sort(), schemaOperations());
});

for (const [cell, { file, platforms, without = [] }] of Object.entries(
  API_CHECK_SOURCES,
))
  test(`the ${cell} example's API check calls every api-check operation`, () => {
    const source = normalize(
      fs.readFileSync(path.join(repoRoot, file), "utf8"),
    );
    const missing = Object.entries(API_COVERAGE)
      .filter(
        ([, { scenario, platform }]) =>
          scenario === "api-check" &&
          (platform === "all" || platforms.includes(platform)),
      )
      .map(([name]) => name)
      .filter((name) => !without.includes(name))
      .filter((name) => {
        const called = cell === "google" ? name.replace(/Android$/, "") : name;
        // A call, not the label shown next to it.
        return !new RegExp(
          `\\b${normalize(called)}(async)?\\s*(<\\w+>)?[({]`,
        ).test(source);
      });
    assert.deepEqual(missing, []);
  });
