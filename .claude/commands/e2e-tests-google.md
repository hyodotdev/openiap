---
name: e2e-tests-google
description: Run Android-side device-backed OpenIAP regression across Google Play, Amazon Appstore, Meta Horizon, and VegaOS using packages/google and framework examples. Use when the user asks for Android e2e tests or the Android half of a parallel e2e run.
---

# E2E Tests Google — Play / Amazon / Horizon / VegaOS

Run this for the Android half of OpenIAP device regression, alone or in
parallel with `/e2e-tests-apple`. For the full matrix in one run, use
`/e2e-tests` instead. For a delegated hardware run, use
`$e2e-matrix-runner-google`.

`e2e-tests.md` is the authority on what a row means and how to verify one.
Read it first and follow the sections named below; this file only narrows the
scope.

## Scope

- `packages/google` native: compile plus tests for every store, then the
  Example app on each store device (`## Package-Level Checks`, Google Android
  package).
- Play, FireOS/Amazon, and Horizon rows: all seven frameworks
  (`react-native-iap`, `expo-iap`, `crosstive-iap`, `flutter_inapp_purchase`, `kmp-iap`,
  `maui-iap`, `godot-iap`). With a Quest attached, navigate to checkout and
  follow the canonical **Horizon Test Accounts and Payments** gate before
  confirming; without one, report build-only coverage.
- VegaOS rows: `react-native-iap`, `expo-iap`, and `crosstive-iap` only.
- Local (IAPKit) receipt vertical on Android
  (`## Local (IAPKit) Receipt Vertical`).

That is the 24 Android/Horizon cells plus the 3 VegaOS cells of the full
matrix. Report every unavailable row as `BLOCKED` with its exact missing
prerequisite.

For each row, follow `## Android Store Selection`, run the matching Android
sections under `## Expo Checks`, `## React Native Checks`, `## Crosstive Checks`,
`## Flutter Checks`, `## KMP Checks`, `## MAUI Checks`, and
`## Godot Checks`, then the Android platform bullets under
`## Manual Store Flows` (Play, FireOS, VegaOS, Horizon).

## Preflight

Run the `## Preflight` block from `e2e-tests.md`, skipping only the iOS-only
probes (`xcrun`, `xcodebuild`).

## Parallel-run rules

- Start the local IAPKit server once and share it with the Apple half:
  Android verifies over `adb reverse tcp:3100`, the iPhone over the Mac's LAN
  address.
- Run only one Metro packager at a time across both halves (the RN/Expo
  debug rows share port 8081); the devices otherwise proceed in parallel.

## Final Report

Use the `## Final Report` header and matrix in `e2e-tests.md`, Android rows only.
