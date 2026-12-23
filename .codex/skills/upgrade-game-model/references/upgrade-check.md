# Upgrade And Spec Check

Find what has to move before looking for bugs: the platform, framework and
package versions, and what they change in the OpenIAP specification. Read the
vendor's own release notes and migration guides since the version in the
repository. A search summary or memory is not a source.

## Versions

| Upstream                                                     | Declared in                                                                                                |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| StoreKit, iOS SDK, Xcode, Swift                              | `packages/apple/Package.swift`, `openiap.podspec`, the Xcode pins in `.github/workflows`                   |
| Play Billing, Horizon Billing, Amazon SDK                    | `packages/google/openiap/build.gradle.kts`                                                                 |
| Kotlin, AGP, Gradle, compile and minimum SDK                 | Gradle files and wrappers of `packages/google` and every Android library and example                       |
| React Native, Nitro Modules, VegaOS                          | `libraries/react-native-iap/package.json` and its example                                                  |
| Expo SDK, Onside, VegaOS                                     | `libraries/expo-iap/package.json`, its podspec, config plugin and example                                  |
| Flutter, Dart                                                | `libraries/flutter_inapp_purchase/pubspec.yaml`, its Android and Darwin builds, and the Flutter pins in CI |
| Godot, SwiftGodot                                            | `libraries/godot-iap`: the example project, Android plugin and `ios-gdextension`                           |
| Compose Multiplatform, coroutines                            | `libraries/kmp-iap/gradle/libs.versions.toml`                                                              |
| .NET, MAUI, AndroidX bindings                                | `libraries/maui-iap/src` projects and props                                                                |
| App Store Server, Play Developer and other store server APIs | `packages/kit` and `knowledge/external/webhook-mapping.md`                                                 |
| Bun, Node, Convex, React, Vite, GitHub Actions               | root and package manifests, `.github`                                                                      |

Read the comment beside a held version before raising it: it names what blocks
the upgrade. Check whether that is still true, and remove the hold when it is
not. Do the same for every dated exception and override (`osv-scanner.toml`,
`packages/kit/.trivyignore.yaml`, `bun run audit:overrides`).

For each upstream record: current version, latest stable, what it breaks, store
deadlines, and one decision.

- **Take it** when consumers keep their minimum versions and the full build and
  tests of every affected library pass. Change the pin, lock files, CI, examples
  and setup guides together.
- **Ask first** when it raises a consumer's minimum OS, SDK, Kotlin, framework or
  peer version, or is a new major of a package consumers see. Prepare the
  migration note.
- **Hold it** when something upstream blocks it. Name the blocker next to the
  pin.

Prove a taken upgrade with a clean install and a build from outside the
workspace, since a cached one proves nothing. A store SDK upgrade also needs its
device rows.

## Specification

For each store and platform change, compare the new API with
`specs/client/schema`, `specs/commerce-protocol` and `knowledge/external`:

1. New: a product type, offer, purchase state, error code, billing program or
   notification that OpenIAP cannot express yet.
2. Changed: a meaning, default, required field or time limit that makes a type,
   its comment or a guide wrong.
3. Gone or deprecated: what OpenIAP still exposes, and when the store removes it.
4. Missing in part: a schema member that one SDK or store flavor does not wire
   through. Run `bun run audit:parity`, then read the code, because the audit
   checks names and not behavior.
5. The same capability on two stores under different shapes, or a shared field
   that only fits one of them.

Correct comments, docs and unwired members in the pass. Do not change the
contract itself: write a proposal per
`knowledge/internal/02-architecture.md#public-contract-design-gate` with the
upstream source, the exact schema diff, a call example, the affected SDKs, and
whether it is a patch, minor or major of the Client or Commerce Protocol. Check
`scripts/scheduled-removals.mjs` for removals that are already due. Implement a
proposal only after the maintainer approves it, schema first, through the SDK
Parity Checklist in `knowledge/internal/04-platform-packages.md`.

Update `knowledge/external/*.md` with what the vendor pages say now, and compile
the context.

## Report

Put one table in the PR: upstream, current, latest, decision, spec impact. List
the proposals that wait for the maintainer under it, most useful first.
