import assert from "node:assert/strict";
import { test } from "node:test";

import { judgeApiCheck } from "./api-check.mjs";

test("passes only when every call passed", () => {
  assert.equal(
    judgeApiCheck("✅ getStorefront\nAPI check: 9 passed, 0 failed").result,
    "PASS",
  );
  assert.equal(judgeApiCheck("API check: 0 passed, 0 failed").result, "FAIL");
});

test("names each failed call", () => {
  const { result, detail } = judgeApiCheck(
    "API check: 8 passed, 1 failed\n❌ fetchProducts all: unexpected result\n❌ Disconnected",
  );
  assert.equal(result, "FAIL");
  assert.equal(
    detail,
    "API check: 8 passed, 1 failed; ❌ fetchProducts all: unexpected result",
  );
});

test("fails when the example showed no result", () => {
  assert.equal(judgeApiCheck("Checking...").result, "FAIL");
});
