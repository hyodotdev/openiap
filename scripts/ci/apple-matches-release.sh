#!/usr/bin/env bash
# Prints true when packages/apple is the openiap-apple release that
# openiap-versions.json pins, so a build against the published package can pass.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

version="$(python3 -c 'import json; print(json.load(open("openiap-versions.json"))["apple"])')"
git fetch --quiet --no-tags --depth=1 origin "refs/tags/$version:refs/tags/$version"
# The generated versions also change with every openiap-google release.
status=0
git diff --quiet "refs/tags/$version" HEAD -- \
  packages/apple/Sources packages/apple/Package.swift \
  ':(exclude)packages/apple/Sources/OpenIapGeneratedVersion.swift' || status=$?
case $status in
  0) echo true ;;
  1)
    echo "packages/apple is ahead of openiap-apple $version" >&2
    echo false
    ;;
  # Git failed, so nothing was compared.
  *) exit "$status" ;;
esac
