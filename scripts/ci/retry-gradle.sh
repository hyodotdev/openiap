#!/usr/bin/env bash

# Retry Gradle only when its output matches a transient dependency-network
# failure. Deterministic compile and test failures must remain single-attempt
# failures so CI feedback is not delayed or obscured.

set -u -o pipefail

readonly max_attempts="${GRADLE_NETWORK_RETRY_ATTEMPTS:-3}"
readonly base_delay_seconds="${GRADLE_NETWORK_RETRY_DELAY_SECONDS:-10}"
# Maven Central rate-limits bursts of hosted runners for longer than the base
# delay, so a 429 waits this long per attempt instead.
readonly rate_limit_delay_seconds="${GRADLE_NETWORK_RETRY_RATE_LIMIT_DELAY_SECONDS:-60}"
readonly rate_limit_pattern='(status code|http response code)[^0-9]*429|too many requests'
readonly retryable_http_status='408|425|429|500|502|503|504|520|522|523|524'
readonly fetch_pattern='could not (get|head|download).*https?://'
readonly transient_transport_pattern='read timed out|connect timed out|connection timed out|connection reset|connection refused|could not resolve host|temporary failure in name resolution|name or service not known|network is unreachable|remote host terminated the handshake|tls handshake timeout|(http response code|status code)[^0-9]*('"$retryable_http_status"')|bad gateway|service unavailable|gateway time-?out'
# The wrapper fetches the distribution before Gradle exists, so its failures
# carry none of the paired "could not get ... <cause>" lines above. Every
# alternative stays anchored to the main thread dying: a Gradle test JVM prints
# its exceptions from a worker thread, so build output cannot reach these.
# A checksum mismatch is deliberately absent — the wrapper reports it as
# possible tampering, and retrying that would be wrong.
readonly wrapper_download_pattern='exception in thread "main" java\.((lang\.runtimeexception|io\.ioexception): downloading from .* failed|io\.ioexception: server returned http response code[^0-9]*('"$retryable_http_status"') for url|net\.(sockettimeout|unknownhost|connect|socket)exception)'

has_wrapper_download_failure() {
  grep -qiE "$wrapper_download_pattern" "$1"
}

# AGP can leave an incomplete NDK after its first-use download fails.
readonly sdk_install_pattern='failed to install the following (android )?sdk components'

has_sdk_install_failure() {
  grep -qiE "$sdk_install_pattern" "$1"
}

# An unresolved plugin prints no network cause, and a wrong version reads the
# same, so retry only when a plugin repository does serve that marker POM. A
# build that omits the repository serving it costs two short retries.
readonly plugin_repositories="${GRADLE_NETWORK_RETRY_PLUGIN_REPOSITORIES:-https://plugins.gradle.org/m2 https://repo1.maven.org/maven2 https://dl.google.com/dl/android/maven2}"

has_published_unresolved_plugin() {
  local coordinate group artifact version repository
  coordinate="$(grep -oiE "could not resolve plugin artifact '[A-Za-z0-9._-]+:[A-Za-z0-9._-]+:[A-Za-z0-9._+-]+'" "$1" |
    head -n 1 | sed -E "s/.*artifact '([^']+)'/\1/")"
  [[ -n "$coordinate" ]] || return 1
  IFS=: read -r group artifact version <<<"$coordinate"
  for repository in $plugin_repositories; do
    if curl -fsSIL --max-time 10 \
      "$repository/${group//.//}/$artifact/$version/$artifact-$version.pom" >/dev/null 2>&1; then
      return 0
    fi
  done
  return 1
}

# Robolectric downloads its Android runtime inside the test JVM, and Gradle
# prints only the exception classes: no URL, no status.
has_robolectric_download_failure() {
  awk '
    /java\.lang\.AssertionError at MavenArtifactFetcher\.java/ { remaining = 3; next }
    remaining-- > 0 && /Caused by: (java\.io\.IOException|java\.net\.[A-Za-z]+Exception|javax\.net\.ssl\.[A-Za-z]+Exception) at / { found = 1; exit }
    END { exit found ? 0 : 1 }
  ' "$1"
}

has_retryable_dependency_failure() {
  awk \
    -v fetch_pattern="$fetch_pattern" \
    -v transport_pattern="$transient_transport_pattern" \
    '
      BEGIN {
        remaining_lines = 0
        matched = 0
      }

      {
        line = tolower($0)

        if (line ~ fetch_pattern) {
          # Gradle commonly nests "Could not get resource", "Could not GET",
          # and the transport cause on adjacent indented lines. A short
          # window keeps unrelated test output from satisfying both halves.
          remaining_lines = 5
        }

        if (remaining_lines > 0 && line ~ transport_pattern) {
          matched = 1
          exit
        }

        if (remaining_lines > 0) {
          remaining_lines -= 1
        }
      }

      END {
        exit matched ? 0 : 1
      }
    ' \
    "$1"
}

if ! [[ "$max_attempts" =~ ^[1-9][0-9]*$ ]]; then
  echo "GRADLE_NETWORK_RETRY_ATTEMPTS must be a positive integer" >&2
  exit 2
fi

if ! [[ "$base_delay_seconds" =~ ^[0-9]+$ ]]; then
  echo "GRADLE_NETWORK_RETRY_DELAY_SECONDS must be a non-negative integer" >&2
  exit 2
fi

if ! [[ "$rate_limit_delay_seconds" =~ ^[0-9]+$ ]]; then
  echo "GRADLE_NETWORK_RETRY_RATE_LIMIT_DELAY_SECONDS must be a non-negative integer" >&2
  exit 2
fi

if [[ "${1:-}" == "--" ]]; then
  shift
fi

if [[ "$#" -eq 0 ]]; then
  echo "Usage: retry-gradle.sh [--] <gradle-command> [args...]" >&2
  exit 2
fi

retry_log="$(mktemp "${TMPDIR:-/tmp}/openiap-gradle-retry.XXXXXX")"
trap 'rm -f -- "$retry_log"' EXIT

# Only the isolated hosted matrix may claim its initially absent NDK slot.
ndk_dir=""
ndk_version="${GRADLE_NETWORK_RETRY_NDK_VERSION:-}"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ "${GITHUB_ACTIONS:-}" == "true" &&
  "${RUNNER_ENVIRONMENT:-}" == "github-hosted" &&
  "${RUNNER_OS:-}" == "Linux" &&
  "$ndk_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && -d "$sdk" ]]; then
  sdk_root="$(cd -P -- "$sdk" && pwd)" || exit 2
  candidate="$sdk_root/ndk/$ndk_version"
  if [[ ! -L "$sdk_root/ndk" && ! -e "$candidate" && ! -L "$candidate" ]]; then
    ndk_dir="$candidate"
  fi
fi

for ((attempt = 1; attempt <= max_attempts; attempt += 1)); do
  : >"$retry_log"
  "$@" 2>&1 | tee "$retry_log"
  command_status="${PIPESTATUS[0]}"

  if [[ "$command_status" -eq 0 ]]; then
    exit 0
  fi

  if [[ "$attempt" -eq "$max_attempts" ]]; then
    exit "$command_status"
  fi

  if ! has_retryable_dependency_failure "$retry_log" &&
    ! has_wrapper_download_failure "$retry_log" &&
    ! has_sdk_install_failure "$retry_log" &&
    ! has_robolectric_download_failure "$retry_log" &&
    ! has_published_unresolved_plugin "$retry_log"; then
    echo "Gradle failed without a recognized transient network error; not retrying." >&2
    exit "$command_status"
  fi

  if [[ -n "$ndk_dir" ]] && has_sdk_install_failure "$retry_log" &&
    grep -qF "ndk;$ndk_version " "$retry_log" &&
    [[ "$(cd -P -- "$sdk" 2>/dev/null && pwd)" == "$sdk_root" &&
      ! -L "$sdk_root/ndk" && -d "$ndk_dir" && ! -L "$ndk_dir" &&
      ! -e "$ndk_dir/source.properties" && ! -L "$ndk_dir/source.properties" ]]; then
    if ! rm -rf -- "$ndk_dir"; then
      echo "Could not remove the job-created incomplete NDK; not retrying." >&2
      exit "$command_status"
    fi
    echo "Removed job-created incomplete NDK $ndk_version before retry." >&2
    ndk_dir=""
  fi

  delay_seconds="$((base_delay_seconds * attempt))"
  # Robolectric hides the status, and Maven Central's is usually a 429.
  if grep -qiE "$rate_limit_pattern" "$retry_log" ||
    has_robolectric_download_failure "$retry_log"; then
    delay_seconds="$((rate_limit_delay_seconds * attempt))"
    # Read by maven-central-mirror.init.gradle; a plain retry asks Central again.
    export OPENIAP_GRADLE_REFRESH_DEPENDENCIES=true
  fi
  echo "Transient Gradle dependency-network failure detected (attempt $attempt/$max_attempts)." >&2
  echo "Retrying in ${delay_seconds}s..." >&2
  sleep "$delay_seconds"
done
