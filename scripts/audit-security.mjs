#!/usr/bin/env node

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { isAlias, parse as parseYaml, parseDocument, visit } from "yaml";

import { BUN_PROJECTS, OSV_LOCKFILES } from "./dependency-projects.mjs";

const repoRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

export function findWorkflowRunInterpolations(
  source,
  filename = "workflow.yml",
) {
  const findings = [];
  const document = parseDocument(source);
  if (document.errors.length > 0) {
    return [`${filename}: invalid YAML (${document.errors[0].message})`];
  }
  visit(document, {
    Pair(_, pair) {
      const key = resolveYamlScalar(pair.key, document);
      const value = resolveYamlScalar(pair.value, document);
      if (key.value !== "run" || typeof value.value !== "string") return;
      const expression = value.value.indexOf("${{");
      if (expression < 0) return;
      const valueStart = pair.value.range?.[0] ?? 0;
      const rawExpression = value.aliased
        ? -1
        : source.indexOf("${{", valueStart);
      findings.push(
        sourceLineFinding(
          source,
          rawExpression >= 0 ? rawExpression : valueStart + expression,
          filename,
        ),
      );
    },
  });

  return findings;
}

function resolveYamlScalar(node, document) {
  let resolved = node;
  let aliased = false;
  const seen = new Set();
  while (isAlias(resolved)) {
    if (seen.has(resolved)) return { aliased: true, node: resolved };
    seen.add(resolved);
    aliased = true;
    resolved = resolved.resolve(document);
  }
  return { aliased, node: resolved, value: resolved?.value };
}

function sourceLineFinding(source, offset, filename) {
  const lineNumber = sourceLineNumber(source, offset);
  const lineStart = source.lastIndexOf("\n", offset - 1) + 1;
  const lineEnd = source.indexOf("\n", offset);
  const line = source.slice(lineStart, lineEnd < 0 ? undefined : lineEnd);
  return `${filename}:${lineNumber}: ${line.trim()}`;
}

function sourceLineNumber(source, offset) {
  return source.slice(0, offset).split("\n").length;
}

export function listWorkflowFiles(
  directory = resolve(repoRoot, ".github/workflows"),
  prefix = ".github/workflows",
) {
  const files = readdirSync(directory, { withFileTypes: true }).flatMap(
    (entry) =>
      entry.isDirectory()
        ? listWorkflowFiles(
            resolve(directory, entry.name),
            `${prefix}/${entry.name}`,
          )
        : /\.ya?ml$/iu.test(entry.name)
          ? [`${prefix}/${entry.name}`]
          : [],
  );
  const actions = resolve(repoRoot, ".github/actions");
  if (
    directory === resolve(repoRoot, ".github/workflows") &&
    existsSync(actions)
  ) {
    files.push(...listWorkflowFiles(actions, ".github/actions"));
  }
  return files.sort();
}

export function findUnpinnedDockerBases(source) {
  const stages = new Set();
  const findings = [];
  for (const line of source.split("\n")) {
    const match = line.match(/^\s*FROM\s+(.+)$/iu);
    if (!match) continue;
    const tokens = match[1].trim().split(/\s+/u);
    while (tokens[0]?.startsWith("--")) tokens.shift();
    const image = tokens.shift();
    if (!image) {
      findings.push(line.trim());
      continue;
    }
    const alias = tokens[0]?.toLowerCase() === "as" ? tokens[1] : undefined;
    if (
      !stages.has(image.toLowerCase()) &&
      !/@sha256:[0-9a-f]{64}$/u.test(image)
    ) {
      findings.push(image);
    }
    if (alias) stages.add(alias.toLowerCase());
  }
  return findings;
}

// xcode-27 is the hosted larger runner declared in .github/actionlint.yaml.
const HOSTED_RUNNER = /^(?:(?:ubuntu|macos|windows)-[\w.]+|xcode-27)$/u;

// Every label a job can run on; a matrix reference resolves to its values.
function jobRunnerLabels(job) {
  const runsOn = job["runs-on"];
  const matrixKey = /^\$\{\{\s*matrix\.([\w-]+)\s*\}\}$/u.exec(runsOn)?.[1];
  if (!matrixKey) return [runsOn].flat();
  const matrix = job.strategy?.matrix;
  return [matrix?.[matrixKey] ?? [], matrix?.include ?? []]
    .flat()
    .map((value) => value?.[matrixKey] ?? value);
}

export function findWorkflowDependencyFindings(
  source,
  filename = "workflow.yml",
) {
  const findings = [];
  let workflow;
  let document;
  try {
    workflow = parseYaml(source);
    document = parseDocument(source);
    if (document.errors.length > 0) throw document.errors[0];
  } catch (error) {
    return [`${filename}: invalid YAML (${error.message})`];
  }
  const isAction =
    filename.startsWith(".github/actions/") &&
    /\/action\.ya?ml$/u.test(filename);
  if (isAction && Object.hasOwn(workflow ?? {}, "permissions")) {
    findings.push(`${filename}: actions inherit permissions from their caller`);
  } else if (!isAction && !Object.hasOwn(workflow ?? {}, "permissions")) {
    findings.push(`${filename}: missing top-level permissions`);
  } else if (!isAction) {
    const permissions = workflow.permissions;
    const values =
      permissions && typeof permissions === "object"
        ? Object.values(permissions)
        : [permissions];
    if (values.some((value) => /^(?:write|write-all)$/iu.test(String(value)))) {
      findings.push(`${filename}: top-level permissions must be read-only`);
    } else if (
      permissions !== "read-all" &&
      (permissions === null || typeof permissions !== "object")
    ) {
      findings.push(`${filename}: invalid top-level permissions`);
    }
  }

  const jobs = isAction
    ? { composite: workflow?.runs }
    : (workflow?.jobs ?? {});
  for (const [jobName, job] of Object.entries(jobs)) {
    if (!Object.hasOwn(job ?? {}, "permissions")) continue;
    const permissions = job.permissions;
    if (permissions === "write-all") {
      findings.push(`${filename}: job ${jobName} must not use write-all`);
      continue;
    }
    if (permissions === "read-all") continue;
    if (
      permissions === null ||
      typeof permissions !== "object" ||
      Array.isArray(permissions) ||
      Object.values(permissions).some(
        (value) => !new Set(["none", "read", "write"]).has(String(value)),
      )
    ) {
      findings.push(`${filename}: invalid permissions for job ${jobName}`);
    }
  }

  // pull_request_target runs with base-branch trust, so it may read a PR only
  // as data: checking out the PR would run its code with that trust.
  const triggers = workflow?.on;
  const targetsPullRequests =
    triggers === "pull_request_target" ||
    (Array.isArray(triggers) && triggers.includes("pull_request_target")) ||
    Object.hasOwn(
      triggers && typeof triggers === "object" ? triggers : {},
      "pull_request_target",
    );
  for (const [jobName, job] of Object.entries(jobs)) {
    // A self-hosted runner runs the job on the maintainer's machine.
    if (job?.["runs-on"] !== undefined) {
      const labels = jobRunnerLabels(job);
      if (
        labels.length === 0 ||
        labels.some((label) => !HOSTED_RUNNER.test(String(label)))
      ) {
        findings.push(
          `${filename}: job ${jobName} must run on a GitHub-hosted runner`,
        );
      }
    }
    for (const step of job?.steps ?? []) {
      // Without both flags any workflow or runner in the repository satisfies it.
      const verifications = String(step?.run ?? "")
        .split("gh attestation verify")
        .slice(1);
      if (
        verifications.some(
          (command) =>
            !command.includes("--cert-identity") ||
            !command.includes("--deny-self-hosted-runners"),
        )
      ) {
        findings.push(
          `${filename}: job ${jobName} must pin gh attestation verify to a workflow identity and hosted runners`,
        );
      }
      const action = String(step?.uses ?? "").toLowerCase();
      if (!action.startsWith("actions/checkout@")) continue;
      if (String(step?.with?.["persist-credentials"]) !== "false") {
        findings.push(
          `${filename}: job ${jobName} checkout must disable persisted credentials`,
        );
      }
      if (
        targetsPullRequests &&
        (![
          undefined,
          "${{ github.sha }}",
          "${{ github.event.pull_request.base.sha }}",
        ].includes(step?.with?.ref) ||
          ![undefined, "${{ github.repository }}"].includes(
            step?.with?.repository,
          ))
      ) {
        findings.push(
          `${filename}: job ${jobName} pull_request_target checkout must stay on the base branch`,
        );
      }
    }
  }

  visit(document, {
    Pair(_, pair) {
      const key = resolveYamlScalar(pair.key, document);
      const value = resolveYamlScalar(pair.value, document);
      if (key.value !== "uses" || typeof value.value !== "string") return;
      const action = value.value;
      if (action.startsWith("./")) return;
      const commentNodes = [pair.value, value.node];
      const hasVersionComment = commentNodes.some((node) => {
        const valueEnd = node?.range?.[1];
        if (valueEnd === undefined) return false;
        const lineEnd = source.indexOf("\n", valueEnd);
        return /#\s*\S+/u.test(
          source.slice(valueEnd, lineEnd < 0 ? undefined : lineEnd),
        );
      });
      const location = `${filename}:${sourceLineNumber(
        source,
        pair.value.range?.[0] ?? 0,
      )}`;
      const separator = action.lastIndexOf("@");
      if (separator < 0) {
        findings.push(`${location}: unpinned action ${action}`);
        return;
      }
      const ref = action.slice(separator + 1);
      if (!/^[0-9a-f]{40}$/u.test(ref)) {
        findings.push(`${location}: unpinned action ${action}`);
      } else if (!hasVersionComment) {
        findings.push(
          `${location}: pinned action is missing a version comment`,
        );
      }
    },
  });
  return findings;
}

export function extractExternalUrls(source) {
  const urls = [];
  for (const match of source.matchAll(/https?:\/\/[^\s<>"'`)\]}]+/gu)) {
    const nextCharacter = source[match.index + match[0].length];
    if (nextCharacter === "<" || nextCharacter === "{") continue;
    urls.push(match[0].replace(/[.,;:]+$/u, ""));
  }
  return urls;
}

export function parseBunAuditOutput(output) {
  const cleanOutput = output.replace(/\x1B\[[0-?]*[ -/]*[@-~]/gu, "");
  const jsonLine = cleanOutput
    .split("\n")
    .map((line) => line.trim())
    .findLast((line) => line.startsWith("{") && line.endsWith("}"));
  if (!jsonLine) throw new Error("bun audit returned no JSON result");
  return JSON.parse(jsonLine);
}

export function summarizeAdvisories(audit) {
  return Object.entries(audit)
    .flatMap(([packageName, advisories]) =>
      advisories.map(({ severity, title, url }) => ({
        id: url?.split("/").at(-1),
        packageName,
        severity,
        title,
      })),
    )
    .sort((left, right) => left.packageName.localeCompare(right.packageName));
}

export function parseOsvIgnoredVulnerabilities(source) {
  const ignored = new Map();
  for (const block of source.split("[[IgnoredVulns]]").slice(1)) {
    const id = block.match(/^id\s*=\s*"([^"]+)"/mu)?.[1];
    const ignoreUntil = block.match(
      /^ignoreUntil\s*=\s*"?(\d{4}-\d{2}-\d{2})"?/mu,
    )?.[1];
    const reason = block.match(/^reason\s*=\s*"([^"]+)"/mu)?.[1];
    if (!id || !ignoreUntil || !reason) {
      throw new Error(
        "every ignored vulnerability needs id, ignoreUntil, and reason",
      );
    }
    const expiry = new Date(`${ignoreUntil}T00:00:00Z`);
    if (
      Number.isNaN(expiry.getTime()) ||
      expiry.toISOString().slice(0, 10) !== ignoreUntil
    ) {
      throw new Error(`invalid ignored vulnerability expiry ${ignoreUntil}`);
    }
    if (ignored.has(id))
      throw new Error(`duplicate ignored vulnerability ${id}`);
    ignored.set(id, { ignoreUntil, reason });
  }
  return ignored;
}

// OSV treats ignoreUntil as the first expired day.
const isExpired = (ignoreUntil, now) =>
  ignoreUntil <= now.toISOString().slice(0, 10);

const TRANSPORT_FAILURE =
  /ConnectionClosed|ConnectionRefused|Timeout|ECONNRESET|ETIMEDOUT|socket hang up|audit request failed/i;

export const isTransportFailure = (result) =>
  TRANSPORT_FAILURE.test(`${result?.stdout ?? ""}${result?.stderr ?? ""}`);

const sleepSync = (milliseconds) => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
};

export const BUN_AUDIT_ATTEMPTS = 4;
// Allow advisory-service transport failures a bounded minute to recover.
export const BUN_AUDIT_BACKOFF_MS = [5_000, 15_000, 40_000];

export function runBunAudit(
  run,
  directory,
  { attempts = BUN_AUDIT_ATTEMPTS, sleep = sleepSync } = {},
) {
  let result;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    result = run("bun", ["audit", "--json"], {
      cwd: directory,
      encoding: "utf8",
    });
    // Only a transport error is worth repeating. A non-zero status carrying a
    // verdict, or any other output, is the answer.
    if (!isTransportFailure(result) || attempt === attempts) return result;
    sleep(BUN_AUDIT_BACKOFF_MS[attempt - 1] ?? 40_000);
  }
  return result;
}

export function auditDependencies(
  run = spawnSync,
  projects = BUN_PROJECTS,
  now = new Date(),
  osvLockfiles = projects === BUN_PROJECTS
    ? OSV_LOCKFILES
    : projects.map(({ lockfile }) => lockfile),
  auditOptions = {},
) {
  const findings = [];
  const ignoredByLock = new Map();
  const usedByLock = new Map();
  let ignoredCount = 0;
  for (const { directory, lockfile } of projects) {
    const result = runBunAudit(run, resolve(repoRoot, directory), auditOptions);
    if (result.error) throw result.error;
    if (result.signal) {
      throw new Error(`${lockfile}: bun audit terminated by ${result.signal}`);
    }
    if (![0, 1].includes(result.status)) {
      throw new Error(`${lockfile}: bun audit exited ${result.status}`);
    }
    let advisories;
    try {
      advisories = summarizeAdvisories(
        parseBunAuditOutput(`${result.stdout}\n${result.stderr}`),
      );
    } catch (error) {
      throw new Error(
        `${lockfile}: bun audit failed (${error.message}): ${(result.stderr || result.stdout).trim()}`,
      );
    }

    const configPath = resolve(repoRoot, directory, "osv-scanner.toml");
    const ignored = existsSync(configPath)
      ? parseOsvIgnoredVulnerabilities(readFileSync(configPath, "utf8"))
      : new Map();
    const used = new Set();
    ignoredByLock.set(lockfile, ignored);
    usedByLock.set(lockfile, used);
    for (const advisory of advisories) {
      const exception = ignored.get(advisory.id);
      if (exception && !isExpired(exception.ignoreUntil, now)) {
        if (!used.has(advisory.id)) ignoredCount += 1;
        used.add(advisory.id);
        continue;
      }
      findings.push({ ...advisory, lockfile });
    }
    if (result.status === 1 && advisories.length === 0) {
      throw new Error(`${lockfile}: bun audit exited ${result.status}`);
    }
  }

  for (const lockfile of osvLockfiles) {
    const configPath = resolve(repoRoot, dirname(lockfile), "osv-scanner.toml");
    const ignored =
      ignoredByLock.get(lockfile) ??
      (existsSync(configPath)
        ? parseOsvIgnoredVulnerabilities(readFileSync(configPath, "utf8"))
        : new Map());
    const used = usedByLock.get(lockfile) ?? new Set();
    ignoredByLock.set(lockfile, ignored);
    usedByLock.set(lockfile, used);
    const result = run(
      "osv-scanner",
      [
        "scan",
        "source",
        `--lockfile=${lockfile}`,
        "--config=/dev/null",
        "--format=json",
        "--verbosity=error",
      ],
      { cwd: repoRoot, encoding: "utf8" },
    );
    if (result.error) throw result.error;
    if (result.signal) {
      throw new Error(
        `${lockfile}: OSV-Scanner terminated by ${result.signal}`,
      );
    }
    if (![0, 1].includes(result.status)) {
      throw new Error(`${lockfile}: OSV-Scanner exited ${result.status}`);
    }
    let report;
    try {
      report = JSON.parse(result.stdout);
    } catch (error) {
      throw new Error(
        `${lockfile}: invalid OSV-Scanner JSON (${error.message})`,
      );
    }
    if (
      !report ||
      typeof report !== "object" ||
      !Array.isArray(report.results)
    ) {
      throw new Error(`${lockfile}: invalid OSV-Scanner result structure`);
    }
    let vulnerabilityCount = 0;
    for (const scanResult of report.results) {
      if (!scanResult || !Array.isArray(scanResult.packages)) {
        throw new Error(`${lockfile}: invalid OSV-Scanner result structure`);
      }
      for (const pkg of scanResult.packages) {
        if (!pkg || !Array.isArray(pkg.vulnerabilities)) {
          throw new Error(`${lockfile}: invalid OSV-Scanner result structure`);
        }
        for (const vulnerability of pkg.vulnerabilities) {
          vulnerabilityCount += 1;
          const ids = [
            vulnerability.id,
            ...(vulnerability.aliases ?? []),
          ].filter(Boolean);
          const acceptedId = ids.find((id) => {
            const exception = ignored.get(id);
            return exception && !isExpired(exception.ignoreUntil, now);
          });
          if (acceptedId) {
            if (!used.has(acceptedId)) ignoredCount += 1;
            used.add(acceptedId);
            continue;
          }
          if (
            findings.some(
              (finding) =>
                finding.lockfile === lockfile &&
                finding.packageName === pkg.package?.name &&
                ids.includes(finding.id),
            )
          )
            continue;
          findings.push({
            id: vulnerability.id ?? ids[0] ?? "unknown",
            lockfile,
            packageName: pkg.package?.name ?? "dependency",
            severity: vulnerability.database_specific?.severity ?? "unknown",
            title:
              vulnerability.summary ??
              vulnerability.details?.split("\n", 1)[0] ??
              "unaccepted OSV vulnerability",
          });
        }
      }
    }
    if (result.status === 1 && vulnerabilityCount === 0) {
      throw new Error(`${lockfile}: OSV-Scanner exited 1 without findings`);
    }
  }

  for (const [lockfile, ignored] of ignoredByLock) {
    const used = usedByLock.get(lockfile);
    for (const [id, exception] of ignored) {
      const expired = isExpired(exception.ignoreUntil, now);
      if (!expired && used.has(id)) continue;
      const state = expired ? "expired" : "unused";
      findings.push({
        id,
        lockfile,
        packageName: "exception",
        severity: state,
        title: `${state} dependency exception`,
      });
    }
  }

  if (findings.length > 0) {
    const details = findings
      .map(({ id, lockfile, packageName, severity, title }) =>
        [severity, lockfile, packageName, id, title].join("\t"),
      )
      .join("\n");
    throw new Error(
      `${findings.length} dependency audit findings:\n${details}`,
    );
  }
  process.stdout.write(
    `No unaccepted dependency advisories found (${osvLockfiles.length} locks, ${ignoredCount} time-bounded exceptions).\n`,
  );
}

const TRIVY_EXCEPTIONS = "packages/kit/.trivyignore.yaml";

// A dated exception fails every run once it lapses; this is the warning before.
export const EXCEPTION_NOTICE_DAYS = 14;

// Every advisory a scanner is told to skip, with the file that accepts it.
export function listAcceptedExceptions(root = repoRoot) {
  const read = (file) =>
    existsSync(resolve(root, file))
      ? readFileSync(resolve(root, file), "utf8")
      : "";
  const osvConfigs = new Set(
    OSV_LOCKFILES.map((lockfile) =>
      join(dirname(lockfile), "osv-scanner.toml"),
    ),
  );
  const accepted = [...osvConfigs].flatMap((file) =>
    [...parseOsvIgnoredVulnerabilities(read(file))].map(
      ([id, { ignoreUntil }]) => ({ file, id, expires: ignoreUntil }),
    ),
  );
  for (const { id, expired_at } of parseYaml(read(TRIVY_EXCEPTIONS))
    ?.vulnerabilities ?? []) {
    accepted.push({ file: TRIVY_EXCEPTIONS, id, expires: String(expired_at) });
  }
  return accepted;
}

// Dated exceptions inside the notice period or already lapsed, soonest first.
export function findExpiringExceptions(now = new Date(), root = repoRoot) {
  const limit = new Date(now.getTime() + EXCEPTION_NOTICE_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return listAcceptedExceptions(root)
    .filter(({ expires }) => expires <= limit)
    .sort((left, right) => left.expires.localeCompare(right.expires))
    .map(({ file, id, expires }) => `${expires} ${id} (${file})`);
}

/**
 * Actions from ONE repository that must run at the same version.
 *
 * A repository can publish a root action and sub-actions together, so the
 * subpath is optional: `github/codeql-action@sha` and
 * `github/codeql-action/init@sha` are the same family and requiring a subpath
 * missed drift between them entirely.
 *
 * The rule is repo-wide, because the point is to catch a family nobody has
 * noticed is coupled yet. A split is sometimes legitimate, though —
 * `actions/checkout@v5` needs runner 2.327.1 or newer, so a repository with an
 * older self-hosted runner may have to pin two versions — so a family can be
 * exempted by name, with the reason recorded beside it.
 *
 * CodeQL refuses a mixed set outright — "Loaded a configuration file for
 * version 4.37.9, but running version 4.37.8" — and that is exactly what an
 * ungrouped Dependabot run produces, since it treats each path as its own
 * dependency and opens a PR per path. `.github/dependabot.yml` groups them so
 * they arrive together; this checks the result rather than trusting it.
 */
/**
 * Families allowed to run at more than one version, and why.
 *
 * Empty today. An entry states that the split is intended, so the next reader
 * sees a decision rather than an unexplained hole.
 */
export const LOCKSTEP_EXEMPT = new Map();

export function findActionFamilyDrift(sources, exempt = LOCKSTEP_EXEMPT) {
  const pinned = new Map();
  for (const [filename, source] of sources) {
    let workflow;
    try {
      workflow = parseYaml(source);
    } catch {
      continue;
    }

    // Inspect action references, not variables named uses.
    const references = [];
    const jobs =
      workflow?.runs?.using === "composite"
        ? [workflow.runs]
        : Object.values(workflow?.jobs ?? {});
    for (const job of jobs) {
      if (typeof job?.uses === "string") references.push(job.uses);
      for (const step of Array.isArray(job?.steps) ? job.steps : []) {
        if (typeof step?.uses === "string") references.push(step.uses);
      }
    }

    for (const reference of references) {
      if (reference.startsWith("./") || reference.startsWith("docker://")) {
        continue;
      }
      const separator = reference.lastIndexOf("@");
      if (separator < 0) continue;
      const path = reference.slice(0, separator);
      const sha = reference.slice(separator + 1);
      if (!/^[0-9a-f]{40}$/u.test(sha)) continue;
      const segments = path.split("/");
      if (segments.length < 2) continue;
      // GitHub resolves an action reference case-insensitively, so
      // `GitHub/codeql-action` and `github/codeql-action` are one repository
      // and drift between them counts.
      const family = segments.slice(0, 2).join("/").toLowerCase();
      if (!pinned.has(family)) pinned.set(family, new Map());
      const shas = pinned.get(family);
      if (!shas.has(sha)) shas.set(sha, new Set());
      shas.get(sha).add(`${filename} (${path})`);
    }
  }

  const findings = [];
  for (const [family, shas] of [...pinned].sort()) {
    if (shas.size < 2 || exempt.has(family)) continue;
    const where = [...shas]
      .map(
        ([sha, places]) =>
          `${sha.slice(0, 12)} in ${[...places].sort().join(", ")}`,
      )
      .sort()
      .join("; ");
    findings.push(
      `${family} is pinned to ${shas.size} different commits: ${where}. ` +
        "Bump them together, or add the family to LOCKSTEP_EXEMPT with the " +
        "reason if the split is intended.",
    );
  }
  return findings;
}

/**
 * A job that reads a stored secret must name a deployment environment, so the
 * secret can live there behind a branch policy instead of at repository level.
 */
export function findUngatedSecretJobs(source, filename) {
  let workflow;
  try {
    workflow = parseYaml(source);
  } catch {
    return [];
  }
  const secretsIn = (value) => [
    ...new Set(
      [
        ...JSON.stringify(value ?? null).matchAll(
          /secrets(?:\.|\[\\?['"])([A-Za-z0-9_]+)/gu,
        ),
      ]
        .map(([, name]) => name)
        .filter((name) => name !== "GITHUB_TOKEN"),
    ),
  ];
  const findings = [];
  const workflowSecrets = secretsIn(workflow?.env);
  if (workflowSecrets.length > 0) {
    findings.push(
      `${filename}: workflow env reads ${workflowSecrets.join(", ")}; move it to the job that needs it`,
    );
  }
  for (const [jobId, job] of Object.entries(workflow?.jobs ?? {})) {
    const names = secretsIn(job);
    if (names.length > 0 && !job?.environment) {
      findings.push(
        `${filename}: job ${jobId} reads ${names.join(", ")} without an environment`,
      );
    }
  }
  return findings;
}

function globToRegExp(glob) {
  const body = glob
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/gu, "\\$&"))
    .join("[^/]*");
  return new RegExp(`^${body}/?$`, "u");
}

/**
 * Dependabot's github-actions "/" entry reads only .github/workflows, so each
 * composite action needs its own directory, and an action shared across
 * directories must arrive in one PR or the family-drift check above fails it.
 * A multi-ecosystem group does that; a group-by group must also exclude each
 * family group, or it splits them.
 */
export function findDependabotActionGaps(source, actionDirectories) {
  const entries = (parseYaml(source)?.updates ?? []).filter(
    (entry) => entry["package-ecosystem"] === "github-actions",
  );
  const findings = [];
  for (const directory of actionDirectories) {
    const covered = entries.some((entry) =>
      [entry.directory, ...(entry.directories ?? [])]
        .filter(Boolean)
        .some((glob) => globToRegExp(glob).test(`/${directory}`)),
    );
    if (!covered) {
      findings.push(
        `.github/dependabot.yml: no github-actions entry covers /${directory}`,
      );
    }
  }
  for (const entry of entries) {
    const groups = Object.values(entry.groups ?? {});
    const byName = groups.find(
      (group) => group?.["group-by"] === "dependency-name",
    );
    const oneGroup =
      byName || (entry["multi-ecosystem-group"] && entry.patterns?.length);
    if ((entry.directories ?? []).length > 1 && !oneGroup) {
      findings.push(
        ".github/dependabot.yml: a github-actions entry with several directories needs a multi-ecosystem-group or a group with group-by: dependency-name",
      );
    }
    if (!byName) continue;
    const excluded = byName["exclude-patterns"] ?? [];
    for (const pattern of groups
      .filter((group) => group !== byName)
      .flatMap((group) => group?.patterns ?? [])) {
      if (!excluded.includes(pattern)) {
        findings.push(
          `.github/dependabot.yml: the group-by: dependency-name group must exclude ${pattern}`,
        );
      }
    }
  }
  return findings;
}

export async function auditWorkflowFiles(paths) {
  const runExpressions = paths.flatMap((path) =>
    findWorkflowRunInterpolations(
      readFileSync(resolve(repoRoot, path), "utf8"),
      path,
    ),
  );
  const dependencyFindings = paths.flatMap((path) =>
    findWorkflowDependencyFindings(
      readFileSync(resolve(repoRoot, path), "utf8"),
      path,
    ),
  );
  const drift = findActionFamilyDrift(
    paths.map((path) => [path, readFileSync(resolve(repoRoot, path), "utf8")]),
  );
  const ungatedSecrets = paths.flatMap((path) =>
    findUngatedSecretJobs(readFileSync(resolve(repoRoot, path), "utf8"), path),
  );
  const actionDirectories = paths
    .filter((path) => /^\.github\/actions\/[^/]+\/action\.ya?ml$/u.test(path))
    .map((path) => dirname(path));
  const dependabotGaps = findDependabotActionGaps(
    readFileSync(resolve(repoRoot, ".github/dependabot.yml"), "utf8"),
    actionDirectories,
  );
  const findings = [
    ...runExpressions,
    ...dependencyFindings,
    ...drift,
    ...ungatedSecrets,
    ...dependabotGaps,
  ];
  if (findings.length > 0) {
    throw new Error(findings.join("\n"));
  }
  process.stdout.write(
    `${paths.length} workflow files passed security policy.\n`,
  );
}

export const URL_ATTEMPTS = 3;

// The last response; 429 and 503 mean "ask again later", every other status
// is a verdict.
async function requestWithRetry(
  url,
  { timeout, request = fetch, sleep = delay },
) {
  for (let attempt = 1; ; attempt += 1) {
    const response = await request(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(timeout),
    });
    if (
      response.ok ||
      ![429, 503].includes(response.status) ||
      attempt === URL_ATTEMPTS
    ) {
      return response;
    }
    await response.body?.cancel();
    const retryAfter = Number(response.headers.get("retry-after"));
    await sleep(Math.min(retryAfter > 0 ? retryAfter : 5 * attempt, 30) * 1000);
  }
}

// Returns the failure line for a URL, or undefined when it resolves.
export async function checkUrl(url, options = {}) {
  let response;
  try {
    response = await requestWithRetry(url, { timeout: 20_000, ...options });
    await response.body?.cancel();
  } catch (error) {
    return `ERROR ${url} (${error.message})`;
  }
  return response.ok ? undefined : `${response.status} ${url}`;
}

const KEV_FEED =
  "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";
const OSV_VULNERABILITY_API = "https://api.osv.dev/v1/vulns/";
const CVE_ID = /^CVE-\d{4}-\d{4,}$/u;

// Throws on any failure, so a check built on it cannot pass without data.
export async function fetchJson(url, options = {}) {
  const response = await requestWithRetry(url, { timeout: 60_000, ...options });
  if (response.ok) return response.json();
  await response.body?.cancel();
  throw new Error(`${response.status} ${url}`);
}

// CVE id -> KEV entry. An empty catalog would make every check pass.
export function parseKevCatalog(catalog) {
  const entries = catalog?.vulnerabilities;
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error("The CISA KEV catalog is empty or malformed");
  }
  return new Map(entries.map((entry) => [entry.cveID, entry]));
}

// [cve, origin] pairs from an OSV-Scanner or Trivy JSON report.
export function extractReportCves(report, name) {
  if (Array.isArray(report?.results)) {
    return report.results.flatMap(({ packages = [] }) =>
      packages.flatMap(({ package: pkg, vulnerabilities = [] }) =>
        vulnerabilities.flatMap(({ id, aliases = [] }) =>
          [id, ...aliases]
            .filter((alias) => CVE_ID.test(alias))
            .map((cve) => [cve, `${id} in ${pkg?.name} (${name})`]),
        ),
      ),
    );
  }
  if (report?.SchemaVersion !== undefined) {
    return (report.Results ?? []).flatMap(({ Vulnerabilities = [] }) =>
      Vulnerabilities.filter(({ VulnerabilityID }) =>
        CVE_ID.test(VulnerabilityID),
      ).map(({ VulnerabilityID, PkgName }) => [
        VulnerabilityID,
        `${PkgName} (${name})`,
      ]),
    );
  }
  throw new Error(`${name} is neither an OSV-Scanner nor a Trivy report`);
}

// One line per known exploited CVE, naming everything that carries it.
export function findKnownExploited(pairs, kev) {
  const origins = new Map();
  for (const [cve, origin] of pairs) {
    if (!kev.has(cve)) continue;
    origins.set(cve, new Set([...(origins.get(cve) ?? []), origin]));
  }
  return [...origins]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([cve, from]) => {
      const { vendorProject, product, dateAdded } = kev.get(cve);
      return `${cve} ${vendorProject} ${product}, in KEV since ${dateAdded}: ${[...from].sort().join(", ")}`;
    });
}

async function auditKnownExploited(reportPaths, options = {}) {
  const pairs = reportPaths.flatMap((path) => {
    let report;
    try {
      report = JSON.parse(readFileSync(path, "utf8"));
    } catch (error) {
      throw new Error(`${path}: ${error.message}`);
    }
    return extractReportCves(report, path);
  });
  const exceptions = listAcceptedExceptions();
  // An exception names a GHSA or CVE id; KEV lists only CVEs.
  const aliases = new Map(
    await Promise.all(
      [...new Set(exceptions.map(({ id }) => id))].map(async (id) => [
        id,
        CVE_ID.test(id)
          ? [id]
          : ((
              await fetchJson(`${OSV_VULNERABILITY_API}${id}`, options)
            ).aliases?.filter((alias) => CVE_ID.test(alias)) ?? []),
      ]),
    ),
  );
  for (const { id, file } of exceptions) {
    for (const cve of aliases.get(id)) {
      pairs.push([cve, `accepted ${id} (${file})`]);
    }
  }

  const kev = parseKevCatalog(await fetchJson(KEV_FEED, options));
  const exploited = findKnownExploited(pairs, kev);
  // One line: GitHub shows ten annotations a step.
  if (exploited.length > 0) {
    console.log(
      `::error::Known exploited vulnerabilities (CISA KEV) affect OpenIAP; follow SECURITY.md "Actively Exploited Vulnerabilities" now: ${exploited.join("; ")}`,
    );
    process.exitCode = 1;
    return;
  }
  const cves = new Set(pairs.map(([cve]) => cve)).size;
  process.stdout.write(
    `No known exploited vulnerabilities among ${cves} CVEs from ${reportPaths.length} reports and ${exceptions.length} exceptions (KEV ${kev.size} entries).\n`,
  );
}

async function auditUrls(paths) {
  const urls = [
    ...new Set(
      paths.flatMap((path) =>
        extractExternalUrls(readFileSync(resolve(repoRoot, path), "utf8")),
      ),
    ),
  ].sort();
  if (urls.length === 0) {
    throw new Error(
      "No external URLs found; refusing to report a vacuous pass",
    );
  }

  const results = await Promise.all(urls.map((url) => checkUrl(url)));
  const failures = results.filter(Boolean);

  process.stdout.write(
    failures.length > 0
      ? `${failures.sort().join("\n")}\n`
      : `${urls.length} external URLs resolved.\n`,
  );
  if (failures.length > 0) process.exitCode = 1;
}

async function main() {
  const [command, ...paths] = process.argv.slice(2);
  if (command === "dependencies") {
    auditDependencies();
    const expiring = findExpiringExceptions();
    // One line: GitHub shows ten annotations a step.
    if (expiring.length) {
      console.log(
        `::warning::Security exceptions at or near their expiry date; recheck, then renew or remove them: ${expiring.join(", ")}`,
      );
    }
    return;
  }
  if (!command) {
    throw new Error(
      "Usage: audit-security.mjs dependencies | workflows [files...] | urls <files...> | kev <reports...>",
    );
  }
  if (command === "kev") {
    // Without reports only the exceptions are checked, which reads as a pass.
    if (paths.length === 0) {
      throw new Error("The kev audit requires at least one scan report");
    }
    await auditKnownExploited(paths);
    return;
  }
  if (command === "workflows") {
    await auditWorkflowFiles(paths.length > 0 ? paths : listWorkflowFiles());
    return;
  }
  if (command === "urls") {
    if (paths.length === 0) {
      throw new Error("The urls audit requires at least one file");
    }
    await auditUrls(paths);
    return;
  }
  throw new Error(`Unknown audit command '${command}'`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  });
}
