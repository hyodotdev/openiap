// Writes the web sample page to a folder, for an app that ships it without the sample server (the Windows example's Store build).
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { loadWebAssets } from "../src/server/web-assets.ts";

const out = path.resolve(process.argv[2] ?? "dist");
// The folder is emptied first, so it must not hold the working directory (`.` or a parent).
const fromOut = path.relative(out, process.cwd());
const outside =
  fromOut === ".." ||
  fromOut.startsWith(`..${path.sep}`) ||
  path.isAbsolute(fromOut);
if (!outside) {
  throw new Error(
    `refusing to empty ${out}: it contains the working directory`,
  );
}
rmSync(out, { recursive: true, force: true });
for (const [route, asset] of loadWebAssets()) {
  const file = path.join(out, route === "/" ? "index.html" : route);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, asset.body);
}
console.log(`exported the web sample page to ${out}`);
