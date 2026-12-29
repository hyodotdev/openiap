#!/usr/bin/env bash
# The builds CodeQL analyzes, shared by .github/workflows/codeql.yml and codemagic.yaml.
# "prepare" runs before CodeQL traces anything, "build" runs under its tracer, and
# "test" reuses that build afterwards.
set -euo pipefail

phase="${1:-}"
component="${2:-}"
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

usage() {
  echo "Usage: $0 <prepare|build|test> <core|react-native|expo|expo-onside|crosstive|flutter|godot>" >&2
  exit 2
}

# Usage: xcodebuild_example <action> <destination> <workspace|project.xcodeproj> <scheme> [argument...]
# One simulator architecture is enough here.
xcodebuild_example() {
  local action="$1" destination="$2" scheme="$4"
  local container=(-workspace "$3.xcworkspace")
  [[ "$3" != *.xcodeproj ]] || container=(-project "$3")
  shift 4
  xcodebuild "$action" \
    "${container[@]}" \
    -scheme "$scheme" \
    -destination "$destination" \
    -configuration Debug \
    CODE_SIGNING_ALLOWED=NO \
    COMPILER_INDEX_STORE_ENABLE=NO \
    ARCHS=arm64 \
    "$@"
}

build_example() {
  xcodebuild_example build 'generic/platform=iOS Simulator' "$@"
}

# CocoaPods clears its cache when another tool version uses it.
use_versioned_pod_cache() {
  if [ -n "${RUNNER_TOOL_CACHE:-}" ]; then
    CP_CACHE_DIR="$RUNNER_TOOL_CACHE/cocoapods/$("$@" --version)"
    export CP_CACHE_DIR
  fi
}

prepare_react_native() {
  # CocoaPods downloads can stall even when React Native's own cache is warm.
  CURL_HOME="$(mktemp -d)"
  export CURL_HOME
  cat > "$CURL_HOME/.curlrc" <<'CURL_CONFIG'
connect-timeout = 30
max-time = 300
speed-time = 60
speed-limit = 1024
retry = 2
retry-all-errors
retry-max-time = 600
CURL_CONFIG
  # React Native uses this base for the same Maven artifacts and checksums.
  export ENTERPRISE_REPOSITORY=https://repo.maven.apache.org/maven2

  cd libraries/react-native-iap
  corepack enable
  corepack prepare yarn@3.6.1 --activate
  yarn install --immutable
  yarn nitrogen
  cd example
  BUNDLE_FROZEN=true bundle install
  cd ios
  use_versioned_pod_cache bundle exec pod
  bundle exec pod install --repo-update
}

prepare_expo() {
  cd libraries/expo-iap
  bun install --frozen-lockfile
  bun run build:plugin
  cd example
  bun install --frozen-lockfile
  npx expo prebuild --platform ios --clean
  cd ios
  use_versioned_pod_cache pod
  pod install --repo-update
}

case "$component" in
  expo) export EXPO_IAP_ONSIDE=0 ;;
  expo-onside) export EXPO_IAP_ONSIDE=1 ;;
esac

# Tests run in "prepare": the tracer forces the x86_64 loader path, which cannot
# load arm64 test bundles. Swift packages are cleaned before the traced build,
# because a cache hit would leave the CodeQL database empty.
case "$phase:$component" in
  prepare:core)
    cd packages/apple
    swift test
    ;;
  build:core)
    # The root package also holds the provider conformance sources.
    swift package clean
    swift build --build-tests
    ;;
  prepare:react-native) prepare_react_native ;;
  build:react-native)
    cd libraries/react-native-iap/example/ios
    # CodeQL can crash on Nitro's C++ types and then drops every file in the batch.
    build_example example example SWIFT_ENABLE_BATCH_MODE=NO
    ;;
  test:react-native)
    cd libraries/react-native-iap/example/ios
    simulator="$(xcrun simctl list devices available -j |
      jq -er '[.devices[][] | select(.name | startswith("iPhone"))][0].udid')"
    # The traced build's settings, so only the test bundle compiles.
    xcodebuild_example test "platform=iOS Simulator,id=$simulator" example example \
      SWIFT_ENABLE_BATCH_MODE=NO \
      -only-testing:exampleTests/ConnectOnDemandTests
    ;;
  prepare:expo | prepare:expo-onside) prepare_expo ;;
  build:expo | build:expo-onside)
    cd libraries/expo-iap/example/ios
    build_example expoiapexample ExpoIAPExample
    ;;
  prepare:crosstive)
    # The example resolves the published Swift package, which a release tags last.
    node scripts/ci/wait-for-openiap-natives.mjs apple-swiftpm
    cd libraries/crosstive-iap/example
    bun install --frozen-lockfile
    # Codemagic installs only the bun binary, without its bunx link.
    bun x crosstive build ios --no-compile
    ;;
  build:crosstive)
    cd libraries/crosstive-iap/example/ios
    build_example CrosstiveIapExample.xcodeproj CrosstiveIapExample
    ;;
  prepare:flutter) flutter --version ;;
  build:flutter)
    cd libraries/flutter_inapp_purchase
    bash scripts/verify-apple-swiftpm-consumer-build.sh
    ;;
  prepare:godot)
    cd libraries/godot-iap
    make setup-swiftgodot
    cd ios-gdextension
    swift test
    ;;
  build:godot)
    cd libraries/godot-iap/ios-gdextension
    swift package clean
    swift build --build-tests
    ;;
  *) usage ;;
esac
