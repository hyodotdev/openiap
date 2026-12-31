import { expect, it } from "vitest";

import { loadWebAssets } from "../src/server/web-assets.ts";

it("serves every module the web sample's modules import", () => {
  const assets = loadWebAssets();
  const missing: string[] = [];
  const entries = [...assets].flatMap(([route, { body }]) =>
    route.endsWith(".js")
      ? []
      : [...body.matchAll(/<script\b[^>]*\btype="module"[^>]*>/g)].map(
          ([tag]) => tag.match(/\bsrc="([^"]+)"/)?.[1] ?? "",
        ),
  );
  expect(entries).toContain("/clients/web/app.js");
  for (const entry of entries)
    expect(assets.get(entry)?.contentType).toMatch(/javascript/);
  for (const [route, asset] of assets) {
    if (!route.endsWith(".js")) continue;
    for (const [, specifier] of asset.body.matchAll(/from "([^"]+)"/g)) {
      const target = new URL(specifier, `http://sample${route}`).pathname;
      if (!assets.has(target)) missing.push(`${route} -> ${specifier}`);
    }
  }
  expect(missing).toEqual([]);
  // Transpiling every module takes longer than the default 5 s on a busy machine.
}, 30_000);
