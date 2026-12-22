import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { verifyRequestsSince } from "./kit-server.mjs";

test("reads verify_request lines after a byte offset, past non-ASCII build output", () => {
  const log = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), "kit-log-")),
    "kit.log",
  );
  const before = `✓ built in 8s\n${JSON.stringify({ kind: "verify_request", isValid: false, corrId: "before" })}\n`;
  fs.writeFileSync(log, before);
  const offset = Buffer.byteLength(before);
  fs.appendFileSync(
    log,
    `noise ✓\n${JSON.stringify({ kind: "verify_request", store: "apple", isValid: true, corrId: "after" })}\n`,
  );
  assert.deepEqual(
    verifyRequestsSince(log, offset).map((line) => line.corrId),
    ["after"],
  );
});
