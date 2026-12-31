#!/usr/bin/env node
// Waits until the registries serve the native versions openiap-versions.json
// pins. A native release pushes its version before Maven Central serves it or
// its Swift package tag exists, and can fail in between, so CI jobs that
// resolve a pin from a registry and library releases that ship one wait here.
// `--root` reads the pins of another checkout, such as a release tag.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  readPackageVersion,
  validateVersion,
} from "../release-branch-policy.mjs";

const USAGE =
  "Usage: wait-for-openiap-natives.mjs [--root <checkout>] <google|apple-swiftpm>...";
const MAVEN = "https://repo1.maven.org/maven2";
// Google copies this from Central, a day or more late: a hit proves a version
// is published, a miss proves nothing. CI's Gradle builds read it too.
const MAVEN_MIRROR =
  "https://maven-central.storage-download.googleapis.com/maven2";
const pom = (artifact) => {
  const path = (version) =>
    `io/github/hyochan/openiap/${artifact}/${version}/${artifact}-${version}.pom`;
  return {
    name: `Maven Central ${artifact}`,
    url: (version) => `${MAVEN}/${path(version)}`,
    mirrorUrl: (version) => `${MAVEN_MIRROR}/${path(version)}`,
  };
};

// What a published library makes its consumers resolve for each native.
const REGISTRIES = {
  google: [
    "openiap-core",
    "openiap-google",
    "openiap-google-horizon",
    "openiap-google-amazon",
    // The KMP guide applies the store plugin at the google version.
    "openiap-gradle-plugin",
    "io.github.hyochan.openiap.gradle.plugin",
  ].map(pom),
  // React Native, Expo and Flutter resolve OpenIAP as a Swift package tag.
  "apple-swiftpm": [
    {
      name: "Swift package OpenIAP",
      url: (version) =>
        `https://raw.githubusercontent.com/hyodotdev/openiap/${version}/Package.swift`,
    },
  ],
};
// The pin each channel reads from openiap-versions.json.
const PINS = { google: "google", "apple-swiftpm": "apple" };

// Retry-After is either seconds or an HTTP date.
function retryAfterMs(response, now) {
  const value = response.headers.get("retry-after");
  if (!value) return 0;
  const ms = /^\d+$/u.test(value)
    ? Number(value) * 1000
    : Date.parse(value) - now;
  return Math.max(ms, 0) || 0;
}

export async function waitForOpenIapNatives(
  pins,
  {
    fetchImpl = fetch,
    sleep = (ms) => new Promise((done) => setTimeout(done, ms)),
    now = Date.now,
    timeoutMs = 45 * 60 * 1000,
    intervalMs = 30 * 1000,
    rateLimitMs = 10 * 60 * 1000,
    log = console.log,
  } = {},
) {
  let checks = Object.entries(pins).flatMap(([native, pinned]) => {
    if (!Object.hasOwn(REGISTRIES, native))
      throw new Error(
        `Unknown native '${native}'; expected google or apple-swiftpm`,
      );
    const version = validateVersion(pinned, `openiap-${PINS[native]} version`);
    return REGISTRIES[native].map(({ name, url, mirrorUrl }) => ({
      label: `${name} ${version}`,
      url: url(version),
      mirrorUrl: mirrorUrl?.(version),
    }));
  });
  const head = (url) =>
    fetchImpl(url, { method: "HEAD", signal: AbortSignal.timeout(15_000) });
  const deadline = now() + timeoutMs;
  let limitedSince;
  let backoffMs;
  for (;;) {
    const missing = [];
    // How long each rate-limited registry asked us to wait.
    const limits = [];
    for (const check of checks) {
      const { url, mirrorUrl } = check;
      let status;
      try {
        const response = await head(url);
        if (response.ok) continue;
        status = `HTTP ${response.status}`;
        if (response.status === 429) {
          // Only a 429 asks the mirror: a 404 is Central's own answer.
          if (mirrorUrl && (await head(mirrorUrl).catch(() => null))?.ok)
            continue;
          limits.push(retryAfterMs(response, now()));
        }
      } catch (error) {
        status = error.cause?.code ?? error.name ?? "fetch failed";
      }
      missing.push({ ...check, status });
    }
    if (missing.length === 0) return;
    // A published version stays published, so ask only for the rest.
    checks = missing;
    const summary = missing
      .map(({ label, status }) => `${label} (${status})`)
      .join(", ");
    let delayMs = intervalMs;
    if (limits.length > 0) {
      limitedSince ??= now();
      backoffMs = backoffMs ? backoffMs * 2 : intervalMs;
      const leftMs = Math.min(limitedSince + rateLimitMs, deadline) - now();
      const askedMs = Math.max(...limits);
      if (leftMs <= 0 || askedMs > leftMs)
        throw new Error(
          `Rate limited, so publication is unconfirmed; rerun on another runner: ${summary}`,
        );
      delayMs = Math.min(Math.max(backoffMs, askedMs), leftMs);
    } else {
      limitedSince = undefined;
      backoffMs = undefined;
      if (now() >= deadline) throw new Error(`Still not published: ${summary}`);
    }
    log(`Waiting ${Math.ceil(delayMs / 1000)}s for ${summary}`);
    await sleep(delayMs);
  }
}

export async function main(args, options) {
  const { values, positionals: natives } = parseArgs({
    args,
    options: { root: { type: "string" } },
    allowPositionals: true,
  });
  if (
    natives.length === 0 ||
    natives.some((native) => !Object.hasOwn(REGISTRIES, native))
  )
    throw new Error(USAGE);
  const pins = Object.fromEntries(
    natives.map((native) => [
      native,
      readPackageVersion(PINS[native], values.root),
    ]),
  );
  await waitForOpenIapNatives(pins, options);
  return `Published: ${natives.map((native) => `openiap-${PINS[native]} ${pins[native]}${native === "apple-swiftpm" ? " (Swift package)" : ""}`).join(", ")}.`;
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  console.log(await main(process.argv.slice(2)));
}
