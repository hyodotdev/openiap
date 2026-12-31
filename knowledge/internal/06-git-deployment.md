# Git Conventions & Deployment

> **Priority: MANDATORY**
> Follow these conventions for all commits and deployments.

## Public GitHub Communication Language

OpenIAP is a public open-source project. All repository-authored public GitHub
communication **must be written in English**, regardless of the language used
in a private maintainer conversation.

This rule covers:

- issue and pull request titles, bodies, and comments
- inline review replies and review summaries
- GitHub Discussions and maintainer-authored label or milestone descriptions
- commit messages, changelogs, release notes, and GitHub Release text

Code identifiers, command-only bot triggers, logs, and directly quoted reporter
text may remain in their original form when accuracy requires it. Any
surrounding explanation or response must still be English.

Before any GitHub write through the CLI, API, browser, or automation, inspect
the complete title/body payload and confirm that all repository-authored prose
is English. When non-English repository-authored text is found in the active
work scope, edit the existing artifact in place when possible instead of adding
a duplicate translation.

## Public GitHub Communication Style

Write like a maintainer explaining the change to a colleague, not like a report.
This applies to pull request titles and bodies, review comments and replies,
issue comments, and release text. It is a release requirement, not a preference:
a description nobody reads is a description that does not review the change.

**Lead with the point.** First sentence says what changed and why it matters.
No preamble, no restating the title, no "This PR introduces...".

**Short sentences, ordinary words.** Say "broken" not "exhibits a defect",
"fixed" not "remediated", "we can't prove X" not "X is not substantiable".
If a sentence needs a second read, split it.

**Length is a budget.** A PR body is a few short paragraphs — ten lines is
normal, thirty is the ceiling, and a one-line change needs one line. A review
reply is one to three sentences. Drop the scaffolding: `## Summary`,
`## Changes`, and a test-plan checklist repeating what CI already reports are
filler on everything but a change that genuinely spans packages. Detail that
does not change what the reader does next belongs in the commit message or the
code comment, not here.

**Group, do not enumerate.** Nine findings of the same shape are one paragraph
naming the shape, not nine table rows. Reach for a table only when the reader
will compare columns.

**Link, do not narrate.** An issue number, a bare commit hash, a file path, or
a spec section points the reader at the full story; re-telling that story in
the PR body duplicates it. Write `#460` plus one clause of why it matters, not
three paragraphs of what it did.

**Say what a reviewer needs.** What broke, what it cost, what changed, how it
was verified. Skip the investigation narrative, the options considered, and the
chronology of how you got there.

**Reread and cut before sending.** Read the finished body once more and delete
every sentence the reviewer can get from the diff, CI, or a linked reference.
If the body still reads like a report rather than a note to a colleague, cut
again.

**No tool-attribution footer.** No generated-by footer in a PR body; the
commit trailer already records authorship.

**Reply to review comments like a person.** State the outcome first — fixed,
already handled, or disagreed — then the reason in a sentence. No restating the
reviewer's comment back to them, no thanking-and-summarising preamble. Write
commit hashes bare, never in backticks: GitHub only auto-links plain text.

Bad, and typical of AI-authored prose:

```text
Thank you for the thorough review! You raise an excellent point regarding the
validation logic. Upon careful investigation of the code path in question, I
was able to determine that the guard clause does indeed fail to account for the
scenario you describe, and I have accordingly implemented a fix which...
```

Good:

```text
Fixed in abc1234. The guard only matched the bare tag, so an element with an
attribute fell through to the "declares none" branch. Now it matches through
attributes and throws when the element is present but unreadable.
```

## GitHub Labels

Apply relevant labels by default when creating an issue, Discussion or pull
request, and recheck them when updating it. An unlabeled artifact is unfinished.
Inspect its content, existing labels and `gh label list` before selecting them.
Outside contributors cannot set labels; the maintainer labels their PRs.

Choose the smallest useful set: **one to five labels in total**, including
existing labels. Five is a ceiling, never a target; one or two is often enough.
Prioritize the main kind of change, then its primary area or store. Add another
area only for an important independent change, most relevant first. Use
`cross-platform` for a broad multi-platform change instead of one label per SDK.
Omit incidental docs, generated types, example or CI labels when they only
support the main change. Keep relevant existing labels; remove the least useful
ones if the total exceeds five. Do not pad the set to reach five.

Use the exact existing label names, including emoji. Amazon Appstore, FireOS
and Amazon IAP work uses `amazon`; unrelated work must not receive that label.
A Discussion's category is separate from its labels. Choose a PR's labels from
its final diff rather than copying every label from its linked issue.

| Main area or store                    | Label              |
| ------------------------------------- | ------------------ |
| `packages/apple/`                     | `📱 iOS`           |
| `packages/google/`                    | `🤖 android`       |
| `packages/docs/`                      | `📖 documentation` |
| `packages/kit/`                       | `kit`              |
| `specs/client/`                       | `⬡ protocol`       |
| `specs/commerce-protocol/`            | `⬡ protocol`       |
| `libraries/react-native-iap/`         | `react-native-iap` |
| `libraries/expo-iap/`                 | `expo-iap`         |
| `libraries/crosstive-iap/`            | `crosstive-iap`    |
| `libraries/flutter_inapp_purchase/`   | `flutter-iap`      |
| `libraries/godot-iap/`                | `godot-iap`        |
| `libraries/kmp-iap/`                  | `kmp-iap`          |
| `libraries/maui-iap/`                 | `maui-iap`         |
| `.github/workflows/` or `scripts/`    | `💨 ci`            |
| `.claude/`, `.codex/`, `AGENTS.md`    | `🕶️ meta`          |
| `knowledge/`                          | `🕶️ meta`          |
| `example/`, `Example/`                | `👀 example`       |
| Amazon Appstore, FireOS or Amazon IAP | `amazon`           |
| several platforms or libraries        | `cross-platform`   |

| Kind of change  | Label         |
| --------------- | ------------- |
| New feature     | `🎯 feature`  |
| Bug fix         | `🛠 bugfix`   |
| Breaking change | `⚡️ breaking` |
| Refactor        | `፦ refactor`  |
| Tests only      | `🧪 test`     |

Bug reports use `🐛 bug`; a PR fixing one uses `🛠 bugfix`. A question can use
`❓ question` when that is its main purpose.

For issues and PRs, pass labels during creation or use `gh issue edit` /
`gh pr edit --add-label`. If the CLI fails with a Projects (classic) error,
use the issue-label REST API; PRs use that API too. For Discussions, use the
GraphQL `addLabelsToLabelable` mutation with the Discussion ID and existing
label IDs. Read the artifact's labels back and verify relevance and the total
before reporting completion. These steps do not grant authority to create an
artifact or change an unrelated one.

## Opening Pull Requests

This section binds AI agents and maintainer sessions. Human contributors are
welcome to open pull requests; see `CONTRIBUTING.md`.

Open a new pull request only when the maintainer explicitly requests that PR
in this conversation or starts a workflow that includes it (`/commit --pr`,
`$loop-review`, `/resolve-issue`). Permission to create one PR is not permission
to create follow-up PRs. "Continue", "finish the remaining work", "merge", and
"release" do not authorize new PRs.

- Keep one PR for the authorized task. Put small code, dependency, security,
  CI, documentation, and release-note fixes discovered during the task into
  that PR before merging. Never split them into side PRs for convenience.
- Check existing PRs before starting a branch. Reuse the relevant PR and
  update its title and body to cover the final scope. Leave unrelated PRs alone.
- When the maintainer asks to consolidate existing dependency PRs, review
  each change, retarget them to the chosen PR's branch, and integrate them
  there. Verify the combined head; merge only the chosen PR into `main`.
- If a new PR is necessary after the task's PR has merged, prepare the fix
  and checks, then ask before opening it. Do not infer permission from a CI
  failure or a release blocker.
- A minor documentation, release-note, or repository-housekeeping change with
  no open PR gets no PR at all. Review it and commit it straight to `main`;
  `$loop-review-self` owns that lane and lists the paths that qualify. Product
  code, specs, and published package sources are never in it.
- A push to `main` has no pull-request CI in front of it, so the `pre-push`
  hook runs the `ci.yml` steps that push will trigger
  (`scripts/verify-main-push.mjs`). Fix what it reports; never pass
  `--no-verify`. It lists the jobs only CI can run.

Claude Code enforces this: `scripts/guard-pull-request.mjs` holds `gh pr
create`, `gh pr new`, the REST and GraphQL create calls, GitHub MCP tools that
open a PR, and handing an issue or task to Copilot until the maintainer
approves, in bypass-permissions mode too.
Claude Code reads `.claude/settings.json` only in the folder a session starts
in, so the root and every folder with its own `.claude/` wire the hook. A run
with no one to approve, such as `claude -p` or a routine, is refused. Other
agents have no hook, so this section is their guard.

## Git Commit Message Format

### Rules

- Keep the subject line short: aim for about 50 characters and stay within 72,
  not counting the `(#123)` suffix a squash merge adds. No hook enforces it.
- Everything after the tag MUST be lowercase
- No trailing period
- Use imperative mood ("add" not "added")

### With Tag and Scope

When a commit targets a specific package or library, include the scope:

```text
feat(rn): add offer redemption
fix(expo): resolve purchase crash
fix(flutter): correct discount mapping
feat(kmp): add subscription flow
chore(godot): bump openiap dep
fix(apple): handle StoreKit edge case
fix(google): update billing client
```

### Without Scope

For cross-cutting or monorepo-wide changes:

```text
feat: add RC promote to releases
fix: update repo URLs in package.json
chore: update CI workflow names
```

### Without Tag Prefix

First letter MUST be uppercase:

```text
Add user authentication system
Fix purchase validation error
```

### Scope Reference

| Scope               | Package/Library                      |
| ------------------- | ------------------------------------ |
| `apple`             | `packages/apple`                     |
| `google`            | `packages/google`                    |
| `spec`              | `specs/client`                       |
| `docs`              | `packages/docs`                      |
| `rn`                | `libraries/react-native-iap`         |
| `expo`              | `libraries/expo-iap`                 |
| `crosstive`         | `libraries/crosstive-iap`            |
| `flutter`           | `libraries/flutter_inapp_purchase`   |
| `kmp`               | `libraries/kmp-iap`                  |
| `godot`             | `libraries/godot-iap`                |
| `maui`              | `libraries/maui-iap`                 |
| `kit`               | `packages/kit`                       |
| `cli`               | `packages/cli`                       |
| `web`               | `packages/web`                       |
| `win`               | `packages/win`                       |
| `commerce-protocol` | `specs/commerce-protocol`            |
| `release`           | Version commits from release CI only |

### Common Tags

| Tag         | Usage                           |
| ----------- | ------------------------------- |
| `feat:`     | New feature                     |
| `fix:`      | Bug fix                         |
| `docs:`     | Documentation changes           |
| `style:`    | Code style changes (formatting) |
| `refactor:` | Code refactoring                |
| `test:`     | Adding or updating tests        |
| `chore:`    | Maintenance tasks               |

## Pull Request Preview Recordings

Create a preview video only when it materially helps a reviewer understand the
change. Use judgment: a device interaction, animation, or sequence of UI states
may benefit from a recording; text, screenshots, or test evidence usually cover
API, dependency, and documentation changes. A video is optional and its absence
does not block review, merge, or release. No waiver or PR note is required.

When a recording is useful:

- Record the actual changed surface after the implementation is complete. Use
  the Codex Chrome Extension for web/docs/dashboard previews whenever a browser
  can render the change.
- Compress the final video to **under 10 MB** so GitHub accepts it reliably.
  Prefer H.264 MP4 with a modest resolution / frame rate when the raw capture is
  too large.
- Upload the compressed recording to the GitHub PR as a PR body attachment or a
  clearly labeled attached `Preview` comment.
- Never commit one-off PR preview recordings, including under
  `.github/pr-previews/`. Create them in a temporary or ignored local path,
  upload them as GitHub attachments, verify the attachment, then delete the
  local files. Only commit media that is itself a product documentation or
  example asset intended to ship with the repository.
- If uploads are blocked, skip the video or ask the maintainer; never force-add
  it to Git. Continue review and release without the optional video.
- Link or embed the uploaded preview in the PR body or a clearly labeled
  `Preview` PR comment.
- Do not upload secrets, private customer data, unreleased credentials, or local
  browser profile details in previews. Redact or use test fixtures.

---

## Deployment

### Main And Release Channels

`main` owns reviewed source and stable or prerelease package metadata. Every
new package release runs from `main` through an explicit workflow dispatch;
merging a PR does not publish a package.

- First RC: select `prerelease=true` to start at `rc.1`; later RC: select `version=rc-bump` where
  supported. npm publishes RCs to `next`, leaving `latest` on stable.
- Stable: select the stable lane after validation. Remove the RC suffix from
  the intended target without incrementing its major again.
- Vercel automatically deploys main's documentation, including RC metadata
  and release cards that precede package publication. Docs deployment does
  not publish packages.
- Historical RC release tags stay immutable. Their ancestry is preserved by
  the protected archive tag pinned in `scripts/assert-release-tag.mjs`, so SBOM
  recovery does not need the former `next` branch. Never change or delete the
  archive tag or the historical release tags.
- Keep the eventual stable release card with its source PR; do not add a second
  card for each RC publication.
- Release one package at a time. Before each dispatch, run
  `node scripts/ci/release-checks.mjs ready` on an up-to-date `main` and
  dispatch only on `READY`. It wants every check finished on the train's source
  commit, the newest one that is not a version commit, and the newest result of
  every job in the last 30 commits green. Fix or rerun a red one first. A train
  therefore waits for full CI once, not once per package; after the last
  release, wait until every version commit's checks have finished green too.
- The seven "Swift analysis" checks come from Codemagic (`codemagic.yaml`), which
  hides a check until its build starts and reports an unaffected one as skipped.
  Start a failed or missing one again in Codemagic. The React Native check also
  runs the iOS bridge tests. On a branch, a new push cancels the older builds
  still waiting and its own cover their changes too; on `main` every push
  finishes.
- Version commits pushed by the release App skip CI's Mac jobs, because they
  build the same source as the commit before them. A release also skips its own
  Mac validation when `release-checks.mjs reuse` finds that main already built
  that source; any doubt, or a new openiap-apple since then, builds it again.
  A CI job listed in `reusableChecks` must keep covering what the release job
  it replaces builds.

The executable policy is `scripts/release-branch-policy.mjs`. CI validates
version consistency; every package publisher requires `main`:

```bash
bun run audit:release-state
node --test scripts/release-branch-policy.test.mjs
```

Framework-library release workflows also require `origin/<release-branch>` to
still equal the workflow dispatch SHA after validation. If the branch advanced,
the workflow must stop instead of rebasing unverified commits into the release;
rerun the complete review, CI, and E2E gates on the new head, then dispatch the
release again.

### CI-Only Package Publishing

External registry publication for npm, Flutter, NuGet and crates.io packages is
CI-only. Never run `npm publish`, `flutter pub publish`, `dotnet nuget push`,
`cargo publish`, or an equivalent package-publishing command from a local
terminal.

- Enter a stable or prerelease package release only through its guarded
  `workflow_dispatch` source workflow on the allowed release branch.
- React Native, Expo, and Crosstive source workflows create an immutable release tag; the
  tag-ref child publisher performs the npm registry write with OIDC.
- The Flutter source workflow is dispatched, but the actual pub.dev registry
  write runs only from the immutable tag-push `publish-flutter.yml` workflow.
  pub.dev rejects OIDC publishing from a `workflow_dispatch` event even when
  that run checks out a tag.
- The MAUI release pushes to NuGet through Trusted Publishing instead of a
  stored API key. The nuget.org policy, created by `hyochan`, trusts owner
  `hyodotdev`, repository `openiap`, workflow `release-maui.yml` and
  environment `release`, and allows only new `OpenIap.Maui` versions. Only two
  jobs hold `id-token: write`, and neither runs build code:
  `nuget-login-check` logs in before `publish` builds and tags, so a policy
  that does not match the repository, workflow or environment stops the release
  untagged; `publish-nuget` logs in again for a one-hour key and pushes the
  package that `publish` uploaded; `github-release` then writes the notes,
  GitHub Release and SBOM without a NuGet key. A package-scope mismatch fails
  only at that push: fix the policy, then re-run the failed `publish-nuget`
  job within the artifact's 7 days, or finish with `version=current`.
- Local registry-facing commands in a release workflow are limited to read-only
  verification; local build and test commands remain allowed.
- Jobs that read a stored publishing or deploy secret run in a GitHub
  environment limited to `main`: `release` for package publishing and
  `kit-production` for the kit deploy. Keep those secrets in the environment,
  not at repository level. `audit-security.mjs workflows` rejects a job that
  reads a secret without `environment:`; OIDC-only publish jobs stay ungated.

GitHub's SHA policy also covers actions called by composite actions. When
updating an action, verify that its nested `uses` references use full commit
SHAs.

Release Git pushes use the private, organization-owned OpenIAP release App.
Store `RELEASE_APP_CLIENT_ID` as a variable and `RELEASE_APP_PRIVATE_KEY` as a
secret in the main-only `release` environment. The workflows mint a one-hour,
repository-scoped token with only Contents write immediately before pushing;
Google mints a fresh token again after its artifact build. The pre-commit hook
never sees the token: hooked commits happen before it is minted, and any commit
inside a push step uses `--no-verify`. This keeps the token out of the hook's
environment; it is not a boundary against code that earlier steps of the same
job already ran. The `Main required CI checks` ruleset lets two actors bypass
main's required checks: this App, for validated release version commits, and
the repository admin role, for the maintainer's direct `main` commits. The
admin bypass is not a permission: a direct commit still runs the checks
`$loop-review-self` requires for the touched paths. Keep
the checks active for everyone else and give the App no exception to tag
immutability. Registry publication and workflow dispatch keep their existing
OIDC and `GITHUB_TOKEN` authentication.

Exact-version `npm deprecate` and retraction through the signed-in pub.dev Admin
UI are authenticated lifecycle-maintenance exceptions, not package publishing.
Use them only after the replacement version is publicly verified. Do not add a
token- or OTP-backed CI mutation path for either operation.

The version commit and immutable provenance tag must be pushed atomically before
publishing a framework package to its external registry. A `current` retry may
reuse that tag to finish an interrupted publication, but if the registry already
contains the version while its provenance tag is absent, stop instead of tagging
the current branch tip as an unverified substitute.

Before any `current` retry checks out an existing release tag, run
`scripts/assert-release-tag.mjs`. The guard must prove that the local tag matches
the immutable origin tag, its package metadata declares the expected version,
and its peeled commit is reachable from the validated `main` release branch.
Historical RCs use the pinned archive tag for SBOM verification; release a new
RC from `main` instead of retrying an old tag through the new publishing lane.
Do this before executing build scripts or loading package content from the tag;
a matching tag name alone is not reviewed-source provenance.

When `current` must create a missing tag for a version that is not yet published,
the workflow creates an empty provenance-recovery commit and atomically pushes
that real branch update with a tag targeting the verified dispatch SHA. Godot
instead synchronizes metadata, rebuilds its committed native payloads, and tags
the CI artifact commit; both paths require the release-head guard and atomic
push. Existing tags remain immutable. A no-op branch refspec is not a
compare-and-swap guard because Git omits up-to-date refs from the push transaction.

For npm trusted publishing, the release workflow's branch-ref phase creates and
pushes the immutable tag, then dispatches the same trusted-publisher workflow on
that tag ref. Only the tag-ref publish job receives `id-token: write`. It must
require the exact package/version tag and require the checked-out commit to equal
the tag-ref event's `GITHUB_SHA` before running `npm publish --provenance`.
Checking out or detaching to a tag inside a branch-dispatched retry is not enough:
npm's provenance statement reads the immutable workflow event SHA, so changing
only the local checkout can make package `gitHead` and attested source disagree.
Serialize tag-ref publishers per package so concurrent versions cannot move the
same npm dist-tag backward. The publisher must also prove that the tag is
reachable from `main` for both stable versions and prereleases and that it
was dispatched by a successful branch-ref run of the same release workflow. The
branch run uploads an immutable, run-attempt-scoped authorization artifact that
names the exact repository, workflow, source branch/SHA, release tag, and tag
SHA; the tag publisher must download it from the supplied source run and match
every field before publishing. Resolve the authorization's recorded attempt with
GitHub's attempt-specific run endpoint; a later rerun of the same source run ID
must not invalidate an earlier valid artifact by substituting the run's latest
attempt metadata. A merely successful historical run is not valid authorization
for another tag.
Before accepting an already-published version, and again after a new publish,
run npm's signature audit to authenticate the Sigstore bundle and bind it to the
published tarball, then inspect only that audit's returned verified bundle when
matching registry `gitHead`, artifact SHA-512, and the decoded SLSA statement's
repository, workflow ref, and resolved Git commit against the immutable release
tag. A tag whose stored
workflow predates the tag-ref publisher cannot be repaired safely through
`current`; stop with an explicit instruction to release a new reviewed version.

### Deploying Apple Package (iOS/macOS)

**Via GitHub Actions UI:**

1. Go to Actions -> "Apple Release"
2. Click "Run workflow"
3. Select `main` for either stable or prerelease
4. Select the version bump type and prerelease flag
5. Click "Run workflow"

**What happens:**

1. Builds and tests Swift package
2. Updates `openiap-versions.json`
3. Regenerates the release-derived files staged by
   `scripts/sync-release-generated.sh` so they land in the same version-bump
   commit
4. Lints `openiap.podspec` and adds its JSON to the pod source in
   `packages/docs/public/cocoapods`
5. Commits the version change, pod source included, to the guarded release
   branch
6. Creates Git tag `<apple-version>` (bare semver), which is the Swift package
   release
7. Creates GitHub Release

**Result:**

- Swift Package Manager: `.package(url: "https://github.com/hyodotdev/openiap.git", from: "<apple-version>")`.
  React Native and Expo add it at the exact pinned version through React
  Native's `spm_dependency`; KMP pins it with Gradle `swiftPMDependencies`;
  Flutter declares it in the plugin's `Package.swift`.
- CocoaPods: Trunk is read-only from December 2, 2026. The version commit adds
  the release's podspec to the CDN-style pod source in
  `packages/docs/public/cocoapods` (`scripts/cocoapods-spec.mjs`), served at
  `https://www.openiap.dev/cocoapods` with every Trunk version up to 4.4.0; apps
  list it before the CDN. A `version=current` run makes no version commit; if
  its version is missing from the pod source, add it with
  `node scripts/cocoapods-spec.mjs` in a direct `main` commit. Never add a
  `pod trunk` step or a
  `COCOAPODS_TRUNK_TOKEN` reference back; `bun audit:parity` rejects both.

### Deploying Google Package (Android)

**Via GitHub Actions UI:**

1. Go to Actions -> "Google Release"
2. Click "Run workflow"
3. Select `main` for either stable or prerelease
4. Select the version bump type and prerelease flag
5. Click "Run workflow"

**What happens:**

1. Updates `openiap-versions.json`
2. Regenerates the release-derived files staged by
   `scripts/sync-release-generated.sh` so they land in the same version-bump
   commit
3. Commits the version change to the guarded release branch
4. Creates Git tag `google-<google-version>`
5. Builds and tests Android library
6. Publishes to Maven Central
7. Creates GitHub Release with artifacts (AAR, JAR)

**Result:**

- Maven Central: `implementation("io.github.hyochan.openiap:openiap-google:<google-version>")`

### Deploying openiap-web And openiap-win

- `@hyodotdev/openiap-web` ships through "A1. Release: Protocols and CLI" with
  `package=web`. The workflow refuses it while the Client Protocol has
  unreleased source, and turns the manifest's `workspace:^` dependency into the
  released range in its own checkout, since npm publishes that text verbatim.
- `openiap-win` ships through "A6. Release: openiap-win", which publishes the
  tagged crate to crates.io with a short-lived trusted-publishing token and
  checks that the published crate was packaged from the tag's commit.
- Each registry accepts a trusted publisher only for a name that exists, so both
  workflows stop before the tag while the name is missing. A6 also logs in to
  crates.io first. npm has no such login, so check its trusted publisher by hand.
- Both sit at `0.0.0` in the tree until their first release, which uses
  `version=patch` and gives `0.0.1`; the guard refuses `current` before that.

### Library Releases Wait For Their Natives

The google release pushes its version and tag before it publishes, the apple
release pushes its version before the tag that is its Swift package release,
and the library native gate reads tags. So each framework library's deploy job
(KMP's `publish`), once it has checked out the tree it publishes (the existing
tag on a `current` retry), waits up to 45 minutes before it pushes anything for
the registries to serve the natives that tree pins
(`scripts/ci/wait-for-openiap-natives.mjs`):

- React Native, Expo, Crosstive, and Flutter: Maven Central (core, the Play, Horizon, and
  Fire OS flavors, and the Gradle plugin) and the `Package.swift` of the apple
  version tag. Before publishing, the React Native and Expo `validate-ios` jobs
  also build the example against that published Swift package
  (each library's `scripts/verify-ios-swiftpm-consumer.sh`), since the example itself builds
  the local `packages/apple`. The Crosstive example already resolves the
  published natives, so its CI waits for them too.
- Flutter installs on iOS and macOS as a Swift package only. Its podspecs
  raise a message that sends a CocoaPods build to Swift Package Manager, so no
  Flutter release pairs new Dart code with the last openiap pod, 4.4.0.
- Godot and KMP: Maven Central only, since their iOS builds take OpenIAP from
  source or the SwiftPM tag.
- MAUI: no wait, since its NuGet package bundles natives built from source.

A runner that Maven Central rate-limits (HTTP 429) accepts the copy on Google's
Central mirror as proof of publication. The mirror can lag a new release by a
day or more, so without a copy there the wait backs off and fails after ten
limited minutes with `Rate limited, so publication is unconfirmed`: rerun the
job to get another runner. A 404 from Central always keeps waiting.

### Godot Asset Library

The GitHub Release does not update Asset Library entry 4627, so the last step
of `release-godot.yml` submits that update for every stable release through
`scripts/ci/submit-godot-asset.mjs`. It logs in to the Asset Library API with
the `GODOT_ASSET_LIBRARY_USERNAME` and `GODOT_ASSET_LIBRARY_PASSWORD` secrets of
the `release` environment, so no browser session is involved. It changes only
the version string and the two URLs, keeps the repository provider Custom, and
leaves every other field as it is:

- Download: `https://github.com/hyodotdev/openiap/releases/download/godot-iap-{version}/godot-iap-{version}.zip`
- Repository browse: `https://github.com/hyodotdev/openiap/tree/godot-iap-{version}/libraries/godot-iap`

Moderators reject a second edit for the same version, so the script first
stops when the public listing already shows `{version}` or a pending edit
exists for it. After submitting it reads the edit back and fails unless it
shows the expected version and URLs pending moderator approval. A `current`
retry of the release reaches the same step and finds the earlier edit.

Read the step's output (also in the run summary) and report the edit ID and
URL. The release is already public by then, so a failed submission leaves the
job green and does not hold later libraries. Do not rerun the release for it:
a rerun rebuilds and re-uploads the public ZIP. Report the cause the step log
names, such as a missing secret or rejected login, with the version and its
two URLs above so Hyo submits that edit on the website; the next stable release
submits automatically once the cause is fixed. Never enter or print
credentials, and only Hyo sets those secrets.

The accepted public version is
`curl -s https://godotengine.org/asset-library/api/asset/4627 | jq -r .version_string`.
Moderator approval is separate from submission: the public listing may keep
the previous version while the submitted edit is pending. The submission does
not hold the next package in the train. List a pending edit's ID as remaining
work in the Final Report. The next Godot release checks it with
`curl -s https://godotengine.org/asset-library/api/asset/edit/{id} | jq -r '.status + " " + (.reason // "")'`:
it carries a still-pending edit forward, and fixes a rejection's reason before
the release resubmits.

### Deploying Documentation

Vercel automatically deploys production documentation when a commit reaches
`main` in `hyodotdev/openiap`. Automatic Git deployments are disabled for
other branches and pull requests. A maintainer or owner with deployment
access to the Hyo Dev Vercel team can create a preview from the reviewed
checkout by running `bun run deploy:preview` in `packages/docs`.
Documentation may show RC package metadata and release cards before the
corresponding packages publish; deploying docs does not publish packages.

The OpenIAP project uses `packages/docs` as its Root Directory, with source
files outside that directory enabled. `packages/docs/vercel.json` installs
the monorepo with the root `packageManager` Bun version and frozen lockfile,
validates version consistency and the
generated docs metadata, then runs the docs build, including TypeScript checks
and prerendering. Keep the production branch set to `main` and automatic Git
deployments enabled only for `main`.

Manual deployment remains available from the monorepo root. On a fresh
checkout, run `vercel link --project openiap` and select the existing OpenIAP
project in the Hyo Dev team. The script validates the immutable project and
organization IDs, rejects conflicting environment overrides, and requires a
ready production deployment before reporting success.

By default, manual deployment requires a clean worktree, `HEAD` matching
`origin/main`, and published release-card links. `-f` or `--force` permits
local changes, a different local commit, and unpublished release links with
warnings. Branch, version consistency, GitHub lookup, Vercel target, typecheck,
and build checks still apply. RC versions are accepted in both paths.

```bash
# From the monorepo root; automatic deployments need no local command
npm run deploy

# Deploy local changes or docs ahead of package publication
npm run deploy -f
```

**The docs site has no version.** Only the Client Protocol and the Commerce
Protocol are versioned, each in its own package manifest. `npm run deploy`
takes no version argument, cuts no tag, and creates no GitHub Release — it
verifies the metadata, builds, and deploys. There is no Docs release workflow;
if someone asks for a Docs GitHub Release, explain that the docs site is not a
versioned artifact.

Verifying a docs deployment: `llms-full.txt` carries a `Generated:` timestamp
that must match the committed file, and the deployed entry bundle should contain
any newly added page copy. A stale timestamp under a cache-busting query string
means the deploy has not landed, not that a CDN is caching.

---

## Release Tag Conventions

Each package uses a different tag format for GitHub Releases:

| Package      | Tag Format                   | Example                   |
| ------------ | ---------------------------- | ------------------------- |
| Apple        | `{version}` (no prefix)      | `2.1.0`                   |
| Google       | `google-{version}`           | `google-2.1.0`            |
| React Native | `react-native-iap-{version}` | `react-native-iap-15.2.0` |
| Expo         | `expo-iap-{version}`         | `expo-iap-4.1.0`          |
| Crosstive    | `crosstive-iap-{version}`    | `crosstive-iap-0.1.0`     |
| Flutter      | `flutter-iap-{version}`      | `flutter-iap-9.2.0`       |
| KMP          | `kmp-iap-{version}`          | `kmp-iap-2.2.0`           |
| Godot        | `godot-iap-{version}`        | `godot-iap-2.2.0`         |
| MAUI         | `maui-iap-{version}`         | `maui-iap-1.2.1`          |
| Web          | `openiap-web-{version}`      | `openiap-web-0.0.1`       |
| Windows      | `openiap-win-{version}`      | `openiap-win-0.0.1`       |

> **Apple is the exception** — it tags with the bare semver version because
> Swift Package Manager resolves versions directly from the Git tag.

Flutter's pub.dev trusted publisher is also event-sensitive: only
`publish-flutter.yml` runs started by pushing a matching
`flutter-iap-{version}` tag are eligible for OIDC publication. A manually
dispatched workflow on that tag is still ineligible. The release workflow must
wait for the tag-push run, and retries must rerun that original run without
deleting or recreating the immutable tag. Before requesting OIDC, the publisher
must prove that the tag commit is reachable from `main` for either a stable version or
a prerelease and verify the exact tag/SHA against the run-scoped
authorization artifact uploaded by the guarded release workflow. An unpublished
tag that predates this lane, or whose authorization artifact expired, must not
rerun legacy publishing code; create a new reviewed release version instead.

GitHub Deployment Environments are optional pub.dev hardening, not a publishing
prerequisite. This repository currently relies on its guarded tag-push CI lane
without a required environment. Add an `environment` to the publisher only
when a maintainer intentionally enables the matching requirement in the
pub.dev package Admin settings; never make an unconfigured environment a
release blocker.

### Release Docs Version Guard

When documenting release package versions in
`packages/docs/src/pages/docs/updates/releases.tsx`, do not infer versions from
adjacent release notes or assume every package moved in lockstep.

Use these checks before writing a release list:

| Package           | Metadata / Tag Check                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- |
| Client Protocol   | `jq -r '.version' specs/client/package.json`; tag `openiap-client-protocol-{version}`                            |
| Commerce Protocol | `jq -r '.version' specs/commerce-protocol/package.json`; tag `hyodotdev-openiap-commerce-protocol-{version}`     |
| CLI               | `jq -r '.version' packages/cli/package.json`; tag `openiap-{version}`                                            |
| Web               | `jq -r '.version' packages/web/package.json`; tag `openiap-web-{version}`                                        |
| Windows           | `sed -n 's/^version = "\(.*\)"/\1/p' packages/win/Cargo.toml`; tag `openiap-win-{version}`                       |
| Apple             | `jq -r '.apple' openiap-versions.json`; tag `{version}`                                                          |
| Google            | `jq -r '.google' openiap-versions.json`; tag `google-{version}`                                                  |
| React Native      | `jq -r '.version' libraries/react-native-iap/package.json`; tag `react-native-iap-{version}`                     |
| Expo              | `jq -r '.version' libraries/expo-iap/package.json`; tag `expo-iap-{version}`                                     |
| Crosstive         | `jq -r '.version' libraries/crosstive-iap/modules/iap/package.json`; tag `crosstive-iap-{version}`               |
| Flutter           | `awk '/^version:/{print $2}' libraries/flutter_inapp_purchase/pubspec.yaml`; tag `flutter-iap-{version}`         |
| Godot             | `sed -n 's/^version="\(.*\)"/\1/p' libraries/godot-iap/addons/godot-iap/plugin.cfg`; tag `godot-iap-{version}`   |
| KMP               | `sed -n 's/^libraryVersion=//p' libraries/kmp-iap/gradle.properties`; tag `kmp-iap-{version}`                    |
| MAUI              | read `<PackageVersion>` from `libraries/maui-iap/src/OpenIap.Maui/OpenIap.Maui.csproj`; tag `maui-iap-{version}` |

A PR writes its card ahead of the release with the expected tag links, per
"Docs Ship With The Change" in `05-docs-patterns.md`. After the release
publishes, verify each tag with `gh release view <tag>` and correct the card
where a version differs. This prevents stale Package Releases tables such as
documenting `maui-iap 1.0.1` when the actual release tag is `maui-iap-1.0.3`.

Keep one eventual stable release card with the source PR on `main`; do not
add duplicate cards for RC or npm `next` publications. Main's docs deploy
automatically, including metadata and cards ahead of package publication.

---

## Important Notes

- **Deprecated repositories**: `openiap-apple` and `openiap-google` are no longer used
- **Monorepo only**: All releases are now managed from this monorepo
- **Separate versioning**: Apple and Google packages have independent versions
- **Swift Package Manager**: Automatically works via Git tags, no separate deployment step

---

## Version File Management

### openiap-versions.json

**All package version upgrades are CI-only.** Feature work must not change
package version fields, `openiap-versions.json`, or generated version metadata.
This includes Client Protocol versions in `specs/client/package.json`; there is
no feature-PR exception.

Version ownership is split:

- The Client Protocol release workflow updates `specs/client/package.json` and
  regenerates the `clientProtocol` mirror and its copies.
- Apple and Google release workflows update only their own native version.
- Framework, Commerce Protocol, and CLI release workflows own their package
  version fields.
- The plugin release workflow raises `plugin` in `openiap-versions.json` and
  both `plugins/openiap` manifests.
- The docs site has no version: it deploys whatever `main` holds.

Record the intended next versions in the release card and select the matching
GitHub Actions release inputs. Release workflows run
`./scripts/sync-release-generated.sh`, which refreshes the lockfile and every
generated version file, in the same version-bump commit. Use
`version=current` only to publish or retry a version already established by CI.
Do not run a local bump as a substitute for a release dispatch.

`openiap-versions.json` contains `clientProtocol`, `google`, `apple`, and `plugin`.
The Client Protocol publishing manifest remains its version SSOT; the mirror
must match it. Framework library versions stay in their own package metadata.
Never add framework keys to the native/protocol mirror.
