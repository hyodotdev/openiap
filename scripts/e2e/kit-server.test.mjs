import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { parseEnv } from "./env-file.mjs";
import { devDeployment, verifyRequestsSince } from "./kit-server.mjs";

test("reads verify_request lines after a byte offset, past non-ASCII build output", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kit-log-"));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const log = path.join(dir, "kit.log");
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

test("refuses the production deployment however production.env quotes it", () => {
  for (const quote of ["", '"', "'"]) {
    const production = parseEnv(
      `IAPKIT_PRODUCTION_CONVEX_DEPLOYMENT=${quote}happy-animal-123${quote}\n` +
        `IAPKIT_PRODUCTION_CONVEX_URL=${quote}https://happy-animal-123.convex.cloud${quote}\n`,
    );
    assert.throws(
      () => devDeployment("https://happy-animal-123.convex.cloud", production),
      /points at the production deployment/,
    );
    assert.equal(
      devDeployment("https://calm-otter-7.convex.cloud", production),
      "calm-otter-7",
    );
  }
  assert.throws(
    () => devDeployment("https://calm-otter-7.convex.cloud", {}),
    /cannot be ruled out/,
  );
});
