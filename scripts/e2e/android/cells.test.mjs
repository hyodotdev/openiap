import assert from "node:assert/strict";
import { test } from "node:test";

import { canvasPoints } from "./cells.mjs";

test("canvas points follow the letterboxed canvas on a tall phone and a wide tablet", () => {
  const canvas = { width: 720, height: 1280, points: { BUY: [360, 369] } };
  assert.deepEqual(canvasPoints(canvas, { width: 1080, height: 2640 }), {
    BUY: "50.0%,34.6%",
  });
  assert.deepEqual(canvasPoints(canvas, { width: 800, height: 1280 }), {
    BUY: "50.0%,28.8%",
  });
});
