import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parseDocument, parse as parseYaml } from "yaml";

import {
  BUN_AUDIT_ATTEMPTS,
  URL_ATTEMPTS,
  auditDependencies,
  auditWorkflowFiles,
  checkUrl,
  extractExternalUrls,
  extractReportCves,
  fetchJson,
  findExpiringExceptions,
  findKnownExploited,
  LOCKSTEP_EXEMPT,
  findActionFamilyDrift,
  findDependabotActionGaps,
  findUngatedSecretJobs,
  findUnpinnedDockerBases,
  findWorkflowDependencyFindings,
  findWorkflowRunInterpolations,
  isTransportFailure,
  listWorkflowFiles,
  parseBunAuditOutput,
  parseKevCatalog,
  parseOsvIgnoredVulnerabilities,
  runBunAudit,
  summarizeAdvisories,
} from "./audit-security.mjs";

test("coverage CLI wrapper preserves arguments and bounds stalled uploads", () => {
  const source = readFileSync(
    new URL("../.github/actions/coverage-report/action.yml", import.meta.url),
    "utf8",
  );
  const steps = parseDocument(source).toJS().runs.steps;
  const wrapper = steps
    .find(({ id }) => id === "codecov-cli")
    .run.match(/<<'EOF'\n([\s\S]*?)\nEOF/u)?.[1];
  assert.ok(wrapper);
  const fixture = mkdtempSync(resolve(tmpdir(), "openiap-coverage-timeout-"));
  try {
    const executable = resolve(fixture, "codecov");
    writeFileSync(executable, `${wrapper}\n`);
    writeFileSync(
      `${executable}-cli`,
      '#!/usr/bin/env bash\ncase "$1" in --hang) exec sleep 5;; --fail) exit 17;; esac\nprintf "%s\\n" "$@"\n',
    );
    const timeout = resolve(fixture, "timeout");
    writeFileSync(
      timeout,
      '#!/usr/bin/env bash\n[[ "$1" == 120s ]] || exit 99\nshift\nexec "$COVERAGE_TEST_TIMEOUT" 1s "$@"\n',
    );
    for (const filename of [executable, `${executable}-cli`, timeout])
      chmodSync(filename, 0o755);
    const command = process.platform === "darwin" ? "gtimeout" : "timeout";
    const env = {
      ...process.env,
      PATH: `${fixture}:${process.env.PATH}`,
      COVERAGE_TEST_TIMEOUT: spawnSync(
        "bash",
        ["-c", `command -v ${command}`],
        { encoding: "utf8" },
      ).stdout.trim(),
    };
    assert.ok(env.COVERAGE_TEST_TIMEOUT);
    const invoke = (args) =>
      spawnSync(executable, args, { env, encoding: "utf8", timeout: 4000 });
    const success = invoke(["--file", "a file.info", "--flag", "expo-iap"]);
    assert.equal(success.status, 0, success.stderr);
    assert.equal(success.stdout, "--file\na file.info\n--flag\nexpo-iap\n");
    assert.equal(invoke(["--fail"]).status, 17);
    assert.equal(invoke(["--hang"]).status, 124);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test("verified tool installation rejects failed and corrupted downloads", () => {
  const fixture = mkdtempSync(resolve(tmpdir(), "openiap-tool-download-"));
  try {
    const bin = resolve(fixture, "bin");
    mkdirSync(bin);
    if (process.platform === "darwin") {
      const sha256sum = resolve(bin, "sha256sum");
      writeFileSync(sha256sum, '#!/bin/sh\nexec shasum -a 256 "$@"\n');
      chmodSync(sha256sum, 0o755);
    }
    const curl = resolve(bin, "curl");
    writeFileSync(
      curl,
      `#!/usr/bin/env bash
printf '%s\\n' "$@" > "$TOOL_TEST_ARGUMENTS"
if [[ "$TOOL_TEST_DOWNLOAD_EXIT" != 0 ]]; then
  exit "$TOOL_TEST_DOWNLOAD_EXIT"
fi
while [[ $# -gt 0 ]]; do
  if [[ "$1" == --output ]]; then
    printf 'corrupted executable' > "$2"
    exit 0
  fi
  shift
done
exit 2
`,
    );
    chmodSync(curl, 0o755);
    for (const downloadExit of [22, 0]) {
      const target = resolve(fixture, `codecov-${downloadExit}`);
      const argumentsFile = resolve(fixture, "arguments");
      const result = spawnSync(
        "bash",
        [
          fileURLToPath(new URL("./install-security-tool.sh", import.meta.url)),
          "codecov",
          target,
        ],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            PATH: `${bin}:${process.env.PATH}`,
            TOOL_TEST_ARGUMENTS: argumentsFile,
            TOOL_TEST_DOWNLOAD_EXIT: String(downloadExit),
          },
        },
      );
      assert.equal(result.status, downloadExit || 1, result.stderr);
      assert.equal(existsSync(target), false);
      const args = readFileSync(argumentsFile, "utf8").trim().split("\n");
      for (const [option, value] of [
        ["--proto", "=https"],
        ["--retry", "3"],
        ["--connect-timeout", "15"],
        ["--max-time", "300"],
      ])
        assert.equal(args[args.indexOf(option) + 1], value);
      assert.ok(args.includes("--tlsv1.2"));
      assert.ok(args.includes("--retry-all-errors"));
      assert.match(
        args.at(-1),
        /^https:\/\/github\.com\/codecov\/codecov-cli\/releases\/download\/v\d+\.\d+\.\d+\/codecovcli_linux$/u,
      );
      if (downloadExit === 0)
        assert.match(
          result.stdout + result.stderr,
          /checksum.*(match|FAILED)/iu,
        );
    }
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test("workflow scan detects expressions in scalar and block run steps", () => {
  const workflow = `steps:
  - run: echo "${"${{"} inputs.scalar }}"
  - name: Block
    run: |
      echo "safe"
      echo "${"${{"} github.event.issue.title }}"
  - uses: actions/checkout@v7
`;
  assert.deepEqual(findWorkflowRunInterpolations(workflow, "fixture.yml"), [
    'fixture.yml:2: - run: echo "${{ inputs.scalar }}"',
    'fixture.yml:6: echo "${{ github.event.issue.title }}"',
  ]);
});

test("workflow scan recognizes YAML block-scalar header variants", () => {
  for (const header of ["|2", ">-2", "|2-", ">+2", "| # note", "|2 # note"]) {
    const workflow = `steps:\n  - run: ${header}\n      echo "${"${{"} inputs.value }}"\n`;
    assert.deepEqual(findWorkflowRunInterpolations(workflow, "fixture.yml"), [
      'fixture.yml:3: echo "${{ inputs.value }}"',
    ]);
  }
});

test("workflow scan rejects quoted, spaced, and flow-map run keys", () => {
  const workflow = `jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - "run": echo "${"${{"} inputs.quoted }}"
      - { run: 'echo "${"${{"} inputs.flow }}"' }
      - run : echo "${"${{"} inputs.spaced }}"
`;
  assert.equal(findWorkflowRunInterpolations(workflow).length, 3);
});

test("workflow scan resolves aliased run keys and values", () => {
  const workflow = `x-shell: &shell 'echo "${"${{"} inputs.value }}"'
x-key: &key run
steps:
  - run: *shell
  - ? *key
    : 'echo "${"${{"} github.event.issue.title }}"'
`;
  assert.equal(findWorkflowRunInterpolations(workflow).length, 2);
});

test("pull_request_target workflows may check out only the base branch", () => {
  const workflow = (ref) =>
    `on:\n  pull_request_target:\npermissions:\n  contents: read\njobs:\n  verify:\n    steps:\n      - uses: actions/checkout@${"c".repeat(40)} # v7\n        with:\n          persist-credentials: false\n${ref ? `          ref: ${ref}\n` : ""}`;
  for (const ref of [
    undefined,
    "${{ github.sha }}",
    "${{ github.event.pull_request.base.sha }}",
  ]) {
    assert.deepEqual(findWorkflowDependencyFindings(workflow(ref)), [], ref);
  }
  for (const ref of [
    "${{ github.event.pull_request.head.sha }}",
    "refs/pull/1/merge",
    "${{ github.head_ref }}",
    "${{ github.sha }}\n          repository: ${{ github.event.pull_request.head.repo.full_name }}",
  ]) {
    assert.deepEqual(
      findWorkflowDependencyFindings(workflow(ref), "fixture.yml"),
      [
        "fixture.yml: job verify pull_request_target checkout must stay on the base branch",
      ],
      ref,
    );
  }
});

test("workflow dependency scan requires least privilege and immutable actions", () => {
  const pinned = `permissions:\n  contents: read\nsteps:\n  - uses: actions/checkout@${"a".repeat(40)} # v7\n`;
  assert.deepEqual(findWorkflowDependencyFindings(pinned), []);
  assert.deepEqual(
    findWorkflowDependencyFindings(
      "steps:\n  - uses: actions/checkout@v7\n  - uses: ./local-action\n",
      "fixture.yml",
    ),
    [
      "fixture.yml: missing top-level permissions",
      "fixture.yml:2: unpinned action actions/checkout@v7",
    ],
  );
  assert.deepEqual(
    findWorkflowDependencyFindings(
      `permissions: read-all
jobs:
  test:
    steps:
      - uses: Actions/Checkout@${"e".repeat(40)} # v7
`,
      "fixture.yml",
    ),
    ["fixture.yml: job test checkout must disable persisted credentials"],
  );
  const runners = (runsOn, strategy = "") =>
    findWorkflowDependencyFindings(
      `permissions: read-all\njobs:\n  build:\n${strategy}    runs-on: ${runsOn}\n`,
      "fixture.yml",
    );
  const matrix = (value) =>
    `    strategy:\n      matrix:\n        include:\n          - runner: ${value}\n`;
  for (const hosted of ["macos-26", "ubuntu-latest", "xcode-27"]) {
    assert.deepEqual(runners(hosted), []);
    assert.deepEqual(runners("${{ matrix.runner }}", matrix(hosted)), []);
  }
  for (const [runsOn, strategy] of [
    ["[self-hosted, ssd-ci]"],
    ["[macOS, ARM64]"],
    ["Self-Hosted"],
    ["{ group: Default }"],
    ["${{ inputs.runner }}"],
    ["${{ matrix.runner }}"],
    ["${{ matrix.runner }}", matrix("ssd-ci")],
  ]) {
    assert.deepEqual(
      runners(runsOn, strategy),
      ["fixture.yml: job build must run on a GitHub-hosted runner"],
      runsOn,
    );
  }
  const verify = (flags) =>
    findWorkflowDependencyFindings(
      `permissions: read-all\njobs:\n  check:\n    steps:\n      - run: |\n          gh attestation verify a.zip --repo o/r --cert-identity "$ID" --deny-self-hosted-runners\n          gh attestation verify b.zip --repo o/r ${flags}\n`,
      "fixture.yml",
    );
  assert.deepEqual(
    verify('--cert-identity "$ID" --deny-self-hosted-runners'),
    [],
  );
  for (const flags of ['--cert-identity "$ID"', "--deny-self-hosted-runners"]) {
    assert.deepEqual(verify(flags), [
      "fixture.yml: job check must pin gh attestation verify to a workflow identity and hosted runners",
    ]);
  }
  assert.deepEqual(
    findWorkflowDependencyFindings(
      `permissions: read-all\nsteps:\n  - uses: actions/checkout@${"b".repeat(40)}\n`,
      "fixture.yml",
    ),
    ["fixture.yml:3: pinned action is missing a version comment"],
  );
  assert.deepEqual(
    findWorkflowDependencyFindings(
      `permissions:\n  contents: write\nsteps:\n  - uses: actions/checkout@${"c".repeat(40)} # v7\n`,
      "fixture.yml",
    ),
    ["fixture.yml: top-level permissions must be read-only"],
  );
  for (const permissions of [
    "permissions: write-all # release",
    "permissions: { contents: write }",
    'permissions:\n  contents: "write"',
  ]) {
    assert.deepEqual(
      findWorkflowDependencyFindings(
        `${permissions}\nsteps:\n  - uses: actions/checkout@${"d".repeat(40)} # v7\n`,
        "fixture.yml",
      ),
      ["fixture.yml: top-level permissions must be read-only"],
    );
  }
  assert.deepEqual(
    findWorkflowDependencyFindings(
      `permissions: read-all
jobs:
  release:
    permissions: write-all
    steps: []
`,
      "fixture.yml",
    ),
    ["fixture.yml: job release must not use write-all"],
  );
  assert.deepEqual(
    findWorkflowDependencyFindings(
      `permissions: read-all
jobs:
  release:
    permissions:
      contents: write
      id-token: write
    steps: []
`,
      "fixture.yml",
    ),
    [],
  );
  assert.deepEqual(
    findWorkflowDependencyFindings(
      `permissions: read-all
steps:
  - "uses": actions/checkout@v7
  - { uses: actions/setup-node@v6 }
`,
      "fixture.yml",
    ),
    [
      "fixture.yml:3: unpinned action actions/checkout@v7",
      "fixture.yml:4: unpinned action actions/setup-node@v6",
    ],
  );
  assert.deepEqual(
    findWorkflowDependencyFindings(
      `permissions: read-all
env:
  ACTION: &action actions/checkout@v7
steps:
  - uses: *action
`,
      "fixture.yml",
    ),
    ["fixture.yml:5: unpinned action actions/checkout@v7"],
  );
});

test("local composite actions retain immutable dependencies and checkout guards", () => {
  const filename = ".github/actions/coverage-report/action.yml";
  const action = `runs:\n  using: composite\n  steps:\n    - uses: actions/upload-artifact@${"a".repeat(40)} # v7\n`;
  assert.deepEqual(findWorkflowDependencyFindings(action, filename), []);
  assert.match(
    findWorkflowDependencyFindings(
      action.replace("a".repeat(40), "v7"),
      filename,
    ).join("\n"),
    /unpinned action/,
  );
  assert.match(
    findWorkflowDependencyFindings(
      `permissions: write-all\n${action}`,
      filename,
    ).join("\n"),
    /inherit permissions/,
  );
  const checkout = action.replace(
    "actions/upload-artifact",
    "actions/checkout",
  );
  assert.match(
    findWorkflowDependencyFindings(checkout, filename).join("\n"),
    /disable persisted credentials/,
  );
});

test("workflow discovery covers both YAML extensions", (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-workflows-"));
  writeFileSync(resolve(scratch, "first.yml"), "permissions: read-all\n");
  writeFileSync(resolve(scratch, "second.yaml"), "permissions: read-all\n");
  writeFileSync(resolve(scratch, "ignored.txt"), "permissions: write-all\n");
  t.after(() => rmSync(scratch, { recursive: true, force: true }));

  assert.deepEqual(listWorkflowFiles(scratch, "fixtures"), [
    "fixtures/first.yml",
    "fixtures/second.yaml",
  ]);
  const ci = readFileSync(
    new URL("../.github/workflows/ci.yml", import.meta.url),
    "utf8",
  );
  assert.match(ci, /node scripts\/audit-security\.mjs workflows\s*$/mu);
  assert.doesNotMatch(ci, /workflows .*\.yml/u);
});

test("Dependabot lock refresh isolates write credentials from installs", () => {
  const source = readFileSync(
    new URL(
      "../.github/workflows/dependabot-bun-lockfile.yml",
      import.meta.url,
    ),
    "utf8",
  );
  const refreshStart = source.indexOf("  refresh:");
  const retriggerStart = source.indexOf("  retrigger:");
  assert.ok(refreshStart >= 0);
  assert.ok(retriggerStart > refreshStart);
  const refresh = source.slice(refreshStart, retriggerStart);
  const installStart = refresh.indexOf("      - name: Run bun install");
  const pushStart = refresh.indexOf(
    "      - name: Commit and push refreshed lockfile",
  );
  assert.ok(installStart >= 0);
  assert.ok(pushStart > installStart);
  const install = refresh.slice(installStart, pushStart);

  assert.match(refresh, /persist-credentials: false/u);
  assert.match(
    refresh,
    /github\.event\.pull_request\.user\.login == 'dependabot\[bot\]'/u,
  );
  assert.doesNotMatch(refresh, /github\.actor/u);
  assert.match(install, /bun install --ignore-scripts/u);
  assert.doesNotMatch(install, /GH_TOKEN|GITHUB_TOKEN|contents: write/u);
  assert.doesNotMatch(refresh, /actions: write/u);
  assert.match(source.slice(source.indexOf("  retrigger:")), /actions: write/u);
});

test("URL extraction removes JSX and Markdown delimiters", () => {
  const source =
    `href='https://example.com/path' [docs](https://example.org/a). ` +
    `https://example.net/releases/<version>`;
  assert.deepEqual(extractExternalUrls(source), [
    "https://example.com/path",
    "https://example.org/a",
  ]);
});

test("workflow scans pass when interpolation and permission findings are absent", async (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-security-audit-"));
  const workflow = resolve(scratch, "empty.yml");
  writeFileSync(
    workflow,
    "permissions: read-all\nsteps:\n  - run: echo safe\n",
  );
  t.after(() => rmSync(scratch, { recursive: true, force: true }));

  assert.deepEqual(
    findWorkflowRunInterpolations("steps:\n  - run: echo safe\n"),
    [],
  );
  await assert.doesNotReject(() => auditWorkflowFiles([workflow]));
});

test("workflow scans fail on direct run interpolation", async (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-security-audit-"));
  const workflow = resolve(scratch, "unsafe.yml");
  writeFileSync(
    workflow,
    `permissions: read-all\nsteps:\n  - run: echo "${"${{"} inputs.value }}"\n`,
  );
  t.after(() => rmSync(scratch, { recursive: true, force: true }));

  await assert.rejects(() => auditWorkflowFiles([workflow]), /inputs\.value/u);
});

test("empty URL extraction is explicit", () => {
  assert.deepEqual(extractExternalUrls("no links"), []);
});

test("a rate-limited URL is retried, a dead link is not", async () => {
  const url = "https://example.com/page";
  const check = async (statuses, retryAfter = null) => {
    const slept = [];
    let calls = 0;
    const failure = await checkUrl(url, {
      request: async () => {
        const status = statuses[Math.min(calls, statuses.length - 1)];
        calls += 1;
        return {
          ok: status === 200,
          status,
          headers: new Headers(retryAfter ? { "retry-after": retryAfter } : {}),
        };
      },
      sleep: async (milliseconds) => slept.push(milliseconds),
    });
    return { calls, failure, slept };
  };

  assert.deepEqual(await check([200]), {
    calls: 1,
    failure: undefined,
    slept: [],
  });
  assert.deepEqual(await check([429, 503, 200]), {
    calls: 3,
    failure: undefined,
    slept: [5_000, 10_000],
  });
  assert.deepEqual((await check([429, 200], "2")).slept, [2_000]);
  assert.deepEqual((await check([429, 200], "3600")).slept, [30_000]);
  assert.deepEqual(await check([429]), {
    calls: URL_ATTEMPTS,
    failure: `429 ${url}`,
    slept: [5_000, 10_000],
  });
  for (const status of [404, 410, 500]) {
    assert.deepEqual(await check([status]), {
      calls: 1,
      failure: `${status} ${url}`,
      slept: [],
    });
  }
  assert.equal(
    await checkUrl(url, {
      request: async () => {
        throw new Error("getaddrinfo ENOTFOUND example.com");
      },
    }),
    `ERROR ${url} (getaddrinfo ENOTFOUND example.com)`,
  );
});

test("KEV feeds are retried like URLs and fail closed", async () => {
  const url = "https://example.com/feed.json";
  const respond = (statuses) => {
    let calls = 0;
    return async () => {
      const status = statuses[Math.min(calls, statuses.length - 1)];
      calls += 1;
      return {
        ok: status === 200,
        status,
        headers: new Headers(),
        json: async () => ({ calls }),
      };
    };
  };
  const sleep = async () => {};

  assert.deepEqual(
    await fetchJson(url, { request: respond([503, 200]), sleep }),
    { calls: 2 },
  );
  await assert.rejects(
    fetchJson(url, { request: respond([404]), sleep }),
    new RegExp(`^Error: 404 ${url}$`, "u"),
  );
  await assert.rejects(
    fetchJson(url, { request: respond([429]), sleep }),
    /^Error: 429 /u,
  );
});

test("bun audit parsing tolerates the CLI banner", () => {
  const audit = parseBunAuditOutput(
    '\u001b[1mbun audit\u001b[0m v1.3.13\n{"hono":[{"severity":"high","title":"example"}]}\n',
  );
  assert.deepEqual(summarizeAdvisories(audit), [
    {
      id: undefined,
      packageName: "hono",
      severity: "high",
      title: "example",
    },
  ]);
});

test("dependency audit fails closed on findings and malformed output", () => {
  const projects = [{ directory: ".", lockfile: "bun.lock" }];
  // Exception ids and the earliest expiry come from the real root file, so
  // adding or retiring one needs no edit here. The mocked audit reports each
  // live exception as used; otherwise the auditor flags it unused and the
  // finding count below drifts with every exception rotation.
  const rootToml = resolve(import.meta.dirname, "..", "osv-scanner.toml");
  const exceptions = existsSync(rootToml)
    ? parseOsvIgnoredVulnerabilities(readFileSync(rootToml, "utf8"))
    : new Map();
  const expiries = [...exceptions.values()].map((entry) =>
    Date.parse(`${entry.ignoreUntil}T00:00:00Z`),
  );
  const beforeEarliestExpiry = new Date(
    expiries.length > 0 ? Math.min(...expiries) - 1 : "2026-08-15T00:00:00Z",
  );
  const reported = {
    hono: [
      {
        severity: "high",
        title: "unsafe version",
        url: "https://github.com/advisories/GHSA-test-test-test",
      },
    ],
  };
  for (const id of exceptions.keys()) {
    reported[id] = [
      {
        severity: "high",
        title: "excepted",
        url: `https://github.com/advisories/${id}`,
      },
    ];
  }
  assert.throws(
    () =>
      auditDependencies(
        (command) =>
          command === "osv-scanner"
            ? {
                status: 0,
                stdout: JSON.stringify({ results: [] }),
                stderr: "",
              }
            : { status: 1, stdout: JSON.stringify(reported), stderr: "" },
        projects,
        beforeEarliestExpiry,
      ),
    /(?<![0-9])1 dependency audit findings:/u,
  );
  assert.throws(
    () =>
      auditDependencies(
        () => ({ status: 1, stdout: "", stderr: "network failed" }),
        projects,
      ),
    /no JSON result/u,
  );
  assert.throws(
    () =>
      auditDependencies(
        () => ({
          status: 2,
          stdout:
            '{"image-size":[{"severity":"high","title":"partial","url":"https://github.com/advisories/GHSA-test-test-test"}]}',
          stderr: "network failed after partial output",
        }),
        projects,
      ),
    /bun audit exited 2/u,
  );
});

test("dependency exceptions require a reason and expiry", () => {
  assert.deepEqual(
    parseOsvIgnoredVulnerabilities(`[[IgnoredVulns]]
id = "GHSA-test-test-test"
ignoreUntil = 2026-09-14
reason = "No patched release exists."
`),
    new Map([
      [
        "GHSA-test-test-test",
        {
          ignoreUntil: "2026-09-14",
          reason: "No patched release exists.",
        },
      ],
    ]),
  );
  assert.throws(
    () => parseOsvIgnoredVulnerabilities('[[IgnoredVulns]]\nid = "GHSA-x"'),
    /needs id, ignoreUntil, and reason/u,
  );
  assert.throws(
    () =>
      parseOsvIgnoredVulnerabilities(`[[IgnoredVulns]]
id = "GHSA-x"
ignoreUntil = 2026-02-30
reason = "Invalid date."
`),
    /invalid ignored vulnerability expiry/u,
  );
});

test("dated exceptions are reported 14 days before they lapse", () => {
  const root = mkdtempSync(resolve(tmpdir(), "openiap-exceptions-"));
  try {
    writeFileSync(
      resolve(root, "osv-scanner.toml"),
      `[[IgnoredVulns]]
id = "GHSA-later"
ignoreUntil = 2027-01-30
reason = "No patched release exists."

[[IgnoredVulns]]
id = "GHSA-soon"
ignoreUntil = 2026-12-04
reason = "No patched release exists."
`,
    );
    mkdirSync(resolve(root, "packages/kit"), { recursive: true });
    writeFileSync(
      resolve(root, "packages/kit/.trivyignore.yaml"),
      "vulnerabilities:\n  - id: CVE-2026-0001\n    expired_at: 2026-12-08\n",
    );
    const on = (day) =>
      findExpiringExceptions(new Date(`${day}T12:00:00Z`), root);
    assert.deepEqual(on("2026-11-19"), []);
    assert.deepEqual(on("2026-11-20"), [
      "2026-12-04 GHSA-soon (osv-scanner.toml)",
    ]);
    assert.deepEqual(on("2026-11-25"), [
      "2026-12-04 GHSA-soon (osv-scanner.toml)",
      "2026-12-08 CVE-2026-0001 (packages/kit/.trivyignore.yaml)",
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Bun lock exceptions require usage in either feed and expire on their date", () => {
  const lockfile = "libraries/expo-iap/bun.lock";
  const projects = [{ directory: "libraries/expo-iap", lockfile }];
  // Ids and expiry come from the real exception file, so adding, retiring,
  // or renewing one needs no edit here. Bun finding keys are the ids: the
  // audit matches on the advisory URL, never the package name.
  const exceptions = parseOsvIgnoredVulnerabilities(
    readFileSync(
      resolve(import.meta.dirname, "..", "libraries/expo-iap/osv-scanner.toml"),
      "utf8",
    ),
  );
  assert.ok(exceptions.size > 0, "the fixture needs at least one exception");
  const forgeId = "GHSA-86w9-cpqp-85rv";
  const bunFinding = JSON.stringify(
    Object.fromEntries(
      [...exceptions.keys()].map((id) => [
        id,
        [
          {
            severity: "high",
            title: "ignored issue",
            url: `https://github.com/advisories/${id}`,
          },
        ],
      ]),
    ),
  );
  const osvFindings = [...exceptions.keys()].map((id) =>
    id === forgeId
      ? { id: "CVE-2026-85393", aliases: [id], summary: "certificate issue" }
      : { id },
  );
  const firstExpiry = [...exceptions.values()]
    .map((entry) => Date.parse(`${entry.ignoreUntil}T00:00:00Z`))
    .reduce((a, b) => Math.min(a, b));
  const scanner = (bun, vulnerabilities) => (command, args) => {
    if (command === "bun")
      return { status: bun === "{}" ? 0 : 1, stdout: bun, stderr: "" };
    assert.equal(command, "osv-scanner");
    assert.ok(args.includes(`--lockfile=${lockfile}`));
    assert.ok(args.includes("--config=/dev/null"));
    return {
      status: vulnerabilities.length ? 1 : 0,
      stdout: JSON.stringify({
        results: [{ packages: [{ vulnerabilities }] }],
      }),
      stderr: "",
    };
  };
  const beforeExpiry = new Date("2026-10-02T00:00:00Z");
  assert.doesNotThrow(() =>
    auditDependencies(scanner("{}", osvFindings), projects, beforeExpiry),
  );
  assert.doesNotThrow(() =>
    auditDependencies(scanner(bunFinding, []), projects, beforeExpiry),
  );
  assert.throws(
    () => auditDependencies(scanner("{}", []), projects, beforeExpiry),
    /unused dependency exception/u,
  );
  // ignoreUntil is the first expired day, so the boundary pins the earliest
  // entry: at the latest one every entry is already expired.
  assert.doesNotThrow(() =>
    auditDependencies(
      scanner("{}", osvFindings),
      projects,
      new Date(firstExpiry - 1),
    ),
  );
  assert.throws(
    () =>
      auditDependencies(
        scanner("{}", osvFindings),
        projects,
        new Date(firstExpiry),
      ),
    /expired dependency exception/u,
  );
  assert.throws(
    () =>
      auditDependencies(
        scanner("{}", [...osvFindings, { id: "GHSA-unaccepted" }]),
        projects,
        beforeExpiry,
      ),
    /GHSA-unaccepted/u,
  );
});

test("Bun OSV scans fail closed on incomplete or failed reports", () => {
  const projects = [{ directory: ".", lockfile: "bun.lock" }];
  for (const [result, message] of [
    [
      { status: 0, stdout: '{"results":{}}' },
      /invalid OSV-Scanner result structure/u,
    ],
    [{ status: 1, stdout: '{"results":[]}' }, /exited 1 without findings/u],
    [{ status: 2, stdout: '{"results":[]}' }, /OSV-Scanner exited 2/u],
    [{ status: 0, stdout: "partial" }, /invalid OSV-Scanner JSON/u],
  ]) {
    assert.throws(
      () =>
        auditDependencies(
          (command) =>
            command === "bun"
              ? { status: 0, stdout: "{}", stderr: "" }
              : { stderr: "partial scan failure", ...result },
          projects,
        ),
      message,
    );
  }
});

test("exception usage remains isolated to its owning lock", () => {
  const projects = ["libraries/expo-iap", "libraries/expo-iap/example"].map(
    (directory) => ({ directory, lockfile: `${directory}/bun.lock` }),
  );
  const scanner = (emptyLock) => (command, args) => {
    if (command === "bun") return { status: 0, stdout: "{}", stderr: "" };
    const lockfile = args
      .find((arg) => arg.startsWith("--lockfile="))
      .slice("--lockfile=".length);
    const directory = projects.find(
      (project) => project.lockfile === lockfile,
    ).directory;
    const ignored = parseOsvIgnoredVulnerabilities(
      readFileSync(
        resolve(import.meta.dirname, "..", directory, "osv-scanner.toml"),
        "utf8",
      ),
    );
    const vulnerabilities =
      lockfile === emptyLock ? [] : [...ignored.keys()].map((id) => ({ id }));
    return {
      status: vulnerabilities.length ? 1 : 0,
      stdout: JSON.stringify({
        results: [{ packages: [{ vulnerabilities }] }],
      }),
      stderr: "",
    };
  };
  const now = new Date("2026-10-02T00:00:00Z");
  assert.doesNotThrow(() => auditDependencies(scanner(null), projects, now));
  for (const { lockfile } of projects) {
    assert.throws(
      () => auditDependencies(scanner(lockfile), projects, now),
      (error) => {
        assert.match(error.message, /unused dependency exception/u);
        assert.match(
          error.message,
          new RegExp(lockfile.replaceAll(".", "\\."), "u"),
        );
        return true;
      },
    );
  }
});

test("OSV-only exceptions cannot become stale or expired", () => {
  // A lock that only OSV-Scanner reads, such as a Yarn lock, with its own
  // exception file. The fixture keeps the expiry lifecycle covered when the
  // repository has no live exception of this kind.
  const fixture = mkdtempSync(resolve(tmpdir(), "openiap-osv-exceptions-"));
  const yarnLock = resolve(fixture, "yarn.lock");
  writeFileSync(
    resolve(fixture, "osv-scanner.toml"),
    `[[IgnoredVulns]]
id = "GHSA-test-first-expiry"
ignoreUntil = 2026-09-01
reason = "Fixture."

[[IgnoredVulns]]
id = "GHSA-test-last-expiry"
ignoreUntil = 2026-10-01
reason = "Fixture."
`,
  );
  try {
    const exceptions = parseOsvIgnoredVulnerabilities(
      readFileSync(resolve(fixture, "osv-scanner.toml"), "utf8"),
    );
    assert.equal(exceptions.size, 2);
    const expiries = [...exceptions.values()].map((entry) =>
      Date.parse(`${entry.ignoreUntil}T00:00:00Z`),
    );
    const firstExpiry = Math.min(...expiries);
    const lastExpiry = Math.max(...expiries);
    const dayAfterLastExpiry = new Date(lastExpiry + 24 * 60 * 60 * 1000);
    const activeReport = JSON.stringify({
      results: [
        {
          packages: [
            {
              vulnerabilities: [...exceptions.keys()].map((id) => ({ id })),
            },
          ],
        },
      ],
    });
    const scanner = (command, args) => {
      assert.equal(command, "osv-scanner");
      assert.ok(args.includes(`--lockfile=${yarnLock}`));
      assert.ok(args.includes("--config=/dev/null"));
      return { status: 1, stdout: activeReport, stderr: "" };
    };

    assert.doesNotThrow(() =>
      auditDependencies(scanner, [], new Date("2026-08-15T00:00:00Z"), [
        yarnLock,
      ]),
    );
    assert.throws(
      () =>
        auditDependencies(
          () => ({
            status: 0,
            stdout: JSON.stringify({ results: [] }),
            stderr: "",
          }),
          [],
          new Date("2026-08-15T00:00:00Z"),
          [yarnLock],
        ),
      /unused dependency exception/u,
    );
    assert.throws(
      () => auditDependencies(scanner, [], dayAfterLastExpiry, [yarnLock]),
      /expired dependency exception/u,
    );
    // OSV-Scanner stops honouring a window on the ignoreUntil date itself. This
    // audit once called that same day live, so a lapsed exception failed CI while
    // this stayed silent; the boundary is pinned rather than left to a comparison.
    // It pins the earliest entry: at the latest one every entry is already
    // expired, so that assertion cannot catch an off-by-one.
    assert.doesNotThrow(() =>
      auditDependencies(scanner, [], new Date(firstExpiry - 1), [yarnLock]),
    );
    assert.throws(
      () => auditDependencies(scanner, [], new Date(firstExpiry), [yarnLock]),
      /expired dependency exception/u,
    );
    const unaccepted = JSON.parse(activeReport);
    unaccepted.results[0].packages[0].vulnerabilities.push({
      id: "GHSA-new-unaccepted-test",
      summary: "new Yarn advisory",
    });
    assert.throws(
      () =>
        auditDependencies(
          () => ({ status: 1, stdout: JSON.stringify(unaccepted), stderr: "" }),
          [],
          new Date("2026-08-15T00:00:00Z"),
          [yarnLock],
        ),
      /GHSA-new-unaccepted-test/u,
    );
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test("OSV scans non-Bun locks without exception files", () => {
  // The scanner is stubbed; this path has no osv-scanner.toml beside it.
  const gemLock = "scripts/Gemfile.lock";
  let calls = 0;
  const cleanScanner = (command, args) => {
    calls += 1;
    assert.equal(command, "osv-scanner");
    assert.ok(args.includes(`--lockfile=${gemLock}`));
    return {
      status: 0,
      stdout: JSON.stringify({ results: [] }),
      stderr: "",
    };
  };
  assert.doesNotThrow(() =>
    auditDependencies(cleanScanner, [], new Date("2026-08-15T00:00:00Z"), [
      gemLock,
    ]),
  );
  assert.equal(calls, 1);

  assert.throws(
    () =>
      auditDependencies(
        () => ({
          status: 1,
          stdout: JSON.stringify({ results: [] }),
          stderr: "partial scan failure",
        }),
        [],
        new Date("2026-08-15T00:00:00Z"),
        [gemLock],
      ),
    /exited 1 without findings/u,
  );
  assert.throws(
    () =>
      auditDependencies(
        () => ({
          status: 0,
          stdout: JSON.stringify({ results: {} }),
          stderr: "",
        }),
        [],
        new Date("2026-08-15T00:00:00Z"),
        [gemLock],
      ),
    /invalid OSV-Scanner result structure/u,
  );

  assert.throws(
    () =>
      auditDependencies(
        () => ({
          status: 1,
          stdout: JSON.stringify({
            results: [
              {
                packages: [
                  {
                    vulnerabilities: [
                      { id: "GHSA-new-ruby-advisory", summary: "Ruby issue" },
                    ],
                  },
                ],
              },
            ],
          }),
          stderr: "",
        }),
        [],
        new Date("2026-08-15T00:00:00Z"),
        [gemLock],
      ),
    /GHSA-new-ruby-advisory/u,
  );
});

test("published SBOM audit fails fast and trusts only main", () => {
  const source = readFileSync(
    new URL("../.claude/commands/audit-security.md", import.meta.url),
    "utf8",
  );
  const block = source.match(
    /## 7\. Published release assets[\s\S]*?```bash\n([\s\S]*?)```/u,
  )?.[1];

  assert.ok(block, "published asset audit command is missing");
  assert.match(block, /^set -euo pipefail$/mu);
  assert.match(block, /@refs\/heads\/main/u);
  assert.match(block, /--cert-identity "\$cert_identity"/u);
  assert.match(block, /--deny-self-hosted-runners --format json/u);
  assert.match(block, /verify-attested-generator/u);
  assert.match(block, /--event schedule/u);
  assert.match(block, /9 \* 24 \* 60 \* 60 \* 1000/u);
  assert.match(block, /ASSESSED_MAIN_SHA=\$\(git rev-parse origin\/main\)/u);
  assert.match(block, /--commit "\$ASSESSED_MAIN_SHA"/u);
  assert.match(
    block,
    /\.event == "schedule" or \.event == "workflow_dispatch"/u,
  );
  assert.match(block, /\.headSha == \$sha/u);
  assert.doesNotMatch(block, /--signer-workflow/u);
});

test("sbom.yml restores every module the generator imports", () => {
  // sbom.yml runs the current generator against a released tag's tree, so it
  // copies the generator files in by name. A new module reachable from the
  // entry point but missing from that list fails with ERR_MODULE_NOT_FOUND
  // before any SBOM is produced — for every tag that predates the file.
  const workflow = readFileSync(
    new URL("../.github/workflows/sbom.yml", import.meta.url),
    "utf8",
  );
  const listed = new Set(
    [...workflow.matchAll(/^\s*(scripts\/[\w.-]+\.mjs)\s*\\?$/gmu)].map(
      (match) => match[1],
    ),
  );
  assert.ok(listed.size > 0, "no generator files found in sbom.yml");

  const scripts = new URL("../scripts/", import.meta.url);
  const seen = new Set();
  const visit = (name) => {
    if (seen.has(name)) return;
    seen.add(name);
    const source = readFileSync(new URL(name, scripts), "utf8");
    // Every local-module form: `from "./x"`, a bare `import "./x"`, and a
    // dynamic `import("./x")`, in either quote style. Recognising only the
    // first would let a new module go unrestored.
    for (const match of source.matchAll(
      /(?:from\s*|\bimport\s*\(?\s*)['"]\.\/([\w.-]+\.mjs)['"]/gu,
    )) {
      visit(match[1]);
    }
  };
  visit("generate-sbom.mjs");

  const missing = [...seen]
    .map((name) => `scripts/${name}`)
    .filter((path) => !listed.has(path));
  assert.deepEqual(
    missing,
    [],
    `sbom.yml does not restore: ${missing.join(", ")}`,
  );
});

test("the manual audit runs every gate the scheduled rescan runs", () => {
  // The manual procedure and security-rescan.yml are two copies of the same
  // audit. When a gate was added to the workflow alone, the documented audit
  // reported success on a state CI rejects. Derive the expectation from the
  // workflow so a future gate cannot be added to only one of them.
  // A commented-out command is not a gate. Without this the documented audit
  // could satisfy the comparison while running nothing.
  const withoutComments = (text) =>
    text
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("#"))
      .join("\n")
      // A command wrapped with a trailing backslash puts the subcommand on the
      // next line, where the pattern below would not see it.
      .replace(/\s*\\\n\s*/gu, " ");
  const subcommands = (text) =>
    new Set(
      [...withoutComments(text).matchAll(/generate-sbom\.mjs ([a-z-]+)/gu)].map(
        (match) => match[1],
      ),
    );

  const workflow = readFileSync(
    new URL("../.github/workflows/security-rescan.yml", import.meta.url),
    "utf8",
  );
  const doc = readFileSync(
    new URL("../.claude/commands/audit-security.md", import.meta.url),
    "utf8",
  );
  const block = doc.match(
    /## 7\. Published release assets[\s\S]*?```bash\n([\s\S]*?)```/u,
  )?.[1];
  assert.ok(block, "published asset audit command is missing");

  const expected = subcommands(workflow);
  assert.ok(expected.size > 0, "no gates found in security-rescan.yml");
  const documented = subcommands(block);
  const missing = [...expected].filter((name) => !documented.has(name));
  assert.deepEqual(
    missing,
    [],
    `documented audit omits gates the rescan runs: ${missing.join(", ")}`,
  );
});

test("manual SBOM audits fail closed on partial or incomplete inventories", () => {
  const source = readFileSync(
    new URL("../.claude/commands/audit-security.md", import.meta.url),
    "utf8",
  );
  const schemaBlock = source.match(
    /## 3\. Schema validity[\s\S]*?```bash\n([\s\S]*?)```/u,
  )?.[1];
  const ntiaBlock = source.match(
    /## 4\. NTIA minimum elements[\s\S]*?```bash\n([\s\S]*?)```/u,
  )?.[1];
  const leakBlock = source.match(
    /## 5\. No leaked paths or secrets[\s\S]*?```bash\n([\s\S]*?)```/u,
  )?.[1];
  const gitBlock = source.match(
    /## 9\. Generated SBOMs stay out of git[\s\S]*?```bash\n([\s\S]*?)```/u,
  )?.[1];
  const docsBlock = source.match(
    /## 10\. Documentation matches the code[\s\S]*?```bash\n([\s\S]*?)```/u,
  )?.[1];

  assert.ok(schemaBlock, "schema audit command is missing");
  assert.ok(ntiaBlock, "NTIA audit command is missing");
  assert.ok(leakBlock, "path and secret audit command is missing");
  assert.ok(gitBlock, "generated-file audit command is missing");
  assert.ok(docsBlock, "documentation audit command is missing");
  assert.match(schemaBlock, /^set -euo pipefail$/mu);
  assert.match(ntiaBlock, /^set -euo pipefail$/mu);
  assert.match(ntiaBlock, /missing author name/u);
  assert.match(ntiaBlock, /missing root supplier/u);
  assert.match(ntiaBlock, /generated \$\{files\}\/\$\{expectedFiles\}/u);
  assert.match(leakBlock, /echo "LEAK"\s+exit 1/u);
  assert.match(gitBlock, /GAP: sbom\/ is committable[\s\S]*?exit 1/u);
  assert.match(gitBlock, /GAP: generated SBOMs are tracked[\s\S]*?exit 1/u);
  assert.match(docsBlock, /if \(missing\) process\.exitCode = 1/u);
});

test("compiled CodeQL Gradle builds reuse the transient-network retry guard", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/codeql.yml", import.meta.url),
    "utf8",
  );
  assert.equal(
    (workflow.match(/scripts\/ci\/retry-gradle\.sh/gu) ?? []).length,
    8,
  );
  assert.match(workflow, /:openiap:compilePlayDebugKotlin/u);
  assert.match(workflow, /:library:compilePlayDebugKotlinAndroid/u);
});

test("Swift CodeQL runs on hosted runners and on Codemagic without secrets", () => {
  const read = (file) =>
    readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const source = read(".github/workflows/codeql.yml");
  const { concurrency, jobs } = parseYaml(source);
  // A PR push cancels its superseded run; a main run shares its group with none.
  assert.deepEqual(concurrency, {
    group: "codeql-${{ github.event.pull_request.number || github.run_id }}",
    "cancel-in-progress": "${{ github.event_name == 'pull_request' }}",
  });
  // Hosted runners only: a fork PR can add a workflow that targets any
  // self-hosted label, so no YAML gate can keep one safe.
  assert.doesNotMatch(source, /self-hosted|self-mac|vars\.MAC_CI/u);
  // Codemagic covers this repository's branches; a fork PR is scoped here.
  assert.match(
    jobs["codeql-scope"].if,
    /github\.event\.pull_request\.head\.repo\.full_name != github\.repository/u,
  );
  assert.equal(jobs["analyze-swift"].needs, "codeql-scope");
  assert.equal(jobs["analyze-swift"]["runs-on"], "macos-26");
  assert.equal(jobs["analyze-swift-wrappers"]["runs-on"], "macos-26");

  const { workflows } = parseYaml(read("codemagic.yaml"), { merge: true });
  const wrappers = jobs["analyze-swift-wrappers"].strategy.matrix.component;
  assert.deepEqual(
    Object.keys(workflows).sort(),
    ["core", ...wrappers]
      .flatMap((component) => [
        `swift-${component}`,
        `swift-${component}-branch`,
      ])
      .sort(),
  );

  const xcode = parseYaml(read(".github/actions/setup-xcode/action.yml"));
  const flutter = jobs["analyze-swift-wrappers"].steps.find(
    ({ name }) => name === "Setup Flutter",
  ).with.version;
  const { packageManager } = JSON.parse(read("package.json"));
  for (const [name, workflow] of Object.entries(workflows)) {
    const { environment, triggering } = workflow;
    const component = environment.vars.COMPONENT;
    const onMain = name === `swift-${component}`;
    const main = workflows[`swift-${component}`];
    // A branch build differs from main's only in when it starts.
    assert.deepEqual({ ...workflow, triggering: main.triggering }, main, name);
    // Push events alone: a fork's pull request must not reach these machines.
    assert.deepEqual(triggering.events, ["push"], name);
    // A release needs every check of its commit, so a later push cancels none.
    assert.equal(triggering.cancel_previous_builds, !onMain, name);
    assert.deepEqual(
      triggering.cancel_phases,
      onMain ? undefined : ["pending"],
      name,
    );
    assert.deepEqual(
      triggering.branch_patterns,
      onMain
        ? [{ pattern: "main", include: true }]
        : [
            { pattern: "*", include: true },
            { pattern: "main", include: false },
          ],
      name,
    );
    assert.equal(environment.groups, undefined, name);
    assert.equal(workflow.integrations, undefined, name);
    assert.equal(workflow.publishing, undefined, name);
    assert.equal(environment.xcode, xcode.inputs["xcode-version"].default);
    assert.equal(`bun@${environment.vars.BUN_VERSION}`, packageManager);
    if (component === "flutter") {
      assert.equal(String(environment.flutter), flutter);
      assert.equal(
        environment.vars.EXPECTED_XCODE_MAJOR,
        environment.xcode.split(".")[0],
      );
    }
  }
});

test("a Codemagic Swift analysis fails on a finding or an unscanned source", () => {
  const { workflows } = parseYaml(
    readFileSync(new URL("../codemagic.yaml", import.meta.url), "utf8"),
    { merge: true },
  );
  const { script } = workflows["swift-core"].scripts.find(
    ({ name }) => name === "Check the results",
  );
  const root = mkdtempSync(join(tmpdir(), "openiap-swift-analysis-"));
  const home = join(root, "home");
  const clone = join(root, "clone");
  // A Git hook exports GIT_DIR, which would aim the fixture at this repository.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
  );
  const finding = {
    ruleId: "swift/example",
    message: { text: "bad" },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri: "src/A.swift" },
          region: { startLine: 3 },
        },
      },
    ],
  };
  const check = (scanned, results) => {
    rmSync(home, { recursive: true, force: true });
    mkdirSync(join(home, "codeql-db"), { recursive: true });
    writeFileSync(
      join(clone, "swift.sarif"),
      JSON.stringify({ runs: [{ results }] }),
    );
    execFileSync(
      "zip",
      [
        "-q",
        join(home, "codeql-db/src.zip"),
        ...scanned.map((file) => join(clone, file).slice(1)),
      ],
      { cwd: "/" },
    );
    return spawnSync("bash", ["-c", script], {
      cwd: clone,
      encoding: "utf8",
      env: { ...env, HOME: home, CM_BUILD_DIR: clone, SOURCES: "src" },
    });
  };

  try {
    mkdirSync(join(clone, "src"), { recursive: true });
    for (const file of ["A.swift", "B.swift", "Package.swift"]) {
      writeFileSync(join(clone, "src", file), "");
    }
    execFileSync("git", ["init", "-q"], { cwd: clone, env });
    execFileSync("git", ["add", "src"], { cwd: clone, env });

    assert.equal(check(["src/A.swift", "src/B.swift"], []).status, 0);
    const missing = check(["src/A.swift"], []);
    assert.equal(missing.status, 1);
    assert.match(missing.stdout, /^src\/B\.swift$/mu);
    const found = check(["src/A.swift", "src/B.swift"], [finding]);
    assert.equal(found.status, 1);
    assert.match(found.stdout, /^swift\/example src\/A\.swift:3 bad$/mu);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Kit installs security tools from the workspace root", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/deploy-kit.yml", import.meta.url),
    "utf8",
  );
  const installStep = workflow.match(
    /- name: Install OSV-Scanner v2\.5\.0[\s\S]*?(?=\n\s+- name:)/u,
  )?.[0];
  assert.ok(installStep);
  assert.match(
    installStep,
    /working-directory: \$\{\{ github\.workspace \}\}/u,
  );
  assert.match(installStep, /scripts\/install-security-tool\.sh osv-scanner/u);
});

test("Kit Docker base images are digest pinned", () => {
  const dockerfile = readFileSync(
    new URL("../packages/kit/Dockerfile", import.meta.url),
    "utf8",
  );
  assert.deepEqual(findUnpinnedDockerBases(dockerfile), []);
  assert.deepEqual(
    findUnpinnedDockerBases(`FROM example:latest AS base
FROM base AS build
FROM alpine:latest AS runtime
`),
    ["example:latest", "alpine:latest"],
  );
  assert.deepEqual(
    findUnpinnedDockerBases(`FROM example:1@sha256:${"a".repeat(64)} AS base
FROM base AS runtime
`),
    [],
  );
  assert.deepEqual(
    findUnpinnedDockerBases(
      "FROM --platform=$BUILDPLATFORM alpine:latest AS helper # build image\n",
    ),
    ["alpine:latest"],
  );
});

test("a transport failure is retried, a verdict is not", () => {
  // bun audit reaches a remote advisory service; that call fails
  // intermittently and blocked this repository's CI three times. Only the
  // transport error repeats — a real advisory must still fail the audit.
  let transient = 0;
  const flaky = () => {
    transient += 1;
    return transient < 3
      ? {
          status: 1,
          stdout: "",
          stderr: "ConnectionClosed: audit request failed",
        }
      : { status: 0, stdout: '{"advisories":{}}', stderr: "" };
  };
  const recovered = runBunAudit(flaky, "/tmp", { sleep: () => {} });
  assert.equal(transient, 3);
  assert.ok(BUN_AUDIT_ATTEMPTS >= 3, "too few attempts to ride out a blip");
  assert.equal(recovered.stdout, '{"advisories":{}}');

  let verdicts = 0;
  const advisory = () => {
    verdicts += 1;
    return { status: 1, stdout: '{"advisories":{"pkg":[]}}', stderr: "" };
  };
  runBunAudit(advisory, "/tmp", { sleep: () => {} });
  assert.equal(verdicts, 1, "a verdict must not be retried");
});

test("the healthy path never sleeps", () => {
  // The backoff only costs time when the service is actually failing.
  const slept = [];
  runBunAudit(() => ({ status: 0, stdout: "{}", stderr: "" }), "/tmp", {
    sleep: (ms) => slept.push(ms),
  });
  assert.deepEqual(slept, []);
});

test("a persistent transport failure still fails after its attempts", () => {
  let calls = 0;
  const down = () => {
    calls += 1;
    return { status: 1, stdout: "", stderr: "Timeout: audit request failed" };
  };
  const result = runBunAudit(down, "/tmp", { sleep: () => {} });
  assert.equal(calls, BUN_AUDIT_ATTEMPTS);
  assert.ok(isTransportFailure(result), "the transport failure must survive");
});

test("transport detection does not swallow an ordinary failure", () => {
  assert.equal(
    isTransportFailure({ stdout: "", stderr: "bun: command not found" }),
    false,
  );
  assert.equal(isTransportFailure({ stdout: "", stderr: "" }), false);
});

test("actions from one repository must be pinned to one commit", () => {
  const OLD = "db488ddef3bf6cb639b32c2e9a7c0a7ea8271d28";
  const NEW = "cdf488f595d80d6e07e03d4674febd5ab45fa938";
  // Synthetic fixtures pass their own exemption map. Reading the production
  // one would make these tests fail the day a real family is exempted — the
  // trap this whole mechanism exists to avoid.
  const none = new Map();
  // Real YAML: the check reads `uses:` values from the parsed document, so a
  // bare fragment would parse to nothing.
  const workflow = (...refs) =>
    [
      "on: push",
      "jobs:",
      "  a:",
      "    steps:",
      ...refs.map((reference) => `      - uses: ${reference} # v4`),
      "",
    ].join("\n");
  const uses = (path, sha) => `${path}@${sha}`;

  // The real failure this prevents: Dependabot bumped codeql-action/init on
  // its own, and every Analyze job died with "Loaded a configuration file for
  // version 4.37.9, but running version 4.37.8". Grouping in dependabot.yml
  // stops it arriving split; this catches it if it arrives split anyway.
  const drifted = findActionFamilyDrift(
    [
      [
        "codeql.yml",
        workflow(
          uses("github/codeql-action/init", NEW),
          uses("github/codeql-action/analyze", OLD),
        ),
      ],
    ],
    none,
  );
  assert.equal(drifted.length, 1);
  assert.match(
    drifted[0],
    /github\/codeql-action is pinned to 2 different commits/u,
  );
  // It has to say WHERE, or the reader cannot act on it.
  assert.match(drifted[0], /codeql\.yml/u);

  // A repository can publish a root action alongside sub-actions, so a missing
  // subpath is still the same family. Requiring one missed this entirely.
  const rootDrift = findActionFamilyDrift(
    [
      [
        "codeql.yml",
        workflow(
          uses("github/codeql-action", OLD),
          uses("github/codeql-action/init", NEW),
        ),
      ],
    ],
    none,
  );
  assert.equal(rootDrift.length, 1);
  assert.match(
    rootDrift[0],
    /github\/codeql-action is pinned to 2 different commits/u,
  );

  // A reusable workflow is a reference from the same repository, so two of
  // them at different commits is drift. The subpath has dots in it.
  assert.equal(
    findActionFamilyDrift(
      [
        [
          "call.yml",
          workflow(
            uses("hyodotdev/openiap/.github/workflows/a.yml", OLD),
            uses("hyodotdev/openiap/.github/workflows/b.yml", NEW),
          ),
        ],
      ],
      none,
    ).length,
    1,
  );

  // A local action has no owner, and a docker digest is not a git commit.
  assert.deepEqual(
    findActionFamilyDrift(
      [
        [
          "w.yml",
          workflow(
            "./.github/actions/a",
            "./.github/actions/b",
            `docker://alpine@sha256:${"a".repeat(64)}`,
          ),
        ],
      ],
      none,
    ),
    [],
  );

  // A SHA in a comment or a shell line is not a reference the workflow
  // resolves; matching raw text reported drift against both.
  assert.deepEqual(
    findActionFamilyDrift(
      [
        [
          "w.yml",
          [
            "on: push",
            "jobs:",
            "  a:",
            "    steps:",
            `      # was actions/checkout@${OLD}`,
            `      - run: echo "pinned actions/checkout@${OLD}"`,
            `      - uses: actions/checkout@${NEW} # v4`,
            "",
          ].join("\n"),
        ],
      ],
      none,
    ),
    [],
  );

  // GitHub resolves an action reference case-insensitively, so a differently
  // cased owner is the same repository, not a second family.
  assert.equal(
    findActionFamilyDrift(
      [
        [
          "w.yml",
          workflow(
            uses("GitHub/codeql-action/init", OLD),
            uses("github/codeql-action/analyze", NEW),
          ),
        ],
      ],
      none,
    ).length,
    1,
  );

  // A single-path action agreeing with itself is not a finding.
  assert.deepEqual(
    findActionFamilyDrift(
      [
        ["a.yml", workflow(uses("actions/checkout", NEW))],
        ["b.yml", workflow(uses("actions/checkout", NEW))],
      ],
      none,
    ),
    [],
  );

  // Across files counts too — upload-sarif lives in a different workflow.
  assert.equal(
    findActionFamilyDrift(
      [
        ["codeql.yml", workflow(uses("github/codeql-action/init", NEW))],
        [
          "scorecard.yml",
          workflow(uses("github/codeql-action/upload-sarif", OLD)),
        ],
      ],
      none,
    ).length,
    1,
  );

  // Agreement is not a finding, and neither is a single-path action that
  // happens to sit at a different commit from an unrelated one.
  assert.deepEqual(
    findActionFamilyDrift(
      [
        [
          "codeql.yml",
          workflow(
            uses("github/codeql-action/init", NEW),
            uses("github/codeql-action/analyze", NEW),
          ),
        ],
        ["ci.yml", workflow(uses("gradle/actions/setup-gradle", OLD))],
      ],
      none,
    ),
    [],
  );

  // The repository's own workflows satisfy it.
  const root = resolve(import.meta.dirname, "..");
  assert.deepEqual(
    findActionFamilyDrift(
      listWorkflowFiles().map((path) => [
        path,
        readFileSync(resolve(root, path), "utf8"),
      ]),
    ),
    [],
  );
});

test("the workflow audit actually reports action-family drift", async () => {
  // Calling findActionFamilyDrift directly proves the function; it does not
  // prove auditWorkflowFiles consults it. Dropping it from the aggregate left
  // every direct test passing, so this drives the real entry point.
  const root = resolve(import.meta.dirname, "..");
  const scratch = mkdtempSync(resolve(root, "scripts/.drift-fixture-"));
  const relative = scratch.slice(root.length + 1);
  const workflow = (sha) =>
    [
      "name: fixture",
      "permissions: read-all",
      "on: push",
      "jobs:",
      "  a:",
      "    runs-on: ubuntu-latest",
      "    permissions: read-all",
      "    steps:",
      // A family nobody would exempt: auditWorkflowFiles reads the production
      // map, so naming a real one would couple this test to it.
      `      - uses: example-org/example-action@${sha} # v1`,
      "",
    ].join("\n");

  try {
    writeFileSync(
      resolve(scratch, "one.yml"),
      workflow("db488ddef3bf6cb639b32c2e9a7c0a7ea8271d28"),
    );
    writeFileSync(
      resolve(scratch, "two.yml"),
      workflow("cdf488f595d80d6e07e03d4674febd5ab45fa938"),
    );
    await assert.rejects(
      auditWorkflowFiles([`${relative}/one.yml`, `${relative}/two.yml`]),
      /pinned to 2 different commits/u,
    );
    // And it passes when they agree, so the rejection is the drift.
    writeFileSync(
      resolve(scratch, "one.yml"),
      workflow("cdf488f595d80d6e07e03d4674febd5ab45fa938"),
    );
    await auditWorkflowFiles([`${relative}/one.yml`, `${relative}/two.yml`]);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("a family can be exempted from lockstep by name", () => {
  const OLD = "db488ddef3bf6cb639b32c2e9a7c0a7ea8271d28";
  const NEW = "cdf488f595d80d6e07e03d4674febd5ab45fa938";
  const split = [
    [
      "legacy.yml",
      [
        "on: push",
        "jobs:",
        "  a:",
        "    steps:",
        `      - uses: actions/checkout@${OLD} # v4.2.2`,
        "",
      ].join("\n"),
    ],
    [
      "hosted.yml",
      [
        "on: push",
        "jobs:",
        "  a:",
        "    steps:",
        `      - uses: actions/checkout@${NEW} # v5.0.0`,
        "",
      ].join("\n"),
    ],
  ];

  // Sharing a repository does not always mean sharing a runtime:
  // actions/checkout v5 requires a newer runner than a self-hosted box may
  // have, so a repo can need both. Pass an explicit empty map rather than
  // relying on the production default — asserting that default is empty would
  // fail this test the day someone adds a legitimate exemption, which is the
  // sort of trap this audit exists to remove.
  const none = new Map();
  assert.equal(findActionFamilyDrift(split, none).length, 1);
  assert.match(
    findActionFamilyDrift(split, none)[0],
    /add the family to LOCKSTEP_EXEMPT/u,
  );

  // Named, it passes — and the name is the whole mechanism.
  assert.deepEqual(
    findActionFamilyDrift(
      split,
      new Map([["actions/checkout", "v5 needs a newer runner"]]),
    ),
    [],
  );

  // Whatever production exempts, every entry must carry its reason.
  for (const [family, reason] of LOCKSTEP_EXEMPT) {
    assert.equal(typeof family, "string");
    assert.ok(
      typeof reason === "string" && reason.trim().length > 0,
      `LOCKSTEP_EXEMPT entry ${family} has no reason`,
    );
  }
});

test("a job reading a stored secret must name an environment", () => {
  const workflow = (job) =>
    ["on: workflow_dispatch", "jobs:", "  publish:", ...job, ""].join("\n");
  const ungated = workflow([
    "    runs-on: ubuntu-latest",
    "    steps:",
    "      - run: publish",
    "        env:",
    "          TOKEN: ${{ secrets.NUGET_API_KEY }}",
    "          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}",
  ]);
  assert.deepEqual(findUngatedSecretJobs(ungated, "release.yml"), [
    "release.yml: job publish reads NUGET_API_KEY without an environment",
  ]);
  assert.deepEqual(
    findUngatedSecretJobs(
      ungated.replace("    runs-on:", "    environment: release\n    runs-on:"),
      "release.yml",
    ),
    [],
  );
  // The bracket form reads the same secret.
  assert.equal(
    findUngatedSecretJobs(
      ungated.replace("secrets.NUGET_API_KEY", "secrets['NUGET_API_KEY']"),
      "release.yml",
    ).length,
    1,
  );
  // GITHUB_TOKEN is minted per run, so it needs no gate.
  assert.deepEqual(
    findUngatedSecretJobs(
      ungated.replace(/^ {10}TOKEN: .*\n/mu, ""),
      "release.yml",
    ),
    [],
  );
  assert.deepEqual(
    findUngatedSecretJobs(
      "on: push\nenv:\n  KEY: ${{ secrets.KEY }}\njobs: {}\n",
      "ci.yml",
    ),
    ["ci.yml: workflow env reads KEY; move it to the job that needs it"],
  );
});

test("Dependabot must update every composite action with its workflows", () => {
  const config = (entry) =>
    [
      "version: 2",
      "updates:",
      '  - package-ecosystem: "github-actions"',
      ...entry,
      "    schedule:",
      '      interval: "weekly"',
      "",
    ].join("\n");
  const actions = [".github/actions/coverage-report"];
  assert.deepEqual(
    findDependabotActionGaps(config(['    directory: "/"']), actions),
    [
      ".github/dependabot.yml: no github-actions entry covers /.github/actions/coverage-report",
    ],
  );
  const both = [
    "    directories:",
    '      - "/"',
    '      - "/.github/actions/*"',
  ];
  assert.deepEqual(findDependabotActionGaps(config(both), actions), [
    ".github/dependabot.yml: a github-actions entry with several directories needs a multi-ecosystem-group or a group with group-by: dependency-name",
  ]);
  assert.deepEqual(
    findDependabotActionGaps(
      config([
        ...both,
        '    multi-ecosystem-group: "dependencies"',
        '    patterns: ["*"]',
      ]),
      actions,
    ),
    [],
  );
  assert.deepEqual(
    findDependabotActionGaps(
      config([
        ...both,
        "    groups:",
        "      shared:",
        "        group-by: dependency-name",
      ]),
      actions,
    ),
    [],
  );
  const grouped = (exclude, own = []) =>
    findDependabotActionGaps(
      config([
        ...both,
        "    groups:",
        "      codeql:",
        "        patterns:",
        '          - "github/codeql-action*"',
        "      shared:",
        "        group-by: dependency-name",
        ...(own.length ? ["        patterns:"] : []),
        ...own.map((pattern) => `          - "${pattern}"`),
        ...(exclude.length ? ["        exclude-patterns:"] : []),
        ...exclude.map((pattern) => `          - "${pattern}"`),
      ]),
      actions,
    );
  assert.deepEqual(grouped([]), [
    ".github/dependabot.yml: the group-by: dependency-name group must exclude github/codeql-action*",
  ]);
  assert.deepEqual(grouped(["github/codeql-action*"]), []);
  // Its own patterns scope the group; they are not a family to exclude.
  assert.deepEqual(grouped(["github/codeql-action*"], ["actions/*"]), []);
  // `*` stays inside one path segment.
  assert.equal(
    findDependabotActionGaps(config(both), [".github/actions/a/b"]).length,
    2,
  );
});

test("KEV check reads CVEs from OSV-Scanner and Trivy reports", () => {
  const osv = {
    results: [
      {
        packages: [
          {
            package: { name: "tar" },
            vulnerabilities: [
              { id: "GHSA-aaaa-bbbb-cccc", aliases: ["CVE-2026-1001"] },
              { id: "GHSA-dddd-eeee-ffff", aliases: [] },
            ],
          },
        ],
      },
    ],
  };
  assert.deepEqual(extractReportCves(osv, "rn.osv.json"), [
    ["CVE-2026-1001", "GHSA-aaaa-bbbb-cccc in tar (rn.osv.json)"],
  ]);
  // The scan step writes this shape for an SBOM with no components.
  assert.deepEqual(extractReportCves({ results: [], note: "" }, "x"), []);

  const trivy = {
    SchemaVersion: 2,
    Results: [
      {
        Vulnerabilities: [
          { VulnerabilityID: "CVE-2026-2002", PkgName: "libzstd1" },
          { VulnerabilityID: "GHSA-gggg-hhhh-jjjj", PkgName: "x" },
        ],
      },
      {},
    ],
  };
  assert.deepEqual(extractReportCves(trivy, "kit.json"), [
    ["CVE-2026-2002", "libzstd1 (kit.json)"],
  ]);

  // An unrecognised file must not read as a clean report.
  assert.throws(
    () => extractReportCves({ runs: [] }, "sarif.json"),
    /neither/u,
  );
});

test("KEV check matches each exploited CVE once with every origin", () => {
  assert.throws(() => parseKevCatalog({ vulnerabilities: [] }), /empty/u);
  assert.throws(() => parseKevCatalog({}), /malformed/u);

  const kev = parseKevCatalog({
    vulnerabilities: [
      {
        cveID: "CVE-2026-1001",
        vendorProject: "isaacs",
        product: "node-tar",
        dateAdded: "2026-12-01",
      },
    ],
  });
  assert.deepEqual(
    findKnownExploited(
      [
        ["CVE-2026-1001", "accepted GHSA-aaaa-bbbb-cccc (osv-scanner.toml)"],
        ["CVE-2026-1001", "GHSA-aaaa-bbbb-cccc in tar (rn.osv.json)"],
        ["CVE-2026-1001", "GHSA-aaaa-bbbb-cccc in tar (rn.osv.json)"],
        ["CVE-2026-9999", "GHSA-zzzz in y (rn.osv.json)"],
      ],
      kev,
    ),
    [
      "CVE-2026-1001 isaacs node-tar, in KEV since 2026-12-01: GHSA-aaaa-bbbb-cccc in tar (rn.osv.json), accepted GHSA-aaaa-bbbb-cccc (osv-scanner.toml)",
    ],
  );
  assert.deepEqual(findKnownExploited([["CVE-2026-9999", "x"]], kev), []);
});
