#!/bin/bash

# Regenerate and stage every generated file that embeds release version
# metadata: the openiap-versions.json mirror and its copies, the Flutter and
# Crosstive SwiftPM floors and docs version-metadata.json (sync-versions.sh), the workspace
# versions in bun.lock, and llms.txt / llms-full.txt / context.md
# (scripts/agent compile:ai). Release
# workflows call this inside their version-bump commit step so the bump and
# its derived files land in the same commit; otherwise CI's clean-worktree audits
# (Audit SDK Parity, Test Agent Scripts) fail on every later PR.
# Requires node, python3, and bun on PATH.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

cd "$REPO_ROOT"

bun install --frozen-lockfile --ignore-scripts
./scripts/sync-versions.sh
# The frozen install keeps a bumped workspace's old version; record the new one.
bun install --lockfile-only --ignore-scripts
node scripts/generate-store-registry.mjs

(cd packages/conformance && bun run generate:ids)

(cd scripts/agent && bun install --frozen-lockfile && bun run compile:ai)

git add \
  bun.lock \
  openiap-versions.json \
  packages/docs/openiap-versions.json \
  packages/apple/Sources/OpenIapGeneratedVersion.swift \
  libraries/flutter_inapp_purchase/ios/flutter_inapp_purchase/Package.swift \
  libraries/flutter_inapp_purchase/macos/flutter_inapp_purchase/Package.swift \
  libraries/crosstive-iap/modules/iap/crosstive-module.json \
  libraries/crosstive-iap/modules/iap/Package.swift \
  libraries/crosstive-iap/modules/iap/CrosstiveIap.podspec \
  libraries/maui-iap/src/OpenIap.Maui/buildTransitive/OpenIap.Maui.props \
  packages/conformance/src/spec/generated-spec.mjs \
  packages/conformance/android/src/main/kotlin/dev/hyo/openiap/conformance/ConformanceBehaviors.kt \
  packages/conformance/apple/Sources/ProviderBehaviors.swift \
  packages/docs/src/generated/store-registry.json \
  packages/docs/src/generated/version-metadata.json \
  packages/docs/public/llms.txt \
  packages/docs/public/llms-full.txt \
  knowledge/_agent-context/context.md \
  knowledge/_claude-context
