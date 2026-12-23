import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { createRunDir, tableCell } from "./run-output.mjs";

test("a table cell keeps pipes, backslashes and line breaks inside the cell", () => {
  assert.equal(tableCell("a|b\\|c\nd"), "a\\|b\\\\\\|c d");
});

test("each run gets its own private folder", () => {
  const first = createRunDir("openiap-run-output-test");
  const second = createRunDir("openiap-run-output-test");
  assert.notEqual(first, second);
  assert.equal(fs.statSync(first).mode & 0o077, 0);
  fs.rmSync(first, { recursive: true });
  fs.rmSync(second, { recursive: true });
});
