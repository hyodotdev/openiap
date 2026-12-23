import assert from "node:assert/strict";
import test from "node:test";

import { parseEnv } from "./env-file.mjs";

test("reads bare, quoted and exported values, dotted keys, and skips comments", () => {
  assert.deepEqual(
    parseEnv(
      [
        "# note",
        "BARE=one",
        'DOUBLE="two words"',
        "SINGLE='three'",
        "export EXPORTED=four ",
        "iapkit.api.key=five",
        "EMPTY=",
      ].join("\n"),
    ),
    {
      BARE: "one",
      DOUBLE: "two words",
      SINGLE: "three",
      EXPORTED: "four",
      "iapkit.api.key": "five",
      EMPTY: "",
    },
  );
});
