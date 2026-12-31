# Platform Package Guidelines

> **Priority: MANDATORY**
> Each platform package has specific rules and workflows.

## Apple Package (packages/apple)

### Required Pre-Work (Apple)

Before writing or editing anything, **ALWAYS** review:

- [`packages/apple/CONVENTION.md`](../../packages/apple/CONVENTION.md)

### Type Generation

The `Types.swift` file in `Sources/Models/` is **auto-generated** from the OpenIAP GraphQL schema.

```bash
# From the monorepo root: regenerate all languages and sync manifest targets
cd specs/client && bun run generate
```

### Version Management

Version is managed in `openiap-versions.json`:

```json
{
  "clientProtocol": "0.1.0",
  "google": "3.5.2",
  "apple": "3.4.0"
}
```

**To update GQL types:**

1. Edit the canonical schema under `specs/client/schema/`.
2. Run `cd specs/client && bun run generate`.
3. Run `cd packages/apple && swift test` to verify compatibility.

`"clientProtocol"` mirrors `specs/client/package.json`; `"google"` and `"apple"`
track the independent native releases. All version upgrades and generated
version metadata are CI-only. Follow
[Version File Management](./06-git-deployment.md#version-file-management);
feature work changes the schema and release card, not package versions.

### Testing

```bash
swift test   # Run tests
swift build  # Build package
```

### Objective-C Bridge (CRITICAL for kmp-iap)

**IMPORTANT**: When updating iOS functions in `OpenIapModule.swift`, you **MUST** also update `OpenIapModule+ObjC.swift`.

The Objective-C bridge (`OpenIapModule+ObjC.swift`) exposes Swift async functions to Objective-C/Kotlin for:

- **kmp-iap** (Kotlin Multiplatform via cinterop)
- Any other platform that requires Objective-C interoperability

#### When to Update ObjC Bridge

Update `OpenIapModule+ObjC.swift` when:

- [ ] Adding new public functions to `OpenIapModule.swift`
- [ ] Changing function signatures (parameters, return types)
- [ ] Adding new input options or parameters
- [ ] Changing existing function behavior

#### Bridge Pattern

Every Swift async function needs an Objective-C completion handler wrapper:

```swift
// In OpenIapModule.swift (Swift async)
public func newFeatureIOS(param: String) async throws -> ResultType {
    // implementation
}

// In OpenIapModule+ObjC.swift (ObjC bridge - MUST ADD)
@objc func newFeatureIOSWithParam(
    _ param: String,
    completion: @escaping (Any?, Error?) -> Void
) {
    Task {
        do {
            let result = try await newFeatureIOS(param: param)
            let dictionary = OpenIapSerialization.encode(result)
            completion(dictionary, nil)
        } catch {
            completion(nil, error)
        }
    }
}
```

#### Files to Update Together

| Swift Function Changed | ObjC Bridge Required       |
| ---------------------- | -------------------------- |
| `OpenIapModule.swift`  | `OpenIapModule+ObjC.swift` |

**Verification**: After updating, run:

```bash
swift build  # Verifies ObjC bridge compiles
```

---

## SDK Parity Checklist (CRITICAL — prevents "declared but not implemented")

Design equivalent Apple and Android capabilities using the
[shared contract rule](./02-architecture.md#cross-platform-capability-contracts)
before wiring the SDKs below.

### API version annotations

For newly exposed platform features, public schema and API documentation must
name the OpenIAP versions first and the upstream SDK requirement second. Use the
format `OpenIAP <version> / openiap-google <version> (requires Play Billing
<version>+)`. Upstream-only labels such as `Billing 9.1.0+` do not tell OpenIAP
consumers which library release contains the API.

When the GraphQL schema in [`specs/client`](../../specs/client) adds or changes an API, the regenerated `types.*` files **declare** the handler but do not **implement** it. Every wrapper library must wire the new API end-to-end or users will see silent nulls, phantom interfaces (GitHub issue #104), or `UnsupportedOperationException` at runtime.

The mechanical guardrail for this checklist is:

```bash
bun run audit:parity
```

This mirrors CI's **Audit SDK Parity** job. Run it for docs/version-only
changes too: the audit also checks generated docs version metadata and the
Godot Android GDAP dependency pin against `openiap-versions.json`, so
release-version drift can break CI even when no SDK source code changed.

This audit treats `libraries/expo-iap/example` as the non-Godot example SSOT
and fails when:

- a new non-Godot library appears under `libraries/` without explicit parity
  coverage or exclusion
- an Expo example route or product ID is not represented by the other SDK
  examples and native Apple/Google examples
- a GraphQL Query/Mutation/Subscription operation is added or removed without
  updating the operation parity registry
- an Android-relevant registry operation is not wired in every
  `packages/google` flavor handler bundle (play / horizon / amazon
  `OpenIapModule.kt`) — the generated resolver interfaces stay green on their
  own because new bundle fields default to `null`
- generated types or shared TS runtime helpers drift from `specs/client`
- framework/package version metadata or Godot Android GDAP dependencies drift
  from the package/version SSOTs

Run it after type generation, after version syncs, and before opening a PR for
SDK/API/example/docs-version changes. If it fails for a newly introduced
operation or feature, update the missing SDK bridge/example/test coverage first,
then update the parity registry in
[`scripts/audit-non-godot-parity.mjs`](../../scripts/audit-non-godot-parity.mjs).
If it fails for Godot GDAP dependency drift, run
`./libraries/godot-iap/scripts/write-gdap.sh` and commit the regenerated
`libraries/godot-iap/addons/godot-iap/android/GodotIap.gdap`.

### Generated payload preservation

Generated payload types are additive contracts. Handwritten native and framework
bridges must preserve every canonical field rather than reconstructing
`Purchase`, `ActiveSubscription`, `RenewalInfoIOS`, or verification results from
local allowlists. Prefer the generated `toJson` / `fromJson` or canonical
serializer, recursively normalize platform dictionaries and `NSNull`, and add
only documented transport-specific fields around that generated payload.

Map canonical fields from their same-named native source before applying a
compatibility fallback. In particular, an orderless Google Play purchase keeps
`transactionId` null instead of copying `purchaseToken`, while alternative-store
deferred plan changes remain active purchases and expose
`pendingPurchaseUpdateAndroid` plus the current plan. Listener diagnostics must
never include raw purchase payloads, receipts, or tokens.

`bun run audit:parity` compares generated payload fields with the handwritten
bridges and exercises source-first mappings and round trips. When a generated
payload field or bridge changes, update the real platform mapping and a focused
regression fixture before extending the audit expectation.

### Provider identity and selection

Every output that carries `IapStore` also carries a required `storeId`
(purchases, verification results, descriptors). Every SDK bridge preserves
both fields through events, reads, JSON, and completion, and completes with
the full purchase; the Apple ID-only selector resolves the owned purchase
first and otherwise points to the full-purchase selector.

External selection pairs a community id with fixed coordinates in every SDK:
`openiapStore` + `openiapProvider` (Gradle, React Native, Flutter, KMP),
`android.store` + `android.provider` (Expo), `OpenIapStore` +
`OpenIapProvider` (MAUI), `openiap/android_store` +
`openiap/android_provider` (Godot), and the Info.plist provider key (Apple).
Official ids and their aliases are rejected with coordinates. Alias tables
and `StoreIds` constants are generated from the registry with
`bun run stores:generate`; never hand-edit a generated block. Keep a major's
provider profile for as long as any registry entry cites it, or older passing
reports fail validation.

SDK and shared code reaches the store through `OpenIapProvider` discovery on
Android and the `OpenIapModule` facade on Apple. Never import a flavor module
class from shared code; the build links the selected flavor.

### The bug pattern

A symptom like "interface exists in `types.dart` / `types.ts` / `Types.kt` but calling it does nothing / throws" means one or more of these layers is missing:

```text
GraphQL schema ─► generated types ─► public API ─► native bridge ─► core module impl
    (SSOT)        (auto-generated)  (hand-written) (hand-written)   (shared Swift/Kotlin)
                        ▲                 ▲              ▲
                        │                 │              │
                   must match       must be exported   must dispatch
```

### Per-library completion checklist

For every new/changed handler in the generated types, verify **all five** of these per target library before considering the change shippable:

| Library                    | 1. Type declared                                                    | 2. Public API exposed                                                                                                                                                                                                                              | 3. Platform bridge                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 4. Wired into handlers bundle                                                                                          | 5. Test coverage                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **react-native-iap**       | `src/types.ts` (generated)                                          | `src/index.ts` export (Nitro or composed TS)                                                                                                                                                                                                       | `ios/HybridRnIap.swift` (iOS), `android/.../HybridRnIap.kt` (Android)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Not required (flat exports)                                                                                            | Mock stub in every `mockIap` object under `src/__tests__/` (`grep -rl mockIap src/__tests__`)                                                                                                                                                                                                                                                                                                      |
| **expo-iap**               | `src/types.ts` (generated)                                          | `src/modules/ios.ts` / `android.ts` export, re-exported from `src/index.ts`                                                                                                                                                                        | `ios/ExpoIapModule.swift` `AsyncFunction`, `android/.../ExpoIapModule.kt`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Not required (flat exports)                                                                                            | `src/modules/__tests__/*.test.ts`                                                                                                                                                                                                                                                                                                                                                                  |
| **crosstive-iap**          | `lib/types.ts` (generated)                                          | `lib/{operations,ios,android}.ts` export, re-exported from `lib/index.ts`                                                                                                                                                                          | `ios/IapModule.swift`, `android/IapModule.kt`, after adding the member to `spec/src/lib.rs` and running `bun run generate`                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Not required (flat exports)                                                                                            | `lib/__tests__/*.test.ts`                                                                                                                                                                                                                                                                                                                                                                          |
| **flutter_inapp_purchase** | `lib/types.dart` (generated)                                        | getter on `FlutterInappPurchase` in `lib/flutter_inapp_purchase.dart`                                                                                                                                                                              | `case "<name>":` in `ios/flutter_inapp_purchase/Sources/flutter_inapp_purchase/FlutterInappPurchasePlugin.swift` and `macos/flutter_inapp_purchase/Sources/flutter_inapp_purchase/FlutterInappPurchasePlugin.swift`, Android plugin `onMethodCall`                                                                                                                                                                                                                                                                                                                                                   | `queryHandlers` / `mutationHandlers` / `subscriptionHandlers` bundles near the bottom of `flutter_inapp_purchase.dart` | Mock + test in `test/ios_methods_test.dart` (and the `errors_unit_test.dart` error-mapping test)                                                                                                                                                                                                                                                                                                   |
| **kmp-iap**                | `library/src/commonMain/.../openiap/Types.kt` (generated interface) | exposed via `KmpInAppPurchase` / `kmpIapInstance`                                                                                                                                                                                                  | `library/src/iosMain/.../InAppPurchaseIOS.kt` — must call `openIapModule.<name>WithCompletion { ... }`, **never** `throw UnsupportedOperationException`                                                                                                                                                                                                                                                                                                                                                                                                                                              | Not required (interface dispatch)                                                                                      | `library/src/commonTest/` if testable cross-platform                                                                                                                                                                                                                                                                                                                                               |
| **godot-iap**              | `addons/godot-iap/types.gd` (generated)                             | public `snake_case` function in `addons/godot-iap/godot_iap.gd`                                                                                                                                                                                    | `ios-gdextension/Sources/GodotIap/GodotIap.swift` (iOS), `android/src/main/java/.../GodotIap.java` (Android)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Not required                                                                                                           | `make test` covers generated types, API surface, native-extension loading, envelope parsing, and public GDScript behavior; physical devices remain required for store purchases                                                                                                                                                                                                                    |
| **maui-iap**               | `src/OpenIap.Maui/Types.cs` (generated)                             | `OpenIap.QueryResolver` / `MutationResolver` interfaces in `Types.cs`; `IOpenIap` adds the native purchase-listener contract; static facade is `OpenIap.Maui.OpenIapClient`; app-facing IAPKit helpers are exposed via `OpenIapClient.KitApi(...)` | Android: `OpenIapMauiModule.kt` in `libraries/maui-iap/android/openiap/` (JSON-shaped Java facade over `packages/google`), bound by `OpenIap.Maui.Bindings.Android.csproj`, consumed by `Platforms/Android/OpenIapAndroid.cs`. Google Billing / Play Services / Gson / AndroidX / Kotlin dependencies must stay NuGet `PackageReference`s, not fat-bundled AARs. iOS / macCatalyst: existing `OpenIapModule+ObjC.swift` bridge in `packages/apple`, bound by hand-written `OpenIap.Maui.Bindings.iOS/ApiDefinition.cs`, consumed by `Platforms/iOS/OpenIapIOS.cs` (+ subclass `OpenIapMacCatalyst`). | Not required (interface dispatch)                                                                                      | OpenIap.Maui 2.x targets supported .NET 10 only. The example app `libraries/maui-iap/example/OpenIap.Maui.Example` builds for net10.0-android / net10.0-ios / net10.0-maccatalyst; package CI builds net10 shared, Android, iOS, and macCatalyst TFMs; xUnit covers generated serialization, error mapping, and the `KitApiClient` HTTP contract (manual device testing remains for purchase flow) |

### Platform suffix rule (who needs what)

The suffix on the handler name tells you which native bridges are required:

- **`…IOS` suffix** → iOS bridge only. Non-iOS platforms should return the type's zero value (`false`, `null`, empty list) or throw a documented `PlatformException` for void ops. **Do not** wire into Android bridges.
- **`…Android` suffix** → Android bridge only. Same rule in reverse.
- **No suffix** → both iOS and Android bridges required.

Wiring an iOS-suffixed method into an Android bridge is a bug — the earlier audit agents produced false positives like this.

### Common failure modes observed in the codebase

1. **Phantom interface** (GitHub issue #104, Flutter `beginRefundRequestIOS` pre-2026-04): generated type exists, nothing else does. Users see an uncallable interface.
2. **`UnsupportedOperationException` stub** (KMP pattern): method declared, iOS impl deliberately throws with "not implemented in OpenIAP". Usually a stale stub — the ObjC bridge method may already exist. Always `grep OpenIapModule+ObjC.swift` for `<name>With*` before assuming the bridge is missing.
3. **Channel-name drift** (Flutter `getAppTransactionIOS` pre-2026-04): Dart calls `_channel.invokeMethod('getAppTransaction')` but the Swift plugin only handles `"getAppTransactionIOS"` (or vice versa). Mocked tests passed because the test intercepted the wrong name too.
4. **Handler bundle omission** (Flutter): Dart getter exists, Swift bridge exists, but the new handler is not listed in `queryHandlers` / `mutationHandlers`. Consumers using the generated handler bundle (e.g., for cross-platform dispatch) silently miss the API.

### Audit command for a new handler

After regenerating types, run for each library:

```bash
# Replace <name> with the new handler name (camelCase, e.g., beginRefundRequestIOS)
NAME=<name>

echo "=== Type declared? ==="
rg -n "$NAME" \
  libraries/*/lib/types.dart \
  libraries/*/src/types.ts \
  libraries/kmp-iap/library/src/commonMain/kotlin \
  libraries/*/addons/godot-iap/types.gd

echo "=== Public API exposed? ==="
rg -n "^export (const|async function|function) $NAME\b|get $NAME\b|func $NAME\b|snake_case equivalent" libraries/

echo "=== Native bridge? ==="
rg -n "\"$NAME\"|\.$NAME\b" libraries/*/ios libraries/*/android libraries/*/ios-gdextension

echo "=== Wired into handlers bundle? (Flutter only) ==="
rg -n "$NAME:" libraries/flutter_inapp_purchase/lib/flutter_inapp_purchase.dart

echo "=== Throws stub? ==="
rg -n "UnsupportedOperationException.*$NAME" libraries/
```

Any empty result for a layer that _should_ have the handler (per the suffix rule) is a gap that must be filled before merging.

---

## React Native Packages

React Native apps are one audience with one JavaScript runtime, so the store
behavior they see is written once. The packages stay separate because an app
installs and builds each one differently:

| Package            | For                                         | Native bridge                        |
| ------------------ | ------------------------------------------- | ------------------------------------ |
| `react-native-iap` | React Native apps without Expo or Crosstive | Nitro Modules                        |
| `expo-iap`         | Expo apps, set up through its config plugin | Expo Modules                         |
| `crosstive-iap`    | Crosstive apps                              | Generated from a Crosstive Rust spec |

Do not merge the packages, rename one, or make one a wrapper of another:
existing apps depend on both names, and a wrapper would carry two native
bridges.

### One behavior, thin bridges

- **Shared TypeScript owns behavior**: request validation, conversion to the
  native request, error normalization, and the purchase flow. A rule that two
  packages need goes in a shared file; never write it a second time.
- **The bridge only converts.** It passes OpenIAP's own JSON forms
  (`OpenIapSerialization` in Swift, `toJson` / `fromJson` in Kotlin) and holds
  no purchase rule. Logic both platforms need belongs in `packages/apple` and
  `packages/google`.
- **The package keeps what only it has**: the Expo config plugin and Onside,
  React Native's Vega adapter, the Nitro spec, and Crosstive's generated files.
- **Sharing is a mirrored file, not another npm package.** `types.ts` and the
  purchase flow come from `specs/client`; React Native helpers are edited in
  `react-native-iap` and mirrored by
  `specs/client/generated-sync-manifest.mjs`. The Vega adapter is edited in
  `expo-iap` and mirrored to `crosstive-iap`. Put the shared tests in a
  `*.shared.test.ts` and mirror them too, so each package runs them.

### Behavior that still differs

These are published behavior. Change one only as a reviewed public change, not
while moving code into a shared file:

| Behavior                                                     | `react-native-iap`                                                                                                                        | `expo-iap`                                  | `crosstive-iap`                         |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | --------------------------------------- |
| `requestPurchase` that failed, was cancelled, or was refused | Resolves with `[]`; an invalid request rejects. On Vega OS a failure rejects too, unless the store reports the requested product as owned | Rejects with the error                      | Rejects with the error                  |
| `getActiveSubscriptions` from `useIAP`                       | Returns the list                                                                                                                          | Returns nothing; read `activeSubscriptions` | Returns the list                        |
| `deepLinkToSubscriptionsIOS`                                 | Resolves with a boolean                                                                                                                   | Resolves with nothing                       | Resolves with nothing                   |
| `deepLinkToSubscriptionsAndroid`                             | Not exported                                                                                                                              | Resolves with nothing                       | Resolves with nothing                   |
| IAPKit key when a call passes none                           | From Info.plist or the Android manifest                                                                                                   | From the config plugin                      | From Info.plist or the Android manifest |

### Order of work

`crosstive-iap` is built on the shared files only. It had no published behavior
to preserve, so its operations define the shared version.

1. Move rules that are already identical into shared files, one at a time, with
   both test suites unchanged. `utils/purchaseRequest.ts` is the first.
2. Move `react-native-iap` and `expo-iap` onto the `crosstive-iap` operations
   one by one.
3. Settle the differences above, and share `useIAP`, in the next major release
   of each package.

### Crosstive

The module's spec is a private transport: one member per operation, with
`crosstive::Json` for every value the OpenIAP schema types. The package exports
its own entry point with the types from `types.ts`, because Crosstive generates
`src/index.ts`. The GraphQL schema stays the only place a type is authored.

`crosstive-iap` is an exception to Crosstive's rule that every module lives in
its repository
([hyodotdev/openiap#676](https://github.com/hyodotdev/openiap/issues/676)).
Crosstive has to record that exception before this package is published.

## Google Package (packages/google)

### Required Pre-Work (Google)

Before writing or editing anything, **ALWAYS** review:

- [`packages/google/CONVENTION.md`](../../packages/google/CONVENTION.md)

### Project Layout

```text
openiap/
├── src/
│   ├── main/           # Store-agnostic code shared by every flavor
│   ├── play/           # Play Store specific code
│   ├── horizon/        # Meta Horizon specific code
│   └── amazon/         # Amazon Appstore / Fire OS specific code
├── Example/            # Sample application
└── scripts/            # Automation
```

### Build Flavors

The Google package supports **three build flavors**:

| Flavor           | Store             | API                                | Description              |
| ---------------- | ----------------- | ---------------------------------- | ------------------------ |
| `play` (default) | Google Play Store | Google Play Billing Library        | Standard Android billing |
| `horizon`        | Meta Quest Store  | Meta Horizon Billing Compatibility | VR/Quest billing         |
| `amazon`         | Amazon Appstore   | Amazon Appstore SDK                | Fire OS billing          |

**Flavor-specific source directories:**

- `src/main/` - Store-agnostic code shared by every flavor
- `src/play/` - Play Store specific implementations
- `src/horizon/` - Meta Horizon specific implementations
- `src/amazon/` - Amazon Appstore specific implementations

### Store Selection

One rule picks the Android store everywhere, and the developer never edits a
file to switch. Credentials (the Horizon app id, the Amazon
`AppstoreAuthenticationKey.pem`) stay in the project permanently and are inert
on the other stores; they never select anything.

```text
1. explicit  openiapStore=<store>   -P / ORG_GRADLE_PROJECT_openiapStore / gradle.properties,
             or fireOsEnabled=true (legacy horizonEnabled, openiapPlatform=none: still read
             with a warning through openiap-google 5.x and removed in 6.0; `bun audit:deprecations` holds that boundary)
2. variant   a requested task carries a store flavor: assembleHorizonRelease, installAmazonDebug
3. device    debug tasks only: the adb device ANDROID_SERIAL names, or the single
             attached one -> Quest = horizon, Fire = amazon
4. play
```

A store pin against a different task flavor, two store flavors named by the
requested tasks, and a pin against a store flag or `openiapPlatform=none` each fail the build. Opting out
with `openiapStore=none` never conflicts with a task flavor, because it links
nothing; it does still conflict with a store flag that names a store. An anchor
task that builds every flavor — `assemble`, or `assembleDebug` reaching a source-included
openiap-google — is not that case and is allowed. The device is a fallback, not a
competing signal — a pin or a flavor outranks it without complaint. A release
build never consults a device, and several attached devices select nothing
unless `ANDROID_SERIAL` names one. The device step works under the
configuration cache: Gradle re-runs the probe before reusing a cached
configuration, so a different device reconfigures the build. The choice is
logged once:
`openiap: store=<id> (source=explicit|variant|device|default; <reason>)`.

**Vocabulary.** Store ids are `play`, `horizon`, `amazon`, plus `auto` (the
default) and `none` (the Flutter opt-out that links no Android IAP SDK). Aliases
are normalized at the input boundary only: `google`, `gplay`, `googleplay`,
`google-play`, `gms` → `play`; `meta`, `quest` → `horizon`; `fire`, `fireos`,
`fire-os` → `amazon`. `IapStore` in the schema is the _runtime_ store on a
purchase and keeps its own names.

**SSOT.** `packages/google/gradle/openiap-store.gradle` implements the rule;
edit only that file. A Gradle script cannot ship in the AAR, so
`libraries/react-native-iap/android`, `libraries/expo-iap/android`,
`libraries/crosstive-iap/modules/iap/android`, and
`libraries/flutter_inapp_purchase/android` symlink it, as the libraries do with
`openiap-versions.json`, and `bun audit:parity` checks the link targets. Each
wrapper publishes it as a real file: the npm release steps copy it over the
link, and `dart pub publish` follows the link. The OpenIAP Gradle plugin
(`packages/google/gradle-plugin`, id `io.github.hyochan.openiap`) packs the same
file into its jar at build time. Every other build system reads the same names:

| Consumer                            | Input                                                                                               |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| react-native-iap, expo-iap, Flutter | wrapper `build.gradle` applies the script; example apps do the same                                 |
| crosstive-iap                       | module `build.gradle` applies the script; the example gets its store from it                        |
| expo-iap config plugin              | `modules.amazon.fireOS` pins amazon; deprecated `modules.horizon` still pins                        |
| kmp-iap                             | library flavors match an app `platform` dimension, or the Gradle plugin picks one                   |
| OpenIAP Gradle plugin (native, KMP) | applied in settings; selects kmp-iap's store variant and swaps `openiap-google` for the store       |
| maui-iap                            | package targets at app build: `OpenIapStore` (deprecated `OpenIapAndroidStore`), Debug device, play |
| godot-iap                           | export option `openiap/android_store`; `auto` follows the device on a debug export, else play       |
| `openiap doctor`                    | reads `openiapStore`, `openiapPlatform` and the store flags with the same table                     |

`bun audit:parity` compares all six alias tables — the resolver, the doctor,
the Godot helper, the Expo plugin, the runtime facade in `OpenIapStore.kt`
and the MAUI package targets — because a store that resolves differently in
two layers of one build is exactly what this mechanism exists to prevent.

**Regression suite.** Every rule above is asserted by
`packages/google/scripts/verify-store-resolver.sh`, which CI runs in the Test
Android job. It covers abbreviated task names such as `aHR`, which once let
a Horizon build link the Play SDK and now fail at the task-graph check:

```bash
cd packages/google && bash scripts/verify-store-resolver.sh
```

It applies the real resolver to the fixture in
`packages/google/compatibility/store-resolver`, so no Android SDK, device, or
network is needed; `compatibility/store-resolver/fake-adb` stands in for adb and
reports whatever device the case declares. Each case asserts a resolved
`store/source` pair, or that the build fails with a named message. The suite
covers pins and their aliases, the store flags and their conflicts, the
`none` opt-out, task flavors, every conflict that must fail, device selection
for Quest, Fire and everything else, `ANDROID_SERIAL`, several attached
devices, release builds, `clean`, and the configuration cache.

`packages/google/scripts/verify-store-plugin.sh` covers what the plugin adds:
that the resolved store reaches the published `openiap-google` and `kmp-iap`
artifacts in an app, a KMP library module, and a module with its own `platform`
flavors (which the plugin leaves alone). It needs an Android SDK and the
network.

`packages/google/scripts/verify-release-consumer.sh` runs R8 as an app's release
build does, and kmp CI does the same for its example app. It builds a minified
release app per store from the locally published artifacts and asserts that each
links only its store's SDK and that R8 keeps what runs by name: every Play
Billing class and method the Play module looks up by reflection (read from its
source), and every Amazon SDK class, because that SDK fills its own classes by
reflection. It also needs an Android SDK and the network. A store SDK that needs
R8 rules gets them in its flavor's consumer file
(`openiap/consumer-rules-<store>.pro`), so apps never add them by hand.

**Add a case whenever the rule changes.** A wrong store is invisible on the
machine that built it — it only appears when the artifact reaches a device that
cannot serve that billing SDK, which is after release. The suite is the only
thing standing between a rule change and that outcome, so a new signal, alias,
or conflict lands with its case in the same commit.

**iOS.** There is one store axis (App Store vs. an alternative marketplace such
as Onside). Marketplace SDKs are linked at build time by an explicit opt-in and
the runtime routes by install source; nothing is guessed at build time.

### Critical Rules

1. **DO NOT edit generated files**: `openiap/src/main/java/dev/hyo/openiap/Types.kt` is auto-generated
2. Put reusable Kotlin helpers in `openiap/src/main/java/dev/hyo/openiap/utils/`
3. Run `cd specs/client && bun run generate` from the monorepo root
4. **Test ALL THREE flavors** when making changes to shared code
5. **Never persist local receipt-to-SKU aliases as entitlement identity**:
   store-specific adapters may cache data for performance or correlate an
   in-flight request by request ID, but they must not permanently rewrite
   `productId`, `currentPlanId`, or entitlement state from app-local alias
   storage. Subscription and entitlement state must come from the store response,
   restore/query APIs, or Kit/server verification so client state cannot drift
   from server truth.
6. **Keep published AARs readable by the Kotlin 2.1.20 consumer baseline**:
   changing the producer compiler can raise Kotlin metadata and stdlib versions
   even when every repository example still builds with the same newer compiler.
   Run `bash scripts/verify-kotlin-2.1-consumer.sh` from `packages/google`; it
   locally publishes and compiles the Play, Horizon, and Amazon artifacts from
   independent Kotlin 2.1.20 Android consumers. CI and the Google release workflow
   run the same guard before Maven Central publication.
7. **A flavor that adds a listener set must also fire it.** Accepting
   `addConnectionStateListener` and never notifying is the "declared but not
   implemented" pattern above, and the bridge that subscribes goes blind. Play
   and Horizon both notify from `handleBillingServiceDisconnected`; Amazon has
   no connection to drop, so its implementation is a documented no-op
   ([#408](https://github.com/hyodotdev/openiap/issues/408)). `bun audit:parity`
   pins the notification in both flavors.
8. **Call openiap directly, never by reflection.** R8 removes what only
   reflection reaches, so the call works in debug and silently does nothing in
   a minified release. A method that only some flavors support belongs on
   `OpenIapProtocol`, with a no-op in the others. `bun audit:parity` rejects
   reflective lookups in the shared source and the framework bridges.

### Build Commands

```bash
# Play flavor (default)
./gradlew :openiap:compilePlayDebugKotlin
./gradlew :openiap:assemblePlayDebug

# Horizon flavor
./gradlew :openiap:compileHorizonDebugKotlin
./gradlew :openiap:assembleHorizonDebug

# Amazon / Fire OS flavor
./gradlew :openiap:compileAmazonDebugKotlin
./gradlew :openiap:assembleAmazonDebug

# Run tests (all flavors)
./gradlew :openiap:test
```

### Version Compatibility

| Flavor  | Billing Library               | Version                    |
| ------- | ----------------------------- | -------------------------- |
| Play    | Google Play Billing           | 9.1.0                      |
| Horizon | horizon-billing-compatibility | 2.0.0 (GPB 7.0 compatible) |
| Amazon  | Amazon Appstore SDK           | 3.0.9                      |

**CRITICAL**: `src/main/` is also compiled by the Amazon flavor, whose SDK is
not Google Billing-compatible. Keep native store SDK types and calls out of
`src/main/`; put them in the matching flavor source set.

Horizon implements the **Billing 7.0 API**, not 8.x/9.x. Code intentionally
shared only between the Play and Horizon implementations must stay within the
following compatibility boundary:

**Safe APIs (exist in both 7.0 and 9.x):**

- `queryProductDetailsAsync()`, `launchBillingFlow()`
- `acknowledgePurchase()`, `consumeAsync()`, `queryPurchasesAsync()`

**DO NOT use in shared code (8.x/9.x only):**

- `enableAutoServiceReconnection()`
- Product-level status codes
- One-time products with multiple offers
- Suspended-subscription queries and product-level replacement parameters
- Billing Programs APIs, including External Payments and Billing Choice

Keep those APIs in `src/play/`. Billing Choice information, dialogs, choice
screen types, and developer-provided billing fields require Play Billing 9.1.0.

### Horizon-Specific APIs

Meta Horizon has different APIs from Google Play:

| OpenIAP API         | Play Implementation | Horizon Implementation        |
| ------------------- | ------------------- | ----------------------------- |
| `verifyPurchase`    | Play Developer API  | Meta S2S `verify_entitlement` |
| `getAvailableItems` | N/A                 | Horizon catalog API           |
| `IapStore`          | `IapStore.Play`     | `IapStore.Horizon`            |

**Horizon-specific types in GraphQL:**

- `VerifyPurchaseHorizonOptions` - Horizon verification parameters
- `VerifyPurchaseResultHorizon` - Horizon verification result

### Amazon-Specific APIs

Amazon Appstore SDK is not Google Billing-compatible. The `amazon` source set
maps OpenIAP product queries, purchases, restore calls, and fulfillment to
`PurchasingService` / `PurchasingListener`.

- Call `PurchasingService.enablePendingPurchases()` before starting a purchase
  so pending Amazon Kids approvals can be delivered.
- Finish fulfilled transactions with
  `PurchasingService.notifyFulfillment(receiptId, FULFILLED)`.
- Appstore SDK 3.0.9 adds `EXISTING_PURCHASE` and `NOT_ELIGIBLE` fulfillment
  results and opt-in add-on subscriptions for selected partners. Do not expose
  those as generally available OpenIAP features without an end-to-end contract.
- `AmazonEarlyRegistrationProvider` registers a placeholder listener at
  process start so the SDK's lifecycle callbacks see the first Activity
  resume; without it the live Appstore purchase Intent is parked until the
  next onResume ([#460](https://github.com/hyodotdev/openiap/issues/460)).
  Keep the provider; `ensureRegistered()` in `initConnection` only swaps the
  placeholder for the module listener.
- A sideloaded build cannot verify that fix end to end. With the sandbox
  property cleared, the live Appstore rejects an unrecognised binary
  (`IAP_CMD_3P_COMP_FAILED`) before any purchase starts, so the dialog itself
  is only observable from a Live App Testing or Appstore install. The
  registration order a sideloaded build does show is asserted by
  `scripts/verify-amazon-registration-order.sh`; run that rather than reading
  `adb logcat -s Kiwi` by hand.
- Signing is not a blocker for that upload. Amazon strips the developer
  signature on ingestion and re-signs with a certificate tied to the developer
  account, so a test build may use any keystore
  ([Understanding Amazon Appstore Submission](https://developer.amazon.com/docs/app-submission/understanding-submission.html)).
  Version code still has to exceed the live one.

### Updating Client Protocol Types and Native Compatibility

1. Update the canonical schema and record the intended Client Protocol version
   in the release card. The CI release workflow owns the version upgrade and
   generated version metadata.
2. Run `cd specs/client && bun run generate` from the monorepo root.
3. Compile ALL THREE flavors to verify:
   ```bash
   ./gradlew :openiap:compilePlayDebugKotlin
   ./gradlew :openiap:compileHorizonDebugKotlin
   ./gradlew :openiap:compileAmazonDebugKotlin
   ```

---

## Example App Identity

Every example builds as `dev.hyo.martie` and requests that app's real SKUs on
purpose: they are the store-test harness for a published app, and sandbox,
receipt, and Live App Testing work depends on it. The one exception is the
Flutter example's macOS runner, `dev.hyo.flutterInappPurchaseExample`.

What belongs to `hyodotdev/Martie` alone is the release side: its EAS project,
the remote version counter, its production environment variables, and anything
uploaded to a store listing. Never point an example at that EAS project. With a
remote app version source, one `eas build` there consumes the product's next
version code and loads its production environment — both have happened.

### Shared Example Acceptance

Use each framework's checked-in example app, including its normal entry point,
navigation, and purchase screens. Add a feature to that example before testing
it on a device so users can run the same check. Native package rows use their
checked-in sample apps.

The two native package examples and seven framework examples must expose the same
catalog, purchase, subscription, restore, verification, and ownership flows with
the same meaning and visible results. Add new diagnostic features to those
existing screens and keep the nine-example acceptance matrix current. A
platform-only feature must show its supported-platform limit explicitly; it
must not silently disappear or turn into a separate test app. A Kit-only change
may reuse existing example flows, but does not count as completing missing
example parity.

Every example's All Products screen (the store panel in Godot) loads the catalog
with one `type: 'all'` query and has a **Check Store APIs** button. It calls
each store API that needs no purchase, sign-in or store screen, and checks the
answer, because a broken bridge can return an empty list without an error. When
the schema gains an operation, list it in `scripts/e2e/api-coverage.mjs`, which
records the scenario that covers it or why none can; its test, which CI runs,
fails until every example that offers the operation calls it.

Do not install a standalone API probe or replace an example's entry point with
a task-only probe. A normal bundle id on a probe does not make it an example.
Keep automation drivers separate from the app; they must navigate the same
screens a user sees. Record the source revision, build entry point, and installed
app identity with device evidence. Leave the normal example installed after
the run, preserving any store-installed test build that must be restored.

### Examples Show Clean Library Usage

Example code is what users copy, so it must read like plain library usage:
calls, values derived from library state, and per-event UI. No spaghetti: no
refs, maps, queues, timers, retries, or ordering patches that exist only to
keep the example correct.

When an example needs that bookkeeping, the gap is in the library. Design the
abstraction there, the same way in every framework, test it, and cut the
example back to plain usage. Shared behavior is specified once in
`specs/client` and checked in every port by shared vectors. Patching the
example is the wrong fix. A review loop that keeps finding new race conditions
in an example is the signal to stop and move the logic.

The purchase flow is the worked example. `createPurchaseFlow`,
`confirmWithIapkit`, and `confirmOnDeviceIOS` own duplicate deliveries,
finishing, recovery, store and on-device verdicts, and pending plan changes,
so purchase screens only subscribe to outcomes. Every SDK runs
`specs/client/vectors/purchase-flow.vectors.json` against its own implementation,
including the generated React Native and Expo core mirrors.

The TypeScript SDKs import the dependency-free `purchase-flow-core.ts` directly.
The published `purchase-flow.ts` entry point re-exports that core and retains
legacy compatibility delegates.

The flow core is vendor-neutral: it takes one confirmation callback and holds no
code for a particular verification service. The confirmers the SDKs ship (IAPKit
and on-device iOS) live beside it, in
`specs/client/src/purchase-flow-confirmers.ts` and each port's own file, and use
only the core's public contract. Each SDK exposes one call per confirmer
(`confirmWithIapkit`, `confirmOnDeviceIOS`) and keeps new building blocks
internal. Published helpers remain as deprecated delegates until the next
major, tracked by `scripts/scheduled-removals.mjs`. Another verification service
is another confirmer, never a branch in the core. New public contracts require
the [Public Contract Design Gate](./02-architecture.md#public-contract-design-gate).

## Cross-Library Verification for Shared-Package Changes (MANDATORY)

> **When:** any change to `packages/google` or `packages/apple` that modifies
> a **public** API surface (class/struct shape, enum cases, function
> signatures, exception/error types). Adding a new field, removing a
> singleton, renaming a method, or adding an enum entry all qualify.

The compiled `packages/google` artifact is consumed as a **native
dependency** by every framework library. A change that compiles inside
`packages/google` alone can still break downstream libraries whose
Kotlin (or Swift) code references the affected symbol.

Before committing any change that touches the following surfaces:

- `packages/google/openiap/src/main/java/dev/hyo/openiap/OpenIapError.kt`
- `specs/client/schema/error.graphql` (ErrorCode enum additions — ripples
  through every generated `Types.*`)
- `packages/apple/Sources/Models/OpenIapError.swift`
- `packages/apple/Sources/OpenIapModule.swift` (public function
  signatures)

you **must** run the downstream compile for every framework library:

```bash
# Android (Google) downstream compile — required for every PR that
# touches packages/google public API
cd libraries/flutter_inapp_purchase && flutter analyze && flutter test
cd libraries/react-native-iap/example/android && ./gradlew :react-native-iap:compileDebugKotlin
cd libraries/expo-iap/example/android && ./gradlew :expo-iap:compileDebugKotlin
cd libraries/kmp-iap && ./gradlew :library:build -x test

# iOS (Apple) downstream compile — framework libraries consume
# openiap-apple as a Swift package, so swift build on the source
# package is the minimum; add library-side Xcode builds when the
# change is non-additive.
cd packages/apple && swift build && swift test --filter OpenIapTests
```

`crosstive-iap` is not in this list: its example compiles the published natives
only. For such a change, also read `libraries/crosstive-iap/modules/iap/ios` and
`android` against the new signatures. The native release commit then builds the
Android example through `ci-crosstive-iap.yml`, and `release-crosstive.yml`
builds the iOS example before it publishes; fix a failure in either before
releasing `crosstive-iap`.

### Mechanical grep guard

Right after changing `OpenIapError.kt`, run this grep to catch stale
singleton references that will fail in downstream compiles:

```bash
grep -rnE "OpenIap(API)?Error\.(DeveloperError|PurchaseFailed|UserCancelled|ServiceUnavailable|BillingUnavailable|ItemUnavailable|BillingError|ItemAlreadyOwned|ItemNotOwned|ServiceDisconnected|FeatureNotSupported|ServiceTimeout|UnknownError)\b" libraries/ packages/google/ \
  | grep -vE "\.(CODE|MESSAGE|Companion|rawValue)" \
  | grep -vE "is Open" \
  | grep -vE "\("
```

Any hit is a call site that uses a now-data-class name without `()` and
will fail to compile — add the parentheses (or the concrete
`debugMessage` argument) before pushing.

### Cross-library SemVer coordination

Breaking a shared-package API (e.g. `object → data class` on
`OpenIapError`) forces a **major** bump on that package (2.0.0) and
cascades into downstream libraries:

| Change in shared package                 | Google/Apple bump                              | Downstream bump                                         |
| ---------------------------------------- | ---------------------------------------------- | ------------------------------------------------------- |
| Add optional field to a type             | minor                                          | minor                                                   |
| Add a new enum case                      | major (Swift/Kotlin exhaustive switches break) | minor                                                   |
| `object` → `data class` / renamed method | major                                          | minor (downstream pins to new major; own API unchanged) |

Release order MUST be: shared packages first (so downstream libraries
can depend on the new version), then framework libraries in any order.

---

## OpenIAP Client Specification (`specs/client`)

### Required Pre-Work

Before writing or editing anything, **ALWAYS** review:

- [`specs/client/CONVENTION.md`](../../specs/client/CONVENTION.md)

### Code Generation

The generation lanes, IR types, language plugins, scripts, schema markers, and
the steps for adding a language are documented once in
[`specs/client/CONVENTION.md`](../../specs/client/CONVENTION.md#code-generation-architecture).
Run `bun run generate` from `specs/client` before committing; single-plugin
scripts are diagnostic only.

---

## Docs Package (packages/docs)

### Pre-commit Checklist

Before committing any changes:

1. Run `npx prettier --write` to format all files
2. **ALWAYS run `npm run lint`** to check for linting issues
3. **ALWAYS run `bun run tsc` or `npm run typecheck`** to check for TypeScript errors
4. Run `npm run build` to ensure no build errors

### ESLint Critical Rule

**ANY function that returns a Promise must be wrapped with `void` operator** when used where a void return is expected:

```typescript
// CORRECT
<button onClick={() => void handleClick()}>Click</button>
<button onClick={() => void navigate("/path")}>Navigate</button>
<button onClick={() => void deleteThing({ id })}>Delete</button>

// INCORRECT - ESLint will flag these
<button onClick={handleClick}>Click</button>
<button onClick={() => navigate("/path")}>Go</button>
```
