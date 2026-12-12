import { expect, it } from "vitest";

import { loadWebAssets } from "../src/server/web-assets.ts";

it("serves every module the web sample's modules import", () => {
  const assets = loadWebAssets();
  const missing: string[] = [];
  for (const [route, asset] of assets) {
    if (!route.endsWith(".js")) continue;
    for (const [, specifier] of asset.body.matchAll(/from "([^"]+)"/g)) {
      const target = new URL(specifier, `http://sample${route}`).pathname;
      if (!assets.has(target)) missing.push(`${route} -> ${specifier}`);
    }
  }
  expect(missing).toEqual([]);
});
