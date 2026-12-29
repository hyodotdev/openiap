---
name: e2e-tests
description: Run device-backed OpenIAP regression across native packages and framework examples using real devices and store accounts. Use when the user asks for e2e tests, device testing, store purchase-flow verification, or a full PR regression on hardware.
---

# E2E Tests — Device-Backed OpenIAP Regression

Run this when a PR or release candidate needs real-device regression across
OpenIAP native packages and framework examples.

For a parallel run, split the matrix instead: `/e2e-tests-google` takes
Play, Amazon, Horizon, and VegaOS; `/e2e-tests-apple` takes iOS. Both read
this file as the row authority.

## Scope

Use the narrowest scope that satisfies the request, but broaden when native
build configuration, dependency placement, config plugins, package manifests,
or store-specific behavior changed.

- **Full PR regression**: package checks, native package flavor checks, and
  every supported library row in the matrix below. Do not stop after
  React Native and Expo unless the user explicitly narrows the scope.
- **Build-only regression**: all relevant compile/build commands, no purchase
  dialogs. Clearly report that purchase flows were not exercised.
- **Store-flow regression**: build/install each requested target, then verify
  product fetch, purchase, finish/consume, restore/get available purchases, and
  cancel/error handling where the example UI exposes them.
- **Vega/FireOS dependency regression**: run normal Expo/RN iOS and Android
  builds first, then FireOS/Amazon and Vega builds. This catches accidental
  Kepler dependency leakage.

### Example apps are the device test surface

Follow the shared [example acceptance requirements](../../knowledge/internal/04-platform-packages.md#shared-example-acceptance)
for all native and framework device rows.

## Full Regression Matrix

When `e2e-tests` is requested without a narrower scope, run every applicable
row and report every unavailable row as `BLOCKED` or `UNSUPPORTED` with the
exact missing command, tool, device, or store prerequisite.

| Target                      | Android / Play      | FireOS / Amazon     | Horizon    | iOS                 | VegaOS         | Onside     |
| --------------------------- | ------------------- | ------------------- | ---------- | ------------------- | -------------- | ---------- |
| `packages/kit` local IAPKit | Martie live receipt | n/a                 | n/a        | Martie live receipt | n/a            | n/a        |
| `packages/google` native    | tests + device flow | tests + device flow | build-only | n/a                 | n/a            | n/a        |
| `packages/apple` native     | n/a                 | n/a                 | n/a        | build + tests       | n/a            | n/a        |
| `react-native-iap`          | build + device flow | build + device flow | build-only | build + device flow | RN only        | n/a        |
| `expo-iap`                  | build + device flow | build + device flow | build-only | build + device flow | Expo only      | build-only |
| `crosstive-iap`             | build + device flow | build + device flow | build-only | build + device flow | Crosstive only | n/a        |
| `flutter_inapp_purchase`    | build + device flow | build + device flow | build-only | build + device flow | n/a            | n/a        |
| `kmp-iap`                   | build + device flow | build + device flow | build-only | build + device flow | n/a            | n/a        |
| `maui-iap`                  | build + device flow | build + device flow | build-only | build + device flow | n/a            | n/a        |
| `godot-iap`                 | build + device flow | build + device flow | build-only | build + device flow | n/a            | n/a        |

Notes:

- **An Amazon device flow under App Tester does not prove the live Appstore.**
  App Tester answers over its own service intents and never goes through the
  SDK's in-process foreground task pipeline, which is what launches the
  Appstore's purchase Activity on the live store (issue #460). When an Amazon
  change touches connection, listener registration, or the purchase request,
  run one purchase through Live App Testing and confirm the
  `START u0 ... com.amazon.mas.client.iap.purchase.PurchaseActivity` line (tag
  `ActivityManager` on Fire OS 7, `ActivityTaskManager` on Fire OS 8).
  `adb logcat -s Kiwi` shows the SDK's own log (verified on a debug build):
  `No UI visible to execute task` means the SDK inside the app is holding the
  Appstore's purchase Intent until it sees the host Activity resume.
- **Gate the registration order on every Amazon change.** The symptom needs a
  store install; its cause does not.
  `scripts/verify-amazon-registration-order.sh <serial> [package]` cold-starts
  the app and fails unless the provider registered before the first Activity
  resume — no purchase, store install or Amazon account. Exit 0 pass, 1 fail;
  pass the package for an example other than `dev.hyo.martie`. Use a debug
  build: R8 can strip the log line it asserts on. Run it before the Live App
  Testing pass, not instead of it.
- VegaOS is required only for `react-native-iap`, `expo-iap`, and `crosstive-iap`.
- Horizon is build-only unless the user explicitly provides a Horizon device and
  the library has a runnable Horizon example.
- **A connected Quest never needs to be worn.** `screencap` and plain `scrcpy`
  return black because Quest blocks capture of the VR compositor, which means
  display 0 is the wrong target, not that the device is undriveable. Hold a
  virtual display with the app on it:
  `scrcpy -s "$QUEST_SERIAL" --new-display=1080x1920/320 --start-app=dev.hyo.martie --no-audio --no-playback --record=hold.mp4`
  (scrcpy needs a sink, so keep `--record`; the log prints `New display ... (id=N)`,
  and the display dies with the process). Screenshot it with a second short
  `scrcpy --display-id=N --record=x.mp4 --time-limit=3` plus
  `ffmpeg -sseof -0.6 -i x.mp4 -frames:v 1 out.png` — `screencap -d N` is ignored
  and still returns display 0. Tap the app with `adb shell input -d N tap X Y`,
  1:1 with the captured frame.
- The Horizon purchase dialog is `com.oculus.store/.IAPActivity` on **display 0**,
  so it never appears on the virtual display. Read its buttons with
  `adb shell uiautomator dump /sdcard/ui.xml`, pull and parse the node `bounds`,
  then `adb shell input -d 0 tap` the centre of `Confirm`. Apply the
  [Horizon payment gate](#horizon-test-accounts-and-payments) before confirming.
- An idle, unworn Quest can raise the VR keyguard profile picker
  (`com.oculus.os.vrlockscreen`) over display 0 and hide the checkout dialog.
  The checkout then times out after 30 s (`launchCheckoutFlow` statusCode 1,
  client code 6), and every later IAP call in that process times out too. It
  looks like a store outage but is not one. Before each checkout, dump display
  0 with `adb -s "$HORIZON_SERIAL" shell uiautomator dump /sdcard/ui.xml`, run
  `adb -s "$HORIZON_SERIAL" pull /sdcard/ui.xml .`, and parse `./ui.xml`. If
  the picker shows, find the active user
  with `adb -s "$HORIZON_SERIAL" shell am get-current-user` and
  `adb -s "$HORIZON_SERIAL" shell pm list users`, and tap only that user's
  tile, matched by its content-desc, at the centre of its `bounds` with
  `adb -s "$HORIZON_SERIAL" shell input -d 0 tap`: another tile starts a
  profile switch that needs device authentication. If no
  tile clearly matches the active user, stop and report the row BLOCKED. BACK
  does not dismiss the picker. Dump display 0 again: a checkout dialog from an
  earlier, timed-out attempt can still be open with its Confirm button, even
  after the app restarts, so tap its `Close` button (or BACK) without
  confirming. After a timed-out checkout, force-stop and relaunch the app
  before trying again. A checkout that timed out after Confirm may still have
  completed: relaunch, let the example's recovery verify and consume the
  pending purchase, and never tap Confirm a second time for that example.
- Onside is Expo-only and build-only; do not require Onside purchase approval.
- Every framework must appear in the final report for FireOS and Horizon. Do
  not count the Play build as FireOS or Horizon coverage; each row's store line
  (`## Android Store Selection`) names the store its build linked.
- The local IAPKit row uses the React Native or Expo example whose application
  id / bundle id is `dev.hyo.martie`. It is a live sandbox receipt vertical,
  never a placeholder-receipt CI smoke.

## Rules

- Check `git status --short --branch` before changes. Do not revert user
  changes.
- Do not report a platform as green without a passing command or a concrete
  manual-device result.
- If a build fails, fix it and rerun the failing command plus the adjacent
  platform command that could regress.
- Use connected physical devices when available and record serials/UDIDs.
- Approve sandbox/test purchase dialogs only when the current user request
  explicitly authorizes purchase approval.
- Treat missing store account, catalog, entitlement, tester app, or device
  connectivity as blocked, not passed.
- For VegaOS, source `~/vega/env` before invoking `vega` when present.
- For VegaOS, `vega exec vda devices -l` is transport visibility only. Treat
  `kepler device list` or `vega device list` as the install/launch source of
  truth because plain VDA can also list Android and FireOS devices.
- For VegaOS, drive the remote and take purchase evidence as the VegaOS notes
  in `.codex/skills/e2e-matrix-runner/SKILL.md` describe.
- For Expo Vega, verify normal Expo iOS/Android manifests do not require
  Vega-only dependencies unless `amazon.vegaOS=true` or a generated Vega temp
  target requires them.
- For React Native Vega, remember there is no Expo config plugin. RN users need
  a Vega-only target/package manifest; normal iOS/Android manifests must not
  require Kepler packages.

## Local (IAPKit) Receipt Vertical

Run this row as part of every full E2E regression. When the request is narrowed
to IAPKit, run this row plus the focused package/example checks that support it;
do not rerun unrelated framework/store rows.

Read the "Device and Workspace State That Silently Breaks a Row" section of
`.codex/skills/iapkit-e2e-martie/SKILL.md` first. A leftover store flavor in the
generated Android project, a leftover iOS scene session from another app sharing
the bundle id, and prebuilt React Native each break a row in a way that looks
like a store or account failure.

Prerequisites:

- A connected iPhone or Google Play-capable Android phone with a sandbox/tester
  account and the `dev.hyo.martie` catalog.
- For Google Play, the purchasing Google Account must be a Play Console license
  tester. Confirm the purchase sheet shows a test purchase and test payment
  instrument; TestFlight and Apple's Sandbox Apple Account do not configure
  Android. A matching-package debug build may be side-loaded for a license
  tester, or use the opted-in Play test-track build.
- A valid API key issued by the same real Martie Convex deployment that the
  local server will use. Never use the placeholder smoke URL for a receipt.
- A device-reachable local URL. For Android over USB, reuse an existing
  `tcp:3100` reverse mapping or create one with the ownership-tracking snippet
  below, then use `http://127.0.0.1:3100`. For a physical iPhone, use the Mac's
  current LAN IP, for example `http://192.168.0.4:3100`; do not use iPhone
  localhost.

Before adding an Android reverse rule, record whether the exact mapping already
exists. Keep `IAPKIT_REVERSE_CREATED` in the shell that will perform cleanup:

```bash
existing_reverse_rules="$(adb -s "$ANDROID_SERIAL" reverse --list)"
IAPKIT_REVERSE_BLOCKED=0
if printf '%s\n' "$existing_reverse_rules" | \
  grep -Eq '(^|[[:space:]])tcp:3100[[:space:]]+tcp:3100($|[[:space:]])'; then
  IAPKIT_REVERSE_CREATED=0
elif adb -s "$ANDROID_SERIAL" reverse --no-rebind tcp:3100 tcp:3100; then
  IAPKIT_REVERSE_CREATED=1
else
  IAPKIT_REVERSE_CREATED=0
  IAPKIT_REVERSE_BLOCKED=1
  echo 'BLOCKED: could not create tcp:3100 reverse mapping without rebinding' >&2
fi
if [ "$IAPKIT_REVERSE_BLOCKED" != "0" ]; then
  exit 1
fi
```

If `--no-rebind` fails, stop this row as `BLOCKED` or select a different free
port. Do not overwrite the existing mapping.

Build and start the compiled IAPKit server by following the "Make the Local
Server Reachable" section of `.codex/skills/iapkit-e2e-martie/SKILL.md`,
including its secret capture and `/health` check.

Configure and rebuild one Martie example. React Native reads
`IAPKIT_API_KEY` / `IAPKIT_BASE_URL`; Expo reads
`EXPO_PUBLIC_IAPKIT_API_KEY` / `EXPO_PUBLIC_IAPKIT_BASE_URL`. The URL must be
the device-reachable local origin above, without `/v1/purchase/verify`.

On the example purchase screen, choose **Local (IAPKit)**, not **Local
(Device)** or hosted **IAPKit**. Fetch the Martie catalog, buy a visible
consumable or subscription, and approve the sandbox dialog only when
authorized. Before the purchase, capture a redacted same-deployment Convex
snapshot for the Martie project, application id, store, and SKU: matching
logical-row count, latest purchase time, and applicable aggregate/entitlement
state. Require all of the following before PASS:

1. The example receives the purchase token/JWS and calls
   `verifyPurchaseWithProvider({ provider: 'iapkit' })` with the local
   `baseUrl`.
2. The local server emits a matching structured `verify_request` line for
   `POST /v1/purchase/verify`, including a correlation id, the expected store,
   HTTP 200, and `isValid: true`.
3. The app displays/logs `isValid: true` and the expected IAPKit state/store,
   then successfully finishes or consumes the transaction.
4. The purchases view backed by that same Martie Convex deployment has exactly
   one canonical logical row for the transaction, with matching project,
   application id, store/platform, SKU, sandbox/test environment, validity,
   purchase state, and purchase time. Use the Dev Convex Data view for a Dev
   deployment; do not look for Dev rows in the production-backed hosted UI.
5. The before/after delta is exact: purchase/order aggregates advance once,
   entitlement or subscription state changes only when the product type
   requires it, and a consumable does not gain a durable entitlement.
6. No duplicate row exists for the logical transaction identity. Run the
   purchase-save idempotency and replay-guard integration tests on the same
   revision. If the example safely retains the same receipt in memory before
   finishing, reverify it once and require the same row and unchanged
   aggregate; never persist plaintext receipt material just to replay it.

When nobody can answer the store's password prompt, a recovered receipt
stands in for the new purchase. This is an unfinished sandbox transaction from
an earlier run that the example verifies through the local server on launch.
It passes when it meets checks 1–6 on the revision under test, measured
against a snapshot taken before that launch. Report it as recovered, and never
leave a transaction unfinished on purpose to create one.

If the device, sandbox account, Martie catalog, API key, Convex deployment, or
purchase approval is unavailable, report this row as `BLOCKED` with that exact
prerequisite. A server health check, build, mocked receipt, or HTTP 400 route
probe does not count as a live receipt PASS. A purchase row written to a
different Convex deployment is also a failure.

Always after the row, including `PASS`, `FAIL`, or `BLOCKED`, stop the log
streams, and the local server when this run started it. Remove the reverse rule
only when this run created it:

```bash
if [ "${IAPKIT_REVERSE_CREATED:-0}" = "1" ]; then
  current_reverse_rules="$(adb -s "$ANDROID_SERIAL" reverse --list 2>/dev/null)"
  if printf '%s\n' "$current_reverse_rules" | \
    grep -Eq '(^|[[:space:]])tcp:3100[[:space:]]+tcp:3100($|[[:space:]])'; then
    adb -s "$ANDROID_SERIAL" reverse --remove tcp:3100
  else
    echo 'SKIP: tcp:3100 reverse mapping changed before cleanup' >&2
  fi
fi
```

Leave reused and unrelated reverse rules, project credentials, and products
unchanged.

## Preflight

Run from the repo root:

```bash
git status --short --branch
git branch --show-current
git log --oneline --decorate -5
if command -v adb >/dev/null 2>&1; then
  adb devices -l
else
  echo "adb: not found"
fi
if command -v xcrun >/dev/null 2>&1; then
  xcrun devicectl list devices
else
  echo "xcrun: not found"
fi
if [ -f "$HOME/vega/env" ]; then source "$HOME/vega/env"; fi
if command -v vega >/dev/null 2>&1; then
  vega -v --json
  vega exec vda devices -l
  vega device list || true
  if command -v kepler >/dev/null 2>&1; then
    kepler --version
    kepler device list || true
  fi
else
  echo "vega: not found"
fi
node -v
bun -v
PATH="$HOME/.bun/bin:$PATH" bun -v
(cd libraries/react-native-iap && yarn -v)
java -version
if command -v flutter >/dev/null 2>&1; then
  flutter --version
else
  echo "flutter: not found"
fi
if command -v dotnet >/dev/null 2>&1; then
  dotnet --info
else
  echo "dotnet: not found"
fi
if command -v godot >/dev/null 2>&1; then
  godot --version
else
  echo "godot: not found"
fi
if command -v xcodebuild >/dev/null 2>&1; then
  xcodebuild -version
else
  echo "xcodebuild: not found"
fi
```

If the repo expects the bundled Bun version, prefer this from the repo root:

```bash
PATH="$HOME/.bun/bin:$PATH" bun run audit:parity
```

## VegaOS Device Checks

Run this before any Vega build/install claim:

```bash
if [ -f "$HOME/vega/env" ]; then source "$HOME/vega/env"; fi
vega exec vda start-server
vega exec vda devices -l
kepler device list || vega device list
: "${VEGA_DEVICE_ID:?Set VEGA_DEVICE_ID from kepler/vega device list}"
kepler device info -d "$VEGA_DEVICE_ID"
kepler device installed-packages -d "$VEGA_DEVICE_ID" | grep -E \
  'dev\.hyo\.openiap|dev\.hyo\.martie|com\.amazonappstore\.iap\.tester|com\.amazon\.iap\.core'
kepler device installed-apps -d "$VEGA_DEVICE_ID" | grep -E \
  'dev\.hyo\.openiap|dev\.hyo\.martie|com\.amazonappstore\.iap\.tester|com\.amazon\.iap\.tester'
```

USB and TCP/IP setup:

```bash
# USB mode should make the Fire TV / VegaOS device appear in both commands.
vega exec vda devices -l
kepler device list || vega device list

# TCP/IP mode uses the device IP as the VDA device id after connect.
# Use -s only when multiple VDA devices are attached over USB.
vega exec vda -s "$VEGA_DEVICE_ID" tcpip 5555
vega exec vda connect "$VEGA_DEVICE_HOST:5555"
vega exec vda devices -l
kepler device list || vega device list
```

Screen capture does not work on VegaOS: `screenshooter` fails with
`creating a buffer file ... Permission denied`, and `screencap` and `scrcpy`
are Android tools. Record app state with:

```bash
kepler device running-apps -d "$VEGA_DEVICE_ID"
kepler device is-app-running -d "$VEGA_DEVICE_ID" -a dev.hyo.openiap.expo.example.main
kepler device is-app-running -d "$VEGA_DEVICE_ID" -a dev.hyo.openiap.rniap.example.main
kepler device start-log-stream -d "$VEGA_DEVICE_ID"
```

Install through the example's `run:vega:firetv` script, as the framework rows
below do, with `Release` for a purchase: the device kills the Debug package for
memory during checkout. The script pushes the App Tester catalog and the
sandbox config with the package. A bare `kepler device install-app` leaves the
app on the live store with no products (log: `IAP config file not present`).

The script copies those two files through `vega device copy-to`, which can
stall; it then stops with `spawnSync vega ETIMEDOUT` after 60 seconds. Push
them directly from the example root and install the package by hand as shown
below. Any package installed by hand needs the same two pushes (React Native's
app id is `dev.hyo.openiap.rniap.example.main`):

```bash
vega exec vda -s "$VEGA_DEVICE_ID" shell mkdir -p \
  /tmp/scratch/com.amazonappstore.iap.tester \
  /tmp/scratch/dev.hyo.openiap.expo.example.main
vega exec vda -s "$VEGA_DEVICE_ID" push amazon.sdktester.json \
  /tmp/scratch/com.amazonappstore.iap.tester/amazon.sdktester.json
vega exec vda -s "$VEGA_DEVICE_ID" push amazon.config.json \
  /tmp/scratch/dev.hyo.openiap.expo.example.main/amazon.config.json
```

If Vega install hangs or fails, keep build and install results separate:

```bash
kepler device install-app \
  -d "$VEGA_DEVICE_ID" \
  --packagePath build/armv7-debug/expoiapvegaexample_armv7.vpkg
kepler device installed-packages -d "$VEGA_DEVICE_ID" | grep 'dev.hyo.openiap'
tail -n 120 "$HOME/vega/sdk/vega-sdk/main/0.22.6759/logs/error-$(date +%F).log"
```

If `install-app` or synchronous `vpm install` returns `Internal Error` while
`vpm print --manifest` still works, inspect and cancel only the stale OpenIAP
install tokens, then retry with async high-priority install:

```bash
vega exec vda -s "$VEGA_DEVICE_ID" shell vpm query-installs | grep openiap
vega exec vda -s "$VEGA_DEVICE_ID" shell vpm cancel-download "$OPENIAP_INSTALL_TOKEN" --timeout=5
vega exec vda -s "$VEGA_DEVICE_ID" push \
  build/armv7-debug/expoiapvegaexample_armv7.vpkg \
  /tmp/expoiapvegaexample_armv7.vpkg
vega exec vda -s "$VEGA_DEVICE_ID" shell vpm install-async \
  /tmp/expoiapvegaexample_armv7.vpkg \
  --token=openiap_expo_$(date +%s) \
  --timeout=60 \
  --high-priority \
  --force \
  --update-max-timeout=5 \
  --terminate-on-max-timeout
```

Report `vpm install` internal errors, App Tester scratch permission errors, or
missing package rows as install failures, not build failures.

## Android Store Selection

A debug build links the store of the adb device `ANDROID_SERIAL` names: a
Quest links Horizon, a Fire device Amazon, anything else Play. With several
devices attached and no `ANDROID_SERIAL`, it links Play. So every Android row
below checks its serial first (`ANDROID_SERIAL` for Play, `FIREOS_SERIAL`,
`HORIZON_SERIAL`), builds with `ANDROID_SERIAL` set to it, and greps the build
output for `openiap: store=<store> (source=device;` before installing. Export
`ANDROID_SERIAL`; a build cannot see an unexported shell variable. Godot
prints the line with a `[GodotIap]` prefix.

A row that must build with no device attached skips the serial check, pins the
store, and expects `source=explicit` instead: prefix the build with
`ORG_GRADLE_PROJECT_openiapStore=<store>`, replacing any `ANDROID_SERIAL=...`
prefix (MAUI: `-p:OpenIapStore=<store>`; Godot: `openiap/android_store`).
`source=explicit` on a device row means a leftover pin, such as an exported
`ORG_GRADLE_PROJECT_openiapStore`, or an `openiapStore` line or
`horizonEnabled` / `fireOsEnabled` flag in a reused `android/gradle.properties`.
Remove it and rebuild. KMP and the `packages/google` Example take the store
from the flavor in the task name, such as `assembleAmazonDebug`, and print no
store line.

## Package-Level Checks

Google Android package:

```bash
cd packages/google
./gradlew :openiap:compilePlayDebugKotlin \
  :openiap:compileHorizonDebugKotlin \
  :openiap:compileAmazonDebugKotlin \
  :Example:compileAmazonDebugKotlin \
  :Example:compileHorizonDebugKotlin \
  :Example:compilePlayDebugKotlin \
  :openiap:test
```

Then the Example app on each store device. The flavor in the task name picks
the store (there is no `installDebug`), and `ANDROID_SERIAL` picks the device;
without it, Gradle installs on every attached device. Skip the Horizon lines
when no Quest is attached.

```bash
cd packages/google
: "${ANDROID_SERIAL:?Set ANDROID_SERIAL to the target Android device serial}"
./gradlew :Example:installPlayDebug
adb -s "$ANDROID_SERIAL" shell am start -n dev.hyo.martie/.MainActivity
: "${FIREOS_SERIAL:?Set FIREOS_SERIAL to the target FireOS device serial}"
ANDROID_SERIAL="$FIREOS_SERIAL" ./gradlew :Example:installAmazonDebug
adb -s "$FIREOS_SERIAL" shell am start -n dev.hyo.martie/.MainActivity
: "${HORIZON_SERIAL:?Set HORIZON_SERIAL to the target Horizon device serial}"
ANDROID_SERIAL="$HORIZON_SERIAL" ./gradlew :Example:installHorizonDebug
adb -s "$HORIZON_SERIAL" shell am start -n dev.hyo.martie/.MainActivity
```

Apple package:

```bash
cd packages/apple
swift build
swift test
# Required when iOS native packaging/bindings changed or MAUI/Godot iOS rows
# consume the xcframework.
bash scripts/build-xcframework.sh
```

Docs and parity when docs, API surface, generated types, examples, or package
parity changed:

```bash
# Run from the repo root.
PATH="$HOME/.bun/bin:$PATH" bun audit:docs
PATH="$HOME/.bun/bin:$PATH" bun audit:parity
```

## Expo Checks

Library and plugin:

```bash
cd libraries/expo-iap
bun run lint:tsc
cd plugin
bunx jest --runInBand
```

Example tests, normal Android build, and launch smoke:

```bash
cd libraries/expo-iap/example
bun run test --runInBand
# If Expo config, plugin, or native dependency wiring changed, run
# `bunx expo prebuild --platform android --clean` instead.
test -d android || bunx expo prebuild --platform android
cd android
: "${ANDROID_SERIAL:?Set ANDROID_SERIAL to the target Android device serial}"
build_log="$(./gradlew :app:assembleDebug)"
printf '%s\n' "$build_log" | grep -F 'openiap: store=play (source=device;'
# Build-only regression can stop here.
adb -s "$ANDROID_SERIAL" install -r app/build/outputs/apk/debug/app-debug.apk
adb -s "$ANDROID_SERIAL" shell monkey -p dev.hyo.martie 1
```

Normal iOS physical-device build and launch smoke:

```bash
cd libraries/expo-iap/example
: "${IOS_UDID:?Set IOS_UDID to the target iOS device UDID}"
: "${TEAM_ID:?Set TEAM_ID to the Apple development team ID}"
# A Podfile generated before the local OpenIAP wiring builds the published
# package and fails on newer symbols (`has no member ...`). Regenerate it.
grep -Fq "ENV['OPENIAP_APPLE_PATH']" ios/Podfile || {
  bunx expo prebuild --platform ios --clean
  bunx pod-install ios
}
xcodebuild \
  -workspace ios/expoiapexample.xcworkspace \
  -configuration Debug \
  -scheme ExpoIAPExample \
  -destination "id=$IOS_UDID" \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  -derivedDataPath build/DerivedData \
  -allowProvisioningUpdates \
  -allowProvisioningDeviceRegistration
# Build-only regression can stop here.
xcrun devicectl device install app \
  --device "$IOS_UDID" \
  build/DerivedData/Build/Products/Debug-iphoneos/ExpoIAPExample.app
xcrun devicectl device process launch \
  --device "$IOS_UDID" \
  dev.hyo.martie
```

FireOS/Amazon Android path:

```bash
cd libraries/expo-iap/example
bunx expo prebuild --platform android --clean
cd android
: "${FIREOS_SERIAL:?Set FIREOS_SERIAL to the target FireOS device serial}"
# dependencyInsight shares the debug build's invocation: on its own it is not a
# debug build, so it would not follow the device.
build_log="$(ANDROID_SERIAL="$FIREOS_SERIAL" ./gradlew :app:assembleDebug \
  :app:dependencyInsight --configuration debugRuntimeClasspath \
  --dependency openiap-google)"
printf '%s\n' "$build_log" | grep -F 'openiap: store=amazon (source=device;'
printf '%s\n' "$build_log" | grep -F 'Variant amazonDebugRuntimeElements'
printf '%s\n' "$build_log" | \
  grep -E 'ProductFlavor:platform[[:space:]]+\| amazon'
# Build-only regression can stop here.
adb -s "$FIREOS_SERIAL" install -r app/build/outputs/apk/debug/app-debug.apk
adb -s "$FIREOS_SERIAL" shell monkey -p dev.hyo.martie 1
```

Horizon Android build and optional device path:

```bash
cd libraries/expo-iap/example
bunx expo prebuild --platform android --clean
cd android
: "${HORIZON_SERIAL:?Set HORIZON_SERIAL to the target Horizon device serial}"
build_log="$(ANDROID_SERIAL="$HORIZON_SERIAL" ./gradlew :app:assembleDebug \
  :app:dependencyInsight --configuration debugRuntimeClasspath \
  --dependency openiap-google)"
printf '%s\n' "$build_log" | grep -F 'openiap: store=horizon (source=device;'
printf '%s\n' "$build_log" | grep -F 'Variant horizonDebugRuntimeElements'
printf '%s\n' "$build_log" | \
  grep -E 'ProductFlavor:platform[[:space:]]+\| horizon'
# Build-only regression can stop here.
adb -s "$HORIZON_SERIAL" install -r app/build/outputs/apk/debug/app-debug.apk
adb -s "$HORIZON_SERIAL" shell monkey -p dev.hyo.martie 1
```

No Quest attached: this row is build-only. Skip the serial check and the
install, build with `ORG_GRADLE_PROJECT_openiapStore=horizon` in place of
`ANDROID_SERIAL="$HORIZON_SERIAL"`, and expect `source=explicit`.

Onside iOS build-only path:

```bash
cd libraries/expo-iap/example
EXPO_IAP_ONSIDE=1 bunx expo prebuild --platform ios --clean
bunx pod-install ios
grep -F "ENV['EXPO_IAP_ONSIDE'] = '1'" ios/Podfile
grep -F 'OnsideKit' ios/Podfile.lock
plutil -p ios/ExpoIAPExample/Info.plist | grep -F 'onside'
plutil -p ios/ExpoIAPExample/Info.plist | grep -F 'dev.hyo.martie.onside-auth'
xcodebuild \
  -workspace ios/expoiapexample.xcworkspace \
  -configuration Debug \
  -scheme ExpoIAPExample \
  -destination "generic/platform=iOS" \
  -derivedDataPath ios/build-e2e-onside \
  CODE_SIGNING_ALLOWED=NO
test -f \
  ios/build-e2e-onside/Build/Products/Debug-iphoneos/ExpoIAPExample.app/Frameworks/OnsideKit.framework/OnsideKit
```

VegaOS/Kepler path:

```bash
cd libraries/expo-iap/example
if [ -f "$HOME/vega/env" ]; then source "$HOME/vega/env"; fi
bun run test:vega-config
# The build script loads Expo's normal .env chain, including ignored
# .env.local for a Debug build. Never print the embedded publishable key.
bun run build:vega:debug
bun run build:vega:release
# Build-only regression can stop here.
: "${VEGA_DEVICE_ID:?Set VEGA_DEVICE_ID to the target Vega device ID}"
VEGA_DEVICE_ID="$VEGA_DEVICE_ID" bun run run:vega:firetv Release
kepler device is-app-running \
  -d "$VEGA_DEVICE_ID" \
  -a dev.hyo.openiap.expo.example.main
```

## React Native Checks

Library:

```bash
cd libraries/react-native-iap
yarn specs
yarn lint:tsc
yarn test:library --runInBand
```

`yarn specs` regenerates the ignored Nitro bindings, so run it before every
device row. Stale bindings fail the Android build in `compileDebugKotlin` with
`overrides nothing`, and the iOS build with `cannot find type 'Nitro...'`.

Normal Android build and launch smoke:

```bash
cd libraries/react-native-iap/example/android
: "${ANDROID_SERIAL:?Set ANDROID_SERIAL to the target Android device serial}"
build_log="$(./gradlew :app:assembleDebug)"
printf '%s\n' "$build_log" | grep -F 'openiap: store=play (source=device;'
# Build-only regression can stop here.
adb -s "$ANDROID_SERIAL" install -r app/build/outputs/apk/debug/app-debug.apk
adb -s "$ANDROID_SERIAL" shell monkey -p dev.hyo.martie 1
```

FireOS/Amazon Android build and launch smoke:

```bash
cd libraries/react-native-iap/example/android
: "${FIREOS_SERIAL:?Set FIREOS_SERIAL to the target FireOS device serial}"
build_log="$(ANDROID_SERIAL="$FIREOS_SERIAL" ./gradlew :app:assembleDebug)"
printf '%s\n' "$build_log" | grep -F 'openiap: store=amazon (source=device;'
# Build-only regression can stop here.
adb -s "$FIREOS_SERIAL" install -r app/build/outputs/apk/debug/app-debug.apk
adb -s "$FIREOS_SERIAL" shell monkey -p dev.hyo.martie 1
```

Horizon Android build and optional device path:

```bash
cd libraries/react-native-iap/example/android
: "${HORIZON_SERIAL:?Set HORIZON_SERIAL to the target Horizon device serial}"
build_log="$(ANDROID_SERIAL="$HORIZON_SERIAL" ./gradlew :app:assembleDebug)"
printf '%s\n' "$build_log" | grep -F 'openiap: store=horizon (source=device;'
# Build-only regression can stop here.
adb -s "$HORIZON_SERIAL" install -r app/build/outputs/apk/debug/app-debug.apk
adb -s "$HORIZON_SERIAL" shell monkey -p dev.hyo.martie 1
```

No Quest attached: this row is build-only. Skip the serial check and the
install, build with `ORG_GRADLE_PROJECT_openiapStore=horizon` in place of
`ANDROID_SERIAL="$HORIZON_SERIAL"`, and expect `source=explicit`.

Normal iOS physical-device build and launch smoke:

```bash
cd libraries/react-native-iap/example
: "${IOS_UDID:?Set IOS_UDID to the target iOS device UDID}"
: "${TEAM_ID:?Set TEAM_ID to the Apple development team ID}"
# Refresh Pods after Nitro type generation so newly generated headers are
# linked into Pods/Headers before the physical-device build.
cd ios
bundle exec pod install
cd ..
xcodebuild \
  -workspace ios/example.xcworkspace \
  -configuration Debug \
  -scheme example \
  -destination "id=$IOS_UDID" \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  -derivedDataPath build/DerivedData \
  -allowProvisioningUpdates \
  -allowProvisioningDeviceRegistration
# Build-only regression can stop here.
xcrun devicectl device install app \
  --device "$IOS_UDID" \
  build/DerivedData/Build/Products/Debug-iphoneos/example.app
xcrun devicectl device process launch \
  --device "$IOS_UDID" \
  dev.hyo.martie
```

VegaOS/Kepler path:

```bash
cd libraries/react-native-iap/example
if [ -f "$HOME/vega/env" ]; then source "$HOME/vega/env"; fi
yarn build:vega:debug
yarn build:vega:release
# Build-only regression can stop here.
: "${VEGA_DEVICE_ID:?Set VEGA_DEVICE_ID to the target Vega device ID}"
VEGA_DEVICE_ID="$VEGA_DEVICE_ID" yarn run:vega:firetv Release
kepler device is-app-running \
  -d "$VEGA_DEVICE_ID" \
  -a dev.hyo.openiap.rniap.example.main
```

## Crosstive Checks

The example links the published openiap-google that `openiap-versions.json`
names, and the newest compatible openiap-apple, whose version is in the Xcode
build's resolved packages. Report both as `registry` and do not count this row
as coverage of unreleased native changes.

```bash
cd libraries/crosstive-iap
bun install --frozen-lockfile
bun run generate:check && bun run typecheck && bun run test
cd example
bun install --frozen-lockfile
```

Android, with `ANDROID_SERIAL` naming the Play, Fire OS, or Horizon device:

```bash
cd libraries/crosstive-iap/example
: "${ANDROID_SERIAL:?Set ANDROID_SERIAL to the target Android device serial}"
bunx crosstive build android --no-compile
cd android
build_log="$(./gradlew :app:assembleDebug)"
# Expect `store=amazon` on Fire OS and `store=horizon` on a Quest.
printf '%s\n' "$build_log" | grep -F 'openiap: store=play (source=device;'
# Build-only regression can stop here.
adb -s "$ANDROID_SERIAL" install -r app/build/outputs/apk/debug/app-debug.apk
adb -s "$ANDROID_SERIAL" shell monkey -p dev.hyo.martie 1
```

With no Quest attached, build with `ORG_GRADLE_PROJECT_openiapStore=horizon` and
no `ANDROID_SERIAL`, as in the React Native section, and expect
`openiap: store=horizon (source=explicit;`.

VegaOS/Kepler path:

```bash
cd libraries/crosstive-iap/example
if [ -f "$HOME/vega/env" ]; then source "$HOME/vega/env"; fi
bun run build:vega:debug
bun run build:vega:release
# Build-only regression can stop here.
: "${VEGA_DEVICE_ID:?Set VEGA_DEVICE_ID to the target Vega device ID}"
VEGA_DEVICE_ID="$VEGA_DEVICE_ID" bun run run:vega:firetv Release
```

iOS physical device:

```bash
cd libraries/crosstive-iap/example
: "${IOS_UDID:?Set IOS_UDID to the target iOS device UDID}"
: "${TEAM_ID:?Set TEAM_ID to the Apple development team ID}"
bunx crosstive build ios --no-compile
xcodebuild \
  -project ios/CrosstiveIapExample.xcodeproj \
  -configuration Release \
  -scheme CrosstiveIapExample \
  -destination "id=$IOS_UDID" \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  -derivedDataPath build/DerivedData \
  -allowProvisioningUpdates \
  -allowProvisioningDeviceRegistration
# Build-only regression can stop here.
xcrun devicectl device install app \
  --device "$IOS_UDID" \
  build/DerivedData/Build/Products/Release-iphoneos/CrosstiveIapExample.app
xcrun devicectl device process launch --device "$IOS_UDID" dev.hyo.martie
```

## Flutter Checks

Library and Dart tests:

```bash
cd libraries/flutter_inapp_purchase
flutter pub get
git ls-files '*.dart' | grep -v '^lib/types.dart$' | \
  xargs dart format --page-width 80 --output=none --set-exit-if-changed
flutter analyze
flutter test
```

Normal Android build and launch smoke:

```bash
cd libraries/flutter_inapp_purchase/example
flutter pub get
: "${ANDROID_SERIAL:?Set ANDROID_SERIAL to the target Android device serial}"
# The store line is logged quietly, so it shows even under Flutter's -q.
build_log="$(flutter build apk --debug)"
printf '%s\n' "$build_log" | grep -F 'openiap: store=play (source=device;'
# Build-only regression can stop here.
adb -s "$ANDROID_SERIAL" install -r build/app/outputs/flutter-apk/app-debug.apk
adb -s "$ANDROID_SERIAL" shell monkey -p dev.hyo.martie 1
```

FireOS/Amazon Android build and launch smoke:

```bash
cd libraries/flutter_inapp_purchase/example
: "${FIREOS_SERIAL:?Set FIREOS_SERIAL to the target FireOS device serial}"
build_log="$(ANDROID_SERIAL="$FIREOS_SERIAL" flutter build apk --debug)"
printf '%s\n' "$build_log" | grep -F 'openiap: store=amazon (source=device;'
# Build-only regression can stop here.
adb -s "$FIREOS_SERIAL" install -r build/app/outputs/flutter-apk/app-debug.apk
adb -s "$FIREOS_SERIAL" shell monkey -p dev.hyo.martie 1
```

Horizon Android build and optional device path:

```bash
cd libraries/flutter_inapp_purchase/example
: "${HORIZON_SERIAL:?Set HORIZON_SERIAL to the target Horizon device serial}"
build_log="$(ANDROID_SERIAL="$HORIZON_SERIAL" flutter build apk --debug)"
printf '%s\n' "$build_log" | grep -F 'openiap: store=horizon (source=device;'
# Build-only regression can stop here.
adb -s "$HORIZON_SERIAL" install -r build/app/outputs/flutter-apk/app-debug.apk
adb -s "$HORIZON_SERIAL" shell monkey -p dev.hyo.martie 1
```

No Quest attached: this row is build-only. Skip the serial check and the
install, build with `ORG_GRADLE_PROJECT_openiapStore=horizon` in place of
`ANDROID_SERIAL="$HORIZON_SERIAL"`, and expect `source=explicit`.

iOS physical-device build and launch smoke:

```bash
cd libraries/flutter_inapp_purchase/example
# The ignored Package.resolved keeps an older OpenIAP than the plugin now
# requires; the build then fails with `has no member ...`. Resolve again.
find ios -path '*xcshareddata/swiftpm/Package.resolved' -delete
flutter build ios --debug --no-codesign
# Build-only regression can stop here.
: "${IOS_UDID:?Set IOS_UDID to the target iOS device UDID}"
flutter run -d "$IOS_UDID" --debug
```

## KMP Checks

Library build and tests:

```bash
cd libraries/kmp-iap
./gradlew :library:build
bash scripts/verify-swiftpm-build.sh
```

Normal Android / Play build and launch smoke:

```bash
cd libraries/kmp-iap
./gradlew \
  :library:compilePlayDebugKotlinAndroid \
  :example:composeApp:assemblePlayDebug
# Build-only regression can stop here.
: "${ANDROID_SERIAL:?Set ANDROID_SERIAL to the target Android device serial}"
adb -s "$ANDROID_SERIAL" install -r example/composeApp/build/outputs/apk/play/debug/composeApp-play-debug.apk
adb -s "$ANDROID_SERIAL" shell monkey -p dev.hyo.martie 1
```

FireOS/Amazon Android build and launch smoke:

```bash
cd libraries/kmp-iap
./gradlew \
  :library:compileAmazonDebugKotlinAndroid \
  :example:composeApp:assembleAmazonDebug
# Build-only regression can stop here.
: "${FIREOS_SERIAL:?Set FIREOS_SERIAL to the target FireOS device serial}"
adb -s "$FIREOS_SERIAL" install -r example/composeApp/build/outputs/apk/amazon/debug/composeApp-amazon-debug.apk
adb -s "$FIREOS_SERIAL" shell monkey -p dev.hyo.martie 1
```

Horizon Android build and optional device path:

```bash
cd libraries/kmp-iap
./gradlew \
  :library:compileHorizonDebugKotlinAndroid \
  :example:composeApp:assembleHorizonDebug
# Build-only regression can stop here.
: "${HORIZON_SERIAL:?Set HORIZON_SERIAL to the target Horizon device serial}"
adb -s "$HORIZON_SERIAL" install -r example/composeApp/build/outputs/apk/horizon/debug/composeApp-horizon-debug.apk
adb -s "$HORIZON_SERIAL" shell monkey -p dev.hyo.martie 1
```

iOS physical-device build and launch smoke:

```bash
cd libraries/kmp-iap/example/iosApp
: "${IOS_UDID:?Set IOS_UDID to the target iOS device UDID}"
: "${TEAM_ID:?Set TEAM_ID to the Apple development team ID}"
xcodebuild \
  -project iosApp.xcodeproj \
  -configuration Debug \
  -scheme iosApp \
  -destination "id=$IOS_UDID" \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  -derivedDataPath build/DerivedData \
  -allowProvisioningUpdates \
  -allowProvisioningDeviceRegistration
```

## MAUI Checks

Library build and native binding prerequisites:

```bash
cd packages/google
./gradlew \
  :openiap-core:assembleRelease \
  :openiap:assemblePlayRelease \
  :openiap:assembleAmazonRelease \
  :openiap:assembleHorizonRelease
cd ../..
bash packages/apple/scripts/build-xcframework.sh
cd libraries/maui-iap
dotnet build src/OpenIap.Maui/OpenIap.Maui.csproj -p:TargetFrameworks=net10.0 --nologo
dotnet build src/OpenIap.Maui/OpenIap.Maui.csproj -p:TargetFrameworks=net10.0-ios --nologo
```

Android build and launch smoke. The library is the same for every store; the
example build links one, from `OpenIapStore` or, on a Debug build, the device
`ANDROID_SERIAL` names.

```bash
cd libraries/maui-iap/android
../../../packages/google/gradlew :openiap:assembleRelease
cd ..
: "${ANDROID_SERIAL:?Set ANDROID_SERIAL to the Play, FireOS, or Horizon device}"
build_log="$(dotnet build \
  example/OpenIap.Maui.Example/OpenIap.Maui.Example.csproj \
  -p:TargetFrameworks=net10.0-android \
  -p:EmbedAssembliesIntoApk=true \
  --nologo)"
# Expect store=amazon on the FireOS device and store=horizon on the Quest.
printf '%s\n' "$build_log" | grep -F 'openiap: store=play (source=device;'
# Build-only regression can stop here.
adb -s "$ANDROID_SERIAL" uninstall dev.hyo.martie || true
adb -s "$ANDROID_SERIAL" install --no-incremental -r \
  example/OpenIap.Maui.Example/bin/Debug/net10.0-android/dev.hyo.martie-Signed.apk
adb -s "$ANDROID_SERIAL" shell monkey -p dev.hyo.martie 1
```

Run it once per store device. Without a device, pin the store instead:
`-p:OpenIapStore=horizon`, and expect `source=explicit`.
`bash scripts/verify-store-selection.sh` covers the selection rule itself
without hardware.

iOS physical-device build and launch smoke. Install the .NET iOS workload
matching the selected Xcode version; do not disable Xcode version validation.
Use the [official workload releases](https://github.com/dotnet/macios/releases)
to select a compatible pair. Compare `dotnet workload list` with
`xcodebuild -version` before building: a mismatch stops the build with
`requires Xcode <version>`. Do not install or upgrade either during a run;
report the row `BLOCKED` with the required and installed versions.

```bash
cd libraries/maui-iap/example/OpenIap.Maui.Example
: "${IOS_UDID:?Set IOS_UDID to the target iOS device UDID}"
dotnet build \
  -f net10.0-ios \
  -p:RuntimeIdentifier=ios-arm64 \
  --nologo
xcrun devicectl device install app \
  --device "$IOS_UDID" \
  bin/Debug/net10.0-ios/ios-arm64/OpenIap.Maui.Example.app
xcrun devicectl device process launch \
  --device "$IOS_UDID" \
  dev.hyo.martie
```

## Godot Checks

Android build and launch smoke. The plugin is the same for every store;
`make export-android` is a debug export, and with the Android preset's
`openiap/android_store` left at `auto` it links the store of the device
`ANDROID_SERIAL` names.

```bash
cd libraries/godot-iap
: "${ANDROID_SERIAL:?Set ANDROID_SERIAL to the Play, FireOS, or Horizon device}"
# export-android runs setup and builds the Android plugin first.
export_log="$(make export-android)"
# Expect store=amazon on the FireOS device and store=horizon on the Quest.
printf '%s\n' "$export_log" | \
  grep -F '[GodotIap] openiap: store=play (source=device;'
# Build-only regression can stop here.
adb -s "$ANDROID_SERIAL" install -r Example/android/Martie.apk
adb -s "$ANDROID_SERIAL" shell monkey -p dev.hyo.martie 1
```

Run it once per store device, installing each export before the next one
overwrites `Martie.apk`. Without a device, pin the store instead: add
`openiap/android_store="horizon"` under `[preset.1.options]` in
`Example/export_presets.cfg`, expect `source=explicit`, and delete that line
after the export.

A headless Godot export runs `adb kill-server` on exit (editor setting
`export/android/shutdown_adb_on_exit`, on by default). That drops every
`adb reverse` rule and scrcpy session on every device, so re-create the
`tcp:3100` rule before verifying, and run the Godot rows before the other
Android rows. The setting belongs to the editor, not to the Android preset: in
a parallel run, set it to `false` before the iOS export too.

iOS build and launch smoke:

```bash
cd libraries/godot-iap
# export-ios runs setup and a clean build of the iOS plugin first; do not
# invoke `make ios` before it.
make export-ios
: "${IOS_UDID:?Set IOS_UDID to the target iOS device UDID}"
: "${TEAM_ID:?Set TEAM_ID to the Apple development team ID}"
xcodebuild \
  -project Example/ios/Martie.xcodeproj \
  -configuration Debug \
  -scheme Martie \
  -destination "id=$IOS_UDID" \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  -derivedDataPath Example/ios/DerivedData \
  -allowProvisioningUpdates \
  -allowProvisioningDeviceRegistration
```

## Manual Store Flows

Run these on each connected platform requested:

- Android phone / Google Play: install the Play build, launch, fetch products,
  buy a consumable, approve sandbox purchase if authorized, verify purchase
  update and finish/consume behavior, then test restore/available purchases if
  exposed.
- FireOS tablet / Amazon Appstore tester: install the Amazon/FireOS build, copy
  tester catalog/config if needed, launch, fetch products, buy a consumable,
  approve tester purchase if authorized, verify no crash on success, cancel, or
  timeout/error paths. The examples share one application id, so App Tester
  still holds the previous framework's subscription: the next subscription
  purchase becomes a plan change and fails with `feature-not-supported`. On the
  Fire tablet, reset App Tester's purchase data, not its catalog, before each
  framework.
- `bun run e2e:android -- --store play|amazon|horizon` runs the two rows above
  for every Android cell unattended and puts the device and tester account
  back; see **Android** in `.codex/skills/e2e-matrix-runner/SKILL.md`.
- iPhone / StoreKit sandbox: drive the physical device directly as required by
  [AGENTS.md](../../AGENTS.md#physical-iphone-testing); never use iPhone Mirroring.
  Follow `.codex/skills/iapkit-e2e-martie/SKILL.md` to distinguish a
  development-signed install from TestFlight account preparation. Never persist
  tester credentials. Launch, fetch products, require the Apple purchase sheet
  to identify the sandbox environment, buy a visible consumable or subscription
  only after approval, and verify transaction finish and restore behavior.
  `bun run e2e:ios` runs these flows for every iOS cell unattended, including
  subscriptions, restore and cancellation; its scenarios and its sandbox
  password handling are under **iOS** and **Credentials** in
  `.codex/skills/e2e-matrix-runner/SKILL.md`.
- VegaOS / Fire TV: build and install the VPK, copy Amazon tester catalog/config
  with the project script, launch, fetch products, and run at least one purchase
  attempt when device input and tester UI are available.
- Horizon: when a runnable device and store prerequisites are available, install
  and launch the store-specific build, verify reconnect/listener behavior, and
  navigate the normal example to checkout. Apply the payment gate below before
  confirming; otherwise cancel and report checkout coverage separately from
  purchase, verification, and consume coverage.
- Onside: Expo iOS build-only. Verify the generated Podfile and iOS project
  include the Onside module when `EXPO_IAP_ONSIDE=1`. Run CocoaPods explicitly
  after prebuild, require `OnsideKit` in `Podfile.lock`, require both `onside`
  and `<bundle-id>.onside-auth` in the generated `Info.plist`, and confirm the
  built app embeds `OnsideKit.framework`. Do not claim purchase flow coverage
  unless the Onside app/account/test flow was actually exercised.

If a product catalog or sandbox account is missing, stop that row and report it
as blocked with the exact missing prerequisite.

### Horizon Test Accounts and Payments

Use a same-team Meta Test User with a preset test payment method for no-charge
IAP. A developer account or release-channel membership alone does not enable
test payments. Follow Meta's [Testing Add-ons](https://developers.meta.com/vr/documentation/android-apps/ps-iap-test/)
and [Test Users](https://developers.meta.com/vr/resources/test-users/) procedures:

1. Reuse a team Test User in **Development → Test users**. Add it to the app's
   test release channel and verify membership before testing entitlement or IAP.
2. Open **Manage test credit cards**, select the preset **Always pass** card,
   save it, and set it as default. Verify the saved result; never add a real
   payment method to a test account.
3. Sign in to the Quest as that Test User. Dashboard administrator login does
   not switch the headset account. Preserve the owner's account and apps; do
   not factory-reset the device to add a test account.
4. Before Confirm, verify the active Test User and selected test payment method.
   The checkout dialog shows an ordinary card (brand and last four digits) with
   no test or no-charge label, so the headset cannot prove the preset; an
   active Test User is not enough either. The payment method is verified only
   when the developer dashboard shows the **Always pass** card saved as that
   Test User's default. Otherwise cancel, and report the row `BLOCKED` with the
   item, total, and payment line from the dump, so the user can authorize that
   exact dialog: one Confirm per example, no retry, and cancel if any of the
   three differs. Report a purchase confirmed that way with its charge status
   unverified.
5. Record purchase, local verification, and consume results separately. Keep
   payment details and credentials out of evidence; report missing login or
   payment setup as a concrete prerequisite.

## Leave the Normal Example on the Device

Use the framework's existing example and keep its name and full menu intact.
If a focused probe replaces it, reinstall and launch the normal example before
finishing. Remove task-created diagnostic apps and obsolete test runners when
finished; preserve apps whose ownership is unknown. Report any test app or
server left running.

## Final Report

Start with a header that names exactly what ran, so a later reader can tell
which combination a result covers:

```text
Commit:   {git rev-parse --short HEAD} ({clean | dirty: files}), base {main SHA}
Versions: clientProtocol {x} · openiap-apple {x} ({source}) · openiap-google {x} ({source})
Devices:  {serial/UDID} {model} {OS version}[ · {store tester app} {version}], one line per device
```

Versions come from the root `openiap-versions.json`. `{source}` is
`checkout`, or `registry {version} for {rows}` when an example resolves the
published package instead.

Then use this compact matrix:

```text
Platform/package      | Target/device | Command/flow | Result | Notes
packages/google Play  | {serial}      | compile/test/install/purchase | PASS | ...
packages/google Fire  | {serial}      | compile/test/install/purchase | PASS | ...
packages/google Horz  | {serial/local Gradle} | compile[/install/store flow] | PASS | ...
packages/apple iOS    | local SwiftPM | build/test   | PASS   | ...
Local (IAPKit) Android | {serial}     | Martie purchase/verify/finish | PASS | corrId=...
Local (IAPKit) iOS    | {UDID}       | Martie purchase/verify/finish | PASS | corrId=...
RN Android            | {serial}      | build/install/purchase | PASS | ...
RN FireOS             | {serial}      | build/install/purchase | PASS | ...
RN Horizon            | {serial/local Gradle} | build[/install/store flow] | PASS | ...
RN iOS                | {UDID}        | build/install/purchase | PASS | ...
RN Vega               | {device id}   | build debug/release/run | PASS | ...
Expo Android          | {serial}      | build/install/purchase | PASS | ...
Expo FireOS           | {serial}      | build/install/purchase | PASS | ...
Expo Horizon          | {serial/local Gradle} | build[/install/store flow] | PASS | ...
Expo iOS              | {UDID}        | build/install/purchase | PASS | ...
Expo Onside           | generic iOS   | prebuild/build | PASS | build-only
Expo Vega             | {device id}   | build debug/release/run | PASS | ...
Crosstive Android     | {serial}      | build/install/purchase | PASS | ...
Crosstive FireOS      | {serial}      | build/install/purchase | PASS | ...
Crosstive Horizon     | {serial/local Gradle} | build[/install/store flow] | PASS | ...
Crosstive iOS         | {UDID}        | build/install/purchase | PASS | ...
Crosstive Vega        | {device id}   | build debug/release/run | PASS | ...
Flutter Android       | {serial}      | build/install/purchase | PASS | ...
Flutter FireOS        | {serial}      | build/install/purchase | PASS | ...
Flutter Horizon       | {serial/local Gradle} | build[/install/store flow] | PASS | ...
Flutter iOS           | {UDID}        | build/install/purchase | PASS | ...
KMP Android           | {serial}      | build/install/purchase | PASS | ...
KMP FireOS            | {serial}      | build/install/purchase | PASS | ...
KMP Horizon           | {serial/local Gradle} | build[/install/store flow] | PASS | ...
KMP iOS               | {UDID}        | build/install/purchase | PASS | ...
MAUI Android          | {serial}      | build/run/purchase | PASS | ...
MAUI FireOS           | {serial}      | build/run/purchase | PASS | ...
MAUI Horizon          | {serial/local dotnet} | build[/run/store flow] | PASS | ...
MAUI iOS              | {UDID}        | build/run/purchase | PASS | ...
Godot Android         | {serial}      | build/install/purchase | PASS | ...
Godot FireOS          | {serial}      | build/install/purchase | PASS | ...
Godot Horizon         | {serial/local export} | build[/install/store flow] | PASS | ...
Godot iOS             | {UDID}        | build/install/purchase | PASS | ...
```

Always list untested rows. Do not collapse "build passed" and "purchase flow
passed" into one claim unless both actually ran. Put each Android row's store
line in Notes (KMP and `packages/google`: the flavor task). For unsupported
rows, include the exact file or build script that lacks the required target
switch.
