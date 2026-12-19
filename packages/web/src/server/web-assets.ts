import { readFileSync } from "node:fs";

import ts from "typescript";

export interface WebAsset {
  contentType: string;
  body: string;
}

export type WebAssets = Map<string, WebAsset>;

// Routes mirror src/ so the modules' relative imports resolve unchanged in the browser.
const SOURCES: Record<string, string> = {
  "/core/types.js": "../core/types.ts",
  "/core/hosted-checkout-client.js": "../core/hosted-checkout-client.ts",
  "/core/example-flows.js": "../core/example-flows.ts",
  "/core/iapkit-verification.js": "../core/iapkit-verification.ts",
  "/clients/web/iapkit.js": "../clients/web/iapkit.ts",
  "/clients/web/shell-bridge.js": "../clients/web/shell-bridge.ts",
  "/clients/web/store-view.js": "../clients/web/store-view.ts",
  "/clients/web/shops.js": "../clients/web/shops.ts",
  "/clients/web/purchase-flow.js": "../clients/web/purchase-flow.ts",
  "/clients/web/app.js": "../clients/web/app.ts",
};

/** Serves the web sample from the same TypeScript the desktop client runs; types are only stripped. */
export function loadWebAssets(): WebAssets {
  const assets: WebAssets = new Map();
  assets.set("/", {
    contentType: "text/html; charset=utf-8",
    body: readFileSync(
      new URL("../clients/web/index.html", import.meta.url),
      "utf8",
    ),
  });
  for (const [route, source] of Object.entries(SOURCES)) {
    const { outputText } = ts.transpileModule(
      readFileSync(new URL(source, import.meta.url), "utf8"),
      {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          rewriteRelativeImportExtensions: true,
          verbatimModuleSyntax: true,
        },
      },
    );
    assets.set(route, {
      contentType: "text/javascript; charset=utf-8",
      body: outputText,
    });
  }
  return assets;
}
