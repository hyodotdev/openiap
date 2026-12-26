import { readFileSync } from "node:fs";

import ts from "typescript";

export interface WebAsset {
  contentType: string;
  body: string;
}

export type WebAssets = Map<string, WebAsset>;

/** The page's modules, served at the same paths as under src/ so their relative imports resolve unchanged. */
const MODULES = [
  "core/types",
  "core/hosted-checkout-client",
  "core/example-flows",
  "core/iapkit-verification",
  "clients/web/iapkit",
  "clients/web/shell-bridge",
  "clients/web/store-view",
  "clients/web/shops",
  "clients/web/purchase-flow",
  "clients/web/purchase-parts",
  "clients/web/dom",
  "clients/web/screens/all-products",
  "clients/web/screens/app-ownership",
  "clients/web/screens/available-purchases",
  "clients/web/screens/home",
  "clients/web/screens/purchase-flow",
  "clients/web/screens/subscription-flow",
  "clients/web/screens/unsupported",
  "clients/web/app",
];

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
  for (const module of MODULES) {
    const { outputText } = ts.transpileModule(
      readFileSync(new URL(`../${module}.ts`, import.meta.url), "utf8"),
      {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          rewriteRelativeImportExtensions: true,
          verbatimModuleSyntax: true,
        },
      },
    );
    assets.set(`/${module}.js`, {
      contentType: "text/javascript; charset=utf-8",
      body: outputText,
    });
  }
  return assets;
}
