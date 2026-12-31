import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { parse as parseYaml } from "yaml";
import { fileURLToPath } from "node:url";
import { isolateGitEnvironment } from "./git-test-environment.mjs";

import {
  assertClientProtocol,
  assertClientProtocolReleased,
  assertNativesReleased,
  findUnreleasedNativeChanges,
  libraryReleaseTags,
  nativeGateSkipReason,
  nativeReleaseGates,
  assertReleaseBranch,
  publishedRange,
  readPackageVersion,
  compareSemVer,
  findPrereleaseVersions,
  isPrereleaseVersion,
  clientProtocolVersion,
  shipsIn,
  shipsInAnyPackage,
  versionSources,
  normalizeBranch,
  resolveReleaseChannel,
  updateNativeVersion,
  validateVersion,
  withUpdatedNativeVersion,
} from "./release-branch-policy.mjs";
import {
  assertReleaseTag,
  historicalNextArchive,
} from "./assert-release-tag.mjs";
import { findUnnotedSourceChanges } from "./audit-release-notes.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const releaseWorkflows = {
  apple: { filename: "release-apple.yml", guardedJobs: 1 },
  openiap: { filename: "release-openiap.yml", guardedJobs: 1 },
  expo: { filename: "release-expo.yml", guardedJobs: 2 },
  crosstive: { filename: "release-crosstive.yml", guardedJobs: 2 },
  flutter: { filename: "release-flutter.yml", guardedJobs: 2 },
  godot: { filename: "release-godot.yml", guardedJobs: 2 },
  google: { filename: "release-google.yml", guardedJobs: 1 },
  kmp: { filename: "release-kmp.yml", guardedJobs: 2 },
  maui: { filename: "release-maui.yml", guardedJobs: 3 },
  "react-native": {
    filename: "release-react-native.yml",
    guardedJobs: 2,
  },
  win: { filename: "release-win.yml", guardedJobs: 2 },
};

const frameworkCiWorkflows = [
  "ci-expo-iap.yml",
  "ci-crosstive-iap.yml",
  "ci-flutter-inapp-purchase.yml",
  "ci-godot-iap.yml",
  "ci-kmp-iap.yml",
  "ci-maui-iap.yml",
  "ci-react-native-iap.yml",
];

test("Godot dependency download changes trigger Godot CI", () => {
  const workflow = readWorkflow("ci-godot-iap.yml");
  const triggerSection = workflow.slice(0, workflow.indexOf("permissions:"));
  assert.equal(
    (triggerSection.match(/scripts\/fetch-godot-lib\.sh/gu) ?? []).length,
    2,
  );
});

test("Gradle wrappers pin distributions and validate tracked jars", () => {
  const expectedDistributionDigests = new Map([
    [
      "gradle-9.3.0-all.zip",
      "046f36af261f2c6ed09eef06bf25b93d1f20d5220991bb8a3f08fd5fb6f6629a",
    ],
    [
      "gradle-9.3.0-bin.zip",
      "0d585f69da091fc5b2beced877feab55a3064d43b8a1d46aeb07996b0915e0e0",
    ],
    [
      "gradle-9.3.1-bin.zip",
      "b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06",
    ],
  ]);
  const wrappers = execFileSync(
    "git",
    ["ls-files", "*gradle/wrapper/gradle-wrapper.properties"],
    { cwd: repoRoot, encoding: "utf8" },
  )
    .trim()
    .split("\n")
    .filter(Boolean);

  assert.equal(wrappers.length, 7);
  for (const wrapper of wrappers) {
    const properties = readFileSync(resolve(repoRoot, wrapper), "utf8");
    const asset = properties.match(/gradle-[\d.]+-(?:all|bin)\.zip/u)?.[0];
    assert.ok(asset, wrapper);
    assert.equal(
      properties.match(/^distributionSha256Sum=(\w+)$/mu)?.[1],
      expectedDistributionDigests.get(asset),
      wrapper,
    );
  }

  const ci = readWorkflow("ci.yml");
  assert.match(ci, /gradle\/actions\/wrapper-validation@[a-f0-9]{40} # v6/u);
  assert.match(ci, /min-wrapper-count: 7/u);

  const makefile = readFileSync(
    resolve(repoRoot, "libraries/godot-iap/Makefile"),
    "utf8",
  );
  assert.match(
    makefile,
    /GRADLE_WRAPPER_SHA256 := d3b261c2820e9e3d8d639ed084900f11f4a86050a8f83342ade7b6bc9b0d2bdd/u,
  );
  assert.match(makefile, /shasum -a 256 -c -/u);
  assert.doesNotMatch(
    makefile,
    /gradle-wrapper\.jar";|gradle\/v[\d.]+\/gradle\/wrapper/u,
  );
});

test("Ruby dependencies are locked and installed frozen", () => {
  const gemfile = readFileSync(
    resolve(repoRoot, "libraries/react-native-iap/example/Gemfile"),
    "utf8",
  );
  const lockfile = readFileSync(
    resolve(repoRoot, "libraries/react-native-iap/example/Gemfile.lock"),
    "utf8",
  );
  assert.match(gemfile, /^ruby ">= 3\.3\.0"$/mu);
  assert.match(gemfile, /^gem 'activesupport', '>= 7\.2\.3\.1', '< 8'$/mu);
  assert.match(gemfile, /^gem 'concurrent-ruby', '>= 1\.3\.7', '< 2'$/mu);
  const activeSupport = lockfile.match(
    /^    activesupport \(([^)]+)\)$/mu,
  )?.[1];
  const concurrentRuby = lockfile.match(
    /^    concurrent-ruby \(([^)]+)\)$/mu,
  )?.[1];
  assert.ok(activeSupport);
  assert.ok(concurrentRuby);
  assert.ok(
    activeSupport.localeCompare("7.2.3.1", undefined, { numeric: true }) >= 0,
  );
  assert.ok(
    concurrentRuby.localeCompare("1.3.7", undefined, { numeric: true }) >= 0,
  );

  const rubyAction = readFileSync(
    resolve(repoRoot, ".github/actions/setup-ruby/action.yml"),
    "utf8",
  );
  assert.match(rubyAction, /ruby\/setup-ruby@[a-f0-9]{40} # v1/u);
  assert.match(rubyAction, /ruby-version: "3\.3"/u);

  const example = "libraries/react-native-iap/example";
  for (const [filename, installStep, directory] of [
    ["ci.yml", "Verify Ruby locks", example],
    ["ci-react-native-iap.yml", "Install Ruby dependencies", example],
    ["release-react-native.yml", "Install Ruby dependencies", example],
    ["release-apple.yml", "Install CocoaPods", null],
    ["codeql.yml", "scripts/ci/swift-analysis.sh", example],
  ]) {
    const workflow = readWorkflow(filename);
    const setup = extractNamedStep(workflow, "Setup Ruby").source;
    const install = installStep.endsWith(".sh")
      ? readFileSync(resolve(repoRoot, installStep), "utf8").match(
          /^prepare_react_native\(\) \{$[\s\S]*?^\}$/mu,
        )?.[0]
      : extractNamedStep(workflow, installStep).source;
    assert.match(setup, /uses: \.\/\.github\/actions\/setup-ruby/u);
    if (directory) {
      assert.ok(setup.includes(`working-directory: ${directory}`), filename);
    }
    assert.match(install, /BUNDLE_FROZEN=true bundle install/u);
  }

  // The Apple release owns its CocoaPods lock; an example bump cannot move it.
  assert.match(
    readFileSync(resolve(repoRoot, "packages/apple/Gemfile"), "utf8"),
    /^gem 'cocoapods', '\d+\.\d+\.\d+'$/mu,
  );
  const dependabot = readFileSync(
    resolve(repoRoot, ".github/dependabot.yml"),
    "utf8",
  );
  const lockCheck = extractNamedStep(
    readWorkflow("ci.yml"),
    "Verify Ruby locks",
  ).source;
  for (const directory of [example, "packages/apple"]) {
    assert.ok(lockCheck.includes(directory), directory);
    assert.ok(dependabot.includes(`directory: "/${directory}"`), directory);
  }
});

test("Godot verifies the exact SwiftGodot commit before building it", () => {
  const makefile = readFileSync(
    resolve(repoRoot, "libraries/godot-iap/Makefile"),
    "utf8",
  );
  assert.match(
    makefile,
    /^SWIFT_GODOT_COMMIT \?= 2b0e39dc1c23454408f83c0a83ddf9c2516624c0$/mu,
  );
  assert.ok(
    (makefile.match(/actual_commit.*SWIFT_GODOT_COMMIT/gu) ?? []).length >= 2,
    "new and existing SwiftGodot checkouts must verify the exact commit",
  );
});

test("Godot local setup uses the checksum-pinned download helper", () => {
  const makefile = readFileSync(
    resolve(repoRoot, "libraries/godot-iap/Makefile"),
    "utf8",
  );
  const helper = readFileSync(
    resolve(repoRoot, "scripts/fetch-godot-lib.sh"),
    "utf8",
  );

  assert.match(makefile, /scripts\/fetch-godot-lib\.sh/u);
  assert.match(makefile, /"\$\(GODOT_VERSION\)-stable"/u);
  assert.doesNotMatch(makefile, /GODOT_LIB_URL|curl .*godot-lib/u);
  assert.match(helper, /shasum -a 256 -c -/u);
  assert.match(helper, /Verified existing \$asset/u);
});

function readWorkflow(filename) {
  return readFileSync(resolve(repoRoot, ".github/workflows", filename), "utf8");
}

test("release version commits use package@version subjects", () => {
  for (const [filename, subject] of [
    ["release-apple.yml", "openiap-apple@$VERSION"],
    ["release-google.yml", "openiap-google@$VERSION"],
    ["release-react-native.yml", "react-native-iap@${NEW_VERSION}"],
    ["release-expo.yml", "expo-iap@${NEW_VERSION}"],
    ["release-crosstive.yml", "crosstive-iap@${NEW_VERSION}"],
    ["release-flutter.yml", "flutter_inapp_purchase@${NEW_VERSION}"],
    ["release-godot.yml", "godot-iap@$VERSION"],
    ["release-kmp.yml", "kmp-iap@$VERSION"],
    ["release-maui.yml", "maui-iap@$VERSION"],
    ["release-openiap.yml", "$PACKAGE_NAME@$VERSION"],
    ["release-win.yml", "openiap-win@$VERSION"],
  ]) {
    const expectedCommit = `git commit -m "chore(release): ${subject}"`;
    const versionCommits = readWorkflow(filename)
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith('git commit -m "chore(release):'));
    assert.ok(
      versionCommits.some(
        (line) =>
          line.replace(/( --allow-empty)?( --no-verify)?$/u, "") ===
          expectedCommit,
      ),
      `${filename} must use the canonical release commit subject`,
    );
    assert.equal(versionCommits.length, 1, filename);
  }
});

function extractRunBlockContaining(workflow, marker) {
  const lines = workflow.split("\n");
  const markerIndex = lines.findIndex((line) => line.includes(marker));
  assert.notEqual(markerIndex, -1, `missing run-block marker: ${marker}`);

  let runIndex = markerIndex;
  while (runIndex >= 0 && !/^\s*run:\s*\|\s*$/.test(lines[runIndex])) {
    runIndex -= 1;
  }
  assert.notEqual(runIndex, -1, `missing run block for: ${marker}`);

  const runIndent = lines[runIndex].match(/^\s*/)[0].length;
  let endIndex = runIndex + 1;
  while (endIndex < lines.length) {
    const line = lines[endIndex];
    if (line.trim() !== "" && line.match(/^\s*/)[0].length <= runIndent) {
      break;
    }
    endIndex += 1;
  }
  return lines.slice(runIndex, endIndex).join("\n");
}

function extractNamedStep(workflow, name) {
  const lines = workflow.split("\n");
  const startIndex = lines.findIndex(
    (line) => line.trim() === `- name: ${name}`,
  );
  assert.notEqual(startIndex, -1, `missing workflow step: ${name}`);

  const stepIndent = lines[startIndex].match(/^\s*/)[0].length;
  let endIndex = startIndex + 1;
  while (endIndex < lines.length) {
    const line = lines[endIndex];
    if (
      line.trim() !== "" &&
      line.match(/^\s*/)[0].length === stepIndent &&
      line.trim().startsWith("- ")
    ) {
      break;
    }
    endIndex += 1;
  }
  return {
    endIndex,
    source: lines.slice(startIndex, endIndex).join("\n"),
    startIndex,
  };
}

function findExecutableLineIndex(source, pattern, startIndex = 0) {
  return source.split("\n").findIndex((line, index) => {
    if (index < startIndex || line.trimStart().startsWith("#")) return false;
    return pattern.test(line);
  });
}

function extractAppleExistingTagBranches(source) {
  const lines = source.split("\n");
  const bareStart = lines.findIndex((line) =>
    line.includes('if git rev-parse "$VERSION"'),
  );
  const legacyStart = lines.findIndex((line) =>
    line.includes('elif git rev-parse "apple-v$VERSION"'),
  );
  assert.ok(bareStart >= 0 && legacyStart > bareStart);

  const legacyIndent = lines[legacyStart].match(/^\s*/)[0].length;
  const outerElse = lines.findIndex(
    (line, index) =>
      index > legacyStart &&
      line.match(/^\s*/)[0].length === legacyIndent &&
      line.trim() === "else",
  );
  assert.ok(outerElse > legacyStart);
  return {
    bare: lines.slice(bareStart, legacyStart).join("\n"),
    legacy: lines.slice(legacyStart, outerElse).join("\n"),
  };
}

test("workflow shell guards ignore commented command decoys", () => {
  const commented = [
    "# node scripts/assert-release-tag.mjs \\",
    '#   apple "$RELEASE_BRANCH" "$RELEASE_TAG" "$VERSION"',
    '# git checkout "$RELEASE_TAG"',
  ].join("\n");
  assert.equal(
    findExecutableLineIndex(
      commented,
      /^\s*node\b.*assert-release-tag\.mjs"?\s*\\\s*$/,
    ),
    -1,
  );
  assert.equal(findExecutableLineIndex(commented, /^\s*git checkout\b/), -1);
});

test("normalizes Git branch refs", () => {
  assert.equal(normalizeBranch("refs/heads/next"), "next");
  assert.equal(normalizeBranch("origin/main"), "main");
});

test("build metadata does not make a stable version prerelease", () => {
  assert.equal(isPrereleaseVersion("2.1.0+build-7"), false);
  assert.equal(isPrereleaseVersion("2.1.0-rc.1+build-7"), true);
});

test("accepts strict SemVer and rejects malformed versions", () => {
  assert.equal(
    validateVersion("2.1.0-rc.1+build.7", "test"),
    "2.1.0-rc.1+build.7",
  );
  assert.equal(validateVersion("2.1.0-1alpha", "test"), "2.1.0-1alpha");
  assert.equal(validateVersion("2.1.0-123-foo", "test"), "2.1.0-123-foo");
  assert.throws(() => validateVersion("02.1.0", "test"), /Invalid test/);
  assert.throws(() => validateVersion("2.1.0-01", "test"), /Invalid test/);
  assert.throws(() => validateVersion("2.1.0-rc..1", "test"), /Invalid test/);
});

test("compares stable, prerelease, and build metadata with SemVer precedence", () => {
  const ascendingVersions = [
    "1.0.0-alpha",
    "1.0.0-alpha.1",
    "1.0.0-alpha.beta",
    "1.0.0-beta",
    "1.0.0-beta.2",
    "1.0.0-beta.11",
    "1.0.0-rc.1",
    "1.0.0",
    "1.0.1",
    "1.1.0",
    "2.0.0",
  ];
  for (let index = 1; index < ascendingVersions.length; index += 1) {
    assert.equal(
      compareSemVer(ascendingVersions[index - 1], ascendingVersions[index]),
      -1,
    );
    assert.equal(
      compareSemVer(ascendingVersions[index], ascendingVersions[index - 1]),
      1,
    );
  }
  assert.equal(compareSemVer("2.4.2+build.1", "2.4.2+build.99"), 0);
});

test("reads the client protocol version from the package that publishes it", () => {
  const root = mkdtempSync(resolve(tmpdir(), "openiap-client-protocol-"));
  try {
    mkdirSync(resolve(root, "specs/client"), { recursive: true });
    const manifest = resolve(root, "specs/client/package.json");
    writeFileSync(manifest, `${JSON.stringify({ version: "0.2.0" })}\n`);
    assert.equal(clientProtocolVersion(root), "0.2.0");

    writeFileSync(manifest, `${JSON.stringify({ version: "0.3.0" })}\n`);
    assert.equal(clientProtocolVersion(root), "0.3.0");

    writeFileSync(manifest, `${JSON.stringify({ version: "0.3" })}\n`);
    assert.throws(
      () => clientProtocolVersion(root),
      /Invalid client protocol version/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("rejects a manifest that drifts from the published client protocol", () => {
  const root = mkdtempSync(resolve(tmpdir(), "openiap-client-protocol-"));
  try {
    mkdirSync(resolve(root, "specs/client"), { recursive: true });
    writeFileSync(
      resolve(root, "specs/client/package.json"),
      `${JSON.stringify({ version: "0.2.0" })}\n`,
    );
    assert.equal(
      assertClientProtocol(
        { clientProtocol: "0.2.0", google: "3.5.2", apple: "3.4.0" },
        root,
      ),
      "0.2.0",
    );
    // Natives no longer constrain it: they may sit anywhere.
    assert.equal(
      assertClientProtocol(
        { clientProtocol: "0.2.0", google: "1.0.0", apple: "9.9.9" },
        root,
      ),
      "0.2.0",
    );
    assert.throws(
      () => assertClientProtocol({ clientProtocol: "0.1.0" }, root),
      /clientProtocol 0\.1\.0 must equal specs\/client\/package\.json 0\.2\.0/,
    );
    assert.throws(
      () => assertClientProtocol({ clientProtocol: "3.4.0" }, root),
      /clientProtocol 3\.4\.0 must equal specs\/client\/package\.json 0\.2\.0/,
    );
    assert.throws(
      () => assertClientProtocol({ google: "3.5.2" }, root),
      /Invalid client protocol version: '\(missing\)'/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("native updates preserve every other field, the client protocol included", () => {
  assert.deepEqual(
    withUpdatedNativeVersion(
      {
        apple: "2.4.2",
        google: "2.5.0",
        internal: "preserved",
        clientProtocol: "0.2.0",
      },
      "apple",
      "2.4.3",
    ),
    {
      apple: "2.4.3",
      google: "2.5.0",
      internal: "preserved",
      clientProtocol: "0.2.0",
    },
  );
  assert.deepEqual(
    withUpdatedNativeVersion(
      { apple: "2.4.3", google: "2.5.0", clientProtocol: "0.2.0" },
      "google",
      "2.5.1",
    ),
    { apple: "2.4.3", google: "2.5.1", clientProtocol: "0.2.0" },
  );
  assert.throws(
    () =>
      withUpdatedNativeVersion(
        { apple: "2.4.3", google: "2.5.0", clientProtocol: "0.2.0" },
        "apple",
        "2.4.2",
      ),
    /target 2\.4\.2 must not be lower than current version 2\.4\.3/,
  );
  assert.throws(
    () =>
      withUpdatedNativeVersion(
        { apple: "2.4.3", google: "2.5.0", clientProtocol: "0.2.0" },
        "docs",
        "2.4.4",
      ),
    /Only native package versions live in this manifest/,
  );
});

test("native version file updates write one consistent manifest", () => {
  const temporaryRoot = mkdtempSync(
    resolve(tmpdir(), "openiap-version-policy-"),
  );
  try {
    const manifestPath = resolve(temporaryRoot, "openiap-versions.json");
    const originalManifest = `${JSON.stringify({
      apple: "2.4.2",
      google: "2.5.0",
      retained: true,
      clientProtocol: "0.2.0",
    })}\n`;
    writeFileSync(manifestPath, originalManifest);
    assert.throws(
      () => updateNativeVersion("apple", "2.4.1", temporaryRoot),
      /must not be lower than current version 2\.4\.2/,
    );
    assert.equal(readFileSync(manifestPath, "utf8"), originalManifest);
    updateNativeVersion("apple", "2.4.3", temporaryRoot);
    assert.deepEqual(JSON.parse(readFileSync(manifestPath, "utf8")), {
      apple: "2.4.3",
      google: "2.5.0",
      retained: true,
      clientProtocol: "0.2.0",
    });
  } finally {
    rmSync(temporaryRoot, { force: true, recursive: true });
  }
});

test("resolves stable and prerelease channels independently of source branch", () => {
  assert.equal(
    resolveReleaseChannel({
      currentVersion: "2.3.0",
      prerelease: "false",
      targetVersion: "",
      versionMode: "patch",
    }),
    "stable",
  );
  assert.equal(
    resolveReleaseChannel({
      currentVersion: "2.3.0",
      prerelease: "true",
      targetVersion: "",
      versionMode: "minor",
    }),
    "prerelease",
  );
  assert.equal(
    resolveReleaseChannel({
      currentVersion: "2.4.0-rc.2",
      prerelease: "false",
      targetVersion: "",
      versionMode: "current",
    }),
    "prerelease",
  );
  assert.equal(
    resolveReleaseChannel({
      currentVersion: "2.3.0",
      prerelease: "false",
      targetVersion: "2.4.0-rc.1",
      versionMode: "patch",
    }),
    "prerelease",
  );
});

test("both release channels require main and reject feature or historical branches", () => {
  for (const channel of ["stable", "prerelease"]) {
    assert.equal(
      assertReleaseBranch({
        branch: "refs/heads/main",
        channel,
        packageLabel: "test-package",
      }),
      "main",
    );
    for (const branch of ["next", "codex/feature", ""]) {
      assert.throws(
        () =>
          assertReleaseBranch({
            branch,
            channel,
            packageLabel: "test-package",
          }),
        /must run from 'main'/u,
      );
    }
  }
});

test("finds prerelease metadata before production docs deploy", () => {
  assert.deepEqual(
    findPrereleaseVersions({
      apple: "2.2.5",
      expo: "4.5.0-rc.1",
      google: "2.3.0",
    }),
    [["expo", "4.5.0-rc.1"]],
  );
});

test("tag-ref publishers authorize main for both release channels", () => {
  for (const filename of [
    "release-expo.yml",
    "release-crosstive.yml",
    "release-react-native.yml",
    "release-openiap.yml",
    "publish-flutter.yml",
  ]) {
    const workflow = readWorkflow(filename);
    assert.match(workflow, /SOURCE_BRANCH="main"/u, filename);
    assert.doesNotMatch(
      workflow,
      /(?:SOURCE|RELEASE)_BRANCH="next"/u,
      filename,
    );
  }
});

test("all package release workflows enforce the branch policy", () => {
  for (const [packageId, { filename, guardedJobs }] of Object.entries(
    releaseWorkflows,
  )) {
    const workflow = readWorkflow(filename);
    assert.match(
      workflow,
      packageId === "openiap"
        ? /release-branch-policy\.mjs guard "\$PACKAGE_ID"/u
        : new RegExp(`release-branch-policy\\.mjs guard ${packageId}`),
      filename,
    );
    assert.equal(
      (workflow.match(/needs: \[release-branch\]/g) ?? []).length,
      guardedJobs,
      `${filename} guard dependencies`,
    );
    assert.doesNotMatch(
      workflow,
      /git (?:pull --rebase origin main|push origin (?:HEAD:)?main)/,
      filename,
    );
  }
});

test("existing release tags must match metadata, origin, and release-branch ancestry", () => {
  const tagCommit = "b".repeat(40);
  const remoteHead = "c".repeat(40);
  const cases = [
    ["apple", "3.1.0", '{"apple":"3.1.0"}'],
    ["google", "google-3.1.0", '{"google":"3.1.0"}'],
    ["conformance", "openiap-conformance-3.1.0", '{"version":"3.1.0"}'],
    [
      "commerce-protocol",
      "openiap-commerce-protocol-3.1.0",
      '{"version":"3.1.0"}',
    ],
    [
      "commerce-protocol",
      "hyodotdev-openiap-commerce-protocol-3.1.0",
      '{"name":"@hyodotdev/openiap-commerce-protocol","version":"3.1.0"}',
    ],
    ["expo", "expo-iap-3.1.0", '{"version":"3.1.0"}'],
    ["crosstive", "crosstive-iap-3.1.0", '{"version":"3.1.0"}'],
    ["react-native", "react-native-iap-3.1.0", '{"version":"3.1.0"}'],
    ["flutter", "flutter-iap-3.1.0", "version: 3.1.0\n"],
    ["godot", "godot-iap-3.1.0", 'version="3.1.0"\n'],
    ["kmp", "kmp-iap-3.1.0", "libraryVersion=3.1.0\n"],
    [
      "maui",
      "maui-iap-3.1.0",
      "<PropertyGroup><PackageVersion>3.1.0</PackageVersion></PropertyGroup>",
    ],
    ["web", "openiap-web-3.1.0", '{"version":"3.1.0"}'],
    [
      "win",
      "openiap-win-3.1.0",
      '[package]\nname = "openiap-win"\nversion = "3.1.0"\n',
    ],
  ];

  function gitMock(tag, metadata, overrides = {}) {
    return (args) => {
      switch (args[0]) {
        case "show":
          return overrides.metadata ?? metadata;
        case "rev-parse":
          return args[1].startsWith("refs/remotes/") ? remoteHead : tagCommit;
        case "ls-remote":
          return `${"a".repeat(40)}\trefs/tags/${tag}\n${overrides.remoteTagCommit ?? tagCommit}\trefs/tags/${tag}^{}`;
        case "fetch":
          return "";
        case "merge-base":
          if (overrides.offBranch) throw new Error("not an ancestor");
          return "";
        default:
          throw new Error(`Unexpected git command: ${args.join(" ")}`);
      }
    };
  }

  for (const [packageId, tag, metadata] of cases) {
    assert.doesNotThrow(() =>
      assertReleaseTag(
        { packageId, source: "main", tag, expectedVersion: "3.1.0" },
        gitMock(tag, metadata),
      ),
    );
  }

  assert.doesNotThrow(() =>
    assertReleaseTag(
      {
        packageId: "commerce-protocol",
        source: "main",
        tag: "openiap-commerce-protocol-0.1.0",
        expectedVersion: "0.1.0",
      },
      (args) => {
        if (
          args[0] === "show" &&
          args[1].endsWith("specs/commerce-protocol/package.json")
        ) {
          throw new Error("path does not exist in historical tag");
        }
        return gitMock(
          "openiap-commerce-protocol-0.1.0",
          '{"version":"0.1.0"}',
        )(args);
      },
    ),
  );

  const [packageId, tag, metadata] = cases.find(
    ([candidate]) => candidate === "kmp",
  );
  assert.throws(
    () =>
      assertReleaseTag(
        { packageId, source: "main", tag, expectedVersion: "3.1.0" },
        gitMock(tag, metadata, { metadata: "libraryVersion=9.9.9\n" }),
      ),
    /metadata version is 9\.9\.9, expected 3\.1\.0/,
  );
  assert.throws(
    () =>
      assertReleaseTag(
        { packageId, source: "main", tag, expectedVersion: "3.1.0" },
        gitMock(tag, metadata, { remoteTagCommit: "d".repeat(40) }),
      ),
    /does not match its origin tag commit at verification time/,
  );
  assert.throws(
    () =>
      assertReleaseTag(
        { packageId, source: "main", tag, expectedVersion: "3.1.0" },
        gitMock(tag, metadata, { offBranch: true }),
      ),
    /is not reachable from origin\/main/,
  );
});

test("historical RC verification uses pinned archive ancestry without a next branch", () => {
  const tag = "openiap-0.2.0-rc.0";
  const tagCommit = "b".repeat(40);
  const archiveRef = `refs/tags/${historicalNextArchive.tag}`;
  const options = {
    packageId: "cli",
    source: "archive-next",
    tag,
    expectedVersion: "0.2.0-rc.0",
  };
  function verify(overrides = {}) {
    const calls = [];
    assertReleaseTag(options, (args) => {
      calls.push(args);
      switch (args[0]) {
        case "show":
          return '{"version":"0.2.0-rc.0"}';
        case "rev-parse":
          return args[1] === `${archiveRef}^{commit}`
            ? (overrides.archiveCommit ?? historicalNextArchive.commit)
            : tagCommit;
        case "ls-remote":
          return `${tagCommit}\trefs/tags/${tag}`;
        case "fetch":
          if (overrides.missingArchive) throw new Error("archive tag missing");
          return "";
        case "merge-base":
          if (overrides.offArchive) throw new Error("not an ancestor");
          return "";
        default:
          throw new Error(`Unexpected git command: ${args.join(" ")}`);
      }
    });
    return calls;
  }
  const calls = verify();
  assert.deepEqual(
    calls.find(([command]) => command === "fetch"),
    ["fetch", "--no-tags", "origin", `${archiveRef}:${archiveRef}`],
  );
  assert.deepEqual(calls.at(-1), [
    "merge-base",
    "--is-ancestor",
    tagCommit,
    historicalNextArchive.commit,
  ]);
  assert.throws(
    () => verify({ archiveCommit: "c".repeat(40) }),
    /must point to/,
  );
  assert.throws(
    () => verify({ offArchive: true }),
    /is not reachable from archive/,
  );
  assert.throws(() => verify({ missingArchive: true }), /archive tag missing/);
  assert.throws(
    () => assertReleaseTag({ ...options, expectedVersion: "0.2.0" }),
    /archive only verifies prereleases/,
  );
  assert.throws(
    () => assertReleaseTag({ ...options, source: "next" }),
    /source must be main or archive-next/,
  );
});

test("each package's version is read in one place, by module and CLI", (t) => {
  const root = mkdtempSync(resolve(tmpdir(), "openiap-package-version-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, content) => {
    mkdirSync(dirname(resolve(root, path)), { recursive: true });
    writeFileSync(resolve(root, path), content);
  };
  write(
    "libraries/kmp-iap/gradle.properties",
    "kotlin.code.style=official\nlibraryVersion=3.1.0\n",
  );
  write(
    "libraries/flutter_inapp_purchase/pubspec.yaml",
    "name: flutter_inapp_purchase\nversion: 3.1.0 # release\n",
  );
  write("libraries/godot-iap/addons/godot-iap/plugin.cfg", 'version="3.1.0"\n');
  // Tags cut before PackageVersion only carry <Version>.
  write(
    "libraries/maui-iap/src/OpenIap.Maui/OpenIap.Maui.csproj",
    "<Project><Version>3.1.0</Version></Project>",
  );
  write("specs/openiap-kit/package.json", '{"version":"3.1.0"}');
  for (const id of ["kmp", "flutter", "godot", "maui", "commerce-protocol"]) {
    assert.equal(readPackageVersion(id, root), "3.1.0", id);
  }
  write("libraries/kmp-iap/gradle.properties", "libraryVersion=next\n");
  assert.throws(() => readPackageVersion("kmp", root), /Invalid kmp-iap/);
  write("libraries/godot-iap/addons/godot-iap/plugin.cfg", "name=godot-iap\n");
  assert.throws(
    () => readPackageVersion("godot", root),
    /Unable to read godot-iap version/,
  );
  assert.throws(
    () => readPackageVersion("docs", root),
    /Unknown package 'docs'/,
  );
});

test("framework release workflows refuse stale dispatch heads", () => {
  const guardScript = readFileSync(
    resolve(repoRoot, "scripts/assert-release-head.mjs"),
    "utf8",
  );
  assert.match(guardScript, /refs\/heads/);
  assert.match(guardScript, /"ls-remote", "--exit-code", "origin", ref/);
  assert.match(guardScript, /remoteHead !== expectedHead/);
  assert.match(guardScript, /review, CI, and E2E evidence/);

  const tagGuardScript = readFileSync(
    resolve(repoRoot, "scripts/assert-release-tag.mjs"),
    "utf8",
  );
  assert.match(tagGuardScript, /git.*show/s);
  assert.match(tagGuardScript, /ls-remote/);
  assert.match(tagGuardScript, /refs\/tags/);
  assert.match(tagGuardScript, /merge-base/);
  assert.match(tagGuardScript, /--is-ancestor/);
  assert.match(tagGuardScript, /metadata version is/);

  const appleExistingTagCheck = extractRunBlockContaining(
    readWorkflow("release-apple.yml"),
    "Use 'current' to retry with existing version.",
  );
  const appleTagBranches = extractAppleExistingTagBranches(
    appleExistingTagCheck,
  );
  for (const [name, branch] of Object.entries(appleTagBranches)) {
    assert.match(
      branch,
      /if \[ "\$SKIP_VERSION_COMMIT" = "true" \]; then/,
      name,
    );
    assert.match(
      branch,
      new RegExp(
        `${name === "legacy" ? "Legacy tag apple-v" : "Tag "}\\$VERSION already exists\\. Use 'current' to retry with existing version\\.`,
      ),
      name,
    );
    assert.notEqual(
      findExecutableLineIndex(branch, /^\s*exit 1\s*$/),
      -1,
      `${name} existing-tag rejection must execute exit 1`,
    );
  }

  for (const [filename, packageId] of [
    ["release-apple.yml", "apple"],
    ["release-google.yml", "google"],
    ["release-expo.yml", "expo"],
    ["release-crosstive.yml", "crosstive"],
    ["release-react-native.yml", "react-native"],
    ["release-flutter.yml", "flutter"],
  ]) {
    const workflow = readWorkflow(filename);
    const existingTagRunBlock = extractRunBlockContaining(
      workflow,
      "assert-release-tag.mjs",
    );
    const guardIndex = findExecutableLineIndex(
      existingTagRunBlock,
      /^\s*node\b.*assert-release-tag\.mjs"?\s*\\\s*$/,
    );
    const packageArgumentIndex = findExecutableLineIndex(
      existingTagRunBlock,
      new RegExp(`^\\s*${packageId} "\\$RELEASE_BRANCH"`),
      guardIndex + 1,
    );
    const checkoutIndex = findExecutableLineIndex(
      existingTagRunBlock,
      /^\s*git checkout\b/,
      packageArgumentIndex + 1,
    );
    assert.ok(
      guardIndex >= 0 &&
        packageArgumentIndex === guardIndex + 1 &&
        checkoutIndex > packageArgumentIndex,
      `${filename} must verify and check out the tag in one shell block`,
    );
  }

  for (const [filename, expectedIf] of [
    [
      "release-apple.yml",
      "if: steps.version.outputs.skip_version_commit == 'true' && steps.check_tag.outputs.exists == 'true'",
    ],
    [
      "release-google.yml",
      "if: steps.version.outputs.skip_version_commit == 'true' && steps.check_tag.outputs.exists == 'true'",
    ],
    ["release-expo.yml", "if: ${{ inputs.version == 'current' }}"],
    ["release-crosstive.yml", "if: ${{ inputs.version == 'current' }}"],
    ["release-react-native.yml", "if: ${{ inputs.version == 'current' }}"],
    ["release-flutter.yml", "if: ${{ inputs.version == 'current' }}"],
  ]) {
    const tagStep = extractNamedStep(
      readWorkflow(filename),
      "Checkout release tag (current version)",
    );
    const tagStepIf = tagStep.source
      .split("\n")
      .find((line) => line.trim().startsWith("if:"));
    assert.equal(tagStepIf?.trim(), expectedIf, filename);
    const guardIndex = findExecutableLineIndex(
      tagStep.source,
      /^\s*node\b.*assert-release-tag\.mjs"?\s*\\\s*$/,
    );
    const checkoutIndex = findExecutableLineIndex(
      tagStep.source,
      /^\s*git checkout\b/,
      guardIndex + 1,
    );
    assert.ok(
      guardIndex >= 0 && checkoutIndex > guardIndex,
      `${filename} must execute the guard before checkout in the conditioned step`,
    );
  }

  for (const [filename, expectedIf] of [
    [
      "release-godot.yml",
      "if: ${{ inputs.version == 'current' && steps.check_tag.outputs.exists == 'true' }}",
    ],
    [
      "release-kmp.yml",
      "if: ${{ inputs.version == 'current' && steps.check_tag.outputs.exists == 'true' }}",
    ],
    [
      "release-maui.yml",
      "if: steps.version.outputs.skip_version_commit == 'true' && steps.check_tag.outputs.exists == 'true'",
    ],
  ]) {
    const workflow = readWorkflow(filename);
    const guardStep = extractNamedStep(
      workflow,
      "Verify current release tag provenance",
    );
    const checkoutStep = extractNamedStep(
      workflow,
      "Checkout release tag (current version)",
    );
    const guardIf = guardStep.source
      .split("\n")
      .find((line) => line.trim().startsWith("if:"));
    const checkoutIf = checkoutStep.source
      .split("\n")
      .find((line) => line.trim().startsWith("if:"));
    assert.equal(
      guardIf?.trim(),
      expectedIf,
      `${filename} guard step must use the existing-tag condition`,
    );
    assert.equal(
      checkoutIf?.trim(),
      expectedIf,
      `${filename} checkout step must use the same condition`,
    );
    assert.notEqual(
      findExecutableLineIndex(
        guardStep.source,
        /^\s*node\b.*assert-release-tag\.mjs"?\s*\\\s*$/,
      ),
      -1,
    );
    assert.notEqual(
      findExecutableLineIndex(checkoutStep.source, /^\s*git checkout\b/),
      -1,
    );
    assert.equal(
      guardStep.endIndex,
      checkoutStep.startIndex,
      `${filename} guard step must be immediately before checkout`,
    );
  }

  for (const filename of [
    "release-expo.yml",
    "release-crosstive.yml",
    "release-flutter.yml",
    "release-godot.yml",
    "release-kmp.yml",
    "release-maui.yml",
    "release-react-native.yml",
  ]) {
    const workflow = readWorkflow(filename);
    assert.match(
      workflow,
      /assert-release-head\.mjs" "\$RELEASE_BRANCH" "\$GITHUB_SHA"/,
      filename,
    );
    assert.doesNotMatch(
      workflow,
      /git pull --rebase origin "\$RELEASE_BRANCH"/,
      filename,
    );
    if (
      [
        "release-expo.yml",
        "release-crosstive.yml",
        "release-flutter.yml",
        "release-react-native.yml",
      ].includes(filename)
    ) {
      assert.match(
        workflow,
        /git push --atomic origin "HEAD:\$RELEASE_BRANCH" --follow-tags/,
        filename,
      );
      assert.doesNotMatch(
        workflow,
        /git push origin "HEAD:\$RELEASE_BRANCH" --follow-tags/,
        filename,
      );
      assert.match(
        workflow,
        /git push --atomic origin \\\n\s+"HEAD:refs\/heads\/\$RELEASE_BRANCH" \\\n\s+"refs\/tags\/\$RELEASE_TAG:refs\/tags\/\$RELEASE_TAG"/,
        `${filename} current-version push`,
      );
      assert.match(
        workflow,
        /git commit --allow-empty -m "chore: recover release ref"/,
        `${filename} current-version compare-and-swap commit`,
      );
      assert.match(
        workflow,
        /git tag -a "\$RELEASE_TAG" "\$GITHUB_SHA" -m "Release \$RELEASE_TAG"/,
        `${filename} current-version tag target`,
      );
      const recoveryIndex = workflow.indexOf("git commit --allow-empty");
      const currentTagIndex = workflow.indexOf(
        'git tag -a "$RELEASE_TAG" "$GITHUB_SHA"',
      );
      const guardedPushIndex = workflow.indexOf(
        '"HEAD:refs/heads/$RELEASE_BRANCH"',
      );
      assert.ok(recoveryIndex < currentTagIndex, filename);
      assert.ok(currentTagIndex < guardedPushIndex, filename);
    }
  }

  for (const [filename, registryStep] of [
    ["release-expo.yml", "- name: Check if npm package already published"],
    ["release-crosstive.yml", "- name: Check if npm package already published"],
    [
      "release-react-native.yml",
      "- name: Check if npm package already published",
    ],
    [
      "release-flutter.yml",
      "- name: Check if pub.dev package already published",
    ],
  ]) {
    const workflow = readWorkflow(filename);
    assert.match(
      workflow,
      /- name: Assert verified release head is unchanged\n\s+if: \$\{\{ inputs\.version != 'current' \|\| steps\.check_tag\.outputs\.exists != 'true' \}\}/,
      `${filename} must not load a branch-only guard script after checking out an existing release tag`,
    );
    assert.match(workflow, /Refuse an untagged published version/);
    assert.match(workflow, /published without a provenance tag/);
    assert.ok(
      workflow.indexOf(registryStep) < workflow.indexOf("git tag -a"),
      `${filename} must verify its registry before creating a missing tag`,
    );
    assert.doesNotMatch(workflow, /gitHead 2>\/dev\/null \|\| true/);
    if (
      [
        "release-crosstive.yml",
        "release-expo.yml",
        "release-react-native.yml",
      ].includes(filename)
    ) {
      const recoveryPushIndex = workflow.indexOf(
        '"refs/tags/$RELEASE_TAG:refs/tags/$RELEASE_TAG"',
      );
      const legacyGuardIndex = workflow.indexOf(
        "- name: Require tag-ref npm publisher capability",
      );
      const authorizationWriteIndex = workflow.indexOf(
        "- name: Write npm publish authorization",
      );
      const authorizationUploadIndex = workflow.indexOf(
        "- name: Upload npm publish authorization",
      );
      const dispatchIndex = workflow.indexOf(
        "- name: Dispatch npm publish on tag ref",
      );
      const workflowDispatchCommandIndex = workflow.indexOf(
        "gh workflow run release-",
      );
      const publishJobIndex = workflow.indexOf("\n  publish-npm:\n");
      const tagGuardIndex = workflow.indexOf(
        'if [ "$GITHUB_REF" != "$EXPECTED_REF" ]; then',
      );
      const sourceRunGuardIndex = workflow.indexOf(
        "- name: Require successful source release run",
      );
      const sourceAuthorizationIndex = workflow.indexOf(
        "- name: Verify source run authorized this release tag",
      );
      const finalSourceGuardIndex = workflow.indexOf(
        "- name: Assert npm publish source is unchanged",
      );
      const publishIndex = workflow.indexOf("- name: Publish to npm");
      const publishedProvenanceIndex = workflow.indexOf(
        "- name: Verify published npm release provenance",
      );
      assert.match(workflow, /publish_only:/);
      assert.match(workflow, /source_run_id:/);
      assert.match(workflow, /source_run_attempt:/);
      assert.match(workflow, /if: \$\{\{ !inputs\.publish_only \}\}/);
      assert.match(
        workflow,
        /group: \$\{\{ github\.workflow \}\}-\$\{\{ inputs\.publish_only && 'publish' \|\| 'release' \}\}/,
      );
      assert.match(
        workflow,
        /gh workflow run release-(?:crosstive|expo|react-native)\.yml --ref "\$TAG" \\\n\s+-f version=current \\\n\s+-f publish_only=true \\\n\s+-f source_run_id="\$GITHUB_RUN_ID" \\\n\s+-f source_run_attempt="\$GITHUB_RUN_ATTEMPT"/,
      );
      assert.match(workflow, /if: \$\{\{ inputs\.publish_only \}\}/);
      assert.match(workflow, /actions: read/);
      assert.match(workflow, /fetch-depth: 0/);
      assert.match(
        workflow,
        /EXPECTED_REF="refs\/tags\/(?:crosstive|expo|react-native)-iap-\$VERSION"/,
      );
      assert.match(
        workflow,
        /if \[ "\$\(git rev-parse HEAD\)" != "\$GITHUB_SHA" \]; then/,
      );
      assert.match(
        workflow,
        /git merge-base --is-ancestor "\$GITHUB_SHA" "origin\/\$SOURCE_BRANCH"/,
      );
      assert.match(
        workflow,
        /actions\/runs\/\$SOURCE_RUN_ID\/attempts\/\$SOURCE_RUN_ATTEMPT/,
      );
      assert.match(
        workflow,
        /SOURCE_RESPONSE_ATTEMPT" != "\$SOURCE_RUN_ATTEMPT"/,
      );
      assert.match(workflow, /SOURCE_CONCLUSION" != "success"/);
      assert.match(
        workflow,
        /actions\/upload-artifact@[0-9a-f]{40}\s+# v\d+(?:\.\d+\.\d+)?/,
      );
      assert.ok(
        workflow.includes(
          `git -C "$GITHUB_WORKSPACE" grep -q '^  publish-npm:' "$TAG" -- .github/workflows/${filename}`,
        ),
        `${filename} must inspect its root workflow file from the library working directory`,
      );
      assert.ok(
        workflow.includes(
          'git -C "$GITHUB_WORKSPACE" cat-file -e "$TAG:scripts/npm-publish-authorization.mjs"',
        ),
        `${filename} must inspect its tag authorization script from the repository root`,
      );
      assert.match(
        workflow,
        /name: npm-publish-authorization-\$\{\{ github\.run_attempt \}\}/,
      );
      assert.match(workflow, /gh run download "\$SOURCE_RUN_ID"/);
      assert.match(workflow, /npm-publish-authorization\.mjs" verify/);
      assert.match(workflow, /verify-npm-release-provenance\.mjs/);
      assert.match(workflow, /npm install -g npm@11\.19\.0/);
      assert.equal(
        (workflow.match(/id-token: write/g) ?? []).length,
        1,
        `${filename} OIDC permission must be isolated to the tag publisher`,
      );
      assert.doesNotMatch(workflow, /git checkout --detach "\$GITHUB_SHA"/);
      assert.ok(recoveryPushIndex < legacyGuardIndex, filename);
      assert.ok(legacyGuardIndex < authorizationWriteIndex, filename);
      assert.ok(authorizationWriteIndex < authorizationUploadIndex, filename);
      assert.ok(authorizationUploadIndex < dispatchIndex, filename);
      assert.ok(dispatchIndex < workflowDispatchCommandIndex, filename);
      assert.ok(workflowDispatchCommandIndex < publishJobIndex, filename);
      assert.ok(publishJobIndex < tagGuardIndex, filename);
      assert.ok(tagGuardIndex < sourceRunGuardIndex, filename);
      assert.ok(sourceRunGuardIndex < sourceAuthorizationIndex, filename);
      assert.ok(sourceAuthorizationIndex < finalSourceGuardIndex, filename);
      assert.ok(finalSourceGuardIndex < publishIndex, filename);
      assert.ok(publishIndex < publishedProvenanceIndex, filename);
      const publishedProvenanceStep = extractNamedStep(
        workflow,
        "Verify published npm release provenance",
      ).source;
      assert.match(
        publishedProvenanceStep,
        /expo-iap 5\.8\.1 took over five minutes\. Allow fifteen\./,
      );
      assert.match(
        publishedProvenanceStep,
        /^\s*for _ in \{1\.\.90\}; do\s*$/mu,
      );
      assert.match(publishedProvenanceStep, /^\s*sleep 10\s*$/mu);
    }
  }

  const kmpWorkflow = readWorkflow("release-kmp.yml");
  const mauiWorkflow = readWorkflow("release-maui.yml");
  assert.match(
    kmpWorkflow,
    /if: \$\{\{ inputs\.version != 'current' \|\| steps\.check_tag\.outputs\.exists != 'true' \}\}/,
  );
  assert.match(
    mauiWorkflow,
    /if: \$\{\{ steps\.version\.outputs\.skip_version_commit != 'true' \|\| steps\.check_tag\.outputs\.exists != 'true' \}\}/,
  );
  for (const [filename, workflow, publishStep] of [
    ["release-kmp.yml", kmpWorkflow, "Publish to Maven Central"],
    ["release-maui.yml", mauiWorkflow, "Publish to NuGet.org"],
  ]) {
    assert.match(
      workflow,
      /git push --atomic origin \\\n\s+"HEAD:\$RELEASE_BRANCH" \\\n\s+"refs\/tags\/\$RELEASE_TAG:refs\/tags\/\$RELEASE_TAG"/,
      filename,
    );
    assert.doesNotMatch(
      workflow,
      /git push origin "(?:HEAD:\$RELEASE_BRANCH|\$RELEASE_TAG|(?:kmp|maui)-iap-\$VERSION)"/,
      filename,
    );
    assert.match(workflow, /published without a provenance tag/);
    assert.match(
      workflow,
      /git commit --allow-empty -m "chore: recover release ref"/,
      filename,
    );
    assert.match(workflow, /TAG_TARGET="\$GITHUB_SHA"/, filename);
    assert.ok(
      workflow.indexOf("git commit --allow-empty") <
        workflow.indexOf('git tag -a "$RELEASE_TAG" "$TAG_TARGET"'),
      filename,
    );
    assert.ok(
      workflow.indexOf('git tag -a "$RELEASE_TAG" "$TAG_TARGET"') <
        workflow.indexOf('"HEAD:$RELEASE_BRANCH"'),
      filename,
    );
    const credentialStep = workflow.indexOf(
      filename === "release-kmp.yml"
        ? "- name: Preflight Maven Central publication"
        : "- name: Log in to NuGet.org",
    );
    assert.ok(
      credentialStep >= 0 &&
        credentialStep < workflow.indexOf("- name: Create and push tag"),
      `${filename} must validate publication credentials before pushing the release tag`,
    );
    assert.ok(
      workflow.indexOf("- name: Create and push tag") <
        workflow.indexOf(`- name: ${publishStep}`),
      `${filename} must push immutable provenance before registry publication`,
    );
  }
  assert.match(mauiWorkflow, /Check if NuGet package already published/);
  assert.match(
    mauiWorkflow,
    /if: needs\.publish\.outputs\.package_exists == 'false'/,
  );
});

test("KMP tags include the native SwiftPM lock resolved by the release build", () => {
  const steps = parseYaml(readWorkflow("release-kmp.yml")).jobs.publish.steps;
  const indexOf = (name) => steps.findIndex((step) => step.name === name);
  const check = indexOf("Check if KMP package already published");
  const build = indexOf(
    "Build iOS frameworks with published SwiftPM dependencies",
  );
  const commit = indexOf("Commit version updates");
  const tag = indexOf("Create and push tag");

  assert.ok(check >= 0 && check < build);
  assert.ok(build < commit && commit < tag);
  assert.equal(steps[build].if, "steps.check_maven.outputs.exists == 'false'");
  assert.equal(steps[commit].if, "${{ inputs.version != 'current' }}");
  assert.match(steps[build].run, /-PopeniapAppleRemote=true/u);
  assert.match(
    steps[commit].run,
    /git add gradle\.properties \.swiftpm-locks\/default\/swiftImport\/Package\.resolved/u,
  );
});

test("Godot builds version-bound native payloads only for a new tag", () => {
  const workflow = readWorkflow("release-godot.yml");
  const deploy = workflow.slice(workflow.indexOf("\n  deploy:\n"));
  assert.match(deploy, /runs-on: xcode-27/u);

  const steps = [
    "Sync generated release metadata",
    "Sync OpenIAP versions",
    "Build Android AAR",
    "Build iOS and macOS frameworks",
    "Verify rebuilt iOS framework toolchain",
    "Refresh prebuilt binary digests",
    "Verify selected prebuilt binary digests",
    "Prepare addon directory",
    "Verify release zip",
    "Commit version update and tag",
    "Create Release",
  ].map((name) => extractNamedStep(deploy, name));

  for (let index = 1; index < steps.length; index += 1) {
    assert.ok(steps[index - 1].endIndex <= steps[index].startIndex);
  }
  for (const name of [
    "Setup Bun",
    "Sync generated release metadata",
    "Sync OpenIAP versions",
    "Build Android AAR",
    "Build iOS and macOS frameworks",
    "Verify rebuilt iOS framework toolchain",
    "Refresh prebuilt binary digests",
    "Commit version update and tag",
  ]) {
    assert.match(
      extractNamedStep(deploy, name).source,
      /if: \$\{\{ steps\.check_tag\.outputs\.exists != 'true' \}\}/u,
      `${name} must leave existing tagged payloads untouched`,
    );
  }
  assert.match(steps[0].source, /scripts\/sync-release-generated\.sh/u);
  assert.match(
    steps[2].source,
    /run: make android GODOT_VERSION="\$GODOT_MINIMUM"/u,
  );
  assert.match(
    steps[3].source,
    /run: make ios macos GODOT_VERSION="\$GODOT_MINIMUM"/u,
  );
  assert.match(steps[4].source, /verify-ios-toolchain\.sh/u);
  assert.match(steps[5].source, /audit-godot-binary-digests\.mjs --write/u);
  assert.doesNotMatch(steps[6].source, /--write/u);
  assert.match(
    steps[7].source,
    /cp addons\/godot-iap\/android\/GodotIap\.release\.aar/u,
  );
  assert.match(
    steps[7].source,
    /cp addons\/godot-iap\/android\/GodotIap\.debug\.aar/u,
  );
  assert.doesNotMatch(steps[7].source, /android\/build\/outputs/u);
  assert.doesNotMatch(deploy, /- name: Create tag \(current version\)/u);
});

test("Godot current retries package the tag's Godot minimum", () => {
  const workflow = readWorkflow("release-godot.yml");
  const deploy = workflow.slice(workflow.indexOf("\n  deploy:\n"));
  const checkout = extractNamedStep(
    deploy,
    "Checkout release tag (current version)",
  );
  const checkoutIndex = findExecutableLineIndex(
    checkout.source,
    /^\s*git checkout "\$RELEASE_TAG"$/u,
  );
  assert.ok(checkoutIndex >= 0);
  // Rereading after the checkout replaces main's values for every later step.
  assert.ok(
    findExecutableLineIndex(
      checkout.source,
      /^\s*"\$GITHUB_WORKSPACE\/scripts\/ci\/godot-versions\.sh" >> "\$GITHUB_ENV"$/u,
      checkoutIndex + 1,
    ) > checkoutIndex,
  );
  assert.ok(
    checkout.endIndex <=
      extractNamedStep(deploy, "Prepare addon directory").startIndex,
  );
});

test("Godot missing-tag recovery atomically tags its actual artifact commit", (context) => {
  isolateGitEnvironment(context);
  const workflow = readWorkflow("release-godot.yml");
  const block = extractRunBlockContaining(
    workflow,
    'git commit -m "chore(release): godot-iap@$VERSION"',
  );
  const shell = block
    .split("\n")
    .slice(1)
    .map((line) => line.slice(10))
    .join("\n");
  for (const scenario of [
    "fresh-artifacts",
    "unchanged-artifacts",
    "advanced-main",
    "rejected-main-push",
  ]) {
    const root = mkdtempSync(resolve(tmpdir(), "openiap-godot-release-"));
    const workspace = resolve(root, "workspace");
    const remote = resolve(root, "origin.git");
    const godot = resolve(workspace, "libraries/godot-iap");
    const version = "1.2.0";
    const tag = `godot-iap-${version}`;
    const payloads = [
      "addons/godot-iap/android/GodotIap.debug.aar",
      "addons/godot-iap/android/GodotIap.release.aar",
      "addons/godot-iap/bin/ios/GodotIap.framework/GodotIap",
      "addons/godot-iap/bin/ios/SwiftGodotRuntime.framework/SwiftGodotRuntime",
      "addons/godot-iap/bin/macos/GodotIap.framework/GodotIap",
      "addons/godot-iap/bin/macos/SwiftGodotRuntime.framework/SwiftGodotRuntime",
      "addons/godot-iap/bin/godot_iap.gdextension",
      "prebuilt-binaries.sha256",
    ];
    const git = (...args) =>
      execFileSync("git", args, {
        cwd: workspace,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }).trim();
    try {
      mkdirSync(godot, { recursive: true });
      mkdirSync(resolve(workspace, "scripts"));
      mkdirSync(resolve(root, "mock-bin"));
      writeFileSync(
        resolve(root, "mock-bin/gh"),
        '#!/bin/sh\n[ "$*" = "auth setup-git" ]\n',
        { mode: 0o755 },
      );
      writeFileSync(
        resolve(workspace, "scripts/assert-release-head.mjs"),
        readFileSync(resolve(repoRoot, "scripts/assert-release-head.mjs")),
      );
      for (const file of payloads) {
        mkdirSync(dirname(resolve(godot, file)), { recursive: true });
        writeFileSync(resolve(godot, file), "dispatch payload\n");
      }
      writeFileSync(
        resolve(godot, "addons/godot-iap/plugin.cfg"),
        `version="${version}"\n`,
      );
      git("init", "-b", "main");
      git("config", "user.name", "Release Test");
      git("config", "user.email", "release-test@example.invalid");
      git("config", "commit.gpgSign", "false");
      git("config", "tag.gpgSign", "false");
      git("config", "core.hooksPath", resolve(root, "mock-hooks"));
      git("add", ".");
      git("commit", "-m", "Reviewed dispatch source");
      const dispatch = git("rev-parse", "HEAD");
      git("init", "--bare", remote);
      git("remote", "add", "origin", remote);
      git("push", "origin", "HEAD:refs/heads/main");
      let expectedRemoteHead = dispatch;
      if (scenario === "rejected-main-push") {
        git(
          "--git-dir",
          remote,
          "config",
          "core.hooksPath",
          resolve(remote, "hooks"),
        );
        writeFileSync(
          resolve(remote, "hooks/update"),
          '#!/bin/sh\n[ "$1" != "refs/heads/main" ]\n',
          { mode: 0o755 },
        );
      }
      if (scenario === "advanced-main") {
        writeFileSync(resolve(workspace, "reviewed-next.txt"), "new main\n");
        git("add", "reviewed-next.txt");
        git("commit", "-m", "Main advanced");
        expectedRemoteHead = git("rev-parse", "HEAD");
        git("push", "origin", "HEAD:refs/heads/main");
        git("reset", "--hard", dispatch);
      }
      if (scenario !== "unchanged-artifacts") {
        for (const file of payloads) {
          writeFileSync(
            resolve(godot, file),
            "rebuilt for synchronized metadata\n",
          );
        }
        writeFileSync(
          resolve(workspace, "generated-version.txt"),
          "CI metadata\n",
        );
        git("add", "generated-version.txt");
      }
      const result = spawnSync("bash", ["-euo", "pipefail", "-c", shell], {
        cwd: godot,
        encoding: "utf8",
        env: {
          ...process.env,
          GITHUB_WORKSPACE: workspace,
          GITHUB_SHA: dispatch,
          RELEASE_BRANCH: "main",
          VERSION: version,
          PATH: `${resolve(root, "mock-bin")}:${process.env.PATH}`,
        },
      });
      const remoteHead = git("ls-remote", "origin", "refs/heads/main").split(
        /\s/u,
      )[0];
      if (["advanced-main", "rejected-main-push"].includes(scenario)) {
        assert.notEqual(result.status, 0);
        assert.match(
          result.stderr,
          scenario === "advanced-main"
            ? /Release branch advanced after dispatch/u
            : /hook declined|atomic push failed/u,
        );
        assert.equal(remoteHead, expectedRemoteHead);
        assert.equal(git("ls-remote", "origin", `refs/tags/${tag}`), "");
      } else {
        assert.equal(result.status, 0, `${scenario}: ${result.stderr}`);
        const artifactCommit = git("rev-parse", `${tag}^{commit}`);
        assert.notEqual(artifactCommit, dispatch, scenario);
        assert.equal(remoteHead, artifactCommit, scenario);
        assert.equal(
          git("ls-remote", "origin", `refs/tags/${tag}^{}`).split(/\s/u)[0],
          artifactCommit,
          scenario,
        );
        assert.equal(git("rev-parse", `${artifactCommit}^`), dispatch);
        assert.equal(
          git("log", "-1", "--format=%s"),
          `chore(release): godot-iap@${version}`,
        );
        for (const file of payloads) {
          assert.equal(
            git("show", `${tag}:libraries/godot-iap/${file}`),
            scenario === "fresh-artifacts"
              ? "rebuilt for synchronized metadata"
              : "dispatch payload",
            file,
          );
        }
        if (scenario === "fresh-artifacts") {
          assert.equal(
            git("show", `${tag}:generated-version.txt`),
            "CI metadata",
          );
        }
      }
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  }
});

test("Flutter publication is triggered by the immutable tag push", () => {
  const releaseWorkflow = readWorkflow("release-flutter.yml");
  const publishWorkflow = readWorkflow("publish-flutter.yml");
  const createTagIndex = releaseWorkflow.indexOf("- name: Create release tag");
  const writeAuthorizationIndex = releaseWorkflow.indexOf(
    "- name: Write Flutter publish authorization",
  );
  const uploadAuthorizationIndex = releaseWorkflow.indexOf(
    "- name: Upload Flutter publish authorization",
  );
  const pushTagIndex = releaseWorkflow.indexOf("- name: Push commit and tag");
  assert.doesNotMatch(releaseWorkflow, /gh workflow run publish-flutter\.yml/);
  assert.doesNotMatch(publishWorkflow, /workflow_dispatch:/);
  assert.match(
    publishWorkflow,
    /^  push:\n    tags:\n      - "flutter-iap-\*"/m,
  );
  assert.match(publishWorkflow, /group: publish-flutter/);
  assert.match(publishWorkflow, /actions: read/);
  assert.doesNotMatch(publishWorkflow, /^    environment: pub\.dev$/m);
  assert.match(publishWorkflow, /fetch-depth: 0/);
  assert.match(
    releaseWorkflow,
    /git -C "\$GITHUB_WORKSPACE" grep -q "Verify release workflow authorization" "\$TAG" -- \\\n+\s+\.github\/workflows\/publish-flutter\.yml \|\| \\\n+\s+! git -C "\$GITHUB_WORKSPACE" cat-file -e "\$TAG:scripts\/npm-publish-authorization\.mjs"/,
    "Flutter release must inspect the root publish workflow and tag authorization script from its library working directory",
  );
  assert.match(
    publishWorkflow,
    /EXPECTED_REF="refs\/tags\/flutter-iap-\$\{VERSION\}"/,
  );
  assert.match(publishWorkflow, /GITHUB_EVENT_NAME.*push/);
  assert.match(publishWorkflow, /GITHUB_REF_TYPE.*tag/);
  assert.match(publishWorkflow, /HEAD_COMMIT.*GITHUB_SHA/);
  assert.match(
    publishWorkflow,
    /git merge-base --is-ancestor "\$GITHUB_SHA" "origin\/\$RELEASE_BRANCH"/,
  );
  assert.match(
    publishWorkflow,
    /AUTHORIZATION_NAME="flutter-publish-authorization-\$GITHUB_SHA"/,
  );
  assert.match(
    publishWorkflow,
    /actions\/artifacts\?name=\$AUTHORIZATION_NAME/,
  );
  assert.match(
    publishWorkflow,
    /SOURCE_WORKFLOW_PATH" != "\.github\/workflows\/release-flutter\.yml"/,
  );
  assert.match(publishWorkflow, /gh run download "\$SOURCE_RUN_ID"/);
  assert.match(
    publishWorkflow,
    /SOURCE_RUN_ATTEMPT=\$\(jq -r '\.sourceRunAttempt \/\/ ""'/,
  );
  assert.match(
    publishWorkflow,
    /actions\/runs\/\$SOURCE_RUN_ID\/attempts\/\$SOURCE_RUN_ATTEMPT/,
  );
  assert.match(
    publishWorkflow,
    /SOURCE_RUN_ATTEMPT_ACTUAL" != "\$SOURCE_RUN_ATTEMPT"/,
  );
  assert.doesNotMatch(publishWorkflow, /actions\/runs\/\$SOURCE_RUN_ID"\)/);
  assert.match(publishWorkflow, /npm-publish-authorization\.mjs" verify/);
  assert.match(
    releaseWorkflow,
    /name: flutter-publish-authorization-\$\{\{ steps\.flutter_auth\.outputs\.tag_sha \}\}/,
  );
  assert.match(releaseWorkflow, /overwrite: true/);
  assert.ok(createTagIndex < writeAuthorizationIndex);
  assert.ok(writeAuthorizationIndex < uploadAuthorizationIndex);
  assert.ok(uploadAuthorizationIndex < pushTagIndex);
  assert.match(releaseWorkflow, /Wait for tag-push pub\.dev publisher/);
  assert.match(
    releaseWorkflow,
    /predates the authorized tag-push publisher and cannot be retried safely/,
  );
  assert.match(
    releaseWorkflow,
    /AUTHORIZATION_NAME="flutter-publish-authorization-\$TAG_COMMIT"/,
  );
  assert.match(releaseWorkflow, /AUTHORIZATION_COUNT[\s\S]*?expired == false/);
  assert.match(releaseWorkflow, /event=push&head_sha=\$TAG_COMMIT/);
  assert.match(releaseWorkflow, /gh run rerun "\$RUN_ID"/);
  const checkout = extractNamedStep(releaseWorkflow, "Checkout").source;
  assert.doesNotMatch(checkout, /DEPENDENCY_UPDATE_PAT/);
  const wait = extractNamedStep(
    releaseWorkflow,
    "Wait for tag-push pub.dev publisher",
  ).source;
  assert.match(wait, /GH_TOKEN: \$\{\{ github\.token \}\}/);
  assert.doesNotMatch(wait, /DEPENDENCY_UPDATE_PAT/);
});

test("main deploys docs automatically, including RC metadata", () => {
  const config = JSON.parse(
    readFileSync(resolve(repoRoot, "packages/docs/vercel.json"), "utf8"),
  );
  assert.equal(config.git.deploymentEnabled.main, true);
});

test("the docs site deploys without a version of its own", () => {
  const deployScript = readFileSync(
    resolve(repoRoot, "scripts/deploy.sh"),
    "utf8",
  );
  const syncScript = readFileSync(
    resolve(repoRoot, "scripts/sync-versions.sh"),
    "utf8",
  );
  // Only the two protocols carry versions, so there is no docs release train:
  // no version argument, no docs-<version> tag, no Docs GitHub Release.
  assert.match(deployScript, /the docs site has no version to select/);
  assert.doesNotMatch(deployScript, /DOCS_TAG/);
  assert.doesNotMatch(deployScript, /Docs GitHub Release/);
  assert.doesNotMatch(deployScript, /guard docs/);
  assert.doesNotMatch(deployScript, /jq -r '\.clientProtocol/);
  assert.equal(
    existsSync(resolve(repoRoot, ".github/workflows/release.yml")),
    false,
    "the docs release workflow must not come back",
  );

  assert.match(deployScript, /release-branch-policy\.mjs audit/);
  assert.match(deployScript, /must deploy from main/);
  assert.match(deployScript, /requires a clean worktree/);
  assert.match(deployScript, /is missing; update this check/);
  assert.match(deployScript, /Found no release links/);
  assert.match(deployScript, /\.vercel\/project\.json/);
  assert.match(
    deployScript,
    /EXPECTED_VERCEL_PROJECT_ID="prj_ZWRXid0aTL9bzMimBEb4T2PHD3P1"/,
  );
  assert.match(
    deployScript,
    /EXPECTED_VERCEL_ORG_ID="team_qB5U5TU9IKqAL2KyQsj0duy3"/,
  );
  assert.match(deployScript, /\.projectId == \$projectId/);
  assert.match(deployScript, /\.orgId == \$orgId/);
  assert.match(deployScript, /\.projectName == "openiap"/);
  assert.match(deployScript, /Vercel environment target conflicts/);
  assert.match(
    deployScript,
    /vercel --prebuilt --prod --yes --format=json --non-interactive/,
  );
  assert.match(deployScript, /\.readyState == "READY"/);
  assert.match(deployScript, /\.target == "production"/);
  assert.match(
    deployScript,
    /Vercel CLI returned no ready production deployment/,
  );
  assert.doesNotMatch(deployScript, /(?:git commit|git push origin HEAD:main)/);
  assert.doesNotMatch(deployScript, /continue anyway/);
  assert.ok(
    deployScript.indexOf("release-branch-policy.mjs audit") <
      deployScript.indexOf("Checking Git status"),
  );
  assert.ok(
    deployScript.indexOf("Checking Git status") <
      deployScript.indexOf("command -v vercel"),
  );
  // sync propagates the Client Protocol version before anything reads the
  // manifest. indexOf returns -1 for a missing needle, so assert presence
  // first: an ordering check alone passes vacuously once the needle is gone.
  const propagation = 'versions["clientProtocol"] = published';
  assert.equal(syncScript.split(propagation).length - 1, 1);
  assert.ok(
    syncScript.indexOf(propagation) <
      syncScript.indexOf('echo "📦 Syncing version files..."'),
  );
  assert.doesNotMatch(
    syncScript,
    /assert-client-protocol/,
    "sync generates the mirror; the audits gate committed state",
  );
});

test("production docs require a verified Vercel deployment result", (context) => {
  isolateGitEnvironment(context);
  const temporaryRoot = mkdtempSync(resolve(tmpdir(), "openiap-deploy-"));
  const remoteRoot = mkdtempSync(resolve(tmpdir(), "openiap-deploy-origin-"));

  function writeExecutable(path, source) {
    writeFileSync(path, source, { mode: 0o755 });
  }

  try {
    mkdirSync(resolve(temporaryRoot, "scripts"), { recursive: true });
    mkdirSync(resolve(temporaryRoot, "packages/docs"), { recursive: true });
    mkdirSync(resolve(temporaryRoot, "mock-bin"), { recursive: true });
    writeExecutable(
      resolve(temporaryRoot, "scripts/deploy.sh"),
      readFileSync(resolve(repoRoot, "scripts/deploy.sh"), "utf8"),
    );
    writeExecutable(
      resolve(temporaryRoot, "scripts/sync-versions.sh"),
      [
        "#!/bin/sh",
        'if [ -n "${MOCK_SYNC_DIRTY:-}" ]; then echo synced > sync-output.txt; fi',
        "exit 0",
        "",
      ].join("\n"),
    );
    writeFileSync(
      resolve(temporaryRoot, "openiap-versions.json"),
      '{"clientProtocol":"3.4.0","apple":"3.4.0","google":"3.5.0"}\n',
    );
    writeFileSync(resolve(temporaryRoot, ".gitignore"), ".vercel/\n");
    writeExecutable(
      resolve(temporaryRoot, "mock-bin/node"),
      [
        "#!/bin/sh",
        'if [ "${1:-}" = "scripts/release-branch-policy.mjs" ]; then',
        '  [ "$#" -eq 2 ] && [ "$2" = "audit" ] || exit 1',
        '  exit "${MOCK_AUDIT_STATUS:-0}"',
        "fi",
        'exec "$MOCK_REAL_NODE" "$@"',
        "",
      ].join("\n"),
    );
    writeFileSync(
      resolve(temporaryRoot, "package.json"),
      JSON.stringify({
        private: true,
        scripts: { deploy: "bash scripts/deploy.sh" },
      }),
    );
    writeExecutable(
      resolve(temporaryRoot, "mock-bin/bun"),
      "#!/bin/sh\nexit 0\n",
    );
    writeExecutable(
      resolve(temporaryRoot, "mock-bin/vercel"),
      [
        "#!/bin/sh",
        'if [ "${1:-}" = "whoami" ]; then',
        "  exit 0",
        "fi",
        "printf '%s' \"${MOCK_VERCEL_OUTPUT:-}\"",
        "exit 0",
        "",
      ].join("\n"),
    );
    // Stands in for `gh release list`, printing the published release tags.
    writeExecutable(
      resolve(temporaryRoot, "mock-bin/gh"),
      [
        "#!/bin/sh",
        'if [ -n "${MOCK_GH_FAIL:-}" ]; then',
        "  exit 1",
        "fi",
        "printf '%s\\n' ${MOCK_GH_RELEASES:-}",
        "",
      ].join("\n"),
    );
    // Unreleased links in both page forms, and a historical one the deploy knows never published.
    mkdirSync(resolve(temporaryRoot, "packages/docs/src/pages/docs/updates"), {
      recursive: true,
    });
    writeFileSync(
      resolve(
        temporaryRoot,
        "packages/docs/src/pages/docs/updates/releases.tsx",
      ),
      [
        "const RELEASES = [{ name: 'openiap-google', version: '9.9.9', tag: 'google-9.9.9' }];",
        'const OLD = "https://github.com/hyodotdev/openiap/releases/tag/2.1.6";',
        'const NEW = "https://github.com/hyodotdev/openiap/releases/tag/expo-iap-9.9.9";',
        "",
      ].join("\n"),
    );

    execFileSync("git", ["init", "-q", "-b", "main"], {
      cwd: temporaryRoot,
    });
    execFileSync("git", ["config", "user.name", "OpenIAP Test"], {
      cwd: temporaryRoot,
    });
    execFileSync("git", ["config", "user.email", "test@openiap.dev"], {
      cwd: temporaryRoot,
    });
    execFileSync("git", ["add", "."], { cwd: temporaryRoot });
    execFileSync("git", ["commit", "-q", "-m", "test fixture"], {
      cwd: temporaryRoot,
    });
    execFileSync("git", ["init", "-q", "--bare", remoteRoot]);
    execFileSync("git", ["remote", "add", "origin", remoteRoot], {
      cwd: temporaryRoot,
    });
    execFileSync("git", ["push", "-q", "-u", "origin", "main"], {
      cwd: temporaryRoot,
    });

    const environment = { ...process.env };
    delete environment.VERCEL_PROJECT_ID;
    delete environment.VERCEL_ORG_ID;
    delete environment.npm_config_force;
    environment.MOCK_REAL_NODE = process.execPath;
    environment.PATH = `${resolve(temporaryRoot, "mock-bin")}:${process.env.PATH}`;
    environment.MOCK_GH_RELEASES = "google-9.9.9 expo-iap-9.9.9";
    const runDeploy = (mockOutput = "", environmentOverrides = {}, args = []) =>
      spawnSync("bash", ["scripts/deploy.sh", ...args], {
        cwd: temporaryRoot,
        encoding: "utf8",
        env: {
          ...environment,
          MOCK_VERCEL_OUTPUT: mockOutput,
          ...environmentOverrides,
        },
        input: "y\n",
      });

    const inconsistent = runDeploy("", { MOCK_AUDIT_STATUS: "1" }, ["--force"]);
    assert.notEqual(inconsistent.status, 0);
    assert.match(
      inconsistent.stdout,
      /Refusing to deploy inconsistent version metadata/,
    );
    assert.doesNotMatch(inconsistent.stdout, /Checking Git status/);

    const unpublished = runDeploy("", { MOCK_GH_RELEASES: "" });
    assert.notEqual(unpublished.status, 0);
    assert.match(
      unpublished.stdout,
      /links releases that are not published yet/,
    );
    assert.match(unpublished.stdout, /google-9\.9\.9/);
    assert.match(unpublished.stdout, /expo-iap-9\.9\.9/);
    assert.doesNotMatch(unpublished.stdout, /\b2\.1\.6\b/);
    assert.doesNotMatch(unpublished.stdout, /Successfully deployed to Vercel/);
    assert.match(unpublished.stdout, /npm run deploy --force/);

    for (const args of [["--unknown"], ["3.6.1"], ["--force", "3.6.1"]]) {
      const invalidArguments = runDeploy("", {}, args);
      assert.notEqual(invalidArguments.status, 0);
      assert.match(invalidArguments.stdout, /Unsupported argument/);
      assert.doesNotMatch(invalidArguments.stdout, /Checking Git status/);
    }

    const noReleaseList = runDeploy("", { MOCK_GH_FAIL: "1" });
    assert.notEqual(noReleaseList.status, 0);
    assert.match(noReleaseList.stdout, /Could not list GitHub Releases/);

    const unlinked = runDeploy();
    assert.notEqual(unlinked.status, 0);
    assert.match(unlinked.stdout, /not linked to the OpenIAP Vercel project/);
    assert.doesNotMatch(unlinked.stdout, /Successfully deployed to Vercel/);

    mkdirSync(resolve(temporaryRoot, ".vercel"), {
      recursive: true,
    });
    writeFileSync(
      resolve(temporaryRoot, ".vercel/project.json"),
      '{"projectId":"prj_test","orgId":"team_test","projectName":"other"}\n',
    );

    const wrongProject = runDeploy();
    assert.notEqual(wrongProject.status, 0);
    assert.match(
      wrongProject.stdout,
      /not linked to the OpenIAP Vercel project/,
    );

    writeFileSync(
      resolve(temporaryRoot, ".vercel/project.json"),
      '{"projectId":"prj_test","orgId":"team_test","projectName":"openiap"}\n',
    );

    const wrongIdentity = runDeploy();
    assert.notEqual(wrongIdentity.status, 0);
    assert.match(
      wrongIdentity.stdout,
      /not linked to the OpenIAP Vercel project/,
    );

    writeFileSync(
      resolve(temporaryRoot, ".vercel/project.json"),
      '{"projectId":"prj_ZWRXid0aTL9bzMimBEb4T2PHD3P1","orgId":"team_qB5U5TU9IKqAL2KyQsj0duy3","projectName":"openiap"}\n',
    );

    const emptySuccess = runDeploy();
    assert.notEqual(emptySuccess.status, 0);
    assert.match(
      emptySuccess.stdout,
      /Vercel CLI returned no ready production deployment/,
    );
    assert.doesNotMatch(emptySuccess.stdout, /Successfully deployed to Vercel/);

    const readyOutput =
      '{"status":"ok","deployment":{"id":"dpl_test","url":"https://openiap-test.vercel.app","readyState":"READY","target":"production"}}';
    for (const flag of ["-f", "--force"]) {
      const early = runDeploy(readyOutput, { MOCK_GH_RELEASES: "" }, [flag]);
      assert.equal(early.status, 0, early.stderr || early.stdout);
      assert.match(early.stdout, /google-9\.9\.9/);
      assert.match(early.stdout, /Proceeding with unpublished release links/);
      assert.match(early.stdout, /Successfully deployed to Vercel/);

      const npmEarly = spawnSync("npm", ["run", "deploy", flag], {
        cwd: temporaryRoot,
        encoding: "utf8",
        env: {
          ...environment,
          MOCK_GH_RELEASES: "",
          MOCK_VERCEL_OUTPUT: readyOutput,
        },
        input: "y\n",
      });
      assert.equal(npmEarly.status, 0, npmEarly.stderr || npmEarly.stdout);
      assert.match(
        npmEarly.stdout,
        /Proceeding with unpublished release links/,
      );
      assert.match(npmEarly.stdout, /Successfully deployed to Vercel/);
    }

    const earlyWithoutReleaseList = runDeploy(
      readyOutput,
      { MOCK_GH_FAIL: "1" },
      ["--force"],
    );
    assert.notEqual(earlyWithoutReleaseList.status, 0);
    assert.match(
      earlyWithoutReleaseList.stdout,
      /Could not list GitHub Releases/,
    );
    assert.doesNotMatch(
      earlyWithoutReleaseList.stdout,
      /Successfully deployed to Vercel/,
    );

    const conflictingEnvironment = runDeploy(readyOutput, {
      VERCEL_PROJECT_ID: "prj_other",
      VERCEL_ORG_ID: "team_qB5U5TU9IKqAL2KyQsj0duy3",
    });
    assert.notEqual(conflictingEnvironment.status, 0);
    assert.match(
      conflictingEnvironment.stdout,
      /Vercel environment target conflicts with the OpenIAP project/,
    );

    const incompleteEnvironment = runDeploy(readyOutput, {
      VERCEL_PROJECT_ID: "prj_ZWRXid0aTL9bzMimBEb4T2PHD3P1",
    });
    assert.notEqual(incompleteEnvironment.status, 0);
    assert.match(
      incompleteEnvironment.stdout,
      /Vercel environment target conflicts with the OpenIAP project/,
    );

    const ready = runDeploy(readyOutput, {
      VERCEL_PROJECT_ID: "prj_ZWRXid0aTL9bzMimBEb4T2PHD3P1",
      VERCEL_ORG_ID: "team_qB5U5TU9IKqAL2KyQsj0duy3",
    });
    assert.equal(ready.status, 0, ready.stderr || ready.stdout);
    assert.match(
      ready.stdout,
      /Successfully deployed to Vercel: https:\/\/openiap-test\.vercel\.app/,
    );

    // A renamed or unlinked releases page fails loudly instead of deploying
    // with the link check silently skipped.
    const releasesPage = resolve(
      temporaryRoot,
      "packages/docs/src/pages/docs/updates/releases.tsx",
    );
    const releasesSource = readFileSync(releasesPage, "utf8");
    const commitPage = (message) => {
      execFileSync("git", ["add", "-A"], { cwd: temporaryRoot });
      execFileSync("git", ["commit", "-q", "-m", message], {
        cwd: temporaryRoot,
      });
      execFileSync("git", ["push", "-q", "origin", "main"], {
        cwd: temporaryRoot,
      });
    };
    rmSync(releasesPage);
    commitPage("drop releases page");
    const missingPage = runDeploy(readyOutput);
    assert.notEqual(missingPage.status, 0);
    assert.match(
      missingPage.stdout,
      /releases\.tsx is missing; update this check/,
    );
    assert.doesNotMatch(missingPage.stdout, /Successfully deployed to Vercel/);

    writeFileSync(releasesPage, "export const notes: string[] = [];\n");
    commitPage("strip release links");
    const noLinks = runDeploy(readyOutput);
    assert.notEqual(noLinks.status, 0);
    assert.match(noLinks.stdout, /Found no release links/);
    assert.doesNotMatch(noLinks.stdout, /Successfully deployed to Vercel/);

    writeFileSync(releasesPage, releasesSource);
    commitPage("restore releases page");

    for (const args of [[], ["--force"]]) {
      const syncDirty = runDeploy(readyOutput, { MOCK_SYNC_DIRTY: "1" }, args);
      if (args.length === 0) {
        assert.notEqual(syncDirty.status, 0);
        assert.match(syncDirty.stdout, /Version metadata was not synchronized/);
        assert.doesNotMatch(
          syncDirty.stdout,
          /Successfully deployed to Vercel/,
        );
      } else {
        assert.equal(syncDirty.status, 0, syncDirty.stderr || syncDirty.stdout);
        assert.match(syncDirty.stdout, /Successfully deployed to Vercel/);
      }
      rmSync(resolve(temporaryRoot, "sync-output.txt"));
    }

    const localWork = resolve(temporaryRoot, "uncommitted.txt");
    writeFileSync(localWork, "local work\n");
    const dirty = runDeploy(readyOutput);
    assert.notEqual(dirty.status, 0);
    assert.match(dirty.stdout, /requires a clean worktree/);
    assert.doesNotMatch(dirty.stdout, /Successfully deployed to Vercel/);
    for (const flag of ["-f", "--force"]) {
      const dirtyEarly = runDeploy(readyOutput, { MOCK_GH_RELEASES: "" }, [
        flag,
      ]);
      assert.equal(
        dirtyEarly.status,
        0,
        dirtyEarly.stderr || dirtyEarly.stdout,
      );
      assert.match(dirtyEarly.stdout, /Deploying local uncommitted changes/);
      assert.match(dirtyEarly.stdout, /Successfully deployed to Vercel/);
      const npmForcedDirty = spawnSync("npm", ["run", "deploy", flag], {
        cwd: temporaryRoot,
        encoding: "utf8",
        env: { ...environment, MOCK_VERCEL_OUTPUT: readyOutput },
        input: "y\n",
      });
      assert.equal(
        npmForcedDirty.status,
        0,
        npmForcedDirty.stderr || npmForcedDirty.stdout,
      );
      assert.match(
        npmForcedDirty.stdout,
        /Deploying local uncommitted changes/,
      );
      assert.match(npmForcedDirty.stdout, /Successfully deployed to Vercel/);
      assert.equal(readFileSync(localWork, "utf8"), "local work\n");
    }

    execFileSync("git", ["add", "uncommitted.txt"], { cwd: temporaryRoot });
    execFileSync("git", ["commit", "-q", "-m", "local commit"], {
      cwd: temporaryRoot,
    });
    const ahead = runDeploy(readyOutput);
    assert.notEqual(ahead.status, 0);
    assert.match(ahead.stdout, /Local main must exactly match origin\/main/);
    const forcedAhead = runDeploy(readyOutput, {}, ["--force"]);
    assert.equal(
      forcedAhead.status,
      0,
      forcedAhead.stderr || forcedAhead.stdout,
    );
    assert.match(forcedAhead.stdout, /Deploying local main, which differs/);
    assert.match(forcedAhead.stdout, /Successfully deployed to Vercel/);
  } finally {
    rmSync(temporaryRoot, { force: true, recursive: true });
    rmSync(remoteRoot, { force: true, recursive: true });
  }
});

test("native releases refuse branch drift after the verified head", () => {
  for (const [filename, packageId] of [
    ["release-apple.yml", "apple"],
    ["release-google.yml", "google"],
  ]) {
    const workflow = readWorkflow(filename);
    assert.equal(
      workflow.split(`update-native ${packageId} "$VERSION"`).length - 1,
      1,
      filename,
    );
    const headGuardIndex = workflow.indexOf(
      'assert-release-head.mjs "$RELEASE_BRANCH" "$GITHUB_SHA"',
    );
    const commitIndex = workflow.indexOf(`openiap-${packageId}@$VERSION`);
    // Check the mirror before sync can overwrite it.
    const assertVersionIndex = workflow.indexOf(
      "release-branch-policy.mjs assert-client-protocol",
    );
    const syncIndex = workflow.indexOf("./scripts/sync-release-generated.sh");
    const pushIndex = workflow.indexOf(
      'git push origin "HEAD:$RELEASE_BRANCH"',
    );
    assert.ok(assertVersionIndex >= 0, `${filename} must gate the mirror`);
    assert.ok(syncIndex >= 0, `${filename} must regenerate release metadata`);
    assert.ok(pushIndex >= 0, filename);
    assert.ok(assertVersionIndex < syncIndex, filename);
    assert.ok(syncIndex < commitIndex, filename);
    assert.ok(headGuardIndex < commitIndex, filename);
    assert.ok(commitIndex < pushIndex, filename);
    assert.equal(
      workflow.split("release-branch-policy.mjs assert-client-protocol")
        .length - 1,
      1,
      `${filename} must gate the mirror exactly once, before sync writes it`,
    );
    assert.match(workflow, /Release branch moved after verification/u);
    assert.doesNotMatch(workflow, /git pull --rebase|git rebase --continue/u);
    assert.doesNotMatch(
      workflow,
      new RegExp(`\\.${packageId}\\s*=\\s*\\$version`),
      filename,
    );
  }
});

test("OpenIAP npm publication binds the exact source run attempt", () => {
  const workflow = readWorkflow("release-openiap.yml");
  assert.match(workflow, /source_run_attempt:/u);
  assert.match(
    workflow,
    /-f source_run_id="\$GITHUB_RUN_ID" \\\n\s+-f source_run_attempt="\$GITHUB_RUN_ATTEMPT"/u,
  );
  assert.match(
    workflow,
    /actions\/runs\/\$SOURCE_RUN_ID\/attempts\/\$SOURCE_RUN_ATTEMPT/u,
  );
  assert.match(workflow, /SOURCE_RESPONSE_ATTEMPT" != "\$SOURCE_RUN_ATTEMPT"/u);
  assert.match(
    workflow,
    /name: npm-publish-authorization-\$\{\{ github\.run_attempt \}\}/u,
  );
  assert.match(
    workflow,
    /--name "npm-publish-authorization-\$SOURCE_RUN_ATTEMPT"/u,
  );
  const attemptGuard = workflow.indexOf(
    "Require successful source release run",
  );
  const authorizationGuard = workflow.indexOf(
    "Verify source run authorized this release tag",
  );
  const publish = workflow.indexOf(
    "- name: Publish to npm",
    authorizationGuard,
  );
  const publishedProvenanceStep = extractNamedStep(
    workflow,
    "Verify published provenance",
  ).source;
  assert.ok(attemptGuard < authorizationGuard);
  assert.ok(authorizationGuard < publish);
  assert.match(
    publishedProvenanceStep,
    /expo-iap 5\.8\.1 took over five minutes\. Allow fifteen\./u,
  );
  assert.match(publishedProvenanceStep, /^\s*for _ in \{1\.\.90\}; do\s*$/mu);
  assert.match(
    publishedProvenanceStep,
    /if node scripts\/verify-npm-release-provenance\.mjs \\\n\s+"\$PACKAGE_NAME" "\$VERSION" "\$GITHUB_SHA"/u,
  );
  assert.match(publishedProvenanceStep, /^\s*sleep 10\s*$/mu);
  assert.match(
    publishedProvenanceStep,
    /if \[ "\$VERIFIED" != "true" \]; then[\s\S]*?exit 1[\s\S]*?fi/u,
  );
});

test("OpenIAP publication binds the workflow and selected package tag", () => {
  const workflow = readWorkflow("release-openiap.yml");
  assert.match(
    workflow,
    /SOURCE_PATH" != "\.github\/workflows\/release-openiap\.yml"/u,
  );
  assert.match(workflow, /"\$TAG_PREFIX-\$VERSION" "\$GITHUB_SHA"/u);
  assert.match(workflow, /-f package="\$PACKAGE_ID"/u);
  assert.match(
    extractNamedStep(workflow, "Bump version").source,
    /working-directory: \$\{\{ env\.PACKAGE_DIR \}\}/u,
  );
});

test("standalone conformance publication is retired", () => {
  const manifest = JSON.parse(
    readFileSync(
      resolve(repoRoot, "packages/conformance/package.json"),
      "utf8",
    ),
  );
  assert.equal(manifest.private, true);
  for (const filename of [
    "release-conformance.yml",
    "release-commerce-protocol.yml",
  ]) {
    assert.throws(() => readWorkflow(filename), { code: "ENOENT" });
  }
});

test("npm trusted publishers use a supported Node runtime", () => {
  for (const filename of [
    "release-openiap.yml",
    "release-expo.yml",
    "release-crosstive.yml",
    "release-react-native.yml",
  ]) {
    const workflow = readWorkflow(filename);
    const publishJob = workflow.slice(workflow.indexOf("\n  publish-npm:\n"));
    assert.match(publishJob, /node-version: 24/u, filename);
    assert.match(publishJob, /npm install -g npm@11\.19\.0/u, filename);
    const sourceJob = workflow.slice(0, workflow.indexOf("\n  publish-npm:\n"));
    const dispatchStep = sourceJob.slice(
      sourceJob.indexOf("- name: Dispatch npm publish on tag ref"),
    );
    assert.match(
      dispatchStep,
      /GH_TOKEN: \$\{\{ github\.token \}\}/u,
      filename,
    );
    assert.doesNotMatch(dispatchStep, /DEPENDENCY_UPDATE_PAT/u, filename);
  }
});

test("release pushes expose credentials only in their owning step", () => {
  for (const filename of [
    "release-apple.yml",
    "release-openiap.yml",
    "release-expo.yml",
    "release-crosstive.yml",
    "release-flutter.yml",
    "release-godot.yml",
    "release-google.yml",
    "release-kmp.yml",
    "release-maui.yml",
    "release-react-native.yml",
    "release-win.yml",
  ]) {
    const workflow = readWorkflow(filename);
    const lines = workflow.split("\n");
    const pushLines = lines
      .map((line, index) => ({ index, line: line.trim() }))
      .filter(({ line }) => /^(?:if ! )?git push\b/u.test(line));
    assert.ok(pushLines.length > 0, filename);
    for (const { index } of pushLines) {
      let start = index;
      while (start >= 0 && !/^\s+- name:/u.test(lines[start])) start -= 1;
      let end = index + 1;
      while (end < lines.length && !/^\s+- name:/u.test(lines[end])) end += 1;
      const step = lines.slice(start, end).join("\n");
      assert.match(step, /GH_TOKEN:/u, `${filename}:${index + 1}`);
      assert.match(step, /gh auth setup-git/u, `${filename}:${index + 1}`);
    }
  }
});

test("release Git pushes use repository-scoped App tokens from the main-only environment", () => {
  for (const { filename } of Object.values(releaseWorkflows)) {
    const workflow = parseYaml(readWorkflow(filename));
    let pushes = 0;
    for (const job of Object.values(workflow.jobs)) {
      const steps = job.steps ?? [];
      const tokenSteps = new Map();
      for (const [index, step] of steps.entries()) {
        if (step.uses?.startsWith("actions/create-github-app-token@")) {
          assert.equal(job.environment, "release", filename);
          assert.match(step.uses, /@[a-f0-9]{40}$/u, filename);
          assert.deepEqual(
            step.with,
            {
              "client-id": "${{ vars.RELEASE_APP_CLIENT_ID }}",
              "private-key": "${{ secrets.RELEASE_APP_PRIVATE_KEY }}",
              "permission-contents": "write",
            },
            filename,
          );
          tokenSteps.set(step.id, index);
        }
        const token = step.env?.GH_TOKEN?.match(
          /^\$\{\{ steps\.([\w-]+)\.outputs\.token \}\}$/u,
        );
        // Hooks run repository and dependency code; keep them away from it.
        if (token) {
          const commands = (step.run ?? "")
            .replace(/\s+#[^\n]*/gu, "")
            .split(/\n|&&|;|\|/u);
          for (const command of commands) {
            if (
              /\bgit(?:\s+-{1,2}\S+(?:\s+[^-\s]\S*)?)*\s+commit\b/u.test(
                command,
              )
            ) {
              assert.match(
                command,
                /\s--no-verify\b/u,
                `${filename}: ${step.name} commits while holding the push token`,
              );
            }
          }
        }
        if (!/\bgit\b[^\n]*\bpush\b/u.test(step.run ?? "")) continue;
        pushes += 1;
        assert.equal(job.environment, "release", filename);
        assert.ok(token, `${filename}: ${step.name} must use an App token`);
        assert.ok(tokenSteps.get(token[1]) < index, filename);
        assert.match(step.run, /gh auth setup-git/u, filename);
      }
      assert.ok(!job.env?.GH_TOKEN, filename);
    }
    assert.ok(!workflow.env?.GH_TOKEN, filename);
    assert.ok(pushes > 0, filename);
    assert.doesNotMatch(
      readWorkflow(filename),
      /secrets\.DEPENDENCY_UPDATE_PAT/u,
      filename,
    );
  }
});

test("Google renews its App token after building artifacts and before pushing the tag", () => {
  const workflow = parseYaml(readWorkflow("release-google.yml"));
  const steps = workflow.jobs.release.steps;
  const build = steps.findIndex(
    (step) => step.name === "Build release artifacts",
  );
  const token = steps.findIndex((step) => step.id === "release-tag-token");
  const push = steps.findIndex((step) => step.name === "Create and push tag");
  assert.ok(build >= 0 && build < token && token < push);
  assert.equal(
    steps[push].env.GH_TOKEN,
    "${{ steps.release-tag-token.outputs.token }}",
  );
});

test("Apple release keeps its Bundler files across a current tag checkout", () => {
  const workflow = readWorkflow("release-apple.yml");
  const preserve = extractNamedStep(workflow, "Preserve Bundler files").source;
  assert.ok(
    preserve.includes("cp packages/apple/Gemfile packages/apple/Gemfile.lock"),
  );
  assert.ok(
    preserve.includes(
      'echo "BUNDLE_GEMFILE=$TOOLING/Gemfile" >> "$GITHUB_ENV"',
    ),
  );
  assert.ok(
    workflow.indexOf("- name: Preserve Bundler files") <
      workflow.indexOf("- name: Checkout release tag (current version)"),
  );
  // Tags cut before the Gemfile existed delete a workspace path on checkout.
  assert.doesNotMatch(workflow, /BUNDLE_GEMFILE: \$\{\{ github\.workspace/u);
});

test("library releases wait for the natives of the tree they publish", () => {
  for (const [library, natives] of [
    ["react-native", "google apple-swiftpm"],
    ["expo", "google apple-swiftpm"],
    ["crosstive", "google apple-swiftpm"],
    ["flutter", "google apple-swiftpm"],
    ["godot", "google"],
    ["kmp", "google"],
  ]) {
    const workflow = readWorkflow(`release-${library}.yml`);
    const preserve = extractNamedStep(
      workflow,
      "Preserve the native registry wait",
    );
    const checkout = extractNamedStep(
      workflow,
      "Checkout release tag (current version)",
    );
    const wait = extractNamedStep(
      workflow,
      "Require published native packages",
    );
    // A current retry publishes the tag's pins: copy the script before the
    // checkout, then wait unconditionally right after it and before any push.
    // extractNamedStep keeps the next step's leading comments; drop them.
    const text = (step) => step.source.replace(/(?:\n[ \t]*(?:#.*)?)+$/u, "");
    assert.ok(preserve.startIndex < checkout.startIndex, library);
    assert.equal(checkout.endIndex, wait.startIndex, library);
    assert.ok(
      wait.startIndex <
        findExecutableLineIndex(workflow, /\bgit\b[^#]*\bpush\b/u),
      library,
    );
    assert.equal(
      text(preserve),
      [
        "      - name: Preserve the native registry wait",
        "        run: |",
        '          mkdir -p "$RUNNER_TEMP/openiap-scripts/ci"',
        '          cp "$GITHUB_WORKSPACE/scripts/release-branch-policy.mjs" "$RUNNER_TEMP/openiap-scripts/"',
        '          cp "$GITHUB_WORKSPACE/scripts/ci/wait-for-openiap-natives.mjs" "$RUNNER_TEMP/openiap-scripts/ci/"',
      ].join("\n"),
      library,
    );
    assert.equal(
      text(wait),
      [
        "      - name: Require published native packages",
        "        run: >-",
        '          node "$RUNNER_TEMP/openiap-scripts/ci/wait-for-openiap-natives.mjs"',
        `          --root "$GITHUB_WORKSPACE" ${natives}`,
      ].join("\n"),
      library,
    );
  }
});

test("Apple release lints the podspec before repository mutation and never calls Trunk", () => {
  const workflow = readWorkflow("release-apple.yml");
  const validation = workflow.indexOf("- name: Validate Podspec");
  const commit = workflow.indexOf("- name: Commit version update");
  const tag = workflow.indexOf("- name: Create and push tag");
  const release = workflow.indexOf("- name: Create GitHub Release");
  assert.ok(validation >= 0 && validation < commit);
  assert.ok(commit < tag);
  // The tag is the Swift package release, so nothing may fail after it but the release page.
  assert.doesNotMatch(workflow.slice(tag, release), /\bpod\b/u);
  assert.doesNotMatch(workflow, /pod trunk|COCOAPODS_TRUNK_TOKEN/u);
});

test("Godot imports and removes signing credentials around codesigning", () => {
  const workflow = readWorkflow("release-godot.yml");
  const androidBuild = workflow.indexOf("- name: Build Android AAR");
  const certificate = workflow.indexOf(
    "- name: Import Developer ID certificate",
  );
  const signing = workflow.indexOf("- name: Prepare addon directory");
  const verify = workflow.indexOf("- name: Verify release zip");
  const cleanup = workflow.indexOf("- name: Remove Apple signing credentials");
  const mutation = workflow.indexOf("- name: Commit version update and tag");
  assert.ok(androidBuild < certificate);
  assert.ok(certificate < signing);
  assert.ok(signing < verify);
  assert.ok(verify < cleanup);
  assert.ok(cleanup < mutation);
  assert.match(
    workflow.slice(cleanup, mutation),
    /if: \$\{\{ always\(\) && inputs\.notarize_macos \}\}/u,
  );
  assert.match(workflow.slice(cleanup, mutation), /security delete-keychain/u);
});

test("Godot verifies notarization without stapling flat frameworks", () => {
  const workflow = readWorkflow("release-godot.yml");
  const notarize = extractNamedStep(workflow, "Notarize macOS frameworks");
  assert.match(notarize.source, /--output-format json/u);
  assert.match(notarize.source, /\.status \/\/ empty/u);
  assert.match(notarize.source, /xcrun notarytool log/u);
  assert.doesNotMatch(workflow, /xcrun stapler/u);
});

test("core, framework and CodeQL branch CI only targets main", () => {
  for (const filename of ["ci.yml", "codeql.yml", ...frameworkCiWorkflows]) {
    const workflow = parseYaml(readWorkflow(filename));
    assert.deepEqual(workflow.on.pull_request.branches, ["main"], filename);
    assert.deepEqual(workflow.on.push.branches, ["main"], filename);
  }
});

test("Commerce Protocol current retries cannot reuse an unscoped npm release", () => {
  assert.throws(
    () =>
      assertReleaseTag(
        {
          packageId: "commerce-protocol",
          source: "main",
          tag: "openiap-commerce-protocol-0.1.0",
          expectedVersion: "0.1.0",
          expectedName: "@hyodotdev/openiap-commerce-protocol",
        },
        (args) => {
          assert.equal(
            args[0],
            "show",
            "reject package identity before fetching or checking out a tag",
          );
          return JSON.stringify({
            name: "openiap-commerce-protocol",
            version: "0.1.0",
          });
        },
      ),
    /different npm package/,
  );
  assert.match(
    readWorkflow("release-openiap.yml"),
    /"\$PACKAGE_ID" "\$RELEASE_BRANCH" "\$TAG" "\$VERSION" \\\n\s+"\$PACKAGE_NAME"/,
  );
});

const nativeVersions = {
  google: "3.6.1",
  apple: "3.6.0",
  clientProtocol: "1.1.0",
};
// Both tags embed main's Client Protocol unless a test says otherwise.
const withManifest = (git) => (args) =>
  args[0] === "show"
    ? JSON.stringify({ clientProtocol: nativeVersions.clientProtocol })
    : git(args);
// One `git log --format=%x00%h %s --name-only` entry.
const logEntry = (subject, ...files) => `\0${subject}\n\n${files.join("\n")}\n`;
const rangeOf = (args) => args.find((arg) => arg.endsWith("..HEAD"));
const googleSource =
  "packages/google/openiap/src/main/java/dev/hyo/openiap/OpenIapModule.kt";

test("the native gate lists source commits since each native release tag", () => {
  const ranges = [];
  const git = (args) => {
    ranges.push(rangeOf(args));
    return rangeOf(args) === "google-3.6.1..HEAD"
      ? logEntry("abc1234 fix(google): a store fix", googleSource) +
          logEntry("def5678 chore(release): openiap-google@3.6.1", googleSource)
      : logEntry(
          "0123abc chore(release): openiap-apple@3.6.0",
          "Package.swift",
        );
  };
  assert.deepEqual(
    findUnreleasedNativeChanges(nativeVersions, { git: withManifest(git) }),
    [
      {
        label: "openiap-google",
        tag: "google-3.6.1",
        commits: ["abc1234 fix(google): a store fix"],
      },
    ],
  );
  assert.deepEqual(ranges, ["google-3.6.1..HEAD", "3.6.0..HEAD"]);
});

test("the native gate counts only what the native packages ship", () => {
  const git = (args) =>
    rangeOf(args) === "google-3.6.1..HEAD"
      ? logEntry(
          "1111111 test(google): a test",
          "packages/google/openiap/src/testPlay/java/X.kt",
        ) +
        logEntry(
          "2222222 docs(google): the example",
          "packages/google/Example/app/build.gradle.kts",
        ) +
        logEntry(
          "3333333 fix(google): keep rules",
          "packages/google/openiap/consumer-rules.pro",
        )
      : logEntry("4444444 fix(apple): the SwiftPM manifest", "Package.swift") +
        logEntry(
          "5555555 test(apple): a test",
          "packages/apple/Tests/OpenIapTests/X.swift",
        );
  assert.deepEqual(
    findUnreleasedNativeChanges(nativeVersions, { git: withManifest(git) }),
    [
      {
        label: "openiap-google",
        tag: "google-3.6.1",
        commits: ["3333333 fix(google): keep rules"],
      },
      {
        label: "openiap-apple",
        tag: "3.6.0",
        commits: ["4444444 fix(apple): the SwiftPM manifest"],
      },
    ],
  );
});

test("the release gates know every native publication input", () => {
  const published = [
    "packages/google/core/build.gradle.kts",
    "packages/google/core/consumer-rules.pro",
    "packages/google/core/src/main/AndroidManifest.xml",
    "packages/conformance/android/build.gradle.kts",
    "packages/conformance/android/src/main/kotlin/dev/hyo/openiap/conformance/StoreConformanceSuite.kt",
    "packages/conformance/apple/Sources/ProviderConformance.swift",
  ];
  for (const file of published) {
    assert.equal(shipsInAnyPackage(file), true, file);
  }
  assert.equal(
    shipsIn("google", "packages/google/core/consumer-rules.pro"),
    true,
  );
  assert.equal(
    shipsIn("google", "packages/conformance/android/build.gradle.kts"),
    true,
  );
  assert.equal(
    shipsIn(
      "apple",
      "packages/conformance/apple/Sources/ProviderConformance.swift",
    ),
    true,
  );
  assert.deepEqual(findUnnotedSourceChanges(published), published);
  for (const file of [
    "packages/google/core/src/test/java/dev/hyo/openiap/OpenIapProviderTest.kt",
    "packages/google/openiap/src/testPlay/java/dev/hyo/openiap/conformance/PlayStoreConformanceTest.kt",
    "packages/conformance/test/runner.test.mjs",
  ]) {
    assert.equal(shipsInAnyPackage(file), false, file);
  }
  assert.deepEqual(
    findUnnotedSourceChanges([
      "packages/google/core/src/test/java/dev/hyo/openiap/OpenIapProviderTest.kt",
    ]),
    [],
  );
});

test("the client protocol's purchase-flow helper and its mirrors need a release card", () => {
  const published = [
    ["client-protocol", "specs/client/src/purchase-flow.ts"],
    ["client-protocol", "specs/client/src/purchase-flow-core.ts"],
    ["client-protocol", "specs/client/src/purchase-flow-confirmers.ts"],
    ["react-native", "libraries/react-native-iap/src/purchase-flow.ts"],
    ["react-native", "libraries/react-native-iap/src/purchase-flow-core.ts"],
    [
      "react-native",
      "libraries/react-native-iap/src/purchase-flow-confirmers.ts",
    ],
    ["expo", "libraries/expo-iap/src/purchase-flow.ts"],
    ["expo", "libraries/expo-iap/src/purchase-flow-core.ts"],
    ["expo", "libraries/expo-iap/src/purchase-flow-confirmers.ts"],
    [
      "crosstive",
      "libraries/crosstive-iap/modules/iap/lib/purchase-flow-core.ts",
    ],
    ["crosstive", "libraries/crosstive-iap/modules/iap/android/IapModule.kt"],
    ["crosstive", "libraries/crosstive-iap/modules/iap/ios/IapModule.swift"],
  ];
  for (const [packageId, file] of published) {
    assert.equal(shipsIn(packageId, file), true, file);
  }
  assert.deepEqual(
    findUnnotedSourceChanges(published.map(([, file]) => file)),
    published.map(([, file]) => file),
  );
  assert.equal(
    shipsInAnyPackage("specs/client/test/purchase-flow.test.ts"),
    false,
  );
});

test("the native gate flags core and conformance-only changes", () => {
  const seenRoots = {};
  const git = (args) => {
    seenRoots[rangeOf(args)] = args.slice(args.indexOf("--") + 1);
    return rangeOf(args) === "google-3.6.1..HEAD"
      ? logEntry(
          "aaaaaaa fix(core): keep provider factories",
          "packages/google/core/consumer-rules.pro",
        ) +
          logEntry(
            "bbbbbbb feat(conformance): extend the android suite",
            "packages/conformance/android/src/main/kotlin/dev/hyo/openiap/conformance/StoreConformanceSuite.kt",
          )
      : logEntry(
          "ccccccc feat(conformance): extend the swift suite",
          "packages/conformance/apple/Sources/ProviderConformance.swift",
        );
  };
  assert.deepEqual(
    findUnreleasedNativeChanges(nativeVersions, { git: withManifest(git) }),
    [
      {
        label: "openiap-google",
        tag: "google-3.6.1",
        commits: [
          "aaaaaaa fix(core): keep provider factories",
          "bbbbbbb feat(conformance): extend the android suite",
        ],
      },
      {
        label: "openiap-apple",
        tag: "3.6.0",
        commits: ["ccccccc feat(conformance): extend the swift suite"],
      },
    ],
  );
  assert.deepEqual(seenRoots["google-3.6.1..HEAD"], [
    "packages/google",
    "packages/conformance/android",
  ]);
  assert.deepEqual(seenRoots["3.6.0..HEAD"], [
    "packages/apple",
    "packages/conformance/apple",
    "Package.swift",
    "openiap.podspec",
  ]);
});

test("the native gate refuses a library release while a native change is unreleased", () => {
  const git = (args) =>
    rangeOf(args) === "3.6.0..HEAD"
      ? logEntry(
          "abc1234 feat(apple): a new API",
          "packages/apple/Sources/OpenIapModule.swift",
        )
      : "";
  assert.throws(
    () => assertNativesReleased(nativeVersions, { git: withManifest(git) }),
    /Native gate: release the native packages first.*openiap-apple since 3\.6\.0: abc1234 feat\(apple\): a new API/,
  );
  assert.doesNotThrow(() =>
    assertNativesReleased(nativeVersions, { git: withManifest(() => "") }),
  );
});

test("an openiap-web release waits for the Client Protocol it depends on", () => {
  const versions = { ...nativeVersions, clientProtocol: "2.0.0" };
  const protocol = (log) => (args) =>
    args[0] === "show" ? '{"clientProtocol":"2.0.0"}' : log(args);
  assert.throws(
    () =>
      assertClientProtocolReleased(versions, {
        git: protocol(() =>
          logEntry(
            "abc1234 feat(spec): a new type",
            "specs/client/schema/type-web.graphql",
          ),
        ),
      }),
    /openiap-web\. @hyodotdev\/openiap-client-protocol since openiap-client-protocol-2\.0\.0: abc1234/,
  );
  assert.doesNotThrow(() =>
    assertClientProtocolReleased(versions, {
      git: protocol(() =>
        logEntry("abc1234 docs(spec): notes", "specs/client/README.md"),
      ),
    }),
  );
  const releaseBranch = parseYaml(readWorkflow("release-openiap.yml")).jobs[
    "release-branch"
  ];
  const gate = releaseBranch.steps.find(({ run }) =>
    run?.includes("client-protocol-gate"),
  );
  assert.equal(gate.if, "inputs.package == 'web'");
  assert.match(gate.run, /npm view "@hyodotdev\/openiap-client-protocol@/);
  assert.ok(
    releaseBranch.steps.some(
      ({ run }) => run === 'npm view "$PACKAGE_NAME" name',
    ),
    "a name missing from npm must stop the run before it tags",
  );
});

test("only a workspace range on an npm package of this repository resolves", () => {
  const protocol = "@hyodotdev/openiap-client-protocol";
  assert.equal(
    publishedRange(protocol, "workspace:^"),
    `^${clientProtocolVersion()}`,
  );
  assert.equal(publishedRange("yaml", "^2.0.0"), "^2.0.0");
  for (const [name, range] of [
    [protocol, "workspace:*"],
    ["yaml", "workspace:^"],
  ]) {
    assert.throws(() => publishedRange(name, range), /Unsupported npm/);
  }
});

test("openiap-web and openiap-win ship their library source only", () => {
  for (const [packageId, file, expected] of [
    ["web", "packages/web/src/index.ts", true],
    ["web", "packages/web/src/core/types.ts", true],
    ["web", "packages/web/src/server/providers/paddle.ts", true],
    ["web", "packages/web/src/server/main.ts", false],
    ["web", "packages/web/src/clients/web/app.ts", false],
    ["win", "packages/win/src/store.rs", true],
    ["win", "packages/win/Example/src/main.rs", false],
  ]) {
    assert.equal(shipsIn(packageId, file), expected, file);
  }
});

test("openiap-win publishes the tagged crate with a short-lived token", () => {
  const { jobs } = parseYaml(readWorkflow("release-win.yml"));
  const publish = jobs["publish-crate"];
  assert.deepEqual(publish.permissions, {
    contents: "read",
    "id-token": "write",
  });
  assert.match(publish.steps[0].with.ref, /^refs\/tags\/openiap-win-/);
  assert.doesNotMatch(
    readWorkflow("release-win.yml"),
    /CARGO_REGISTRY_TOKEN: \$\{\{ secrets/,
  );
  const login = "rust-lang/crates-io-auth-action@";
  assert.ok(
    jobs["crates-login-check"].steps[0].uses.startsWith(login) &&
      jobs.deploy.needs.includes("crates-login-check"),
    "a missing trusted publisher must stop the run before it tags",
  );
  const names = publish.steps.map(({ name }) => name);
  assert.ok(
    names.indexOf("Publish to crates.io") <
      names.indexOf("Verify the published crate matches the tag"),
  );
});

test("the native gate holds libraries until both natives embed main's Client Protocol", () => {
  const embedded = { "google-3.6.1": "1.1.0", "3.6.0": "1.0.3" };
  const git = (args) => {
    if (args[0] !== "show") return "";
    const tag = args[1].slice(0, args[1].indexOf(":"));
    if (!(tag in embedded)) throw new Error("fatal: path not in tree");
    return JSON.stringify({ clientProtocol: embedded[tag] });
  };
  assert.deepEqual(
    findUnreleasedNativeChanges(
      { ...nativeVersions, clientProtocol: "1.1.0" },
      { git },
    ),
    [
      {
        label: "openiap-apple",
        tag: "3.6.0",
        commits: ["embeds Client Protocol 1.0.3, main pins 1.1.0"],
      },
    ],
  );
  assert.deepEqual(
    findUnreleasedNativeChanges(
      { google: "3.6.0", apple: "3.6.0", clientProtocol: "1.1.0" },
      { git },
    ).map(({ tag, commits }) => [tag, commits]),
    [
      ["google-3.6.0", ["embeds Client Protocol (none), main pins 1.1.0"]],
      ["3.6.0", ["embeds Client Protocol 1.0.3, main pins 1.1.0"]],
    ],
  );
  // A tag and a manifest that both name no Client Protocol still hold.
  assert.deepEqual(
    findUnreleasedNativeChanges(
      { google: "3.6.1", apple: "3.6.0" },
      { git: () => "" },
    ).map(({ commits }) => commits),
    [
      ["embeds Client Protocol (none), main pins (none)"],
      ["embeds Client Protocol (none), main pins (none)"],
    ],
  );
  // A manifest that names no Client Protocol holds both natives.
  assert.equal(
    findUnreleasedNativeChanges({ google: "3.6.1", apple: "3.6.0" }, { git })
      .length,
    2,
  );
});

test("the native gate asks for full history when a release tag is missing", () => {
  const git = () => {
    throw new Error("fatal: bad revision");
  };
  assert.throws(
    () =>
      findUnreleasedNativeChanges(nativeVersions, { git: withManifest(git) }),
    /Cannot compare with release tag 'google-3\.6\.1'.*fetch-depth: 0/,
  );
});

test("a library release skips the native gate only for a prerelease or a retry", () => {
  const refs = [];
  const git = (tagExists) => (args) => {
    refs.push(args.at(-1));
    if (!tagExists) throw new Error("exit 1");
    return "";
  };
  const tag = `refs/tags/react-native-iap-${versionSources["react-native"].read(repoRoot)}`;
  assert.match(
    nativeGateSkipReason("react-native", "rc-bump", "false", {
      git: git(false),
    }),
    /prerelease/,
  );
  assert.match(
    nativeGateSkipReason("react-native", "patch", "true", { git: git(false) }),
    /prerelease/,
  );
  assert.equal(
    nativeGateSkipReason("react-native", "patch", "false", { git: git(true) }),
    null,
  );
  assert.equal(
    nativeGateSkipReason("react-native", "current", "false", {
      git: git(false),
    }),
    null,
  );
  assert.ok(
    nativeGateSkipReason("react-native", "current", "false", {
      git: git(true),
    }).includes(`${tag.slice("refs/tags/".length)} exists`),
  );
  assert.deepEqual(refs, [tag, tag]);
  assert.throws(
    () => nativeGateSkipReason("google", "patch", "false"),
    /Unknown framework library 'google'/,
  );
});

test("the native gate knows the tag each library release cuts", () => {
  for (const [library, releaseTag] of Object.entries(libraryReleaseTags)) {
    assert.match(
      readWorkflow(`release-${library}.yml`),
      new RegExp(`RELEASE_TAG="${releaseTag("")}\\$\\{?(NEW_)?VERSION`),
      library,
    );
  }
});

test("every framework library release runs the native gate from full history", () => {
  for (const library of Object.keys(libraryReleaseTags)) {
    const filename = `release-${library}.yml`;
    const workflow = readFileSync(
      resolve(repoRoot, ".github/workflows", filename),
      "utf8",
    );
    const start = workflow.indexOf("  release-branch:\n");
    const job = workflow.slice(
      start,
      workflow.indexOf("\n\n  validate", start),
    );
    assert.match(job, /fetch-depth: 0/, `${filename} release-branch checkout`);
    assert.match(
      job,
      new RegExp(
        String.raw`OPENIAP_ALLOW_UNRELEASED_NATIVE: \$\{\{ inputs\.allow_unreleased_native \}\}\n\s+run: >-\n\s+node scripts/release-branch-policy\.mjs native-gate ${library}\n`,
      ),
      `${filename} runs the native gate`,
    );
    assert.match(
      workflow,
      /\n      allow_unreleased_native:\n/,
      `${filename} input`,
    );
  }
});
