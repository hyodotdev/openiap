#!/usr/bin/env node

// Moves openiap-win to its next version, in the manifest and in both lockfiles
// that record it. Run by release-win.yml.

import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  isPrereleaseVersion,
  readPackageVersion,
  validateVersion,
} from "./release-branch-policy.mjs";

const manifest = "packages/win/Cargo.toml";
const lockfiles = [
  "packages/win/Cargo.lock",
  "packages/win/Example/Cargo.lock",
];

/** The version `npm version` would pick for the same choice, with RCs starting at 1. */
export function nextVersion(current, mode, prerelease = false) {
  validateVersion(current, "openiap-win version");
  if (mode === "current") return current;
  const [base, suffix] = current.split("-");
  const [major, minor, patch] = base.split(".").map(Number);
  if (mode === "rc-bump") {
    const rc = suffix?.match(/^rc\.(\d+)$/u)?.[1];
    if (!rc) throw new Error(`${current} is not an rc version`);
    return `${base}-rc.${Number(rc) + 1}`;
  }
  // An RC already carries its target version, so promoting it does not bump again.
  const isPromotion = Boolean(suffix) && !prerelease;
  const next = {
    major: isPromotion && !minor && !patch ? base : `${major + 1}.0.0`,
    minor: isPromotion && !patch ? base : `${major}.${minor + 1}.0`,
    patch: isPromotion ? base : `${major}.${minor}.${patch + 1}`,
  }[mode];
  if (!next) throw new Error(`Unknown version mode '${mode}'`);
  return prerelease ? `${next}-rc.1` : next;
}

function replaceVersion(root, file, pattern, version) {
  const path = resolve(root, file);
  const content = readFileSync(path, "utf8");
  if (!pattern.test(content)) {
    throw new Error(`${file} does not record the openiap-win version`);
  }
  writeFileSync(path, content.replace(pattern, `$1${version}"`));
}

export function writeVersion(version, root = process.cwd()) {
  replaceVersion(root, manifest, /^(version = ")[^"]+"/mu, version);
  for (const lockfile of lockfiles) {
    replaceVersion(
      root,
      lockfile,
      /^(name = "openiap-win"\r?\nversion = ")[^"]+"/mu,
      version,
    );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const [mode, prerelease] = process.argv.slice(2);
    const version = nextVersion(
      readPackageVersion("win", process.cwd()),
      mode,
      prerelease === "true",
    );
    writeVersion(version);
    const output = `version=${version}\nis_prerelease=${isPrereleaseVersion(version)}\n`;
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, output);
    }
    process.stdout.write(output);
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
