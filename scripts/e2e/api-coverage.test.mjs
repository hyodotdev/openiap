import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  API_CHECK_SOURCES,
  API_COVERAGE,
  apiCheckCount,
  apiCheckOperations,
} from "./api-coverage.mjs";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const schemaDir = path.join(repoRoot, "specs/client/schema");

/** Names the root fields, whatever their indentation or argument layout. */
function operationsIn(schema) {
  const bare = schema
    .replace(/"""[\s\S]*?"""/g, "")
    .replace(/"(?:\\.|[^"\\\n])*"/g, "")
    .replace(/#.*/g, "")
    .replace(/\([^)]*\)/g, "");
  return [
    ...bare.matchAll(/type (?:Query|Mutation|Subscription)\b[^{]*\{([^}]*)\}/g),
  ]
    .flatMap(([, body]) => [...body.matchAll(/(\w+)\s*:/g)])
    .map(([, name]) => name)
    .filter((name) => name !== "_placeholder");
}

// Method names differ only in case, underscores, and the suffix a single-platform package drops.
const normalize = (text) => text.toLowerCase().replaceAll("_", "");

/** Drops comments but not a marker inside a string, so a check that is commented out does not count. */
const code = (source) =>
  source.replace(
    /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\/\*[\s\S]*?\*\/|(?:\/\/|#).*/g,
    "$1",
  );

function missingCalls(cell, source) {
  const called = normalize(code(source));
  const names = API_CHECK_SOURCES[cell].platforms.flatMap((platform) =>
    apiCheckOperations(cell, platform),
  );
  return [...new Set(names)].filter((name) => {
    const method = cell === "google" ? name.replace(/Android$/, "") : name;
    // A call, not the label shown next to it.
    return !new RegExp(`\\b${normalize(method)}(async)?\\s*(<\\w+>)?[({]`).test(
      called,
    );
  });
}

const readSource = (cell) =>
  fs.readFileSync(path.join(repoRoot, API_CHECK_SOURCES[cell].file), "utf8");

test("every public operation says how a device run covers it", () => {
  const operations = fs
    .readdirSync(schemaDir)
    .flatMap((file) =>
      operationsIn(fs.readFileSync(path.join(schemaDir, file), "utf8")),
    );
  assert.deepEqual(
    Object.keys(API_COVERAGE).sort(),
    [...new Set(operations)].sort(),
  );
});

test("finds an operation whatever its layout", () => {
  assert.deepEqual(
    operationsIn(`
      extend type Query {
        "Says: one"
        # Future
            first: Boolean!
        second(
          sku: String!
        ): Boolean! @deprecated(reason: "Use first: it replaces this")
      }
      type Product { id: ID! }`),
    ["first", "second"],
  );
});

for (const cell of Object.keys(API_CHECK_SOURCES))
  test(`the ${cell} example's API check calls every api-check operation`, () => {
    assert.deepEqual(missingCalls(cell, readSource(cell)), []);
  });

test("a check that is commented out does not count", () => {
  for (const [cell, mark] of [
    ["expo", "//"],
    ["godot", "#"],
  ]) {
    for (const before of ["", "],", '"https://openiap.dev",']) {
      const source = readSource(cell).replace(
        /^.*get_?storefront.*\(.*$/gim,
        (line) => `${before}${mark}${line}`,
      );
      assert.deepEqual(missingCalls(cell, source), ["getStorefront"]);
    }
  }
});

test("counts the checks a complete run reports", () => {
  assert.equal(apiCheckCount("google", "android"), 8);
  assert.equal(apiCheckCount("rn", "android"), 9);
  assert.equal(apiCheckCount("rn", "ios"), 21);
});
