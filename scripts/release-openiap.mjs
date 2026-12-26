#!/usr/bin/env node

import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertClientProtocol,
  openiapNpmPackages,
  publishedRange,
  validateVersion,
} from "./release-branch-policy.mjs";

export function releasePackage(packageId, root = process.cwd()) {
  if (!Object.hasOwn(openiapNpmPackages, packageId)) {
    throw new Error(`Unknown OpenIAP npm package '${packageId}'`);
  }
  const config = openiapNpmPackages[packageId];
  const manifest = JSON.parse(readFileSync(resolve(root, config.path), "utf8"));
  if (manifest.name !== config.name || manifest.private) {
    throw new Error(`${config.path} must publish ${config.name}`);
  }
  const version = validateVersion(manifest.version, config.name);
  // Publishing the Client Protocol moves the version every consumer reads, so
  // the mirror must already match the manifest this release publishes.
  if (packageId === "client-protocol") {
    const versions = JSON.parse(
      readFileSync(resolve(root, "openiap-versions.json"), "utf8"),
    );
    assertClientProtocol(versions, root);
  }
  return { ...config, directory: dirname(config.path), version };
}

/** npm publishes `workspace:` ranges verbatim, so CI rewrites them in its checkout first. */
export function resolveWorkspaceRanges(packageId, root = process.cwd()) {
  const manifestPath = resolve(root, releasePackage(packageId, root).path);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  for (const [name, range] of Object.entries(manifest.dependencies ?? {})) {
    manifest.dependencies[name] = publishedRange(name, range, root);
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest.dependencies ?? {};
}

function main([packageId, command]) {
  if (command === "resolve-workspace") {
    console.log(JSON.stringify(resolveWorkspaceRanges(packageId)));
    return;
  }
  if (command) throw new Error(`Unknown command '${command}'`);
  const config = releasePackage(packageId);
  const values = {
    PACKAGE_NAME: config.name,
    PACKAGE_DIR: config.directory,
    PACKAGE_MANIFEST: config.path,
    TAG_PREFIX: config.tagPrefix,
  };
  const output =
    Object.entries(values)
      .map(([key, value]) => `${key}=${value}`)
      .join("\n") + "\n";
  if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, output);
  process.stdout.write(output);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
