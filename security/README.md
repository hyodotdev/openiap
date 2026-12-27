# OpenIAP software supply-chain security

This directory documents how OpenIAP secures what it ships. It holds policy and
the reasoning behind it; the automation lives in `scripts/` and
`.github/workflows/`, and no generated artifact is stored here.

| Document                           | Covers                                                                      |
| ---------------------------------- | --------------------------------------------------------------------------- |
| [ASSURANCE.md](ASSURANCE.md)       | Security objectives, threat identification, response, and dependency policy |
| [SBOM.md](SBOM.md)                 | Release dependency inventories: scope, format, generation, verification     |
| [vex/](vex/README.md)              | Recorded judgements on whether a known CVE actually affects a component     |
| [CRA.md](CRA.md)                   | How these practices map to EU Cyber Resilience Act expectations             |
| [openchain.md](openchain.md)       | Self-assessment against ISO/IEC 18974 and 5230, with the current gap list   |
| [`../SECURITY.md`](../SECURITY.md) | Vulnerability reporting, disclosure, supported versions                     |

Vulnerability reporting stays at the repository root, where GitHub and most
contributors look for it.

## The pipeline

```text
                        OpenIAP source
                              │
                              ▼
                       dependency inputs
                   (published POM/nuspec,
                    package.json, pubspec,
                       Gradle, SwiftPM)
                              │
                              ▼
                        CI (ci.yml)
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
            build          tests        audits: parity,
                                        docs, lockfile,
                                        release state
                              │
                              ▼
                    release workflow (per component)
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
           package        npm/registry    GitHub Release
                           provenance          │
                                               ▼
                                    release dispatches sbom.yml
                                               │
                                     ┌─────────┴─────────┐
                                     ▼                   ▼
                              CycloneDX SBOM      provenance
                             (release asset)      attestation
                                     │
                                     ▼
                         weekly identity verification
                             and vulnerability scan
```

## What is in place

| Capability              | Mechanism                                                                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release SBOM            | `scripts/generate-sbom.mjs` + `.github/workflows/sbom.yml` — [CycloneDX 1.6](https://cyclonedx.org/specification/overview/)                                                                                         |
| SBOM provenance         | [`actions/attest-build-provenance`](https://github.com/actions/attest-build-provenance) — [SLSA](https://slsa.dev/provenance/v1) via [Sigstore](https://www.sigstore.dev/), verifiable with `gh attestation verify` |
| npm artifact provenance | `npm publish --provenance`, re-verified by `scripts/verify-npm-release-provenance.mjs`                                                                                                                              |
| Release identity        | `scripts/assert-release-tag.mjs` — tag/version/full commit verified at check time, with ancestry from `main` for new releases or a protected, commit-pinned archive tag for historical RCs                          |
| Publish authorization   | `scripts/npm-publish-authorization.mjs` — publishing runs only from a verified release tag                                                                                                                          |
| Dependency monitoring   | `bun run audit:dependencies`, OSV-Scanner, Bun dependency submission, and [Dependabot](https://docs.github.com/en/code-security/dependabot)                                                                         |
| Static analysis         | [CodeQL](https://codeql.github.com/) with `security-extended` queries for JavaScript/TypeScript, C#, Actions, traced JVM Kotlin core/wrapper builds, and traced Swift core/wrapper builds                           |
| Post-release scanning   | `.github/workflows/security-rescan.yml` — weekly verification and OSV scan of published stable release SBOMs, plus HIGH/CRITICAL vulnerability and EOL scanning of the current Kit source image                     |
| Known exploited check   | `audit-security.mjs kev` in the weekly rescan, against the [CISA KEV](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) catalog; see [Scanning posture](#scanning-posture)                              |
| Secret prevention       | GitHub secret scanning and push protection                                                                                                                                                                          |
| Repository posture      | [`ossf/scorecard-action`](https://github.com/ossf/scorecard-action) — [OpenSSF Scorecard](https://scorecard.dev/), results in code scanning                                                                         |
| Vulnerability reporting | [`../SECURITY.md`](../SECURITY.md) — private reporting, 72-hour acknowledgment                                                                                                                                      |
| Release-branch policy   | `scripts/release-branch-policy.mjs` + `scripts/deploy.sh` — explicit stable/RC dispatches from `main`; production docs require stable metadata and public release links                                             |

## Dependency monitoring coverage

CI installs and scans every committed dependency lock: the root Bun workspace,
the standalone Expo and Crosstive packages and examples, the Expo and React Native Vega
examples, the agent toolchain, and the React Native Yarn and Ruby projects.
OSV-Scanner also covers the Apple package's Bundler lock. The
eight Bun graphs are also submitted as exact GitHub dependency snapshots.
Dependabot version-update pull requests cover `packages/kit`, GitHub Actions,
the kit Dockerfile, and the React Native CocoaPods toolchain:

- **`packages/kit`** is a deployed service with a large runtime dependency
  tree. It is the component where a vulnerable dependency has the most
  immediate consequence, and where we control the deployed version.
- **The published JavaScript SDK artifacts** (`react-native-iap`, `expo-iap`,
  `crosstive-iap`, `openiap-conformance`) declare no npm runtime `dependencies`. Their build and
  release graphs are still locked and scanned here; their peer dependencies are
  resolved and owned by the consuming application. React Native, Expo, and Crosstive SBOMs
  separately include the native Apple and Google contracts selected at build
  time.
- **The React Native CocoaPods toolchain** has a committed Bundler lock and a
  pinned Ruby CI runtime, so Dependabot can propose reviewed toolchain updates
  without changing resolution between builds.
- **Native SDKs** (`packages/apple`, `packages/google`, `kmp-iap`,
  `OpenIap.Maui`, `flutter_inapp_purchase`, `godot-iap`) pin their platform
  dependencies deliberately, often with compatibility constraints documented
  inline in the build files. Automated bumps there tend to break consumers'
  toolchain compatibility rather than help; their versions are reviewed as part
  of platform upgrade work. Each supported release SBOM records its published
  direct dependency contract; a toolchain resolver export can add transitive
  entries for a consuming application.

## Temporary dependency exceptions

An exception is an advisory the lock does not clear yet (no fixed
release, a fix outside the dependents' version ranges, or a clearing
dependency bump that has not been tested yet). Each exception lives in the
`osv-scanner.toml` next to its lock, with a reason and an `ignoreUntil`
date — the first expired day. `audit:dependencies` fails on an expired
or unused exception, and each exception is rechecked by its date:

```sh
git grep -n ignoreUntil -- '*osv-scanner.toml'
```

## GitHub dependency graph

GitHub does not parse `bun.lock` directly. The
[`dependency-submission.yml`](../.github/workflows/dependency-submission.yml)
workflow converts every exact npm resolution in all eight Bun locks into
commit-bound dependency snapshots. Pull requests validate the snapshot with a
read-only token. Submission runs only after changes reach `main`, on the weekly
schedule, or through a manual dispatch. React Native's Yarn lock remains covered
by OSV-Scanner and GitHub's native lockfile support. Its Bundler lock is covered
by OSV-Scanner, Dependabot, and GitHub's native Bundler support.

The submitted graph and the published SBOMs answer different questions:

- **The submitted graph** describes the exact Bun dependency state of a source
  commit. It includes hosted, build, and development dependencies and is used
  for repository vulnerability monitoring.
- **Published SBOMs** describe the direct runtime contract of one released
  component. Platform transitive dependencies are included only when a
  resolver export is supplied.

An empty Dependabot alert list is evidence only after the snapshot workflow has
completed successfully for the commit being assessed. The local Bun and OSV
gates remain independent of that hosted view.

## Deliberate remaining boundaries

- `main` has no pull-request or review requirement. The
  `Main required CI checks` ruleset requires its status checks, and the release
  App and the admin role bypass it: stable release workflows make verified
  version commits directly to `main`. Branch protection also requires linear
  history and blocks force pushes and deletion, for administrators too. Workflow
  tokens default to read-only and write permissions are granted per job.
- The repository registers no self-hosted runners. No workflow in this tree
  may target one: `audit-security.mjs workflows` accepts only GitHub-hosted
  `runs-on` labels. Every outside contributor's run still waits for approval;
  read the fork's workflow changes before approving. Check the setting with
  `gh api repos/hyodotdev/openiap/actions/permissions/fork-pr-contributor-approval`.
- CodeQL's traced Kotlin jobs build the Google and KMP Android cores plus the
  React Native, Expo, Crosstive, Flutter, Godot, and MAUI JVM wrappers.
- The traced Swift builds cover the Apple core and the React Native, Expo,
  Crosstive, Flutter, and Godot wrappers. For pushes to this repository, `codemagic.yaml`
  runs them on Codemagic for the components that changed, and a finding or an
  unscanned source fails the check. GitHub runs all of them weekly and on
  demand, uploads the results to code scanning, and analyzes the Apple core for
  fork pull requests that change it. The Codemagic app holds no secrets, and
  forks cannot start its builds.
- CodeQL's Kotlin extractor traces JVM compilation, so it cannot analyse
  Kotlin/Native. This is a CodeQL platform limitation, not an OpenIAP
  configuration gap: no CodeQL setting reaches this code. The uncovered shipped
  surface is exactly `libraries/kmp-iap/library/src/iosMain`, about a sixth of
  the library's main-source Kotlin. `commonMain` is covered, because it
  compiles into the traced Android target.
  Three things bound the residual risk, each independently checkable:
  - The uncovered code performs no security-relevant operation. Searching
    `iosMain` for URL loading, Keychain or `SecItem`, file and defaults writes,
    crypto, and unsafe interop (`memScoped`, `usePinned`, `refTo`, `cstr`)
    returns no hits, and the repository defines no custom cinterop `.def` file.
  - Every StoreKit call, receipt read, JWS fetch, and IAPKit HTTP request runs
    in `packages/apple`, which the traced Swift job does analyse. The one place
    `iosMain` touches a secret forwards the API key and JWS straight into that
    module without storing, logging, or reshaping them.
  - `ci-kmp-iap.yml` runs `:library:iosSimulatorArm64Test`, which compiles
    `iosMain` for a real Kotlin/Native target and runs the `iosTest` suite.
    A Kotlin linter would not change this: Detekt and ktlint find style and
    complexity issues, not the taint flows CodeQL is here for, so adding one
    would grow the toolchain without closing the gap.
- OpenIAP does not claim continuous fuzzing. Security-boundary changes require
  explicit negative regression tests, but the whole repository is not under a
  fuzzing service.
- Secret scanning and push protection cover GitHub's supported provider
  patterns. Validity checks and non-provider pattern scanning remain disabled
  under the repository's current GitHub feature set.
- `openiap-conformance@1.0.0` predates the corrected trusted-publisher lane and
  has no npm provenance. Version 1.0.1 is the first provenance-verified release;
  tag, registry-integrity, reproducibility, and SBOM evidence for 1.0.0 do not
  retroactively create npm build provenance.
- `openiap-commerce-protocol@0.0.0-bootstrap.0` has no npm provenance either.
  It is a publicly installable version but not a project release: npm cannot
  register a trusted publisher for a package that does not exist, so the name
  was claimed by publishing that placeholder outside the CI lane. It sits on
  the `bootstrap` dist-tag, and `latest` is `0.1.0` — the first release
  published through trusted publishing, carrying both npm publish and SLSA
  provenance attestations — so an unqualified install resolves to `0.1.0`
  today. Dist-tags are mutable; the attestation on each version is not.

## Release artifact verification

What each lane proves about the bytes a consumer actually receives. The
distinction that matters is whether a check runs against the _published_
artifact or against a local copy that was never at risk.

| Lane                                                                          | Attested                                       | Post-publication check                                                     |
| ----------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------- |
| npm (`react-native`, `expo`, `crosstive`, `conformance`, `commerce-protocol`) | npm provenance, bound to the published tarball | `scripts/verify-npm-release-provenance.mjs`                                |
| GitHub Release (`godot`)                                                      | `attest-build-provenance` over the ZIP         | downloads the served asset, compares SHA-256, runs `gh attestation verify` |
| Maven Central (`google`, `kmp`)                                               | no                                             | none                                                                       |
| pub.dev (`flutter`)                                                           | no                                             | none                                                                       |
| NuGet (`maui`)                                                                | no                                             | none                                                                       |
| SwiftPM (`apple`)                                                             | no                                             | none                                                                       |
| SBOM artifacts (all components)                                               | `attest-build-provenance` over the `.cdx.json` | `sbom.yml` re-verifies an existing SBOM before replacing it                |

The `curl`-based HTTP status checks in the Maven, pub.dev, and NuGet lanes are
**pre-publish** guards that stop a duplicate upload. They answer "does this
coordinate already exist", not "are the published bytes the bytes CI built", and
should not be read as post-publication verification.

Closing the remaining rows means downloading each published artifact and
comparing it to the build output. That is straightforward for Maven Central,
which serves the uploaded file verbatim, and less so for registries that may
re-archive on ingest. None of it is implemented yet, and an existence check must
not be relabelled as verification in the meantime.

### Horizon app id resolution

The Horizon billing client reads `com.meta.horizon.platform.HORIZON_APP_ID` from
the merged Android manifest and throws inside `startConnection` when it is
absent, so an example that omits it compiles, installs, and fails only on a
headset.

Two checks cover this, and they prove different things:

| Check                                        | Proves                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `bun run audit:horizon-app-id`               | every example _declares_ the meta-data under `<application>`, with a literal id or a Gradle placeholder. For Expo it parses the config and follows `android.horizon.appId` through object literals and `const` bindings. Anything whose value needs the module to run — a helper call, a conditional, a getter, a prototype, a spread that could replace the value — is reported rather than resolved, and any direct mutation through a binding the walk followed — the exported config, the plugins array, the tuple, the options object, or an alias of one — refuses the config, whatever the mutation touches, since `const` binds the name and not the contents. An alias includes an object or array literal built from the tracked value — a shallow copy such as `{...options}` or `const [...copy] = entries`, and an ordinary member such as `{android: options.android}` — because each holds the very same object; a mutator called through a bracket is the same mutator. That is a policy about the source rather than an evaluation of it: `options.ios = {}` is refused too, and the fix is to build the property in the literal. Only the exported object's own `plugins` counts. It does not see a write through an alias a CALL produced — `Object.assign({}, options)` returns one — nor a write made by a function the object is passed to; both need escape analysis. The `plugins` array must be one the exported config can reach, so a stale constant holding a complete entry does not answer for an export that registers nothing. For the same reason it cannot prove that entry is still in the exported `plugins` array |
| `scripts/verify-horizon-merged-manifest.mjs` | the manifest merger _resolved_ a value under `<application>` that is non-empty, not an unresolved placeholder, and shaped like an app id. Nothing offline can prove the id is registered with Meta                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

The declaration check is static and runs on every pull request. The resolution
check needs a built variant, and CI runs it for both targets that resolve their
id through a Gradle placeholder:

- `packages/google/Example`, via `:Example:processHorizonDebugManifest`
- `libraries/flutter_inapp_purchase/example`, via
  `:app:processDebugManifest -PopeniapStore=horizon`

Both merge the manifest without building an APK. The other examples ship the
literal in their own manifest or config, so the declaration check covers them.

Do not replace either with a check that reads the build file's text. The value
is decided by the manifest merger, and approximating that decision from source
is what an earlier revision of this audit got wrong.

### IAPKit toolchain boundary

IAPKit deploys with `flyctl deploy --remote-only`, so the image is built by
Fly's builder from `packages/kit/Dockerfile`, not by CI. Two Bun versions are
therefore in play, and they are not interchangeable:

| Role          | Declared in                                             | What it touches                                   |
| ------------- | ------------------------------------------------------- | ------------------------------------------------- |
| CI toolchain  | `packageManager` in the root `package.json`             | what CI installs to lint, typecheck and test      |
| Runtime image | the `oven/bun` `FROM` line in `packages/kit/Dockerfile` | the base that compiles the binary serving traffic |

The tests that gate a deploy run on the first; the artifact that serves traffic
is compiled by the second. The gap is real; closing it means agreeing a single
version and moving both together.

After the deploy, the workflow reads `https://kit.openiap.dev/health` and
requires the `revision` it reports to be the commit just built. Every earlier
step proves what was built and pushed; this is the only one that proves what is
serving, so a rollout that kept the previous machine is visible rather than
assumed away.

### Release immutability

GitHub's immutable releases would stop a published asset being replaced after
the fact, which is the threat the digest and attestation checks above only
_detect_. It is deliberately **not enabled**, for a mechanical reason: SBOMs are
attached by `sbom.yml` after the release exists, so turning immutability on today
would make every SBOM upload fail.

Enabling it requires moving SBOM generation into each release job so the release
is created complete. Until then the compensating controls are the attestation
and post-publication digest check on the lanes that have them, and `sbom.yml`
verifying an existing SBOM's attestation before it would replace one.

### What "immutable tag" means here

`knowledge/internal/06-git-deployment.md` calls release tags immutable. The
`Immutable tags` ruleset enforces it: no tag can be updated or deleted, and the
ruleset has no bypass actor. npm provenance also binds to the workflow run and
the commit SHA behind the tag, so a published attestation cannot be changed by
anything done to the tag afterwards.

The ruleset is a repository setting, not a file in this tree, so a pull request
cannot show it. `gh api repos/hyodotdev/openiap/rulesets` lists the rulesets and
`gh api repos/hyodotdev/openiap/rulesets/<id>` shows one's rules and bypass
actors.

## Scanning posture

Every pull request installs all committed Bun locks plus the React Native Yarn
and Ruby locks without mutation. It then runs Bun's advisory audit across all
Bun graphs and OSV-Scanner across every lock in `OSV_LOCKFILES`
(`scripts/dependency-projects.mjs`). Unaccepted findings fail the build.
Temporary exceptions for advisories the lock does not clear yet (no fixed
release, a fix outside the dependents' ranges, or a clearing dependency bump
that has not been tested yet) may be accepted only in the owning project's
`osv-scanner.toml` with a reason and expiry, plus either build-only evidence
(not reachable in a shipped package) or, for runtime-reachable advisories, a
reviewed statement of exploitability and mitigation; expired or stale
exceptions fail the dependency audit, and OSV enforces the same expiry. The IAPKit
deployment repeats the Bun gate. The submitted dependency graph provides hosted
Dependabot monitoring, while CodeQL covers source and workflow vulnerabilities
in its configured languages.

Published release SBOMs are not treated as a substitute for the repository
gate. A weekly read-only job re-verifies and scans every published stable
release that carries an SBOM. Every stable release at or after its component's
coverage floor must carry one, not merely the newest. Declared version constraints are logged and omitted from the
exact-version scan copy instead of being misread as installed versions; the
signed SBOM is never changed. The same workflow rebuilds the current Kit source
image and fails on HIGH/CRITICAL vulnerabilities or an end-of-life base, while
the deploy workflow runs that image gate before production. Older releases without
an SBOM and dependencies absent from a direct-only SBOM remain outside this
coverage. After both scans, the rescan matches every finding, including Kit
image findings below HIGH, and every accepted exception against the CISA KEV
catalog; exception GHSA ids resolve to CVEs through the OSV API. A match fails
the run and starts the response in
[`SECURITY.md`](../SECURITY.md#actively-exploited-vulnerabilities). See
[SBOM.md](SBOM.md#verification).

## Adding a releasable component

`scripts/generate-sbom.test.mjs` asserts that every component in the release
SSOT has SBOM metadata, so CI fails if a new component is added without it.
To satisfy it, add an entry to `COMPONENTS` in `scripts/generate-sbom.mjs`
declaring the component's distribution and dependency source. Tag aliases are
derived from the release configuration. The generator test also requires every
workflow that creates a GitHub Release to dispatch `sbom.yml`, so a new release
lane cannot silently omit the inventory.
