# OpenIAP Conformance Suite

A versioned behavioral contract for OpenIAP implementations, plus a runner that
executes it against any implementation through an adapter and emits a
compatibility report.

The GraphQL schema in `specs/client` defines what the API _is_. The capability
matrix defines which stores must implement each behavior. This package defines
what each behavior must **do**.

```text
specs/client/schema/*.graphql            API shape and types
specs/client/data/capability-matrix.mjs   which stores must implement what
packages/conformance/src/spec/        what each behavior must do   <- you are here
```

See the [Conformance Testing Audit](https://github.com/hyodotdev/openiap/blob/main/packages/conformance/CONFORMANCE_AUDIT.md)
for current coverage, reproduction commands, and evidence limits.

When a behavior names an `ErrorCode`, the generator resolves it through the
generated Client enum. Run `bun run --cwd packages/conformance generate:ids`
to refresh the expected errors for the reference, React Native, and Expo
suites.

## Versioning

A report states two versions, and neither is optional:

| Field                   | Meaning                                                              |
| ----------------------- | -------------------------------------------------------------------- |
| `suiteVersion`          | Version of this behavior suite (`src/spec/suite-version.mjs`)        |
| `clientProtocolVersion` | Client Protocol version validated, read from `openiap-versions.json` |

"Conformant" without both attached is exactly the unverifiable claim this suite
exists to replace.

Suite version bumps: **major** when a behavior is added or tightened (previously
passing runs may fail), **minor** when a capability-gated behavior is added,
**patch** for wording or tooling only.

Behavior ids are permanent public identifiers. Renaming one is a breaking change
— retire it and add a new id instead.

## Android provider AAR

`io.github.hyochan.openiap:openiap-conformance:4.0.0` exposes the Kotlin suite
for independent provider repositories. Add it to `testImplementation` and
extend `ProviderConformanceSuite`. Supply a fresh provider, its factory, a
`StoreConformanceAdapter` bound to your production mappers, and a purchasable
`testProductId` in an isolated sandbox user. Also supply `redemptionActivity`
from the host or Robolectric test: declared `offerCodeRedemption` opens the
real flow through `mutationHandlers.openRedeemOfferCode` after `setActivity`.
An undeclared capability must resolve null or throw `FeatureNotSupported` on
that same SDK path. A separate native check requires true for declared redemption;
the unsupported-operation check requires false or `FeatureNotSupported` for
undeclared native redemption. Both entry
points must open the same flow; the Boolean method alone does not enable SDK
redemption. Run Android JVM tests with Robolectric or device
instrumentation when the provider needs Android services.

The suite checks product lookup, purchase events and identity, owned purchases,
stable tokens, idempotent completion, entitlement mapping and normalized errors.
Declare optional capabilities on the factory and adapter using
`pendingPurchases`, `subscriptionBillingIssue`, and `offerCodeRedemption`.
`triggerCapability` drives the store sandbox after listeners are attached;
a declared capability with no trigger or matching event fails.

Set the test JVM property `openiap.conformanceReport` to an output file, such as
`build/reports/openiap/{storeId}.json`. Instrumented runs do not receive the
JVM property, so the report is only written from JVM/Robolectric runs. The
report records executed assertions, `suiteVersion`, `clientProtocolVersion`,
capabilities and required behaviors.
A missing required result or any failing assertion makes `conformant` false.
Upload the JSON together with a successful test run in the provider's CI.

`scope.kind = android-provider` is the registry's provider verification profile.
It does not claim server lifecycle or the complete JavaScript behavior inventory.
`StoreConformanceSuite` alone checks the original mapping profile
(`android-mapping`); that smaller report cannot promote a community provider.
Official stores retain their existing requirements in `capability-matrix.mjs`.

The source module is `packages/conformance/android`; its AAR depends only on
core, JUnit and store-neutral tooling. It ships separately from billing SDKs.

## Apple provider Swift product

Add the public `OpenIapConformance` Swift product from the OpenIAP package to
an independent provider's test target. Implement `ProviderConformanceAdapter`
using the production error and entitlement mappers, a purchasable sandbox SKU,
and triggers for every declared capability.

```swift
let report = await ProviderConformanceSuite(adapter: adapter).run()
XCTAssertTrue(report.conformant)
try report.write(to: reportURL)
```

The `apple-provider` and `android-provider` profiles share mapping, runtime and
capability requirements. Apple pending purchases may arrive as a Pending purchase
or a DeferredPayment error. For billing issues, implement
`billingIssueRetainsEntitlement` from the sandbox's retry or grace state; the
suite compares that expected entitlement with the production mapper. A missing
required callback, unknown capability or failing assertion cannot pass.

The [independent Swift fixture](../apple/compatibility/community-provider/README.md)
runs this product through public imports and checks optimized factory discovery.
Upload the Codable JSON report with the successful CI run. Registration uses
one store id with separate Apple and Android bindings when both are supported.

## Running the suite

The package is private to this repository; it is not published to npm.

```js
import { runConformance, formatReport } from "openiap-conformance";

const report = await runConformance(myAdapter);
console.log(formatReport(report));
process.exit(report.conformant ? 0 : 1);
```

See the reference run:

```bash
bun run --cwd packages/conformance report
```

The reference client intentionally excludes server-side lifecycle behaviors,
so its report is labelled **partial** and is not a conformance verdict. Passing
only `options.behaviors` subsets always produces a partial report;
`report.conformant` can be true only when the full canonical behavior inventory
was evaluated without failures.

## Writing an adapter

An adapter binds your implementation to behavior ids. Each entry is a function
that **throws on violation** — any assertion library, or none.

```js
export const myAdapter = {
  implementation: "my-iap-sdk@2.1.0", // appears in the report
  store: "Google", // must be an IapStore the matrix knows

  behaviors: {
    "products.fetch-returns-requested-skus": async () => {
      const products = await mySdk.fetchProducts({ skus: ["premium", "nope"] });
      assert.deepEqual(
        products.map((p) => p.id),
        ["premium"],
      );
    },
    // ... one entry per applicable behavior
  },

  // Optional: for behaviors gated on a capability your store does NOT support,
  // prove the documented absence instead of skipping.
  absenceChecks: {
    "purchases.pending-purchase-is-not-delivered-as-purchased": async () => {
      assert.equal(await mySdk.canProducePendingPurchases(), false);
    },
  },
};
```

### Rules the runner enforces

- **A missing MUST behavior is a failure, not a skip.** An adapter that
  implements nothing is reported non-conformant, not compliant.
- **Capability gating comes from the matrix, not the adapter.** An
  implementation cannot excuse itself from its own store's requirements. A
  behavior gated on a capability your store must support is required; one gated
  on a capability your store cannot support is reported as not applicable
  unless you opt in with an `absenceChecks` entry, which the runner then runs.
  An optional capability is checked when implemented and otherwise reported as
  not applicable.
- **Unknown stores fail closed.** If `store` is not in the capability matrix,
  the runner rejects the adapter instead of silently treating gated behaviors
  as not applicable.

### Outcomes

| Outcome          | Meaning                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------- |
| `pass`           | Behavior verified                                                                         |
| `fail`           | MUST behavior violated or unimplemented — including `NOT_IMPLEMENTED`; blocks conformance |
| `warn`           | SHOULD behavior violated or unimplemented                                                 |
| `not-applicable` | Store cannot support the gating capability, or an optional capability is not implemented  |

## Fake store

Real purchases cannot happen in CI. `FakeStore` is a deterministic in-memory
store backend that lets purchase, completion, and restoration flows run
anyway. It models the _store_, not OpenIAP — it speaks store-shaped results and
knows nothing about normalized types, so the normalization the suite asserts is
still your implementation's job.

```js
import { FakeStore, StoreOutcome } from "openiap-conformance/fake-store";

const store = new FakeStore({ catalog: [{ sku: "premium", type: "subs" }] });
store.forceOutcome("premium", StoreOutcome.UserCancelled);
```

`src/fake-store/reference-implementation.mjs` and
`src/adapters/reference-adapter.mjs` are a worked example of the whole contract.
**A passing reference run says nothing about any shipped SDK** — it proves the
suite is executable, and shows adapter authors the expected shape.

## Differential mode and metamorphic relations

`runDifferential` executes two or more adapters over the same behaviors and
reports every disagreement between comparable outcomes as a divergence — the
bug oracle for implementations of one spec.

```js
import {
  runDifferential,
  formatDifferentialReport,
} from "openiap-conformance/differential";

const result = await runDifferential([adapterA, adapterB]);
console.log(formatDifferentialReport(result));
```

`openiap-conformance/metamorphic` exports the relation registry live-store E2E
suites assert against; `unverifiedRelations()` lists the relations only a real
store can exercise.

## Cross-language use

_Repository tooling — these scripts read monorepo paths and are not published._

Behavior ids are exported to Kotlin and Swift so native suites assert against
the same spec:

```bash
node packages/conformance/scripts/generate-behavior-ids.mjs          # write
node packages/conformance/scripts/generate-behavior-ids.mjs --check  # CI drift gate
```

| Language | Generated file                                                                                     |
| -------- | -------------------------------------------------------------------------------------------------- |
| Kotlin   | `packages/conformance/android/src/main/kotlin/dev/hyo/openiap/conformance/ConformanceBehaviors.kt` |
| Swift    | `packages/apple/Tests/OpenIapTests/ConformanceBehaviors.swift`                                     |

## Current coverage

Honest status — not every behavior is exercised against every implementation yet.

Run `node scripts/coverage-report.mjs` for the current matrix.

| Implementation                         | Bound to spec                                                              | Notes                                                                              |
| -------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| expo-iap                               | products, purchases, restoration, subscriptions, identifiers, verification | Real SDK over a fake native module                                                 |
| crosstive-iap                          | products, purchases, restoration, subscriptions, identifiers, verification | Real SDK over a fake native module                                                 |
| react-native-iap                       | + completion, verification                                                 | Real SDK over a fake Nitro module                                                  |
| Android stores (Play, Horizon, Amazon) | subscriptions, errors, identifiers                                         | Real flavor code, one suite for all three                                          |
| Apple client                           | errors, identifiers, verification, capabilities                            | Purchase flows need a live StoreKit session (StoreKitTest), unavailable to SwiftPM |
| IAPKit webhooks (Apple, Google)        | `lifecycle.*`                                                              | Real normalizers + state machine                                                   |
| Provider suites (Android, Apple)       | provider profile, including `provider.*` and the capability checks         | Run by the community fixture providers                                             |
| Reference (fake store)                 | all client-side behaviors                                                  | Proves the suite runs; **not a shipped SDK**                                       |
| Flutter, KMP, MAUI, Godot              | —                                                                          | Adapters not yet written                                                           |

Adding an implementation means writing an adapter, not another test suite.

## Prior art

Three research lines shape the suite; full citations live in the repository's
[research registry](https://github.com/hyodotdev/openiap/blob/main/knowledge/research/bibliography.md):

- **Differential testing** (Frankencerts, IEEE S&P 2014) — disagreement between
  implementations of one spec is a bug oracle; `runDifferential` applies it.
- **Loose specs diverge** (_Parsing JSON is a Minefield_, 2016) — behaviors pin
  down what the schema alone leaves open.
- **The oracle problem** (ACM Computing Surveys, 2018) — store answers are
  unpredictable, so metamorphic relations check consistency across executions.

<!-- sponsors:start -->
<!-- Generated by scripts/sync-sponsors.mjs from packages/docs/sponsor-registry.json. -->

## Sponsors

<p align="center">
  <a href="https://meta.com"><img src="https://openiap.dev/meta.svg" alt="Meta" height="80" align="middle"></a>
  &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://developer.amazon.com/"><picture><source media="(prefers-color-scheme: dark)" srcset="https://openiap.dev/sponsors/amazon-dark.webp"><img src="https://openiap.dev/sponsors/amazon.webp" alt="Amazon Developer" height="44" align="middle"></picture></a>
  &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://codemagic.io/"><picture><source media="(prefers-color-scheme: dark)" srcset="https://openiap.dev/sponsors/codemagic-dark.svg"><img src="https://openiap.dev/sponsors/codemagic.svg" alt="Codemagic" height="22" align="middle"></picture></a>
</p>

Thank you to [Meta](https://meta.com), [Amazon Developer](https://developer.amazon.com/), and [Codemagic](https://codemagic.io/) for supporting OpenIAP. [View sponsorship options](https://openiap.dev/sponsors).

### In-kind support

<p align="center">
  <a href="https://claude.com/contact-sales/claude-for-oss"><picture><source media="(prefers-color-scheme: dark)" srcset="https://openiap.dev/sponsors/claude-dark.svg"><img src="https://openiap.dev/sponsors/claude.svg" alt="Claude" height="17" align="middle"></picture></a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://codemagic.io/"><picture><source media="(prefers-color-scheme: dark)" srcset="https://openiap.dev/sponsors/codemagic-dark.svg"><img src="https://openiap.dev/sponsors/codemagic.svg" alt="Codemagic" height="19" align="middle"></picture></a>
</p>

[Claude for Open Source](https://claude.com/contact-sales/claude-for-oss) provides the Claude Ultra plan for the maintainer for 6 months.<br>[Codemagic](https://codemagic.io/) provides infrastructure support for OpenIAP.

### OpenCollective

We also recognize sponsors and backers through OpenCollective. The original react-native-iap collective now supports the broader OpenIAP ecosystem and is managed separately from the main sponsor program.

**Sponsors:** <a href="https://opencollective.com/openiap#sponsors"><img src="https://opencollective.com/openiap/sponsors.svg?width=890&cache=20260706" alt="OpenCollective sponsors" /></a>

**Backers:** <a href="https://opencollective.com/openiap#backers"><img src="https://opencollective.com/openiap/backers.svg?width=890&cache=20260706" alt="OpenCollective backers" /></a>

[Become a sponsor](https://opencollective.com/openiap#sponsor) | [Become a backer](https://opencollective.com/openiap#backer)

### Past supporters

Supported the project before the OpenIAP sponsor program: Nami for 30 months and Courier for 1 month.

<p align="center">
  <a href="https://namiml.com"><img src="https://openiap.dev/sponsors/nami.webp" alt="Nami" height="20" align="middle"></a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://www.courier.com/?utm_source=react-native-iap&utm_campaign=osssponsors"><img src="https://openiap.dev/sponsors/courier.webp" alt="Courier" height="15" align="middle"></a>
</p>

[openiap-sponsors]: https://openiap.dev/sponsors
[openiap-github-sponsors]: https://github.com/sponsors/hyodotdev
[openiap-opencollective]: https://opencollective.com/openiap
[openiap-paypal]: https://www.paypal.me/dooboolab
[openiap-company-contact]: mailto:hyo@hyo.dev

<!-- sponsors:end -->
