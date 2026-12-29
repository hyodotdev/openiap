#!/usr/bin/env bash
# Prints true when packages/apple is the openiap-apple release that
# openiap-versions.json pins, so a build against the published package can pass.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

version="$(python3 -c 'import json; print(json.load(open("openiap-versions.json"))["apple"])')"
git fetch --quiet --no-tags --depth=1 origin "refs/tags/$version:refs/tags/$version"
# The generated versions also change with every openiap-google release.
if git diff --quiet "refs/tags/$version" HEAD -- \
  packages/apple/Sources packages/apple/Package.swift \
  ':(exclude)packages/apple/Sources/OpenIapGeneratedVersion.swift'; then
  echo true
else
  echo "packages/apple is ahead of openiap-apple $version" >&2
  echo false
fi
