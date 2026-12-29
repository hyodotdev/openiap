import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  findReusableCheck,
  githubClient,
  pushChecks,
  pushPathspecs,
  readiness,
  recentCommits,
  reusableChecks,
  versionCommitPackage,
} from "./release-checks.mjs";

const workflowsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.github/workflows",
);
const WORKFLOW = `on:
  push:
    branches: [main]
    paths:
      - "libraries/kmp-iap/**"
      - "packages/apple/Sources/**"
      - "openiap-versions.json"
      - "!**/*.md"

permissions:
`;

let root;
const git = (args) =>
  execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

function commit(subject, files, tag) {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  git(["add", "-A"]);
  git(["commit", "-q", "-m", subject]);
  if (tag) git(["tag", "-a", tag, "-m", tag]);
  return git(["rev-parse", "HEAD"]);
}

const SWIFT = [
  "core",
  "react-native",
  "expo",
  "expo-onside",
  "crosstive",
  "flutter",
  "godot",
];
const check = (name, conclusion) => ({
  key: name,
  name,
  status: conclusion ? "completed" : "in_progress",
  conclusion,
});
const passed = () => ({
  checks: SWIFT.map((name) => check(`Swift analysis (${name})`, "success")),
  openRuns: 0,
});

// `results` maps a commit to its job conclusion; runs come newest first.
function find(sha, results, { packageId = "kmp", commitChecks = passed } = {}) {
  const runs = Object.keys(results).map((head_sha) => ({
    id: head_sha,
    head_sha,
  }));
  return findReusableCheck({
    packageId,
    sha,
    git,
    listRuns: async () => runs,
    listJobs: async (id) =>
      results[id] === undefined
        ? []
        : [results[id]].flat().map((conclusion, index) => ({
            name: reusableChecks[packageId].jobs[index],
            conclusion,
          })),
    commitChecks: async (id) => commitChecks(id),
    readWorkflow: () => WORKFLOW,
  });
}

let source;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "release-checks-"));
  git(["init", "-q", "-b", "main"]);
  git(["config", "user.email", "test@example.com"]);
  git(["config", "user.name", "test"]);
  git(["config", "commit.gpgsign", "false"]);
  git(["config", "tag.gpgsign", "false"]);
  commit(
    "chore(release): openiap-apple@1.0.0",
    {
      "packages/apple/Sources/A.swift": "a",
      "packages/apple/Sources/OpenIapGeneratedVersion.swift": "google 1",
      "openiap-versions.json": '{"apple":"1.0.0"}',
    },
    "1.0.0",
  );
  source = commit("fix: kmp", { "libraries/kmp-iap/a.kt": "1" });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("reuses a passed build of the same commit", async () => {
  const result = await find(source, { [source]: "success" });
  assert.equal(result.reuse, true, result.reason);
});

test("looks past version commits, which skip the Mac jobs", async () => {
  const google = commit(
    "chore(release): openiap-google@2.0.0",
    {
      "openiap-versions.json": '{"apple":"1.0.0","google":"2.0.0"}',
      "packages/apple/Sources/OpenIapGeneratedVersion.swift": "google 2",
    },
    "google-2.0.0",
  );
  const result = await find(google, {
    [google]: "skipped",
    [source]: "success",
  });
  assert.equal(result.reuse, true, result.reason);
});

test("needs every job of one run, not a mix of two", async () => {
  const google = commit(
    "chore(release): openiap-google@2.0.0",
    { "openiap-versions.json": '{"apple":"1.0.0","google":"2.0.0"}' },
    "google-2.0.0",
  );
  const maui = (onGoogle, onSource) =>
    find(
      google,
      { [google]: onGoogle, [source]: onSource },
      { packageId: "maui" },
    );
  const both = ["success", "success"];
  assert.equal((await maui(["success", "skipped"], both)).reuse, true);
  assert.equal((await maui(["failure", "skipped"], both)).reuse, false);
  assert.equal((await maui([null, "skipped"], both)).reuse, false);
  assert.equal((await maui(both, both)).reuse, true);
});

test("rebuilds unless every Swift analysis on that commit passed", async () => {
  const swiftFailed = () => ({
    checks: [
      ...passed().checks.slice(1),
      check("Swift analysis (core)", "failure"),
    ],
    openRuns: 0,
  });
  const results = { [source]: "success" };
  assert.equal(
    (await find(source, results, { commitChecks: swiftFailed })).reuse,
    false,
  );
  const unlisted = () => ({ checks: passed().checks.slice(1), openRuns: 0 });
  assert.equal(
    (await find(source, results, { commitChecks: unlisted })).reuse,
    false,
  );
});

test("counts every Swift analysis Codemagic runs", () => {
  const codemagic = readFileSync(
    path.resolve(workflowsDir, "../../codemagic.yaml"),
    "utf8",
  );
  assert.deepEqual(
    [...codemagic.matchAll(/^ {4}name: Swift analysis \((.+)\)$/gmu)].map(
      ([, name]) => name,
    ),
    SWIFT,
  );
});

test("leaves release runs out and tells same-named jobs apart", () => {
  const suite = (id) => ({ check_suite: { id }, app: { slug: "codemagic" } });
  const { checks, openRuns } = pushChecks(
    [
      { ...check("Test", "success"), ...suite(1) },
      { ...check("Test", "failure"), ...suite(2) },
      { ...check("validate-ios", "cancelled"), ...suite(3) },
      { ...check("Swift analysis (core)", null), ...suite(4) },
    ],
    [
      { event: "push", status: "completed", check_suite_id: 1, path: "a.yml" },
      { event: "push", status: "queued", check_suite_id: 2, path: "b.yml" },
      { event: "workflow_dispatch", status: "queued", check_suite_id: 3 },
    ],
  );
  assert.deepEqual(
    checks.map(({ key }) => key),
    ["a.yml: Test", "b.yml: Test", "codemagic: Swift analysis (core)"],
  );
  assert.equal(openRuns, 1);
});

test("reads a commit again when GitHub leaves out a run", async () => {
  const answers = (...runLists) =>
    githubClient({
      repository: "o/r",
      token: "t",
      fetch: async (url) => ({
        ok: true,
        json: async () =>
          url.includes("/check-runs")
            ? {
                check_runs: [
                  {
                    name: "Analyze (swift)",
                    conclusion: "cancelled",
                    app: { slug: "github-actions" },
                    check_suite: { id: 1 },
                    html_url: "job-url",
                  },
                ],
              }
            : { workflow_runs: runLists.shift() },
      }),
    });
  const scheduled = {
    check_suite_id: 1,
    event: "schedule",
    path: "codeql.yml",
  };

  const { checks } = await answers([], [scheduled]).commitChecks("sha");
  assert.deepEqual(checks, []);
  await assert.rejects(answers([], []).commitChecks("sha"), /job-url/);
});

test("ignores commits outside the workflow's paths", async () => {
  const docs = commit("docs: card", {
    "packages/docs/card.tsx": "1",
    "libraries/kmp-iap/README.md": "1",
  });
  const result = await find(docs, { [source]: "success" });
  assert.equal(result.reuse, true, result.reason);
});

test("rebuilds source that no finished run covers", async () => {
  const later = commit("fix: more", { "libraries/kmp-iap/a.kt": "2" });
  assert.equal((await find(later, { [source]: "success" })).reuse, false);
  assert.equal((await find(source, {})).reuse, false);
  for (const conclusion of [null, undefined, "failure", "cancelled"]) {
    const result = await find(later, {
      [later]: conclusion,
      [source]: "success",
    });
    assert.equal(result.reuse, false, String(conclusion));
  }
});

test("does not take an untagged commit for a version commit", async () => {
  const copied = commit("chore(release): openiap-google@2.0.0", {
    "libraries/kmp-iap/a.kt": "2",
  });
  assert.equal(versionCommitPackage(copied, git), null);
  assert.equal((await find(copied, { [source]: "success" })).reuse, false);
});

test("rebuilds after an Apple release, and while Apple is unreleased", async () => {
  const apple = commit(
    "chore(release): openiap-apple@1.0.1",
    { "openiap-versions.json": '{"apple":"1.0.1"}' },
    "1.0.1",
  );
  assert.match(
    (await find(apple, { [source]: "success" })).reason,
    /openiap-apple was released/u,
  );
  const unreleased = commit("fix: apple", {
    "packages/apple/Sources/A.swift": "b",
  });
  assert.match(
    (await find(unreleased, { [unreleased]: "success" })).reason,
    /newer than 1\.0\.1/u,
  );
});

test("ignores a run from another branch", async () => {
  git(["checkout", "-q", "-b", "other", "HEAD~1"]);
  const other = commit("fix: other", { "libraries/kmp-iap/b.kt": "1" });
  assert.equal((await find(source, { [other]: "success" })).reuse, false);
});

test("tells version commits from source, tagged or not", () => {
  git(["config", "user.email", "github-actions[bot]@users.noreply.github.com"]);
  commit("chore(release): openiap plugin@1.0.0", { v: "1" });
  commit("chore(release): kmp-iap@3.0.0", { v: "2" }, "kmp-iap-3.0.0");
  commit("chore: sync types", { v: "3" });
  git(["config", "user.email", "test@example.com"]);
  commit("chore(release): copied@1.0.0", { v: "4" });
  assert.deepEqual(
    recentCommits("HEAD", git)
      .slice(0, 5)
      .map(({ version }) => version),
    [false, false, true, true, false],
  );
});

test("a train waits for its source commit and stops at any failure", () => {
  const swift = SWIFT.map((name) =>
    check(`Swift analysis (${name})`, "skipped"),
  );
  const at = (checks, rest = {}) => ({
    version: false,
    openRuns: 0,
    checks,
    ...rest,
  });
  const release = (...checks) => at(checks, { version: true, openRuns: 1 });
  const source = at([...swift, check("CI", "success")]);
  const plus = (...checks) => at([...source.checks, ...checks]);
  const state = (...commits) => readiness(commits).state;

  assert.equal(state(source), "READY");
  assert.equal(state(at(swift.slice(1))), "WAITING");
  assert.equal(state(plus(check("iOS", null))), "WAITING");
  assert.equal(state({ ...source, openRuns: 1 }), "WAITING");
  assert.equal(state(plus(check("iOS", "cancelled"))), "FAILED");
  assert.equal(state(release(check("CI", null)), source), "READY");
  assert.equal(
    state(release(check("iOS", "success")), plus(check("iOS", null))),
    "WAITING",
  );
  assert.equal(state(release(check("CI", "failure")), source), "FAILED");

  // A skipped job keeps the result an earlier commit gave it.
  const red = at([check("iOS", "failure")]);
  const green = at([check("iOS", "success")]);
  assert.equal(state(plus(check("iOS", "skipped")), red), "FAILED");
  assert.equal(state(source, red), "FAILED");
  assert.equal(state(source, at([check("iOS", null)])), "WAITING");
  assert.equal(state(source, green, red), "READY");
  assert.equal(state(release(check("iOS", "skipped")), source, red), "FAILED");
});

test("every reused job exists, runs on main, and skips version commits", () => {
  for (const [packageId, { workflow, jobs }] of Object.entries(
    reusableChecks,
  )) {
    const file = path.join(workflowsDir, workflow);
    assert.ok(existsSync(file), workflow);
    const text = readFileSync(file, "utf8");
    assert.ok(pushPathspecs(text).length > 0, workflow);
    for (const name of jobs) {
      const job = text
        .split(/^ {2}(?=[a-z0-9-]+:$)/mu)
        .find((block) => block.includes(`    name: ${name}\n`));
      assert.ok(job, name);
      assert.equal(
        job.includes("github.actor != 'openiap-release-ci[bot]'"),
        !job.includes("runs-on: ubuntu-latest"),
        name,
      );
    }

    const release = readFileSync(
      path.join(workflowsDir, `release-${packageId}.yml`),
      "utf8",
    );
    assert.ok(
      release.includes(`release-checks.mjs reuse ${packageId}\n`),
      packageId,
    );
    // A publish_only run skips every validation and must not reach the publisher.
    assert.match(release, /needs\.release-branch\.result == 'success' &&/u);
    assert.match(
      release,
      /result == 'skipped' && needs\.release-branch\.outputs\.mac_verified == 'true'/u,
    );
  }
});
