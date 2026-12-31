---
name: verify-all
description: Run the full monorepo health check across every package and library. Use before committing or opening a PR, or when the user asks to verify everything, run all checks, or confirm the repo is healthy.
---

# Verify All — Full Monorepo Health Check

Run this before committing or creating a PR to verify the entire monorepo is healthy.

## Checks

### 0. SDK SSOT Parity

```bash
set -euo pipefail

# Godot is intentionally excluded until its example parity is automated.
bun run audit:parity

# Package version consistency and explicit main release channels.
bun run audit:release-state
node --test scripts/release-branch-policy.test.mjs

# Native build / Swift CodeQL path filters.
bun run audit:ci-paths
bun run audit:agents
```

This fails if a new non-Godot library, Expo example route/product ID, generated
type sync target, or GQL root operation is not covered by the parity audit.

### 1. Build Verification

```bash
set -euo pipefail

# Regenerate the schema SSOT, run codegen tests, and sync every wrapper first.
(cd specs/client && bun run generate && bun run test)

# Docs formatting, typecheck, and production bundle
(cd packages/docs && bun run format:check && bun run build)

# Advisory: recorded IAPKit interop evidence versus the current sources
bun test ./scripts/audit-commerce-evidence.test.mjs
bun run audit:commerce-evidence || echo "commerce evidence audit is advisory; see its output above"

# Swift build and unit tests (packages/apple)
(cd packages/apple && swift test)

# Android builds and unit tests (all store flavors)
(cd packages/google && ./gradlew \
  :openiap:compilePlayDebugKotlin :openiap:testPlayDebugUnitTest \
  :openiap:compileHorizonDebugKotlin :openiap:testHorizonDebugUnitTest \
  :openiap:compileAmazonDebugKotlin :openiap:testAmazonDebugUnitTest)

# Compiled agent-context regression tests
(cd scripts/agent && bun run compile:ai && bun test && bun run typecheck)

# React Native bridge generation, tests, and native consumer builds
(cd libraries/react-native-iap && yarn nitrogen && yarn typecheck && yarn test:ci && yarn test:ci:example)
(cd libraries/react-native-iap/example/android && \
  ./gradlew :react-native-iap:assembleDebug \
    :react-native-iap:testDebugUnitTest --stacktrace)
(cd libraries/react-native-iap/example && bundle install)
(cd libraries/react-native-iap/example/ios && \
  bundle exec pod install --repo-update && \
  xcodebuild build \
    -workspace example.xcworkspace \
    -scheme example \
    -destination 'generic/platform=iOS Simulator' \
    -configuration Debug \
    CODE_SIGNING_ALLOWED=NO \
    COMPILER_INDEX_STORE_ENABLE=NO)

# Crosstive bridge tests and example builds
(cd libraries/crosstive-iap && bun install && bun run generate:check && \
  bun run typecheck && bun run lint && bun run test && \
  bun run verify:consumer-install)
(cd libraries/crosstive-iap/example && bun install && \
  bunx crosstive build android --no-compile && \
  bunx crosstive build ios --no-compile)
(cd libraries/crosstive-iap/example/android && ./gradlew assembleDebug --stacktrace)
(cd libraries/crosstive-iap/example/ios && \
  xcodebuild build \
    -project CrosstiveIapExample.xcodeproj \
    -scheme CrosstiveIapExample \
    -destination 'generic/platform=iOS Simulator' \
    -configuration Debug \
    CODE_SIGNING_ALLOWED=NO)

# Expo bridge tests and clean native prebuilds/consumer builds
(cd libraries/expo-iap && bun run build:plugin && bun run lint:tsc && bun run test)
(cd libraries/expo-iap/example && bun run test -- --runInBand)
(cd libraries/expo-iap/example && \
  npx expo prebuild --platform android --clean)
(cd libraries/expo-iap/example/android && \
  ./gradlew assembleDebug :expo-iap:testDebugUnitTest \
    -PreactNativeArchitectures=arm64-v8a --stacktrace)
(cd libraries/expo-iap/example && npx expo prebuild --platform ios --clean)
(cd libraries/expo-iap/example/ios && \
  pod install --repo-update && \
  xcodebuild build \
    -workspace expoiapexample.xcworkspace \
    -scheme ExpoIAPExample \
    -destination 'generic/platform=iOS Simulator' \
    -configuration Debug \
    CODE_SIGNING_ALLOWED=NO \
    COMPILER_INDEX_STORE_ENABLE=NO)

# Flutter analysis/tests plus Android and iOS consumer builds
(cd libraries/flutter_inapp_purchase && \
  flutter analyze && \
  flutter test && \
  bash scripts/verify-android-consumer-build.sh)
(cd libraries/flutter_inapp_purchase/example && \
  ([ -f env ] || cp env.example env) && \
  flutter build apk --debug)
(cd libraries/flutter_inapp_purchase/example/ios && \
  pod install --repo-update)
# CocoaPods regenerates FlutterGeneratedPluginSwiftPackage at Flutter's iOS 13
# default. Run Flutter's configuration step afterward so it raises that
# aggregate package to the app/plugin iOS 15 deployment target.
(cd libraries/flutter_inapp_purchase/example && \
  flutter build ios --config-only --simulator)
(cd libraries/flutter_inapp_purchase/example/ios && \
  xcodebuild build \
    -workspace Runner.xcworkspace \
    -scheme Runner \
    -destination 'generic/platform=iOS Simulator' \
    -configuration Debug \
    CODE_SIGNING_ALLOWED=NO \
    COMPILER_INDEX_STORE_ENABLE=NO)

# Godot native bridges. `make setup` checks out the pinned SwiftGodot and
# fetches godot-lib.aar with scripts/fetch-godot-lib.sh; both builds need them.
(cd libraries/godot-iap && make setup)
(cd libraries/godot-iap/android && ./gradlew build)
(cd libraries/godot-iap/ios-gdextension && swift build)
(cd libraries/godot-iap && bash scripts/run-godot-suite.sh test_types_only test_godot_iap)

# KMP library checks plus every Android store's native example build
(cd libraries/kmp-iap && ./gradlew \
  --no-parallel \
  -Dorg.gradle.jvmargs=-Xmx8192M \
  -Dkotlin.daemon.jvm.options=-Xmx4096M \
  :library:build \
  :library:test \
  :library:compilePlayDebugKotlinAndroid \
  :library:compileHorizonDebugKotlinAndroid \
  :library:compileAmazonDebugKotlinAndroid \
  :library:testPlayDebugUnitTest \
  :library:testHorizonDebugUnitTest \
  :library:testAmazonDebugUnitTest \
  :example:composeApp:testPlayDebugUnitTest \
  :example:composeApp:assemblePlayDebug \
  :example:composeApp:assembleHorizonDebug \
  :example:composeApp:assembleAmazonDebug)
# KMP iOS frameworks, the Xcode app, and the Maven consumer, without CocoaPods
(cd libraries/kmp-iap && bash scripts/verify-swiftpm-build.sh --allow-unreleased-apple)

# MAUI shared contracts, Android bindings, and platform library
(cd libraries/maui-iap && \
  dotnet build src/OpenIap.Maui/OpenIap.Maui.csproj \
    -p:TargetFrameworks=net10.0 --nologo && \
  dotnet run \
    --project tests/OpenIap.Maui.ContractTests/OpenIap.Maui.ContractTests.csproj \
    --framework net10.0 --no-launch-profile)
(cd packages/google && ./gradlew \
  :openiap-core:assembleRelease \
  :openiap:assemblePlayRelease \
  :openiap:assembleAmazonRelease \
  :openiap:assembleHorizonRelease)
(
  cd libraries/maui-iap
  DOTNET_BUILD_ARGS=(/m:1 /nr:false -p:UseSharedCompilation=false --nologo)
  (cd android && ../../../packages/google/gradlew :openiap:assembleRelease)
  dotnet build \
    src/OpenIap.Maui.Bindings.Android/OpenIap.Maui.Bindings.Android.csproj \
    -p:TargetFrameworks=net10.0-android \
    "${DOTNET_BUILD_ARGS[@]}"
  dotnet build \
    src/OpenIap.Maui/OpenIap.Maui.csproj \
    -p:TargetFrameworks=net10.0-android \
    -p:BuildProjectReferences=false \
    "${DOTNET_BUILD_ARGS[@]}"
  # The app build picks the store; this checks every rule against a fake adb.
  bash scripts/verify-store-selection.sh
)

# MAUI iOS/macCatalyst binding and platform library (requires xcodegen + MAUI workload)
bash packages/apple/scripts/build-xcframework.sh
(cd libraries/maui-iap/src/OpenIap.Maui.Bindings.iOS && \
  dotnet build -p:TargetFrameworks=net10.0-ios --nologo && \
  dotnet build -p:TargetFrameworks=net10.0-maccatalyst --nologo)
(cd libraries/maui-iap/src/OpenIap.Maui && \
  dotnet build -p:TargetFrameworks=net10.0-ios --nologo && \
  dotnet build -p:TargetFrameworks=net10.0-maccatalyst --nologo)

# Documentation/context consistency and patch hygiene
bun test \
  --path-ignore-patterns='**/build/**' \
  --path-ignore-patterns='**/.build/**' \
  scripts/audit-docs.test.ts
bun run audit:docs
git diff --check
```

### 2. Type Consistency

Verify the manifest-owned generated graph and cross-SDK contracts:

```bash
set -euo pipefail

(cd specs/client && bun run test)
bun run audit:parity
```

The GQL suite derives source/target paths from
`specs/client/generated-sync-manifest.mjs`; do not add a hard-coded file loop.

Also verify `COMMON_ERROR_CODE_MAP` in react-native-iap, expo-iap and crosstive-iap includes all ErrorCode entries:

- `libraries/react-native-iap/src/utils/errorMapping.ts`
- `libraries/expo-iap/src/utils/errorMapping.ts`
- `libraries/crosstive-iap/modules/iap/lib/utils/errorMapping.ts`

And Swift switch exhaustiveness:

- `packages/apple/Sources/Models/OpenIapError.swift`
- `packages/apple/Sources/OpenIapModule.swift`

### 3. Symlinks Valid

```bash
set -euo pipefail

broken=0
for lib in react-native-iap expo-iap crosstive-iap/modules/iap flutter_inapp_purchase godot-iap kmp-iap maui-iap; do
  if [ -L "libraries/$lib/openiap-versions.json" ] && \
     [ -f "libraries/$lib/openiap-versions.json" ]; then
    echo "$lib: OK"
  else
    echo "$lib: BROKEN" >&2
    broken=1
  fi
done
exit "$broken"
```

### 4. No Broken References

```bash
set -euo pipefail

assert_no_matches() {
  local matches
  if matches=$(rg -n "$1" packages/docs/src -g '*.tsx' -g '*.ts'); then
    printf '%s\n' "$matches" >&2
    return 1
  else
    local status=$?
    [ "$status" -eq 1 ] || return "$status"
  fi
}

# Deleted images and non-spec API names must have no matches.
assert_no_matches 'openiap-apple\.png|openiap-google\.png'
assert_no_matches 'getProducts\b|buyProduct|completePurchase'

# Old repository links are allowed only for historical issue/discussion URLs
# and the archived-repository list in the monorepo migration announcement.
old_links="$(rg -n 'github\.com/hyochan/' packages/docs/src \
  -g '*.tsx' -g '*.ts' || { status=$?; [ "$status" -eq 1 ] || exit "$status"; })"
unexpected=""
if [ -n "$old_links" ]; then
  unexpected="$(printf '%s\n' "$old_links" | \
    rg -v 'issues/|discussions/|updates/announcements\.tsx:' || {
    status=$?
    [ "$status" -eq 1 ] || exit "$status"
  })"
fi
if [ -n "$unexpected" ]; then
  printf '%s\n' "$unexpected" >&2
  exit 1
fi
```

### 5. LLM Files

```bash
set -euo pipefail

# Quick reference includes the generated PurchaseInProgress error code.
grep "purchase-in-progress" llms.txt

# llms-full.txt synced
diff llms-full.txt packages/docs/public/llms-full.txt
```

### 6. Documentation

- All 7 framework setup pages exist: `packages/docs/src/pages/docs/setup/framework/{react-native,expo,crosstive,flutter,godot,kmp,maui}.tsx`
- Testing & Sandbox guide exists: `packages/docs/src/pages/docs/guides/testing.tsx`
- LanguageTabs follow R16 in `knowledge/internal/07-docs-consistency.md`, with a KMP example where an Android one exists
- GDScript examples use `await` for async calls

### 7. CI Workflows

All release workflows exist and have valid YAML:

```bash
set -euo pipefail

ls .github/workflows/release-{apple,google,react-native,expo,crosstive,flutter,godot,kmp,maui}.yml
ruby -e 'require "yaml"; Dir[".github/workflows/*.yml"].each { |f| YAML.safe_load(File.read(f), [], [], true) }'
```

### 8. Agent instructions

- Root AGENTS.md lists all framework library AGENTS.md files
- Root and framework-library CLAUDE.md/GEMINI.md files are symlinks to AGENTS.md
- `knowledge/internal/02-architecture.md` includes `libraries/` in structure
- Auto-generated files list includes library types

## Quick Preflight (Not Full Verification)

This preflight intentionally omits native consumer builds. It does not replace
the complete platform matrix in step 1.

```bash
set -euo pipefail

(cd specs/client && bun run generate && bun run test)
(cd packages/docs && bun run format:check && bun run build)
(cd packages/apple && swift test)
(cd packages/google && ./gradlew \
  :openiap:compilePlayDebugKotlin :openiap:testPlayDebugUnitTest \
  :openiap:compileHorizonDebugKotlin :openiap:testHorizonDebugUnitTest \
  :openiap:compileAmazonDebugKotlin :openiap:testAmazonDebugUnitTest)
(cd scripts/agent && bun run compile:ai && bun test && bun run typecheck)
bun run audit:parity
bun run audit:release-state
bun run audit:ci-paths
bun run audit:agents
bun test \
  --path-ignore-patterns='**/build/**' \
  --path-ignore-patterns='**/.build/**' \
  scripts/audit-docs.test.ts
bun run audit:docs
git diff --check
diff llms-full.txt packages/docs/public/llms-full.txt
```
