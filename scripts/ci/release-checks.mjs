#!/usr/bin/env node
// Finds the CI results a release can rely on, so a train neither rebuilds
// source that main already built nor waits on commits that only bump a version.
//
//   release-checks.mjs reuse <package>   may this release skip its Mac build?
//   release-checks.mjs ready [ref]       may the next release be dispatched?
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const API = "https://api.github.com";
const PASSED = ["success", "skipped", "neutral"];
// The same paths as apple-matches-release.sh.
const APPLE_SOURCES = [
  "packages/apple/Sources",
  "packages/apple/Package.swift",
  ":(exclude)packages/apple/Sources/OpenIapGeneratedVersion.swift",
];

// The CI jobs that build what each release's Mac validation builds.
export const reusableChecks = Object.freeze({
  "react-native": {
    workflow: "ci-react-native-iap.yml",
    jobs: ["iOS example (Xcode 27)", "Published Swift package (Xcode 26.6)"],
  },
  expo: {
    workflow: "ci-expo-iap.yml",
    jobs: ["iOS example (Xcode 27)", "Published Swift package (Xcode 26.6)"],
  },
  crosstive: {
    workflow: "ci-crosstive-iap.yml",
    jobs: ["iOS example (Xcode 27)"],
  },
  flutter: {
    workflow: "ci-flutter-inapp-purchase.yml",
    jobs: ["Apple examples (Flutter 3.44 + Xcode 27)"],
  },
  godot: { workflow: "ci-godot-iap.yml", jobs: ["Swift Test"] },
  kmp: { workflow: "ci-kmp-iap.yml", jobs: ["iOS Compile Check"] },
  maui: {
    workflow: "ci-maui-iap.yml",
    jobs: [
      "Android binding (net10.0-android)",
      "iOS binding (net10.0 ios + maccatalyst)",
    ],
  },
});

function runGit(args) {
  return execFileSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

const lines = (text) => text.split("\n").filter(Boolean);

function gitSucceeds(git, args) {
  try {
    git(args);
    return true;
  } catch {
    return false;
  }
}

// Git reads GitHub's path filters as they are, given the matching magic.
export function pushPathspecs(workflow) {
  const push = workflow.match(/^ {2}push:\n((?: {4}.*\n)+)/mu)?.[1] ?? "";
  const patterns = [...push.matchAll(/^ {6}- "([^"]+)"$/gmu)].map(
    ([, pattern]) => pattern,
  );
  if (patterns.length === 0) throw new Error("no push path filter found");
  return patterns.map((pattern) =>
    pattern.startsWith("!")
      ? `:(top,exclude,glob)${pattern.slice(1)}`
      : `:(top,glob)${pattern}`,
  );
}

// Only the release workflows can push a release tag, and they push it with the
// version commit, so the tag tells one from a commit that copies the subject.
export function versionCommitPackage(commit, git = runGit) {
  const name = git(["log", "-1", "--format=%s", commit]).match(
    /^chore\(release\): (.+)@(\S+)$/u,
  );
  if (!name) return null;
  const tagged = lines(git(["tag", "--points-at", commit])).some(
    (tag) => tag === name[2] || tag.endsWith(`-${name[2]}`),
  );
  return tagged ? name[1] : null;
}

// Codemagic lists a check only once its build starts, so count them.
const SWIFT_ANALYSES = 7;
const swiftAnalyses = (checks) =>
  checks.filter((check) => check.name.startsWith("Swift analysis ("));

function rejectReuse(reason) {
  return { reuse: false, reason };
}

export async function findReusableCheck({
  packageId,
  sha,
  git = runGit,
  listRuns,
  listJobs,
  commitChecks,
  readWorkflow = (name) =>
    readFileSync(path.join(repoRoot, ".github/workflows", name), "utf8"),
}) {
  const check = reusableChecks[packageId];
  if (!check) throw new Error(`Unknown package '${packageId}'`);

  let verified;
  for (const run of await listRuns(check.workflow)) {
    if (!gitSucceeds(git, ["merge-base", "--is-ancestor", run.head_sha, sha])) {
      continue;
    }
    const jobs = await listJobs(run.id);
    const results = check.jobs.map(
      (name) =>
        jobs.find((job) => job.name === name)?.conclusion ?? "unfinished",
    );
    if (results.some((result) => !["success", "skipped"].includes(result))) {
      return rejectReuse(
        `${check.workflow} on ${run.head_sha.slice(0, 9)}: ${results.join(", ")}`,
      );
    }
    // Version commits skip the Mac jobs; the source commit before them decides.
    if (results.includes("skipped")) continue;
    // Codemagic builds the same source with the Xcode that apps ship with.
    const swift = swiftAnalyses((await commitChecks(run.head_sha)).checks);
    if (
      swift.length < SWIFT_ANALYSES ||
      !swift.every((analysis) => PASSED.includes(analysis.conclusion))
    ) {
      return rejectReuse(
        `the Swift analyses on ${run.head_sha.slice(0, 9)} have not all passed`,
      );
    }
    verified = run.head_sha;
    break;
  }
  if (!verified) {
    return rejectReuse(`no recent main run of ${check.workflow} built it`);
  }

  // CI skips the published Swift package while packages/apple is ahead of it.
  const appleVersion = JSON.parse(
    git(["show", `${verified}:openiap-versions.json`]),
  ).apple;
  if (
    !gitSucceeds(git, [
      "diff",
      "--quiet",
      `refs/tags/${appleVersion}`,
      verified,
      "--",
      ...APPLE_SOURCES,
    ])
  ) {
    return rejectReuse(
      `${verified.slice(0, 9)} builds an openiap-apple newer than ${appleVersion}`,
    );
  }

  const changed = lines(
    git([
      "log",
      "--format=%H",
      `${verified}..${sha}`,
      "--",
      ...pushPathspecs(readWorkflow(check.workflow)),
    ]),
  );
  for (const commit of changed) {
    const released = versionCommitPackage(commit, git);
    if (!released) {
      return rejectReuse(
        `${commit.slice(0, 9)} changed its source after ${verified.slice(0, 9)}`,
      );
    }
    // Apps resolve the new openiap-apple, which that CI run never built against.
    if (released === "openiap-apple") {
      return rejectReuse(
        `openiap-apple was released after ${verified.slice(0, 9)}`,
      );
    }
  }
  return {
    reuse: true,
    reason: `${check.jobs.join(" and ")} passed on ${verified.slice(0, 9)}`,
  };
}

const HISTORY = 30;

// Newest first. A plugin release has no tag and a release can stop before it
// pushes one, so the release App's author and subject are enough here.
export function recentCommits(ref, git = runGit) {
  return lines(
    git([
      "log",
      "--first-parent",
      `--max-count=${HISTORY}`,
      "--format=%H %ae %s",
      ref,
    ]),
  ).map((line) => {
    const [sha, email, ...subject] = line.split(" ");
    return {
      sha,
      version:
        email === "github-actions[bot]@users.noreply.github.com" &&
        /^chore\(release\): .+@\S+$/u.test(subject.join(" ")),
    };
  });
}

// Path filters skip a job whose source did not change, so its newest real
// result counts, whichever commit that is on.
export function readiness(commits) {
  const source = commits.find((commit) => !commit.version);
  if (!source) throw new Error(`No source commit in the last ${HISTORY}`);

  const decided = new Set();
  const failed = [];
  const open = [];
  for (const commit of commits) {
    for (const check of commit.checks) {
      const seen = decided.has(check.key);
      if (check.status !== "completed") {
        // A version commit's run holds up nothing, and finishing a check there
        // does not finish the one its source commit still runs.
        if (commit === source || !(commit.version || seen)) open.push(check);
        if (!commit.version) decided.add(check.key);
        continue;
      }
      if (seen || ["skipped", "neutral"].includes(check.conclusion)) continue;
      if (check.conclusion !== "success") failed.push(check);
      decided.add(check.key);
    }
  }
  if (failed.length > 0) return { state: "FAILED", checks: failed };
  if (
    open.length > 0 ||
    source.openRuns > 0 ||
    swiftAnalyses(source.checks).length < SWIFT_ANALYSES
  ) {
    return { state: "WAITING", checks: open };
  }
  return { state: "READY", checks: [] };
}

// A release dispatched from the commit adds its own jobs to the same list, and a
// release that found no runner is not a verdict on the source.
export function pushChecks(checks, runs) {
  const suites = new Map(runs.map((run) => [run.check_suite_id, run]));
  const missing = checks.find(
    (check) =>
      check.app?.slug === "github-actions" &&
      !suites.has(check.check_suite?.id),
  );
  // Without its run, a scheduled or release job would count as a push check.
  if (missing) {
    throw new Error(
      `GitHub left out the run of ${missing.html_url}; run again`,
    );
  }
  return {
    checks: checks.flatMap((check) => {
      const run = suites.get(check.check_suite?.id);
      if (run && run.event !== "push") return [];
      // Two workflows can name a job the same.
      return [
        { ...check, key: `${run?.path ?? check.app?.slug}: ${check.name}` },
      ];
    }),
    openRuns: runs.filter(
      (run) => run.event === "push" && run.status !== "completed",
    ).length,
  };
}

export function githubClient({ repository, token, fetch = globalThis.fetch }) {
  const get = async (resource) => {
    const response = await fetch(`${API}/repos/${repository}${resource}`, {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "x-github-api-version": "2022-11-28",
      },
    });
    if (!response.ok) throw new Error(`${resource}: HTTP ${response.status}`);
    return response.json();
  };
  const getAll = async (resource, key) => {
    const found = [];
    for (let page = 1; ; page += 1) {
      const batch = (await get(`${resource}&per_page=100&page=${page}`))[key];
      found.push(...batch);
      if (batch.length < 100) return found;
    }
  };
  return {
    listRuns: async (workflow) =>
      (
        await get(
          `/actions/workflows/${workflow}/runs?branch=main&event=push&per_page=30`,
        )
      ).workflow_runs,
    listJobs: (runId) =>
      getAll(`/actions/runs/${runId}/jobs?filter=latest`, "jobs"),
    commitChecks: async (sha) => {
      const read = async () => {
        const [checks, runs] = await Promise.all([
          getAll(`/commits/${sha}/check-runs?filter=latest`, "check_runs"),
          getAll(`/actions/runs?head_sha=${sha}`, "workflow_runs"),
        ]);
        return pushChecks(checks, runs);
      };
      // GitHub sometimes answers with a run missing; the next answer has it.
      return read().catch(read);
    },
  };
}

async function runReuse(packageId) {
  const { GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_OUTPUT, GH_TOKEN } =
    process.env;
  let result;
  try {
    result = await findReusableCheck({
      packageId,
      sha: GITHUB_SHA,
      ...githubClient({ repository: GITHUB_REPOSITORY, token: GH_TOKEN }),
    });
  } catch (error) {
    // Without an answer the release builds on a Mac, as it would without CI.
    result = rejectReuse(error.message);
  }
  console.log(
    result.reuse
      ? `Skipping the Mac build: ${result.reason}.`
      : `Building on a Mac: ${result.reason}.`,
  );
  if (GITHUB_OUTPUT) {
    appendFileSync(GITHUB_OUTPUT, `mac_verified=${result.reuse}\n`);
  }
}

async function runReady(ref = "origin/main") {
  const token =
    process.env.GH_TOKEN ??
    execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
  const repository = process.env.GITHUB_REPOSITORY ?? "hyodotdev/openiap";
  const { commitChecks } = githubClient({ repository, token });
  const commits = await Promise.all(
    recentCommits(ref).map(async (commit) => ({
      ...commit,
      ...(await commitChecks(commit.sha)),
    })),
  );
  const result = readiness(commits);
  const source = commits.findIndex((commit) => !commit.version);
  console.log(
    `${result.state}: source ${commits[source].sha.slice(0, 9)}, ${source} version commit(s) after it`,
  );
  for (const check of result.checks) {
    console.log(
      `  ${check.conclusion ?? check.status}\t${check.key}\t${check.html_url}`,
    );
  }
  process.exitCode = { READY: 0, FAILED: 1, WAITING: 3 }[result.state];
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const [command, argument] = process.argv.slice(2);
  if (command === "reuse" && reusableChecks[argument]) {
    await runReuse(argument);
  } else if (command === "ready") {
    await runReady(argument);
  } else {
    console.error(
      `Usage: release-checks.mjs reuse <${Object.keys(reusableChecks).join("|")}> | ready [ref]`,
    );
    process.exitCode = 2;
  }
}
