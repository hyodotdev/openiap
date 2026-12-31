---
name: release
description: Release OpenIAP packages (stable or prerelease) one at a time, verifying the public registry before continuing. Use when the user asks to release, publish, or deploy a package or run a release train.
---

# Release Packages

Use this workflow for stable or prerelease package deployment. Release one
package at a time and verify the public registry before starting the next one.

## Public GitHub Language Guard

Before creating release notes, changelog entries, GitHub Release text, or public
release comments, apply the English-only communication policy in
`knowledge/internal/06-git-deployment.md#public-github-communication-language`.
Inspect the complete public payload before publishing it.

## Branch Contract

- `main` owns reviewed source and both stable and prerelease package metadata.
  Run every new package release from `main`; merging source does not publish a
  package. Releases require an explicit workflow dispatch.
- Select `prerelease=true` for a first RC and `version=rc-bump` for a later RC
  where supported. RCs use npm `next` and version suffixes on native registries.
  Select the stable lane to remove the RC suffix from its target version.
- Keep Client Protocol, native dependencies and generated version metadata in
  sync. All version upgrades are CI-only; follow
  `knowledge/internal/06-git-deployment.md#version-file-management`.
  `clientProtocol` mirrors `specs/client/package.json`; never edit either locally.
  Use `version=current` only for a version already established by CI.
- Vercel automatically deploys production docs from `main`, including RC
  metadata and release cards ahead of publication. Docs deployment does not
  publish packages.
- Historical RC release tags and their archive tag remain immutable. SBOM
  recovery verifies the archive commit pinned in `scripts/assert-release-tag.mjs`;
  it does not need the former `next` branch.

`scripts/release-branch-policy.mjs` enforces source branch and version
consistency; `scripts/deploy.sh` enforces production-doc eligibility.
Every version commit runs
`scripts/sync-release-generated.sh` and stages its generated outputs.

```bash
bun run audit:release-state
node --test scripts/release-branch-policy.test.mjs
```

## Preflight

1. Read `AGENTS.md` and `knowledge/internal/06-git-deployment.md`.
2. Confirm the target package metadata from its SSOT; do not infer versions
   from `openiap-versions.json` for framework libraries.
3. Confirm `clientProtocol` matches `specs/client/package.json` on
   `main`; stop if the mirror or any synced package metadata is out of sync.
4. Fetch the target branch and tags, confirm a clean worktree, and inspect
   active release runs.
5. Run the focused package checks and the relevant monorepo audits.
6. Confirm the release secrets exist without printing their values:
   `gh secret list --env release` (`--env kit-production` for the kit deploy).

```bash
git fetch origin main --tags
git status --short --branch
gh run list --status in_progress --limit 30
bun run audit:release-state
```

## Prerelease Train

1. Merge reviewed source and its guides into `main` after CI passes. Keep the
   eventual stable release card with the source change; do not add duplicate RC
   cards to the stable release history.
2. When native code requires a new protocol version, dispatch its CI release
   workflow first. CI upgrades the manifest, lockfile and generated mirrors;
   never prepare version upgrades in a feature PR or local commit.
3. Dispatch each package workflow with `--ref main` and `prerelease=true` for
   its first RC. Use `version=rc-bump` for later RCs where supported. Apple later
   RCs use `target_version`; every first RC starts at `rc.1`. Historical RC
   release tags remain immutable; use a new RC from `main` rather than retrying
   those tags through the new release lane.
4. Verify the public registry, immutable tag and published-artifact consumer
   before continuing. Publish native RCs before their framework dependents.
5. Build the Android conformance suite locally from the exact Google RC tag;
   RCs do not publish its AAR. Follow
   `packages/google/core/README.md#test-a-published-rc` and the fixture README.
   Keep the consumer's local Maven repository free of a rebuilt core.
6. Main's docs deploy automatically during the RC train; keep one eventual
   stable release card with its source PR.

```bash
gh workflow run release-expo.yml --ref main \
  -f version=major -f prerelease=true
# Later RC:
gh workflow run release-expo.yml --ref main -f version=rc-bump
```

## Stable Release

1. Confirm the intended source changes are merged to `main` and
   `bun run audit:release-state` passes.
2. Dispatch with `--ref main`, `prerelease=false`, and the bump type relative to
   the current package version. For an RC, use
   `version=patch` to remove the RC suffix without increasing the base version.
   Apple may instead use `target_version=<stable-version>`; `release-openiap.yml`
   may use `version=exact` with `target_version=<stable-version>`. For example,
   `4.0.0-rc.1` becomes `4.0.0`, not `5.0.0`.
3. Wait for completion and inspect failed steps or warnings before continuing.
4. Verify the GitHub Release and public registry directly.

```bash
# Promote the current Google RC to its stable base version:
gh workflow run release-google.yml --ref main \
  -f version=patch -f prerelease=false
```

When native code requires a new Client Protocol version, release that protocol
through CI first so native artifacts embed the new version. Then use this order
for the remaining affected packages:

1. `release-apple.yml`
2. `release-google.yml`
3. `release-react-native.yml`
4. `release-expo.yml`
5. `release-crosstive.yml`
6. `release-flutter.yml`
7. `release-godot.yml`
8. `release-kmp.yml`
9. `release-maui.yml`
10. `release-openiap.yml` — select one affected package per run:
    - `client-protocol`: `@hyodotdev/openiap-client-protocol`. Its package
      version _is_ the Client Protocol version; a release with patch, minor,
      major, rc-bump or exact moves `clientProtocol` through sync, while
      `current` publishes the in-tree version.
    - `commerce-protocol`: `@hyodotdev/openiap-commerce-protocol`; independent
      package version, released when its contract, runner, or artifacts change.
    - `cli`: `@hyodotdev/openiap`; independent package version.
      The standalone npm `openiap-conformance` package is retired. Its suite
      remains internal; its historical release tags stay immutable.
    - `web`: `@hyodotdev/openiap-web`; independent package version, released
      after the Client Protocol it depends on. Use `version=patch` for the
      first release (`0.0.1`).
11. `release-win.yml`: the `openiap-win` crate on crates.io; independent
    package version. Use `version=patch` for the first release (`0.0.1`).
12. Verify Vercel's automatic production deployment of main's head, including
    RC metadata. Use `scripts/deploy.sh` if automatic deployment cannot complete.
    The docs site is not versioned: no tag or GitHub Release.

All four scoped packages use the npm GitHub Trusted Publisher for owner
`hyodotdev`, repository `openiap`, workflow `release-openiap.yml`, with no
GitHub environment and **Allow direct npm publish** enabled. No npm token is
required. The workflow verifies the source run, immutable tag, and registry
provenance; a retry must preserve all three.

`openiap-win` uses the crates.io trusted publisher for owner `hyodotdev`,
repository `openiap`, workflow `release-win.yml`, with no environment. crates.io
accepts a trusted publisher only for a crate that already exists, so the
maintainer reserves the name once with an API token; no token is stored in
GitHub.

The initial `0.0.0-bootstrap.0` versions reserve names only. The protocols and
the CLI start at `0.1.0`; use `version=current` for their initial stable release.
`openiap-web` and `openiap-win` start at `0.0.1`.
Commerce uses `hyodotdev-openiap-commerce-protocol-<version>` tags; historical
unscoped tags stay immutable. Client and CLI use
`openiap-client-protocol-<version>` and `openiap-<version>` tags. The docs site
is not versioned and cuts no tag.

`crosstive-iap` starts at `0.1.0`: dispatch its first stable release with
`version=minor`. Before any release, prereleases included, Hyo claims the npm
name with a one-time
`0.0.0-bootstrap.0` placeholder on the `bootstrap` dist-tag, which is the only
publish allowed outside CI, and sets the package's Trusted Publisher to
workflow `release-crosstive.yml` with the owner, repository, and settings above.
npm cannot do that for a package that does not exist, so a release without it
pushes its tag and then fails to publish. The Crosstive repository also records
its exception for this package first
([hyodotdev/openiap#676](https://github.com/hyodotdev/openiap/issues/676)).

For an explicitly authorized alpha or beta on `main`, select `version=exact`
and `target_version=0.1.0-alpha.0` (or the requested prerelease). Leave
`target_version` empty for other modes. Prereleases publish to npm's `next`
dist-tag. Prerelease version commits remain on `main`; publish the stable target from
the same branch after validation.

Train rules (mistake guards):

- **Affected packages only.** Before dispatching anything, compute the
  affected set per package with
  `git log <last-release-tag>..origin/main -- <package-path>`. Skip any
  package with no unreleased commits. A library whose pinned native version
  moves in the train is affected too, even with no commits of its own. A
  library-only train releases only the libraries the merged PRs actually
  touched and skips Apple/Google entirely.
- **Native gate.** Dispatch a library workflow only after every affected
  native release (Apple, Google) has finished and its package metadata is
  synchronized on `main`. Each library workflow enforces the ordering with
  `release-branch-policy.mjs native-gate`, which refuses a stable release while
  openiap-google or openiap-apple has source commits after its release tag or
  embeds a Client Protocol that is missing or differs from `main`'s (an Expo release once
  shipped 93 minutes before the natives it needed). The gate
  reads tags; the registry side is
  `knowledge/internal/06-git-deployment.md#library-releases-wait-for-their-natives`.
  Set `allow_unreleased_native` only for a library fix that must not wait for
  an unrelated native change; it skips the gate, not the registry wait.
- **A major and scheduled deprecations.** `scripts/scheduled-removals.mjs`
  (run by `audit:parity`) keeps each key in the migration guide's next-major
  table until its packages pass the major their rule names. A package that goes
  major and keeps a key raises its `major` in the rule first; the release gate
  refuses the major until it has. To drop a key,
  remove it for every package in its rule in one PR and mark the rule
  `dropped: true`; every release workflow then refuses anything but
  `version=major` for those packages, apart from a `version=current` retry of
  a version whose tag already exists; if one of them ships a major while the
  drop PR is open, set its `major` in the rule to that one before merging.
  Delete the rule any time after all of
  them have shipped it; until then it also keeps the key from coming back.
  Nobody bumps a version by hand for this.
- **Release notes ship in the PR.** The consolidated card in
  `packages/docs/src/pages/docs/updates/releases.tsx` merged with the change,
  written ahead of the release (see `generate-doc`). Before dispatching, apply
  `knowledge/internal/05-docs-patterns.md#release-note-completeness-gate`
  to the complete selected train, including earlier unreleased package changes.
  After every package in the train is registry-verified, check the card's
  versions and links against the
  published releases and correct any that differ; if that needs an edit,
  commit it directly to `main` together with any release-process doc updates,
  and do not open a PR for that post-release docs-only commit. Card edits that
  change wording come with the matching `scripts/audit-release-notes.test.mjs`
  needles. Run the docs deployment after publication; before publication,
  use a preview under
  `knowledge/internal/06-git-deployment.md#deploying-documentation`.
  For a train that will not resume, follow that section's incomplete-train rule.
  CI's release
  note audit (`bun run audit:release-notes`) fails a PR into `main` that
  changes a published package's source without touching the card; a
  behavior-neutral PR carries the `፦ refactor` label instead.
  There is no Docs release workflow and no docs tag; if a Docs
  GitHub Release is requested, explain that the docs site is not a versioned
  artifact.

Fetch the latest target release branch before each dependent workflow so every
release starts from the preceding version commit. After an Apple or Google
release, confirm the native workflow has synchronized its package metadata before
dispatching the
next package or docs release. Do not dispatch the full list in parallel.
Before each dispatch, `node scripts/ci/release-checks.mjs ready` must print
`READY`, as `knowledge/internal/06-git-deployment.md#main-and-release-channels`
requires.

## Published but the Workflow Failed

A registry can publish and still fail the step: when Apple releases still
pushed to CocoaPods Trunk, it answered openiap-apple 3.5.0 with a 504 after the
pod went live. Check the registry
(Verification Sources) before touching anything.

- **The artifact is public.** The release happened. Keep the release commit and
  tag; never rewrite `main` (it rejects force-pushes) or delete the tag. Rerun
  the same workflow from `main` with `version=current`: it verifies the
  existing tag with `scripts/assert-release-tag.mjs` and finishes the GitHub
  Release and the remaining steps.
- **Nothing is public.** Prepare the fix and checks, then follow
  `knowledge/internal/06-git-deployment.md#opening-pull-requests` before opening
  a PR. Release authorization does not authorize a new recovery PR.
- **Never republish a version or recreate a tag.** Registries are immutable; a
  wrong artifact is superseded by the next patch, and its changes go on the
  next card unless the maintainer asks to leave that version unannounced.

## Dependency Modernization Release Gate

Use this gate whenever a release train upgrades package or framework
dependencies. Treat the whole train as one validation loop rather than a set of
independent version edits:

- Use one dependency-modernization PR for the entire train. Keep dependency
  upgrades, deprecation migrations, shared guards, and fixes found before merge
  in that PR; do not split PRs by package, platform, or CI symptom.
- Before merging that PR, preflight every affected release workflow together,
  including repository-root path assumptions, runner/toolchain compatibility,
  registry authentication and provenance, immutable tag recovery, and public
  registry verification.
- If an actual stable release from `main` exposes a previously unknowable CI
  problem, pause the train and inspect all remaining release workflows before
  writing a fix. Prepare every confirmed train-wide repair together and follow
  `knowledge/internal/06-git-deployment.md#opening-pull-requests` before opening
  a recovery PR. Add later findings to that PR while it remains open.

1. Inventory every affected package's direct dependencies, build plugins,
   language/toolchain versions, lockfiles, and example-app dependencies. Compare
   them with authoritative upstream release and compatibility documentation.
2. Upgrade to the newest stable versions supported by the repository's current
   consumer compatibility contract. Record intentional caps with the upstream
   compatibility reason; do not force a major platform baseline change into a
   minor dependency release.
3. Search for removed, renamed, or deprecated packages, APIs, coordinates, and
   configuration syntax introduced by the upgrades. Migrate each use before
   treating the dependency audit as complete.
4. Run package tests, examples, generated-output/parity audits, all store
   flavors, and platform builds before committing. Then update the relevant
   open PR, or open the one PR explicitly authorized by the maintainer, through
   the repository's commit workflow.
5. Run `review-pr` against the exact PR head. Follow its canonical polling
   cadence (currently every five minutes), fix every valid finding, push the
   verified fix batch, and repeat until CI, review threads, and reviewer or
   fallback coverage are clean for that exact head.
6. Run the full device-backed E2E matrix only after the review gate is clean. If
   any E2E or later verification changes the code, invalidate the clean result:
   rerun focused checks, commit and push, restart `review-pr` polling for the new
   head, and rerun the full E2E matrix.
7. Merge only when the final head remains review-clean and E2E-clean. Release
   only affected packages and libraries, one at a time, with the requested
   stable bump (normally `minor` for a dependency modernization train),
   following the native and framework ordering above and verifying each public
   registry before the next dispatch.
8. For React Native, Expo, and Crosstive, treat the tag-ref npm publisher triggered by the
   release workflow as part of the same release. Verify that child run used the
   exact release tag ref, matched the source run's run-scoped authorization
   artifact for that tag/SHA, and succeeded before accepting the npm registry
   result. Verify npm's Sigstore signature audit, registry `gitHead`, artifact
   digest, and the audit-returned SLSA provenance bundle against the immutable
   tag. A branch-ref checkout of an existing tag does not align npm's OIDC event
   SHA. If the tag predates this publisher lane, do not retrofit provenance;
   release a new reviewed version.
9. After every affected artifact is publicly available, check the release card
   that merged with the PR against the published versions and GitHub Release
   links (see `generate-doc`), correct what differs, then deploy docs last. A docs deployment creates no
   tag and no GitHub Release.

Every `current` retry that finds an existing tag must run
`scripts/assert-release-tag.mjs` before checking it out. The guard binds the
expected package version to the tag's own metadata, the local tag to the
immutable origin tag, and the peeled tag commit to the validated `main` branch.
SBOM recovery uses the pinned archive for historical RCs. Never execute package
build scripts merely because an existing tag has the expected name.

Do not reuse review or E2E evidence from an earlier commit. A head change always
restarts both gates.

## Verification Sources

Verify the registry, not only the GitHub Actions conclusion:

| Package      | Verification                                                                                                                                                     |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apple        | GitHub tag `{version}`, which is the Swift package release; nothing goes to CocoaPods Trunk                                                                      |
| Google       | Maven Central POMs for core, Play, Amazon, Horizon, plugin and its marker; stable releases also verify the independent conformance suite; tag `google-{version}` |
| React Native | `npm view react-native-iap@{version} version dist-tags --json`                                                                                                   |
| Expo         | `npm view expo-iap@{version} version dist-tags --json`                                                                                                           |
| Crosstive    | `npm view crosstive-iap@{version} version dist-tags --json`                                                                                                      |
| Flutter      | `https://pub.dev/api/packages/flutter_inapp_purchase/versions/{version}`                                                                                         |
| Godot        | GitHub Release, `godot-iap-{version}.zip`, and the Asset Library 4627 submission receipt                                                                         |
| KMP          | Maven Central `kmp-iap-{version}.pom` and GitHub Release                                                                                                         |
| MAUI         | NuGet flat-container package and GitHub Release                                                                                                                  |
| Web          | `npm view @hyodotdev/openiap-web@{version} version dist-tags --json`                                                                                             |
| Windows      | `https://index.crates.io/op/en/openiap-win` lists `{version}`, and GitHub Release                                                                                |
| Docs         | Production `openiap.dev` responds with the new content (no tag)                                                                                                  |

Registry indexing can lag. Poll until the artifact is public or report a real
timeout; do not equate a successful upload response with completed indexing.

For Google artifacts, fetch
`https://repo1.maven.org/maven2/io/github/hyochan/openiap/<artifact>/<version>/<artifact>-<version>.pom`.
The stable conformance check uses `openiap-conformance` and `SUITE_VERSION`
from `packages/conformance/src/spec/suite-version.mjs`, not the Google version.
Skip that public POM check for RCs, which use a locally built suite.

## Flutter Publisher

Follow the canonical CI-only publishing and Flutter OIDC policy in
`knowledge/internal/06-git-deployment.md#ci-only-package-publishing` and the
tag invariants in its release-tag section. Dispatch `release-flutter.yml`; never
publish locally or manually dispatch `publish-flutter.yml`. Retry only the
original tag-push publisher run. If its immutable authorization cannot be
validated, release a new reviewed version instead of recreating the tag.

## Godot Asset Library

The stable Godot release workflow submits the Asset Library update; check its
result as `knowledge/internal/06-git-deployment.md#godot-asset-library`
describes.

## Final Report

Include the workflow run URLs, stable/prerelease channel, registry evidence,
remaining manual work, warnings that need follow-up, issue state changes, and
whether any release run remains active.
