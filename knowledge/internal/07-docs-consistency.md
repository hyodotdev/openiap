# Docs Consistency Rules — Single Source of Truth (SSOT)

This document captures the consistency rules for OpenIAP documentation, code
comments, and generated types. PR #107 (and earlier rounds) repeatedly
surfaced the same class of drift — the docs claimed one field/default/type,
but the SDK code actually used another. These rules + the companion audit
script (`scripts/audit-docs.ts`) catch those before review.

## Sources of truth

When two places disagree, the upstream wins:

```
GraphQL schema  →  generated Types  →  hand-written wrapper SDK  →  docs page
(specs/client      (libraries/*/src       (Swift / Kotlin /          (packages/docs/
 /schema/*.graphql) /types.{ts,kt,...})   Dart / TS / GDScript)        src/pages/...)
```

- `specs/client/schema-files.mjs` — ordered inventory of every production SDL
  input. Every repository-owned generator imports it directly. Do not add
  another hard-coded schema list or an unverified external generator manifest.
- `specs/client/schema-source-utils.mjs` — shared source identity normalization
  and block-string line detection. Metadata extractors must not duplicate this
  lexical bookkeeping.
- `specs/client/schema/*.graphql` — schema descriptions ARE the canonical doc
  string. Edits propagate via `bun run generate` to every generated
  `types.ts`, `Types.kt`, `Types.swift`, `types.dart`, `types.gd`, and
  `Types.cs`.
- `specs/client/schema-markers.mjs` — the only parser for the SDL comment
  contracts `# Future` and `# => Union`. Generators and the schema linter must
  consume it rather than maintaining independent line-state machines. A union
  wrapper must be a non-root object with at least one field and all fields
  nullable; operation roots, empty wrappers, and required fields fail
  generation instead of silently degrading to an object.
- `specs/client/schema-deprecations.mjs` — the only extractor and validator for
  canonical deprecation ownership. Standard GraphQL declarations use
  `@deprecated(reason: ...)`; named types use the project-scoped
  `@openiapDeprecated(reason: ...)` directive declared in `schema.graphql`.
  Do not duplicate an
  `@deprecated` tag inside the description or encode deprecation only as
  description prose. The schema linter rejects missing, duplicate, empty, and
  conflicting ownership. The generator appends the directive reason wherever
  the target exposes a corresponding declaration; TypeScript receives an
  explicit injection for project-scoped type-level directives.
  TypeScript string-union members have no per-member declaration and therefore
  cannot carry GraphQL enum-value docs; `ErrorCode` remains a real enum, so its
  member deprecations are required. Custom aliases such as
  `PurchaseInput = Purchase` rely on the aliased declaration's canonical docs
  instead of duplicating them. GDScript does not emit GraphQL interfaces, so
  implementation declarations carry the applicable field guidance. GDScript
  also expresses `# => Union` result wrappers only through operation return
  metadata rather than declarations, so wrapper-variant docs have no generated
  declaration target there; every language that emits a wrapper or variant
  declaration must preserve the canonical reason.
- `specs/client/custom-input-contracts.ts` — typed
  field/type/nullability/default contracts for inputs that custom generators
  alias or project. The shared IR transformer validates these before any
  language plugin runs.
- `specs/client/generated-sync-manifest.mjs` — generated source/target mapping
  shared by canonical platform sync and the pre-commit drift guard.
- `libraries/*/src/types.ts` (or equivalent) — generated; never hand-edit.
  When a docs page mentions a field name, that field MUST exist in the
  generated TS type. The audit script enforces this.
- Wrapper SDK source (e.g. `libraries/expo-iap/src/index.ts`) — JSDoc
  parameter names MUST match the actual function-signature parameter
  names. ESLint rule `tsdoc/syntax` + the audit script catch drift.
- Doc pages — the surface visible to users. Must reflect what each upstream
  layer actually exposes.

## Rules

### R1 — JSDoc / KDoc / Dartdoc / Swift `@param` names match the signature

If the function declares `(args) =>`, the JSDoc tag is `@param args …`.
If it declares `(request) =>`, the tag is `@param request …`. Don't carry
over the schema field name (`props`, `params`) when the wrapper destructured
or renamed.

```ts
// ✅ wrapper destructures from `args`
/** @param args Purchase request. … */
export const requestPurchase = async (args) => { … };

// ❌ JSDoc says `props`; signature says `args`
/** @param props … */
export const requestPurchase = async (args) => { … };
```

### R2 — Defaults match across SDKs

If `fetchProducts.type` defaults to `'in-app'` in Flutter / expo-iap /
react-native-iap / godot-iap, then the Apple wrapper must also default to
`.inApp` — and the Apple doc comment must say `.inApp`. The schema
description is the canonical statement.

When changing a default, update:

1. The GraphQL schema description.
2. Re-run `bun run generate`.
3. Every wrapper SDK's `?? <default>` expression and JSDoc / KDoc / etc.
4. Every API doc page (`packages/docs/src/pages/docs/apis/<symbol>.tsx`).

### R3 — Doc pages reference real fields only

When a Type doc page lists fields in a `<table>` or `<ul>`, every field name
MUST exist in the canonical generated
`specs/client/generated/types.ts` shape, which is synchronized into Expo
and React Native. The audit parses that TypeScript SSOT with the compiler AST
and flags fields that do not appear in the declaration.

Example failure modes already encountered:

- `BillingProgramAvailabilityResultAndroid` doc listed
  `responseCode` + `debugMessage` — neither field exists; the type has
  `billingProgram` + `isAvailable`.
- `LaunchExternalLinkParamsAndroid` doc listed `program` + `url` — neither
  exists; the type has `billingProgram` + `launchMode` + `linkType` +
  `linkUri`.
- `ExternalPurchaseCustomLinkNoticeResultIOS` doc listed `result` +
  `noticeType` — neither exists; the type has `continued` + `error`.

### R4 — Enum values listed in docs must exist

When a doc page mentions enum values (e.g.
`'continue' | 'cancelled'`, `.acquisition`, `.services`), they must
appear in the generated enum definition. Compare documentation against the
generated target-language member names and wire values, not a manually copied
list. GraphQL enum identifiers are PascalCase, but serialized string values can
be lowercase or kebab-case.

`ExternalPurchaseCustomLinkNoticeTypeIOS` is the canonical recent miss —
the union is `'browser'` only, but the doc claimed
`'continue' | 'cancelled' | …`.

The audit script enforces exact generated values for the canonical offer
snippets covered by R12. Other enum examples still require review against the
generated types until a focused, fault-tested rule is added; do not describe a
broader automated guarantee than the script actually provides.

### R5 — `<Link to="/docs/...">` targets must resolve

Anchor links should point to existing pages and section anchors. Common
recent failures:

- "Use verifyPurchase" link pointed to `/docs/apis/get-active-subscriptions`
  (totally unrelated).
- `getExternalPurchaseCustomLinkTokenIOS` Returns linked to the
  `external-purchase-link` page without an anchor — but that page
  documents only `ExternalPurchaseNoticeResultIOS`, so users land in the
  wrong section. Add a precise `#external-purchase-custom-link-token-result-ios`
  anchor on the type page AND link to it.

The audit script crawls every internal `<Link to="/docs/...">` and asserts the
target page file exists. Anchor semantics still require review against the
target page.

### R6 — Native version constraints are honest

`enableBillingProgramAndroid: 'external-payments'` is gated to Play Billing
8.3.0+ (Japan only). `EXTERNAL_CONTENT_LINK` / `EXTERNAL_OFFER` were introduced
in 8.2.0, but their production integration must require 8.2.1+ because Google
fixed the availability and reporting-details APIs in that release. External
Offer examples must generate fresh reporting details for each redirect session
immediately before `launchExternalLink`; they must not teach the deprecated external-offer or
alternative-only dialog/token flow. A page that mixes these up misleads readers
about what works on which SDK.

When you write `<X> 8.2.0+`, you should be able to point to the matching
release-notes line. Don't paraphrase — quote the version requirement
exactly as Google / Apple states it.

### R7 — Code-example snippets follow the real wrapper contract

Code examples in doc pages should at minimum parse / type-check against
the wrapper they target. The audit script does not compile every documentation
language. Its R11 rules reject a focused set of recurring phantom API shapes;
all other imports, calls, and field accesses still require a real example build
or a targeted fault-tested audit rule.

When in doubt, run the example in a real example app before publishing.

### R8 — Platform-only callouts use the right wrapper

iOS-suffixed APIs (`syncIOS`, `getReceiptDataIOS`, …) and Android-suffixed
APIs (`acknowledgePurchaseAndroid`, …) are exposed via every framework
wrapper (expo-iap, rn-iap, crosstive-iap, kmp-iap, flutter, godot-iap). The TS / Dart /
KMP / GDScript example tabs MUST show how to call the function from each
wrapper, with a `Platform.OS === 'ios'` (or `Platform.isIOS` / etc.)
guard so readers don't accidentally call iOS-only methods on Android.

The native Swift / Kotlin tab keeps the platform-native call. The
wrapper tabs use the suffixed name (`syncIOS()`, etc.) — except in
`packages/google` Kotlin (the Android-only native), where convention
strips the `Android` suffix from method names.

### R9 — Published package release lists use links

When a release-note block is labeled `Package Releases`, every package/version
item in that list must link to the corresponding GitHub Release. A card written
in a PR ahead of its release links the expected tags instead of using `Planned
Package Releases`, per "Docs Ship With The Change" in `05-docs-patterns.md`.

`bun run audit:docs` fails bare package/version entries under `Package Releases`
blocks and any `Planned Package Releases` heading, so link regressions are
caught before publishing.

RC and stable releases share `main`. Keep one eventual stable release card
with the source PR, and do not add duplicate entries for RC publications.
Vercel deploys production docs automatically from `main`, including RC
metadata. After package publication, verify the card against the public tags.
Follow the deployment policy in `06-git-deployment.md`.

### R10 — Docs version metadata stays synced with package metadata

`packages/docs/src/lib/versioning.ts` must not import package metadata from
outside `packages/docs`. Vercel uploads the docs package root, so imports such
as `../../../../libraries/expo-iap/package.json?raw` pass locally but fail in
Vercel builds.

The root `openiap-versions.json` is also a version contract. `clientProtocol`
must equal the version in `specs/client/package.json`, the manifest that
publishes the protocol; `google` and `apple` are independent native package
versions. The audits, not the sync script, reject a committed mismatch.

Framework package versions and Android SDK constants used by docs must flow
through `packages/docs/src/generated/version-metadata.json`, which is generated
by `scripts/sync-versions.sh` from the real SSOT files:

- Expo / React Native: each library `package.json`
- Flutter: `libraries/flutter_inapp_purchase/pubspec.yaml`
- Godot: `libraries/godot-iap/addons/godot-iap/plugin.cfg`
- KMP: `libraries/kmp-iap/gradle.properties` and `gradle/libs.versions.toml`
- MAUI: `libraries/maui-iap/src/OpenIap.Maui/OpenIap.Maui.csproj`
- Google Android SDK / Play Billing: `packages/google/openiap/build.gradle.kts`

`bun run audit:docs` fails if the Client Protocol mirror is broken, this
generated metadata drifts from the SSOT files, or `versioning.ts` reintroduces
raw imports outside `packages/docs`.

### R11 — Active code examples reject recurring phantom API shapes

Fenced `CodeBlock` examples under active documentation must not reintroduce
known cross-language mistakes such as Kotlin syntax in C#, obsolete Flutter
listener names, legacy purchase request shapes, top-level Godot SKUs, obsolete
Kotlin/KMP named arguments, unchecked connection or teardown results, or
asynchronous listener callbacks whose returned promise, future, or task is not
observed.
Historical release notes are excluded because they describe APIs as shipped at
that time.

Keep R11 focused. Every new pattern needs a failing fixture and a valid nearby
shape so formatting, comments, or unrelated prose cannot trigger it.

### R12 — Canonical offer docs derive enum contracts from generated types

`DiscountOffer` is the canonical Android one-time product offer shape backed by
`ProductDetails.OneTimePurchaseOfferDetails`. Subscription discounts belong to
`SubscriptionOffer`, which maps to StoreKit `Product.SubscriptionOffer` and
Google Play `ProductDetails.SubscriptionOfferDetails`.

The canonical DiscountOffer page contains TypeScript, Swift, Kotlin, and Dart
`DiscountOfferType` snippets. The audit must parse the corresponding generated
files and compare each snippet with those generated members and wire values. Do
not hard-code a second expected enum list in the audit or its fixtures.

Search data must contain exactly one canonical entry for each page:

- `DiscountOffer` → `/docs/types/discount-offer`
- `SubscriptionOffer` → `/docs/types/subscription-offer`

Every R12 parser edge case needs a fault test. Required fixture transforms must
fail when their search pattern no longer matches; a no-op replacement can make
an invalid parser look green.

### R13 — Major removals leave one canonical contract

Each coordinated major train removes the OpenIAP-owned compatibility surface
scheduled for it: OpenIAP 3.0, `react-native-iap` 16.0.0, `expo-iap` 5.0.0,
`flutter_inapp_purchase` 10.0.0, `godot-iap` 3.0.0, `kmp-iap` 3.0.0, and
`OpenIap.Maui` 2.0.0; then Client Protocol 1.0.0 with `openiap-apple` and
`openiap-google` 4.0.0, `react-native-iap` 17.0.0, `expo-iap` 6.0.0,
`flutter_inapp_purchase` 11.0.0, `godot-iap` 4.0.0, `kmp-iap` 4.0.0, and
`OpenIap.Maui` 3.0.0.

- The GraphQL schema and generated Swift, Kotlin, TypeScript, Dart, GDScript,
  and C# declarations contain no member from the completed removal catalog.
- Handwritten native and framework source exposes no deprecated wrapper,
  overload, event alias, custom-wire key, or compatibility enum scheduled for
  those versions.
- Raw JavaScript objects, Expo config, Flutter MethodChannel payloads, and
  Godot dictionaries use only canonical keys. Removed aliases are rejected or
  ignored; they do not regain precedence when canonical input is absent.
- Active docs, examples, navigation, and search data teach only the canonical
  APIs. Historical release notes, migration catalogs, archives, and URL
  redirects may name removed surfaces when they clearly describe history or
  route readers to the replacement.
- The public migration catalog remains
  `/docs/updates/migration` (published at `/docs/updates/deprecations` until
  2026-08; that path still redirects). It is organized as one section per
  coordinated major train, and each train records the removed-to-replacement
  mapping and the exact package major boundary.
- A future deprecation must be introduced through the canonical GraphQL
  deprecation directives or an explicit package-local notice, name one future
  major boundary, include a canonical replacement, and update the migration
  catalog and executable audit before release. Patch and minor releases must
  not remove it early.

This policy covers OpenIAP-owned public aliases and compatibility wire keys. It
does not remove upstream StoreKit, Play Billing, Amazon, or Horizon response
compatibility; internal React Native, Expo, KMP, or Godot native-response
normalization; historical URL redirects; error-code input normalization;
unsupported-OS fallbacks; or staged IAPKit data migrations. In particular, the
KMP iOS product-response normalizer may fill an empty canonical placeholder
from a populated upstream native response label because that transport recovery
is not user-authored legacy input.

### R14 — Verification result docs expose the shared validity contract

Every store-specific `VerifyPurchaseResult` documentation table must list all
required fields from the generated TypeScript `VerifyPurchaseResultCommon`
interface. The audit derives this field set from the generated type instead of
maintaining a second list. Horizon tables must omit `success`; Client Protocol
1.0.0 removed that alias in favor of `isValid`.

### R15 — Subscription query failures stay observable

React Native and Expo subscription-query helpers reject when the store query
fails. The React Native hook calls `onError` before rethrowing; it must not map
the failure to `false`. Godot's compatibility boolean helper is the only
documented false fallback. Active docs must preserve this distinction so
callers keep the required rejection handling.

### R16 — Code tabs are grouped by language, then platform

`LanguageTabs` shows one tab per language and, under it, the platforms that
language runs on: TypeScript holds Expo / React Native and Web / Linux, Kotlin
holds Android and KMP, C# is MAUI, and Rust is Windows. The groups live only in
`CODE_LANGUAGE_GROUPS` (`packages/docs/src/lib/signals.ts`). Add a new platform
under its language there; never add a second tab for a language or write the
platform into a tab label.

- Every example belongs to the key of the platform it runs on. kmp-iap code goes
  under `kmp`, never `kotlin`, also on iOS-only pages.
- Web / Linux (`web`) and Windows (`rust`) examples live in
  `packages/docs/src/lib/webWindowsExamples.ts`, so pages share them.
- Web examples import the calls they use from `./iap`, the file shown on
  `initConnection`, instead of calling methods on a `client` object.
- Name a tab in prose as `Language → Platform`, such as `Kotlin → KMP`.

`bun run audit:docs` fails kmp-iap code and iOS-suffixed signatures under a
`kotlin` key.

## Pre-commit checklist

Run before every `git push` on docs / SDK changes:

```bash
# 1. Format + lint the docs site
cd packages/docs
bunx prettier --check "src/**/*.{ts,tsx,css}"
bun run lint

# 2. Cross-library typecheck for SDKs you touched
cd libraries/expo-iap && bun run lint:tsc
cd libraries/react-native-iap && yarn typecheck
cd libraries/crosstive-iap && bun run typecheck
cd libraries/flutter_inapp_purchase && dart analyze lib
cd packages/apple && swift build
cd packages/google && ./gradlew :openiap:compilePlayDebugKotlin

# 3. SSOT audit + parser fault fixtures (from the repository root)
cd <repo-root>
bun test ./scripts/audit-docs.test.ts
bun run audit:docs
```

The pre-commit hook runs the docs typecheck, audit fixtures, audit, and docs
format check when docs, the audit scripts, or the generated GQL contracts they
consume change. GitHub's `Test Docs` job runs the same audit fixtures and audit.
Do not bypass these gates.

## Audit script

`scripts/audit-docs.ts` is the executable companion to this guide. It
parses every `/docs/apis/*.tsx` and `/docs/types/*.tsx` page, extracts:

- `<Link to="/docs/...">` targets
- `<code>fieldName</code>` mentions inside Returns / Parameters tables
- published release entries and docs-local version metadata
- focused recurring phantom shapes from active fenced code examples
- canonical offer semantics, generated enum snippets, and search entries
- shared purchase-verification fields and the removed Horizon `success` alias
- subscription-query rejection semantics and the Godot compatibility fallback

Field mentions are cross-referenced against generated TypeScript shapes.
Canonical offer snippets are compared with the generated TypeScript, Swift,
Kotlin, and Dart outputs. Failures print a punch-list with the file, line, and
offending contract.

Run with:

```bash
cd <repo-root>
bun test ./scripts/audit-docs.test.ts
bun run audit:docs
```

Exit code 1 means at least one drift; 0 means clean.
