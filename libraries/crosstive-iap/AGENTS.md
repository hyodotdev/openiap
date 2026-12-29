# Crosstive IAP Agent Guidelines

`crosstive-iap` is the OpenIAP module for apps built with [Crosstive](https://www.npmjs.com/package/crosstive). Read [React Native Packages](../../knowledge/internal/04-platform-packages.md#react-native-packages) first: this package has the behavior `react-native-iap` and `expo-iap` share, over its own native bridge.

## Layout

```text
libraries/crosstive-iap/
├── package.json          # Private workspace: scripts and dev tools
├── modules/iap/          # The published npm package, crosstive-iap
│   ├── spec/src/lib.rs   # The native transport, one member per operation
│   ├── lib/              # Public API: operations, listeners, useIAP
│   ├── ios/              # Swift bridge over openiap-apple
│   ├── android/          # Kotlin bridge over openiap-google
│   └── crosstive-module.json
└── example/              # Example app on @crosstive/router
```

The package is a folder of its own because SwiftPM scans every file under a package, and the example's build output would be part of it.

## Generated files

Never edit these by hand:

- `src/`, `types/`, `generated/`, `spec.ir.json`, `Package.swift`, `CrosstiveIap.podspec`, and `react-native.config.js` come from the spec and `crosstive-module.json`. Run `bun run generate` (it needs Rust).
- `lib/types.ts`, `lib/vega-adapter.ts`, `lib/kit-api.ts`, `lib/purchase-flow-*.ts`, the mirrored `lib/utils/*.ts`, and the `*.shared.test.ts` files come from `specs/client/generated-sync-manifest.mjs`. Edit the source it names, then run `cd specs/client && bun run generate`.
- `modules/iap/dist` holds the type files the package publishes, so an app never type-checks this source. `bun run build:types` writes it; it is not committed.
- `example/ios`, `example/android`, and `example/web` are written by `crosstive build` and are not committed. Change `example/crosstive.json`.

`scripts/sync-versions.sh` moves the openiap-apple version in `crosstive-module.json`, `Package.swift`, and the podspec at each release.

## Rules

- Purchase rules go in shared TypeScript or in `packages/apple` and `packages/google`. The bridges only convert OpenIAP's JSON forms.
- Reach the store only through `lib/store.ts`, or `lib/store.kepler.ts` on Vega OS. The tests replace `lib/native.ts` with a fake store.
- A `Json` argument drops `undefined`, so pass it through `json()`.
- iOS always reports duplicate transactions; `lib/listeners.ts` drops them.

## Pre-Commit Checks

```bash
bun install
bun run generate:check
bun run lint && bun run format:check && bun run typecheck
bun run test
bun run verify:consumer-install
```

## Example App

```bash
cd example && bun install
bun run ios        # or: bun run android
bun run build:vega:release
```

Crosstive has no Vega OS build, so `App.kepler.tsx` and `example/vega/` build the same screens with Amazon's React Native. `example/vega-shims/` stands in for the Crosstive packages the screens import.

The example uses the published openiap-apple and openiap-google releases that `openiap-versions.json` names, so it cannot test unreleased native changes.

Commits use the `crosstive` scope, e.g. `feat(crosstive): add offer redemption`.
