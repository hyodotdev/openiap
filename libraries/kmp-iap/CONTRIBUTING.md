# Contributing to kmp-iap

Start with the [root guide](../../CONTRIBUTING.md) for forking, commits, and
pull requests. This page covers what is specific to this library.

## Setup

You need JDK 17 and Android Studio with the Android SDK. iOS work needs macOS
with Xcode. Gradle pins the Kotlin version, so there is nothing else to
install.

Open `libraries/kmp-iap` in Android Studio and let it sync Gradle.

## Checks

Run the unit tests before opening a pull request. CI runs them for every
store flavor (`Play`, `Horizon`, `Amazon`).

```bash
cd libraries/kmp-iap
./gradlew :library:testPlayDebugUnitTest
```

## Run the Example

```bash
./gradlew :example:composeApp:assemblePlayDebug   # Android APK
xed example/iosApp                                # iOS: open in Xcode, then Run
```

Product fetch and purchases need a store test account and a configured
catalog; without one, the app still builds and launches. IAPKit verification
settings are in [example/README.md](example/README.md): `.env` for Android and
`Secrets.xcconfig` for iOS.

## Where Code Lives

```text
kmp-iap/
├── library/src/
│   ├── commonMain/   # Shared code
│   ├── androidMain/  # Android
│   └── iosMain/      # iOS
└── example/
    ├── composeApp/   # Compose Multiplatform app
    └── iosApp/       # iOS app
```

## iOS Build

The iOS side imports `packages/apple` from this repository through Swift
Package Manager; `library/build.gradle.kts` sets this up, and Gradle generates
the Kotlin bindings during the build. To check the full iOS build without
CocoaPods, run:

```bash
bash scripts/verify-swiftpm-build.sh
```

## Code Conventions

Naming and API rules are in [AGENTS.md](./AGENTS.md). The generated `Types.kt`
under `library/src/commonMain/.../openiap/` must never be edited by hand, and
native versions in `openiap-versions.json` change only through release CI.
