#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const prereleaseIdentifier =
  "(?:0|[1-9]\\d*|(?=[0-9A-Za-z-]*[A-Za-z-])[0-9A-Za-z-]+)";
const semverPattern = new RegExp(
  `^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-(${prereleaseIdentifier}(?:\\.${prereleaseIdentifier})*))?(?:\\+([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?$`,
);

// Manifests that have carried the Commerce Protocol version, canonical first.
// Release retries, provenance checks, and SBOM recovery for tags cut before the
// specs/ move read the historical entry.
export const commerceProtocolManifest = {
  path: "specs/commerce-protocol/package.json",
  historicalPaths: ["specs/openiap-kit/package.json"],
};

export const openiapNpmPackages = {
  "client-protocol": {
    name: "@hyodotdev/openiap-client-protocol",
    path: "specs/client/package.json",
    tagPrefix: "openiap-client-protocol",
  },
  "commerce-protocol": {
    name: "@hyodotdev/openiap-commerce-protocol",
    path: commerceProtocolManifest.path,
    tagPrefix: "hyodotdev-openiap-commerce-protocol",
  },
  cli: {
    name: "@hyodotdev/openiap",
    path: "packages/cli/package.json",
    tagPrefix: "openiap",
  },
  web: {
    name: "@hyodotdev/openiap-web",
    path: "packages/web/package.json",
    tagPrefix: "openiap-web",
  },
};

const jsonField = (field) => (content) => JSON.parse(content)[field];
const firstMatch =
  (...patterns) =>
  (content) =>
    patterns
      .map((pattern) => content.match(pattern)?.[1]?.trim())
      .find(Boolean);

// Where each released package keeps its version. `historicalPaths` are older
// manifest locations that release retries and old tags still carry.
function versionSource(label, path, parse, historicalPaths = []) {
  return {
    label,
    path,
    historicalPaths,
    parse,
    read(root = repoRoot) {
      const manifest =
        [path, ...historicalPaths].find((candidate) =>
          existsSync(resolve(root, candidate)),
        ) ?? path;
      const version = parse(readText(root, manifest));
      if (!version) {
        throw new Error(`Unable to read ${label} version from ${manifest}`);
      }
      return version;
    },
  };
}

export const versionSources = {
  ...Object.fromEntries(
    Object.entries(openiapNpmPackages).map(([id, config]) => [
      id,
      versionSource(config.name, config.path, jsonField("version")),
    ]),
  ),
  apple: versionSource(
    "openiap-apple",
    "openiap-versions.json",
    jsonField("apple"),
  ),
  conformance: versionSource(
    "openiap-conformance",
    "packages/conformance/package.json",
    jsonField("version"),
  ),
  "commerce-protocol": versionSource(
    openiapNpmPackages["commerce-protocol"].name,
    commerceProtocolManifest.path,
    jsonField("version"),
    commerceProtocolManifest.historicalPaths,
  ),
  expo: versionSource(
    "expo-iap",
    "libraries/expo-iap/package.json",
    jsonField("version"),
  ),
  crosstive: versionSource(
    "crosstive-iap",
    "libraries/crosstive-iap/modules/iap/package.json",
    jsonField("version"),
  ),
  flutter: versionSource(
    "flutter_inapp_purchase",
    "libraries/flutter_inapp_purchase/pubspec.yaml",
    firstMatch(/^version:\s*([^\s#]+)/m),
  ),
  godot: versionSource(
    "godot-iap",
    "libraries/godot-iap/addons/godot-iap/plugin.cfg",
    firstMatch(/^version="([^"]+)"/m),
  ),
  google: versionSource(
    "openiap-google",
    "openiap-versions.json",
    jsonField("google"),
  ),
  kmp: versionSource(
    "kmp-iap",
    "libraries/kmp-iap/gradle.properties",
    firstMatch(/^libraryVersion=(.+)$/m),
  ),
  // Tags cut before PackageVersion carried <Version>.
  maui: versionSource(
    "OpenIap.Maui",
    "libraries/maui-iap/src/OpenIap.Maui/OpenIap.Maui.csproj",
    firstMatch(
      /<PackageVersion>([^<]+)<\/PackageVersion>/,
      /<Version>([^<]+)<\/Version>/,
    ),
  ),
  "react-native": versionSource(
    "react-native-iap",
    "libraries/react-native-iap/package.json",
    jsonField("version"),
  ),
  win: versionSource(
    "openiap-win",
    "packages/win/Cargo.toml",
    firstMatch(/^version = "([^"]+)"/m),
  ),
};

function readText(root, relativePath) {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function readJson(root, relativePath) {
  return JSON.parse(readText(root, relativePath));
}

/** The registry range a `workspace:^` dependency on one of the npm packages publishes as. */
export function publishedRange(name, range, root = repoRoot) {
  if (!range.startsWith("workspace:")) return range;
  const dependency = Object.values(openiapNpmPackages).find(
    (config) => config.name === name,
  );
  if (range !== "workspace:^" || !dependency) {
    throw new Error(`Unsupported npm dependency '${name}@${range}'`);
  }
  return `^${validateVersion(readJson(root, dependency.path).version, name)}`;
}

/** The validated version a released package declares in its own manifest. */
export function readPackageVersion(packageId, root = repoRoot) {
  const source = versionSources[packageId];
  if (!source) {
    throw new Error(
      `Unknown package '${packageId}'. Expected one of: ${Object.keys(versionSources).join(", ")}`,
    );
  }
  return validateVersion(source.read(root), source.label);
}

export function validateVersion(version, label) {
  const normalizedVersion = String(version ?? "").trim();
  if (!semverPattern.test(normalizedVersion)) {
    throw new Error(`Invalid ${label}: '${normalizedVersion || "(missing)"}'`);
  }
  return normalizedVersion;
}

function parseSemVer(version, label) {
  const normalizedVersion = validateVersion(version, label);
  const match = normalizedVersion.match(semverPattern);
  return {
    major: BigInt(match[1]),
    minor: BigInt(match[2]),
    patch: BigInt(match[3]),
    prerelease: match[4]?.split(".") ?? [],
  };
}

function comparePrereleaseIdentifier(left, right) {
  const leftIsNumeric = /^\d+$/.test(left);
  const rightIsNumeric = /^\d+$/.test(right);
  if (leftIsNumeric && rightIsNumeric) {
    const leftNumber = BigInt(left);
    const rightNumber = BigInt(right);
    return leftNumber < rightNumber ? -1 : leftNumber > rightNumber ? 1 : 0;
  }
  if (leftIsNumeric !== rightIsNumeric) {
    return leftIsNumeric ? -1 : 1;
  }
  return left < right ? -1 : left > right ? 1 : 0;
}

export function compareSemVer(leftVersion, rightVersion) {
  const left = parseSemVer(leftVersion, "left version");
  const right = parseSemVer(rightVersion, "right version");

  for (const key of ["major", "minor", "patch"]) {
    if (left[key] < right[key]) return -1;
    if (left[key] > right[key]) return 1;
  }

  if (left.prerelease.length === 0 || right.prerelease.length === 0) {
    if (left.prerelease.length === right.prerelease.length) return 0;
    return left.prerelease.length === 0 ? 1 : -1;
  }

  const identifierCount = Math.max(
    left.prerelease.length,
    right.prerelease.length,
  );
  for (let index = 0; index < identifierCount; index += 1) {
    const leftIdentifier = left.prerelease[index];
    const rightIdentifier = right.prerelease[index];
    if (leftIdentifier === undefined) return -1;
    if (rightIdentifier === undefined) return 1;
    const comparison = comparePrereleaseIdentifier(
      leftIdentifier,
      rightIdentifier,
    );
    if (comparison !== 0) return comparison;
  }
  return 0;
}

/** The contract's own version, from the package that publishes it. */
export function clientProtocolVersion(root = repoRoot) {
  return validateVersion(
    readJson(root, "specs/client/package.json").version,
    "client protocol version",
  );
}

export function assertClientProtocol(versions, root = repoRoot) {
  const declared = validateVersion(
    versions?.clientProtocol,
    "client protocol version",
  );
  const published = clientProtocolVersion(root);
  if (declared !== published) {
    throw new Error(
      `openiap-versions.json clientProtocol ${declared} must equal ` +
        `specs/client/package.json ${published}`,
    );
  }
  return declared;
}

export function withUpdatedNativeVersion(versions, packageId, targetVersion) {
  if (packageId !== "apple" && packageId !== "google") {
    throw new Error(
      `Only native package versions live in this manifest; expected 'apple' or 'google', got '${packageId}'`,
    );
  }
  const currentVersion = validateVersion(
    versions?.[packageId],
    `${versionSources[packageId].label} current version`,
  );
  const validatedTargetVersion = validateVersion(
    targetVersion,
    `${versionSources[packageId].label} target version`,
  );
  if (compareSemVer(validatedTargetVersion, currentVersion) < 0) {
    throw new Error(
      `${versionSources[packageId].label} target ${validatedTargetVersion} ` +
        `must not be lower than current version ${currentVersion}`,
    );
  }
  const updatedVersions = {
    ...versions,
    [packageId]: validatedTargetVersion,
  };
  return updatedVersions;
}

export function isPrereleaseVersion(version) {
  return String(version).split("+", 1)[0].includes("-");
}

export function normalizeBranch(ref) {
  return String(ref ?? "")
    .replace(/^refs\/heads\//, "")
    .replace(/^origin\//, "");
}

export function resolveReleaseChannel({
  currentVersion,
  prerelease,
  targetVersion,
  versionMode,
}) {
  if (targetVersion) {
    return isPrereleaseVersion(targetVersion) ? "prerelease" : "stable";
  }
  if (versionMode === "current") {
    return isPrereleaseVersion(currentVersion) ? "prerelease" : "stable";
  }
  if (versionMode === "rc-bump" || String(prerelease) === "true") {
    return "prerelease";
  }
  return "stable";
}

export function assertReleaseBranch({ branch, channel, packageLabel }) {
  const normalizedBranch = normalizeBranch(branch);
  const expectedBranch = "main";
  if (normalizedBranch !== expectedBranch) {
    throw new Error(
      `${packageLabel} ${channel} releases must run from '${expectedBranch}', ` +
        `not '${normalizedBranch || "(unknown)"}'`,
    );
  }
  return expectedBranch;
}

export function findPrereleaseVersions(versions) {
  return Object.entries(versions).filter(([, version]) =>
    isPrereleaseVersion(version),
  );
}

function readAllVersions(root = repoRoot) {
  return Object.fromEntries(
    Object.keys(versionSources).map((id) => [id, readPackageVersion(id, root)]),
  );
}

function readVersionManifest(root = repoRoot) {
  return readJson(root, "openiap-versions.json");
}

function writeVersionManifest(versions, root = repoRoot) {
  const versionsPath = resolve(root, "openiap-versions.json");
  const temporaryPath = `${versionsPath}.${process.pid}.tmp`;
  try {
    writeFileSync(temporaryPath, `${JSON.stringify(versions, null, 2)}\n`);
    renameSync(temporaryPath, versionsPath);
  } finally {
    rmSync(temporaryPath, { force: true });
  }
}

export function updateNativeVersion(packageId, targetVersion, root = repoRoot) {
  const updatedVersions = withUpdatedNativeVersion(
    readVersionManifest(root),
    packageId,
    targetVersion,
  );
  writeVersionManifest(updatedVersions, root);
  return updatedVersions;
}

// What each published package ships. A change here needs a release card
// (audit-release-notes.mjs), and a framework library release waits until the
// native packages have released theirs (native-gate below). Manifests stay out
// so dependency bumps pass.
export const publishedSources = {
  google: [
    /^packages\/google\/openiap\/src\/(main|play|horizon|amazon)\//,
    /^packages\/google\/openiap\/(build\.gradle\.kts|consumer-rules[\w-]*\.pro)$/,
    // openiap-core ships its own manifest, keep rules, and build script; its
    // classes come from openiap/src/main, already listed above.
    /^packages\/google\/core\/src\/main\//,
    /^packages\/google\/core\/(build\.gradle\.kts|consumer-rules[\w-]*\.pro)$/,
    // The google release also publishes the openiap-conformance artifact.
    /^packages\/conformance\/android\/src\/main\//,
    /^packages\/conformance\/android\/build\.gradle\.kts$/,
    /^packages\/google\/gradle\/[^/]+\.gradle$/,
    /^packages\/google\/gradle-plugin\/(src\/main\/|build\.gradle\.kts$)/,
  ],
  apple: [
    /^packages\/apple\/Sources\//,
    /^packages\/apple\/(Package\.swift|openiap\.podspec)$/,
    // Every Apple tag ships the OpenIapConformance product too.
    /^packages\/conformance\/apple\/Sources\//,
    // SwiftPM and CocoaPods git sources resolve openiap-apple from the root.
    /^(Package\.swift|openiap\.podspec)$/,
  ],
  "client-protocol": [
    /^specs\/client\/(generated\/|schema\/[^/]+\.graphql$|src\/(kit-api|purchase-flow|purchase-flow-core|purchase-flow-confirmers)\.ts$)/,
  ],
  "commerce-protocol": [
    /^specs\/commerce-protocol\/(schema|generated|src|conformance|vectors)\//,
  ],
  cli: [/^packages\/cli\/(src|bin)\//],
  // The rest of src/ is the example page, desktop client, and sample server.
  web: [
    /^packages\/web\/src\/(index\.ts$|core\/|server\/(?!(main|web-assets)\.ts$))/,
  ],
  win: [/^packages\/win\/src\//],
  "react-native": [
    /^libraries\/react-native-iap\/(src|ios|android\/src\/main)\//,
    /^libraries\/react-native-iap\/(android\/([^/]+\.gradle|consumer-rules[\w-]*\.pro|CMakeLists\.txt)|NitroIap\.podspec|nitro\.json)$/,
  ],
  expo: [
    /^libraries\/expo-iap\/(src|ios|onside|plugin\/src|android\/src\/main)\//,
    /^libraries\/expo-iap\/(android\/[^/]+\.gradle|app\.plugin\.js|expo-module\.config\.json)$/,
  ],
  crosstive: [
    /^libraries\/crosstive-iap\/modules\/iap\/(lib|src|types|generated|ios|android)\//,
    /^libraries\/crosstive-iap\/modules\/iap\/(CrosstiveIap\.podspec|Package\.swift|crosstive-module\.json|react-native\.config\.js|spec\.ir\.json)$/,
  ],
  flutter: [
    /^libraries\/flutter_inapp_purchase\/(lib|ios|macos|android\/src\/(main|none|store))\//,
    /^libraries\/flutter_inapp_purchase\/android\/[^/]+\.gradle$/,
  ],
  godot: [
    /^libraries\/godot-iap\/(addons\/godot-iap|android\/src\/main|ios-gdextension)\//,
    /^libraries\/godot-iap\/android\/[^/]+\.gradle\.kts$/,
    // The release zip carries the embed fix, and the .gdap is written from this script.
    /^libraries\/godot-iap\/scripts\/(fix_ios_embed|write-gdap)\.sh$/,
  ],
  kmp: [
    /^libraries\/kmp-iap\/library\/src\/(commonMain|androidMain|iosMain)\//,
    /^libraries\/kmp-iap\/library\/(build\.gradle\.kts|consumer-rules[\w-]*\.pro)$/,
  ],
  maui: [
    /^libraries\/maui-iap\/(src|android\/openiap)\//,
    /^libraries\/maui-iap\/android\/[^/]+\.gradle\.kts$/,
  ],
};

const isTest = (file) =>
  /(^|\/)(__tests__|__mocks__|[Tt]ests?)\//.test(file) ||
  /\.(test|spec)\.[^./]+$/.test(file);

export function shipsIn(packageId, file) {
  return (
    !isTest(file) &&
    publishedSources[packageId].some((pattern) => pattern.test(file))
  );
}

export function shipsInAnyPackage(file) {
  return Object.keys(publishedSources).some((packageId) =>
    shipsIn(packageId, file),
  );
}

// Framework libraries pin the released native packages, so a library released
// while one of them has unreleased source ships without that change (an Expo
// release once went out 93 minutes before the natives it needed). `roots`
// only narrows the log; publishedSources decides what counts.
export const nativeReleaseGates = {
  google: {
    tag: (version) => `google-${version}`,
    roots: ["packages/google", "packages/conformance/android"],
  },
  apple: {
    tag: (version) => version,
    roots: [
      "packages/apple",
      "packages/conformance/apple",
      "Package.swift",
      "openiap.podspec",
    ],
  },
};

// The tags the framework library release workflows cut.
export const libraryReleaseTags = {
  "react-native": (version) => `react-native-iap-${version}`,
  expo: (version) => `expo-iap-${version}`,
  crosstive: (version) => `crosstive-iap-${version}`,
  flutter: (version) => `flutter-iap-${version}`,
  godot: (version) => `godot-iap-${version}`,
  kmp: (version) => `kmp-iap-${version}`,
  maui: (version) => `maui-iap-${version}`,
};

// openiap-win pins no native package, so no gate waits for one.
export const winReleaseTag = (version) => `openiap-win-${version}`;

// openiap-web publishes the Client Protocol's types and depends on its release.
export const webReleaseGates = {
  "client-protocol": {
    tag: (version) =>
      `${openiapNpmPackages["client-protocol"].tagPrefix}-${version}`,
    roots: ["specs/client"],
  },
};

function runGit(args, root = repoRoot) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" });
}

// Source commits since each native package's release tag; version bumps excluded.
// A native also counts as unreleased while its tag embeds a Client Protocol that
// is missing or differs from main's: a protocol release only moves the manifest
// (in a chore(release) commit), yet both natives build that version in.
export function findUnreleasedNativeChanges(
  versions,
  { git = runGit, gates = nativeReleaseGates } = {},
) {
  const pending = [];
  for (const [id, gate] of Object.entries(gates)) {
    const tag = gate.tag(versions[id]);
    let log;
    try {
      log = git([
        "log",
        "--format=%x00%h %s",
        "--name-only",
        `${tag}..HEAD`,
        "--",
        ...gate.roots,
      ]);
    } catch {
      throw new Error(
        `Cannot compare with release tag '${tag}'; check out with full history and tags (fetch-depth: 0)`,
      );
    }
    const commits = log
      .split("\0")
      .map((entry) => entry.split("\n").filter(Boolean))
      .filter(
        ([subject, ...files]) =>
          subject &&
          !/^\S+ chore\(release\):/.test(subject) &&
          files.some((file) => shipsIn(id, file)),
      )
      .map(([subject]) => subject);
    const embedded = clientProtocolAt(git, tag);
    if (embedded === undefined || embedded !== versions.clientProtocol) {
      commits.push(
        `embeds Client Protocol ${embedded ?? "(none)"}, main pins ${versions.clientProtocol ?? "(none)"}`,
      );
    }
    if (commits.length > 0) {
      pending.push({ label: versionSources[id].label, tag, commits });
    }
  }
  return pending;
}

function clientProtocolAt(git, tag) {
  try {
    return JSON.parse(git(["show", `${tag}:openiap-versions.json`]))
      .clientProtocol;
  } catch {
    return undefined;
  }
}

const describePending = (pending) =>
  pending
    .map(
      ({ label, tag, commits }) =>
        `${label} since ${tag}: ${commits.join("; ")}`,
    )
    .join(" | ");

export function assertNativesReleased(versions, options) {
  const pending = findUnreleasedNativeChanges(versions, options);
  if (pending.length === 0) return;
  throw new Error(
    `Native gate: release the native packages first, or rerun with allow_unreleased_native when this library must not wait. ${describePending(pending)}`,
  );
}

export function assertClientProtocolReleased(versions, options) {
  const pending = findUnreleasedNativeChanges(
    { ...versions, "client-protocol": versions.clientProtocol },
    { ...options, gates: webReleaseGates },
  );
  if (pending.length === 0) return;
  throw new Error(
    `Client Protocol gate: release the Client Protocol before openiap-web. ${describePending(pending)}`,
  );
}

function runGuard(args) {
  const [packageId, versionMode, prerelease, branch, targetVersion = ""] = args;
  const currentVersion = readPackageVersion(packageId);
  const source = versionSources[packageId];
  if (!versionMode || !branch) {
    throw new Error(
      "Usage: release-branch-policy.mjs guard <package> <version-mode> <prerelease> <branch> [target-version]",
    );
  }

  assertClientProtocol(readVersionManifest());
  if (Object.hasOwn(openiapNpmPackages, packageId)) {
    if (
      !["current", "patch", "minor", "major", "rc-bump", "exact"].includes(
        versionMode,
      )
    ) {
      throw new Error(`Unknown npm version mode '${versionMode}'`);
    }
    if ((versionMode === "exact") !== Boolean(targetVersion)) {
      throw new Error(
        "An exact release requires target-version; other modes must omit it",
      );
    }
  }
  if (packageId === "conformance") {
    throw new Error("The standalone conformance npm package is retired");
  }
  if (versionMode === "current" && currentVersion === "0.0.0") {
    throw new Error(
      `${source.label} 0.0.0 is a placeholder; choose patch for the first release`,
    );
  }
  const validatedTargetVersion = targetVersion
    ? validateVersion(targetVersion, `${source.label} target version`)
    : "";
  const channel = resolveReleaseChannel({
    currentVersion,
    prerelease,
    targetVersion: validatedTargetVersion,
    versionMode,
  });
  const expectedBranch = assertReleaseBranch({
    branch,
    channel,
    packageLabel: source.label,
  });

  console.log(
    `Release branch policy: ${source.label} ${channel} release on '${expectedBranch}' ` +
      `(current ${currentVersion})`,
  );
}

// Why a library release may skip the native gate, or null when it may not.
export function nativeGateSkipReason(
  library,
  versionMode,
  prerelease,
  { root = repoRoot, git = runGit } = {},
) {
  const releaseTag = libraryReleaseTags[library];
  if (!releaseTag) {
    throw new Error(
      `Unknown framework library '${library}'. Expected one of: ${Object.keys(libraryReleaseTags).join(", ")}`,
    );
  }
  if (versionMode === "rc-bump" || String(prerelease) === "true") {
    return "a prerelease may precede the native packages";
  }
  if (versionMode !== "current") return null;
  // version=current without its tag is a first release, so it is gated too.
  const tag = releaseTag(versionSources[library].read(root));
  return hasReleaseTag(tag, { root, git })
    ? `${tag} exists, so this republishes it`
    : null;
}

// Needs a checkout that fetched tags; a shallow one reads every tag as missing.
export function hasReleaseTag(tag, { root = repoRoot, git = runGit } = {}) {
  try {
    git(["rev-parse", "--verify", "--quiet", `refs/tags/${tag}`], root);
    return true;
  } catch {
    return false;
  }
}

// Run once per framework library release, from a full-history checkout.
function runNativeGate(args) {
  const [library, versionMode, prerelease] = args;
  if (!library || !versionMode) {
    throw new Error(
      "Usage: release-branch-policy.mjs native-gate <library> <version-mode> <prerelease>",
    );
  }
  const skipReason = nativeGateSkipReason(library, versionMode, prerelease);
  if (skipReason) {
    console.log(`Native gate: not needed; ${skipReason}.`);
    return;
  }
  if (process.env.OPENIAP_ALLOW_UNRELEASED_NATIVE === "true") {
    console.log("::warning::Native gate skipped by allow_unreleased_native.");
    return;
  }
  assertNativesReleased(readVersionManifest());
  console.log(
    "Native gate: openiap-google and openiap-apple have no unreleased source changes and embed main's Client Protocol.",
  );
}

// Run before an openiap-web release, from a full-history checkout.
function runClientProtocolGate([versionMode]) {
  if (!versionMode) {
    throw new Error(
      "Usage: release-branch-policy.mjs client-protocol-gate <version-mode>",
    );
  }
  const tag = `${openiapNpmPackages.web.tagPrefix}-${readPackageVersion("web")}`;
  if (versionMode === "current" && hasReleaseTag(tag)) {
    console.log(
      `Client Protocol gate: not needed; ${tag} exists, so this republishes it.`,
    );
    return;
  }
  assertClientProtocolReleased(readVersionManifest());
  console.log(
    "Client Protocol gate: the Client Protocol has no unreleased source changes.",
  );
}

function runAssertClientProtocol() {
  const version = assertClientProtocol(readVersionManifest());
  console.log(`Release version policy: client protocol ${version}.`);
}

function runUpdateNative(args) {
  const [packageId, targetVersion] = args;
  if (!packageId || !targetVersion) {
    throw new Error(
      "Usage: release-branch-policy.mjs update-native <apple|google> <target-version>",
    );
  }
  const updatedVersions = updateNativeVersion(packageId, targetVersion);
  console.log(
    `Updated ${versionSources[packageId].label} to ${updatedVersions[packageId]}.`,
  );
}

function runAudit(args) {
  if (args.length) throw new Error("Usage: release-branch-policy.mjs audit");
  assertClientProtocol(readVersionManifest());
  const versions = readAllVersions();
  console.log(
    `Release metadata audit: versions are valid and synchronized; ${findPrereleaseVersions(versions).length} prerelease package(s).`,
  );
}

function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === "assert-client-protocol") {
    runAssertClientProtocol();
    return;
  }
  if (command === "guard") {
    runGuard(args);
    return;
  }
  if (command === "native-gate") {
    runNativeGate(args);
    return;
  }
  if (command === "client-protocol-gate") {
    runClientProtocolGate(args);
    return;
  }
  if (command === "update-native") {
    runUpdateNative(args);
    return;
  }
  if (command === "audit") {
    runAudit(args);
    return;
  }
  throw new Error(
    "Usage: release-branch-policy.mjs <assert-client-protocol|audit|client-protocol-gate|guard|native-gate|update-native> [arguments]",
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
