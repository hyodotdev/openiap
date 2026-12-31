import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { parse } from "yaml";
import { releasePackage, resolveWorkspaceRanges } from "./release-openiap.mjs";
import { nextVersion, writeVersion } from "./release-win.mjs";
import { isolateGitEnvironment } from "./git-test-environment.mjs";
import { historicalNextArchive } from "./assert-release-tag.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const entries = [
  [
    "client-protocol",
    "@hyodotdev/openiap-client-protocol",
    "specs/client",
    "openiap-client-protocol",
    "0.1.0",
  ],
  [
    "commerce-protocol",
    "@hyodotdev/openiap-commerce-protocol",
    "specs/commerce-protocol",
    "hyodotdev-openiap-commerce-protocol",
    "0.1.0",
  ],
  ["cli", "@hyodotdev/openiap", "packages/cli", "openiap", "0.1.0"],
  ["web", "@hyodotdev/openiap-web", "packages/web", "openiap-web", "0.1.0"],
];

// [current, mode, prerelease, next]
const versionCases = [
  ["1.2.3", "major", "true", "2.0.0-rc.1"],
  ["1.2.3", "minor", "true", "1.3.0-rc.1"],
  ["1.2.3", "patch", "true", "1.2.4-rc.1"],
  ["2.0.0-rc.0", "rc-bump", "false", "2.0.0-rc.1"],
  ["2.0.0-rc.1", "rc-bump", "false", "2.0.0-rc.2"],
  ["2.0.0-rc.1", "patch", "false", "2.0.0"],
  ["2.0.0-rc.1", "major", "false", "2.0.0"],
  ["2.1.0-rc.1", "minor", "false", "2.1.0"],
  ["2.0.0-rc.1", "current", "false", "2.0.0-rc.1"],
  ["2.0.0", "current", "false", "2.0.0"],
  ["0.0.0", "patch", "false", "0.0.1"],
];

function fixture(t) {
  const directory = realpathSync(
    mkdtempSync(join(tmpdir(), "openiap-release-")),
  );
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const write = (path, value) => {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), JSON.stringify(value));
  };
  // The mirror matches the Client Protocol manifest below; natives are free.
  write("openiap-versions.json", {
    clientProtocol: "0.1.0",
    google: "3.4.1",
    apple: "3.4.0",
  });
  for (const [, name, path, , version] of entries)
    write(`${path}/package.json`, { name, version });
  return { directory, write };
}

test("each package produces its own scoped identity, directory, and tag", (t) => {
  const { directory } = fixture(t);
  for (const [id, name, path, prefix, version] of entries) {
    assert.deepEqual(releasePackage(id, directory), {
      name,
      path: `${path}/package.json`,
      directory: path,
      tagPrefix: prefix,
      version,
    });
  }
});

test("release identity rejects unknown selectors, private packages, and old names", (t) => {
  const { directory, write } = fixture(t);
  for (const id of [
    "conformance",
    "__proto__",
    "constructor",
    "../cli",
    "cli\nBAD=value",
  ]) {
    assert.throws(
      () => releasePackage(id, directory),
      /Unknown OpenIAP npm package/,
    );
  }
  for (const [id, name, path] of entries) {
    write(`${path}/package.json`, {
      name: name.replace("@hyodotdev/", ""),
      version: "0.1.0",
    });
    assert.throws(() => releasePackage(id, directory), /must publish/);
    write(`${path}/package.json`, { name, version: "0.1.0", private: true });
    assert.throws(() => releasePackage(id, directory), /must publish/);
  }
});

test("a Client Protocol release requires the manifest mirror to already match", (t) => {
  const { directory, write } = fixture(t);
  for (const version of ["0.1.0", "0.1.0-alpha.0", "0.1.0-beta.0"]) {
    write("specs/client/package.json", { name: entries[0][1], version });
    write("openiap-versions.json", {
      clientProtocol: version,
      google: "3.4.1",
      apple: "3.4.0",
    });
    assert.equal(releasePackage("client-protocol", directory).version, version);
  }
  // A bump that never reached the mirror must not publish.
  write("specs/client/package.json", { name: entries[0][1], version: "0.2.0" });
  assert.throws(
    () => releasePackage("client-protocol", directory),
    /clientProtocol 0\.1\.0-beta\.0 must equal specs\/client\/package\.json 0\.2\.0/,
  );
  // Natives cannot drag the mirror anywhere.
  write("openiap-versions.json", {
    clientProtocol: "3.4.0",
    google: "3.4.1",
    apple: "3.4.0",
  });
  assert.throws(
    () => releasePackage("client-protocol", directory),
    /clientProtocol 3\.4\.0 must equal specs\/client\/package\.json 0\.2\.0/,
  );
});

test("a workspace dependency publishes as the range of its in-tree version", (t) => {
  const { directory, write } = fixture(t);
  const [, name, path] = entries.find(([id]) => id === "web");
  const protocol = entries[0][1];
  const publish = (range) => {
    write(`${path}/package.json`, {
      name,
      version: "0.1.0",
      dependencies: { [protocol]: range, other: "^1.0.0" },
    });
    resolveWorkspaceRanges("web", directory);
    return JSON.parse(
      readFileSync(join(directory, path, "package.json"), "utf8"),
    ).dependencies;
  };
  assert.deepEqual(publish("workspace:^"), {
    [protocol]: "^0.1.0",
    other: "^1.0.0",
  });
  assert.throws(() => publish("workspace:*"), /Unsupported npm dependency/);
});

test("the npm lane resolves workspace ranges before it packs or publishes", () => {
  const { jobs } = parse(
    readFileSync(join(root, ".github/workflows/release-openiap.yml"), "utf8"),
  );
  for (const job of [jobs.validate, jobs["publish-npm"]]) {
    const runs = job.steps.map(({ run }) => run ?? "");
    const resolved = runs.findIndex((run) => run.includes("resolve-workspace"));
    const packed = runs.findIndex((run) =>
      /^\s*npm (pack|publish) /mu.test(run),
    );
    assert.ok(resolved >= 0 && resolved < packed);
  }
});

test("openiap-win picks the version npm would and records it in both lockfiles", (t) => {
  const { directory } = fixture(t);
  for (const [current, mode, prerelease, expected] of versionCases) {
    assert.equal(
      nextVersion(current, mode, prerelease === "true"),
      expected,
      `${current} ${mode} ${prerelease}`,
    );
  }
  assert.throws(() => nextVersion("1.0.0", "rc-bump"), /not an rc version/);
  assert.throws(() => nextVersion("1.0.0", "typo"), /Unknown version mode/);

  const files = ["Cargo.toml", "Cargo.lock", "Example/Cargo.lock"].map(
    (file) => `packages/win/${file}`,
  );
  for (const file of files) {
    mkdirSync(dirname(join(directory, file)), { recursive: true });
    copyFileSync(join(root, file), join(directory, file));
  }
  writeVersion("9.8.7", directory);
  for (const file of files) {
    const before = readFileSync(join(root, file), "utf8").split("\n");
    const changed = readFileSync(join(directory, file), "utf8")
      .split("\n")
      .filter((line, index) => line !== before[index]);
    assert.deepEqual(
      changed.map((line) => line.trim()),
      ['version = "9.8.7"'],
      file,
    );
  }
});

test("GitHub environment output contains only allowlisted package metadata", (t) => {
  const { directory } = fixture(t);
  const envFile = join(directory, "github-env");
  const script = join(root, "scripts/release-openiap.mjs");
  const output = execFileSync(process.execPath, [script, "cli"], {
    cwd: directory,
    encoding: "utf8",
    env: { ...process.env, GITHUB_ENV: envFile },
  });
  assert.equal(
    output,
    "PACKAGE_NAME=@hyodotdev/openiap\nPACKAGE_DIR=packages/cli\nPACKAGE_MANIFEST=packages/cli/package.json\nTAG_PREFIX=openiap\n",
  );
  assert.equal(readFileSync(envFile, "utf8"), output);
  const denied = spawnSync(process.execPath, [script, "cli\nBAD=value"], {
    cwd: directory,
    encoding: "utf8",
    env: { ...process.env, GITHUB_ENV: envFile },
  });
  assert.equal(denied.status, 1);
  assert.equal(readFileSync(envFile, "utf8"), output);
});

test("release branch guard permits both main channels and keeps the old suite retired", (t) => {
  const { directory, write } = fixture(t);
  const script = join(directory, "scripts/release-branch-policy.mjs");
  mkdirSync(dirname(script), { recursive: true });
  copyFileSync(join(root, "scripts/release-branch-policy.mjs"), script);
  write("packages/conformance/package.json", { version: "2.0.0" });
  write("packages/web/package.json", { version: "0.0.0" });
  for (const [id, mode, prerelease, branch, status] of [
    ["client-protocol", "current", "false", "main", 0],
    ["client-protocol", "patch", "false", "main", 0],
    ["client-protocol", "current", "false", "next", 1],
    ["commerce-protocol", "patch", "false", "main", 0],
    ["cli", "patch", "false", "main", 0],
    ["cli", "minor", "true", "next", 1],
    ["cli", "minor", "true", "main", 0],
    ["web", "current", "false", "main", 1],
    ["web", "patch", "false", "main", 0],
    ["conformance", "current", "false", "main", 1],
  ]) {
    const result = spawnSync(
      process.execPath,
      [script, "guard", id, mode, prerelease, branch],
      {
        cwd: directory,
        encoding: "utf8",
      },
    );
    assert.equal(
      result.status,
      status,
      `${id} ${mode} ${branch}: ${result.stderr}`,
    );
  }
});

test("exact scoped releases use main for alpha, beta and stable", (t) => {
  const { directory } = fixture(t);
  const script = join(directory, "scripts/release-branch-policy.mjs");
  mkdirSync(dirname(script), { recursive: true });
  copyFileSync(join(root, "scripts/release-branch-policy.mjs"), script);
  for (const [id] of entries) {
    for (const [mode, target, branch, expected] of [
      ["exact", "0.1.0-alpha.0", "next", 1],
      ["exact", "0.1.0-alpha.0", "main", 0],
      ["exact", "0.1.0-beta.0", "main", 0],
      ["exact", "0.1.0", "main", 0],
      ["exact", "0.1.0", "next", 1],
      ["exact", "", "next", 1],
      ["exact", "--help", "next", 1],
      ["current", "0.1.0-alpha.0", "next", 1],
      ["typo", "", "main", 1],
    ]) {
      const result = spawnSync(
        process.execPath,
        [script, "guard", id, mode, "false", branch, target],
        { cwd: directory, encoding: "utf8" },
      );
      assert.equal(
        result.status,
        expected,
        `${id} ${mode} ${target} ${branch}: ${result.stderr}`,
      );
    }
  }
});

test("version sync preserves the npm versions that are independent", (t) => {
  const { directory, write } = fixture(t);
  const paths = [
    "scripts/sync-versions.sh",
    "scripts/release-branch-policy.mjs",
    "scripts/verify-docs-version-metadata.mjs",
    "packages/docs/package.json",
    "packages/apple/package.json",
    "packages/google/package.json",
    "packages/google/openiap/build.gradle.kts",
    "libraries/expo-iap/package.json",
    "libraries/crosstive-iap/modules/iap/package.json",
    "libraries/crosstive-iap/modules/iap/crosstive-module.json",
    "libraries/crosstive-iap/modules/iap/Package.swift",
    "libraries/crosstive-iap/modules/iap/CrosstiveIap.podspec",
    "libraries/react-native-iap/package.json",
    "libraries/flutter_inapp_purchase/pubspec.yaml",
    "libraries/flutter_inapp_purchase/ios/flutter_inapp_purchase/Package.swift",
    "libraries/flutter_inapp_purchase/macos/flutter_inapp_purchase/Package.swift",
    "libraries/godot-iap/addons/godot-iap/plugin.cfg",
    "libraries/kmp-iap/gradle.properties",
    "libraries/kmp-iap/gradle/libs.versions.toml",
    "libraries/maui-iap/src/OpenIap.Maui/OpenIap.Maui.csproj",
  ];
  for (const path of paths) {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    copyFileSync(join(root, path), join(directory, path));
  }
  mkdirSync(join(directory, "packages/apple/Sources"), { recursive: true });
  mkdirSync(join(directory, "libraries/godot-iap/scripts"), {
    recursive: true,
  });
  mkdirSync(join(directory, "specs/client/scripts"), { recursive: true });
  // Source distribution is independent of package version propagation.
  writeFileSync(
    join(directory, "libraries/godot-iap/scripts/sync-versions.sh"),
    "#!/bin/sh\nexit 0\n",
    { mode: 0o755 },
  );
  writeFileSync(
    join(directory, "specs/client/scripts/sync-to-platforms.mjs"),
    "",
  );
  const nativeBefore = readFileSync(
    join(directory, "openiap-versions.json"),
    "utf8",
  );
  // The Commerce Protocol and the CLI version on their own cadence; the Client
  // Protocol does not, so it is exercised by the drift test below.
  const independent = entries.filter(([id]) => id !== "client-protocol");
  for (const version of ["0.2.0", "0.2.0-alpha.0", "0.2.0-beta.0"]) {
    for (const [, name, path] of independent)
      write(`${path}/package.json`, { name, version });
    execFileSync("bash", ["scripts/sync-versions.sh"], { cwd: directory });
    for (const [, , path] of independent) {
      assert.equal(
        JSON.parse(readFileSync(join(directory, path, "package.json"), "utf8"))
          .version,
        version,
      );
    }
    assert.equal(
      readFileSync(join(directory, "openiap-versions.json"), "utf8"),
      nativeBefore,
    );
    // The docs site is not versioned; sync must leave its pin alone.
    assert.equal(
      JSON.parse(
        readFileSync(join(directory, "packages/docs/package.json"), "utf8"),
      ).version,
      "0.0.0",
    );
  }

  // The release lane: a Client Protocol bump reaches the mirror through sync,
  // so `npm version` in the Bump step and the manifest the whole repo reads
  // cannot drift apart. Before this, sync asserted equality instead of
  // propagating and every bump mode was dead on arrival.
  write("specs/client/package.json", {
    name: entries[0][1],
    version: "0.2.0",
  });
  execFileSync("bash", ["scripts/sync-versions.sh"], { cwd: directory });
  const synced = JSON.parse(
    readFileSync(join(directory, "openiap-versions.json"), "utf8"),
  );
  assert.equal(synced.clientProtocol, "0.2.0");
  // Natives are untouched by a protocol bump.
  assert.equal(synced.google, JSON.parse(nativeBefore).google);
  assert.equal(synced.apple, JSON.parse(nativeBefore).apple);
  assert.equal(releasePackage("client-protocol", directory).version, "0.2.0");
});

test("the release commit stages the mirror the bump moves", () => {
  // sync-release-generated.sh runs inside the release workflow's commit step.
  // Anything it regenerates but does not stage is silently dropped from the
  // release commit, leaving the published tag disagreeing with the manifest.
  const script = readFileSync(
    join(root, "scripts/sync-release-generated.sh"),
    "utf8",
  );
  // sync-versions.sh bumps the native workspace manifests the lockfile lists.
  const refresh = script.indexOf(
    "\nbun install --lockfile-only --ignore-scripts\n",
  );
  assert.ok(refresh > script.indexOf("\n./scripts/sync-versions.sh\n"));
  for (const generated of [
    "bun.lock",
    "openiap-versions.json",
    "packages/docs/openiap-versions.json",
    "packages/apple/Sources/OpenIapGeneratedVersion.swift",
    "libraries/maui-iap/src/OpenIap.Maui/buildTransitive/OpenIap.Maui.props",
    "packages/docs/src/generated/version-metadata.json",
    "packages/conformance/src/spec/generated-spec.mjs",
  ]) {
    assert.ok(
      new RegExp(
        `^\\s+${generated.replaceAll("/", "\\/").replaceAll(".", "\\.")} \\\\$`,
        "m",
      ).test(script),
      `sync-release-generated.sh must stage ${generated}`,
    );
  }
  const workflow = readFileSync(
    join(root, ".github/workflows/release-openiap.yml"),
    "utf8",
  );
  assert.ok(
    workflow.indexOf("./scripts/sync-release-generated.sh") <
      workflow.indexOf('git add "$PACKAGE_MANIFEST"'),
    "the workflow must regenerate before staging the bumped manifest",
  );
});

test("Commerce release commits have browser smoke prerequisites", () => {
  const workflow = parse(
    readFileSync(join(root, ".github/workflows/release-openiap.yml"), "utf8"),
  );
  const steps = workflow.jobs.deploy.steps;
  const dependencies = steps.findIndex((step) =>
    step.run?.includes("bun install --frozen-lockfile"),
  );
  const browser = steps.findIndex((step) =>
    step.run?.includes("playwright install --with-deps chromium"),
  );
  const commit = steps.findIndex((step) => step.run?.includes("git commit -m"));
  assert.ok(dependencies >= 0 && dependencies < browser && browser < commit);
  assert.equal(
    steps[browser].if,
    "${{ env.PACKAGE_ID == 'commerce-protocol' }}",
  );
});

test("every MAUI native validation and publishing job assembles the core AAR", () => {
  const workflow = parse(
    readFileSync(join(root, ".github/workflows/release-maui.yml"), "utf8"),
  );
  const builds = Object.values(workflow.jobs).flatMap((job) =>
    (job.steps ?? []).filter(
      (step) =>
        step["working-directory"] === "packages/google" &&
        step.run?.includes(":openiap:assemblePlayRelease"),
    ),
  );
  assert.equal(builds.length, 2);
  for (const step of builds)
    assert.match(step.run, /:openiap-core:assembleRelease/);
});

test("workflow exact bumps write alpha, beta, and stable versions to the selected manifest", (t) => {
  const { directory } = fixture(t);
  const workflow = parse(
    readFileSync(join(root, ".github/workflows/release-openiap.yml"), "utf8"),
  );
  const bump = workflow.jobs.deploy.steps.find(
    (step) => step.name === "Bump version",
  );
  const output = join(directory, "bump-output");
  for (const [, , path] of entries) {
    for (const target of ["0.1.0-alpha.0", "0.1.0-beta.0", "0.1.0"]) {
      writeFileSync(output, "");
      execFileSync("bash", ["-e", "-c", bump.run], {
        cwd: join(directory, path),
        env: {
          ...process.env,
          VERSION_TYPE: "exact",
          TARGET_VERSION: target,
          IS_PRERELEASE: "false",
          GITHUB_OUTPUT: output,
        },
      });
      assert.equal(
        JSON.parse(readFileSync(join(directory, path, "package.json"), "utf8"))
          .version,
        target,
      );
      assert.equal(
        readFileSync(output, "utf8"),
        `version=${target}\nis_prerelease=${target.includes("-")}\n`,
      );
    }
  }
});

test("npm workflows start RCs at one and preserve promotion and retry versions", (t) => {
  const { directory } = fixture(t);
  for (const file of [
    "release-react-native.yml",
    "release-expo.yml",
    "release-crosstive.yml",
    "release-openiap.yml",
  ]) {
    const workflow = parse(
      readFileSync(join(root, ".github/workflows", file), "utf8"),
    );
    const bump = Object.values(workflow.jobs)
      .flatMap((job) => job.steps ?? [])
      .find((step) => step.name === "Bump version");
    assert.ok(bump?.run, `${file} must declare its version step`);
    const manifest = join(directory, "packages/cli/package.json");
    const output = join(directory, "rc-output");
    for (const [current, mode, prerelease, expected] of versionCases) {
      writeFileSync(
        manifest,
        JSON.stringify({ name: "rc-fixture", version: current }),
      );
      writeFileSync(output, "");
      execFileSync("bash", ["-e", "-c", bump.run], {
        cwd: dirname(manifest),
        env: {
          ...process.env,
          VERSION_TYPE: mode,
          IS_PRERELEASE: prerelease,
          GITHUB_OUTPUT: output,
        },
      });
      assert.equal(
        JSON.parse(readFileSync(manifest, "utf8")).version,
        expected,
        `${file}: ${current} ${mode} ${prerelease}`,
      );
      assert.equal(
        readFileSync(output, "utf8"),
        `version=${expected}\nis_prerelease=${expected.includes("-")}\n`,
      );
    }
  }
});

test("metadata audit accepts RC and stable docs while rejecting drift", (t) => {
  const { directory, write } = fixture(t);
  const script = join(directory, "scripts/release-branch-policy.mjs");
  mkdirSync(dirname(script), { recursive: true });
  copyFileSync(join(root, "scripts/release-branch-policy.mjs"), script);
  for (const path of [
    "packages/conformance/package.json",
    "libraries/expo-iap/package.json",
    "libraries/crosstive-iap/modules/iap/package.json",
    "libraries/react-native-iap/package.json",
  ])
    write(path, { version: "4.0.0" });
  for (const [path, text] of [
    ["libraries/flutter_inapp_purchase/pubspec.yaml", "version: 4.0.0\n"],
    ["libraries/godot-iap/addons/godot-iap/plugin.cfg", 'version="4.0.0"\n'],
    ["libraries/kmp-iap/gradle.properties", "libraryVersion=4.0.0\n"],
    [
      "libraries/maui-iap/src/OpenIap.Maui/OpenIap.Maui.csproj",
      "<PackageVersion>4.0.0</PackageVersion>",
    ],
    ["packages/win/Cargo.toml", '[package]\nversion = "4.0.0"\n'],
  ]) {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), text);
  }
  const run = (...args) =>
    spawnSync(process.execPath, [script, "audit", ...args], {
      cwd: directory,
      encoding: "utf8",
    });
  write("libraries/expo-iap/package.json", { version: "6.0.0-rc.0" });
  assert.equal(run().status, 0);
  assert.equal(run("--unknown").status, 1);
  write("libraries/expo-iap/package.json", { version: "6.0.0" });
  assert.equal(run().status, 0);
  write("specs/client/package.json", { version: "0.2.0-rc.1" });
  assert.equal(
    run().status,
    1,
    "RC acceptance must still reject a stale Client Protocol mirror",
  );
});

test("SBOM recovery verifies archived RCs after both next branch refs are deleted", (t) => {
  const { directory, write } = fixture(t);
  const origin = join(directory, "origin.git");
  const checkout = join(directory, "checkout");
  mkdirSync(checkout);
  isolateGitEnvironment(t);
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: "Release Test",
    GIT_AUTHOR_EMAIL: "release-test@example.com",
    GIT_COMMITTER_NAME: "Release Test",
    GIT_COMMITTER_EMAIL: "release-test@example.com",
  };
  const git = (...args) =>
    execFileSync("git", args, { cwd: checkout, env, stdio: "pipe" });
  git("init", "--bare", origin);
  git("init", "-b", "main");
  git("remote", "add", "origin", origin);
  const commit = (version, tag) => {
    write("checkout/packages/cli/package.json", { version });
    git("add", "packages/cli/package.json");
    git("commit", "-m", `Release ${version}`);
    if (tag) git("tag", tag);
  };
  commit("0.1.0");
  git("checkout", "-b", "next");
  commit("0.2.0-rc.0", "openiap-0.2.0-rc.0");
  commit("0.2.0", "openiap-0.2.0");
  const archiveCommit = git("rev-parse", "HEAD").toString().trim();
  git(
    "tag",
    "-a",
    historicalNextArchive.tag,
    "-m",
    "Archive historical RC ancestry",
  );
  git("checkout", "main");
  commit("0.3.0-rc.0", "openiap-0.3.0-rc.0");
  git("checkout", "-b", "unreviewed");
  commit("0.4.0-rc.0", "openiap-0.4.0-rc.0");
  git("push", "--all", "origin");
  git("push", "--tags", "origin");
  git("push", "origin", "--delete", "next");
  git("branch", "-D", "next");
  assert.equal(
    git(
      "for-each-ref",
      "--format=%(refname)",
      "refs/heads/next",
      "refs/remotes/origin/next",
    ).toString(),
    "",
  );
  for (const name of ["assert-release-tag.mjs", "release-branch-policy.mjs"]) {
    mkdirSync(join(checkout, "scripts"), { recursive: true });
    writeFileSync(
      join(checkout, "scripts", name),
      readFileSync(join(root, "scripts", name), "utf8").replace(
        historicalNextArchive.commit,
        archiveCommit,
      ),
    );
  }
  const workflow = parse(
    readFileSync(join(root, ".github/workflows/sbom.yml"), "utf8"),
  );
  const step = workflow.jobs.sbom.steps.find(
    ({ name }) => name === "Verify release tag provenance",
  );
  for (const [version, expected] of [
    ["0.2.0-rc.0", 0],
    ["0.3.0-rc.0", 0],
    ["0.2.0", 1],
    ["0.4.0-rc.0", 1],
  ]) {
    const result = spawnSync("bash", ["-e", "-c", step.run], {
      cwd: checkout,
      env: {
        ...env,
        COMPONENT_ID: "cli",
        RELEASE_TAG: `openiap-${version}`,
        RELEASE_VERSION: version,
      },
      encoding: "utf8",
    });
    assert.equal(
      result.status,
      expected,
      `${version}: ${result.stdout}${result.stderr}`,
    );
  }
  git("tag", "-f", historicalNextArchive.tag, "HEAD");
  git("push", "--force", "origin", `refs/tags/${historicalNextArchive.tag}`);
  const tampered = spawnSync(
    process.execPath,
    [
      "scripts/assert-release-tag.mjs",
      "cli",
      "archive-next",
      "openiap-0.4.0-rc.0",
      "0.4.0-rc.0",
    ],
    { cwd: checkout, env, encoding: "utf8" },
  );
  assert.equal(tampered.status, 1);
  assert.match(tampered.stderr, /must point to/);
});

test("documented npm RC promotion retains the stable base version", (t) => {
  const { directory, write } = fixture(t);
  for (const [filename, path, job] of [
    ["release-expo.yml", "libraries/expo-iap", "release-npm"],
    [
      "release-crosstive.yml",
      "libraries/crosstive-iap/modules/iap",
      "release-npm",
    ],
    ["release-react-native.yml", "libraries/react-native-iap", "release-npm"],
    ["release-openiap.yml", "packages/cli", "deploy"],
  ]) {
    write(`${path}/package.json`, {
      name: "release-promotion-fixture",
      version: "4.0.0-rc.1",
    });
    const workflow = parse(
      readFileSync(join(root, ".github/workflows", filename), "utf8"),
    );
    const steps =
      workflow.jobs[job]?.steps ??
      Object.values(workflow.jobs).flatMap(({ steps }) => steps ?? []);
    const bump = steps.find(({ name }) => name === "Bump version");
    assert.ok(bump, filename);
    const output = join(directory, "promotion-output");
    writeFileSync(output, "");
    execFileSync("bash", ["-e", "-c", bump.run], {
      cwd: join(directory, path),
      env: {
        ...process.env,
        VERSION_TYPE: "patch",
        IS_PRERELEASE: "false",
        GITHUB_OUTPUT: output,
      },
      stdio: "pipe",
    });
    assert.equal(
      JSON.parse(readFileSync(join(directory, path, "package.json"), "utf8"))
        .version,
      "4.0.0",
      filename,
    );
    assert.match(
      readFileSync(output, "utf8"),
      /version=4\.0\.0\nis_prerelease=false/u,
      filename,
    );
  }
});

// A `current` retry checks out the release tag, which can predate files added
// since; steps after that checkout must not load them from the workspace.
test("release steps after a tag checkout use no repository-local setup", () => {
  const workflows = join(root, ".github/workflows");
  for (const filename of readdirSync(workflows).filter((name) =>
    /^(release|publish)-.+\.yml$/u.test(name),
  )) {
    const { jobs } = parse(readFileSync(join(workflows, filename), "utf8"));
    for (const [jobId, job] of Object.entries(jobs)) {
      const steps = job.steps ?? [];
      const checkout = steps.findIndex((step) =>
        /git checkout "\$/u.test(step.run ?? ""),
      );
      if (checkout < 0) continue;
      // A step gated only on the opposite of the checkout's condition never
      // follows it; an `||` could make both true, so it is checked.
      const opposite = [
        ...String(steps[checkout].if ?? "").matchAll(
          /([\w.-]+) == ('[^']*')/gu,
        ),
      ].map(([, operand, value]) => `${operand} != ${value}`);
      for (const step of steps
        .slice(checkout + 1)
        .filter(
          (step) =>
            String(step.if ?? "").includes("||") ||
            !opposite.some((guard) => step.if?.includes(guard)),
        )) {
        assert.doesNotMatch(
          JSON.stringify(step),
          /"uses":"\.\/|-version-file/u,
          `${filename} ${jobId}: "${step.name}" runs after the tag checkout`,
        );
      }
    }
  }
});
