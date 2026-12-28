import assert from "node:assert/strict";
import { test } from "node:test";

import { judgeApiCheck } from "./api-check.mjs";

test("passes only when every call passed", () => {
  assert.equal(
    judgeApiCheck("✅ getStorefront\nAPI check: 9 passed, 0 failed", 9).result,
    "PASS",
  );
});

test("fails a run that skipped a check", () => {
  const { result, detail } = judgeApiCheck("API check: 8 passed, 0 failed", 9);
  assert.equal(result, "FAIL");
  assert.equal(detail, "API check: 8 passed, 0 failed; 9 checks expected");
});

test("names each failed call", () => {
  const { result, detail } = judgeApiCheck(
    "API check: 8 passed, 1 failed\n❌ fetchProducts all: unexpected result\n❌ Disconnected",
    9,
  );
  assert.equal(result, "FAIL");
  assert.equal(
    detail,
    "API check: 8 passed, 1 failed; ❌ fetchProducts all: unexpected result",
  );
});

test("fails when the example showed no result", () => {
  assert.equal(judgeApiCheck("Checking...", 9).result, "FAIL");
});
