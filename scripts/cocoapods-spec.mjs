#!/usr/bin/env node
// Adds a JSON podspec to the CocoaPods CDN source openiap.dev serves, since Trunk is read-only.
// Usage: node scripts/cocoapods-spec.mjs <podspec.json> [source-dir]
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SOURCE_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../packages/docs/public/cocoapods",
);

// CocoaPods-version.yml sets prefix_lengths to 1, 1, 1: three md5 hex digits of the pod name.
export function shard(name) {
  return [...createHash("md5").update(name).digest("hex").slice(0, 3)];
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Writes the spec and lists its version once; a published version never changes. */
export function addPodspec(json, sourceDir = SOURCE_DIR) {
  const { name, version } = JSON.parse(json);
  if (!name || !version) throw new Error("podspec needs a name and a version");
  const parts = shard(name);
  const specPath = join(
    sourceDir,
    "Specs",
    ...parts,
    name,
    version,
    `${name}.podspec.json`,
  );
  if (existsSync(specPath)) {
    // Compare canonical JSON so formatting or key order alone never blocks a rerun.
    const same =
      canonical(JSON.parse(readFileSync(specPath, "utf8"))) ===
      canonical(JSON.parse(json));
    if (!same) {
      throw new Error(
        `${name} ${version} is already published with different content`,
      );
    }
  } else {
    mkdirSync(dirname(specPath), { recursive: true });
    writeFileSync(specPath, json);
  }

  const indexPath = join(sourceDir, `all_pods_versions_${parts.join("_")}.txt`);
  const lines = existsSync(indexPath)
    ? readFileSync(indexPath, "utf8").split("\n").filter(Boolean)
    : [];
  const at = lines.findIndex((line) => line.split("/")[0] === name);
  const versions = at === -1 ? [] : lines[at].split("/").slice(1);
  if (!versions.includes(version)) {
    const line = [name, ...versions, version].join("/");
    if (at === -1) lines.push(line);
    else lines[at] = line;
    writeFileSync(indexPath, `${lines.join("\n")}\n`);
  }
  return specPath;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file, sourceDir] = process.argv.slice(2);
  if (!file) {
    console.error(
      "Usage: node scripts/cocoapods-spec.mjs <podspec.json> [source-dir]",
    );
    process.exit(1);
  }
  console.log(addPodspec(readFileSync(file, "utf8"), sourceDir));
}
