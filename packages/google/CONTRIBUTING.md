# Contributing to OpenIAP Android

Start with the [root guide](../../CONTRIBUTING.md) for forking, commits, and
pull requests. This page covers what is specific to this package.

## Setup

You need JDK 17 and Android Studio with the Android SDK. Open
`packages/google` in Android Studio and let it sync Gradle. On macOS,
`./scripts/open-android-studio.sh` does the same.

## Checks

Run these before opening a pull request. CI runs the same ones.

```bash
./gradlew :openiap-core:test :openiap:test
./gradlew :openiap-core:apiCheck
```

`apiCheck` fails when the public API of `openiap-core` changes. If the change
is intended, run `./gradlew :openiap-core:apiDump` and commit the updated
`core/api/openiap-core.api`; public API changes need maintainer review. New
behavior needs a unit test.

## Store Flavors

Each store builds as a product flavor:

| Variant                           | Store                     |
| --------------------------------- | ------------------------- |
| `playDebug` / `playRelease`       | Google Play               |
| `horizonDebug` / `horizonRelease` | Meta Horizon OS (Quest)   |
| `amazonDebug` / `amazonRelease`   | Amazon Appstore (Fire OS) |

## Run the Example

```bash
./gradlew :Example:installPlayDebug
adb shell am start -n dev.hyo.martie/.MainActivity
```

Use `installHorizonDebug` or `installAmazonDebug` for the other stores.
Product fetch and purchases need a store test account and a configured
catalog; without one, the app still builds and launches.

Android Studio writes your SDK path to `local.properties` on the first sync.
Add optional settings there, such as `iapkit.api.key`; `local.properties.example`
lists them. The Horizon example uses a shared app ID unless you set
`EXAMPLE_HORIZON_APP_ID` to your own.

## Code Conventions

- Follow the [Kotlin coding conventions](https://kotlinlang.org/docs/coding-conventions.html)
  and the package rules in [CONVENTION.md](CONVENTION.md).
- `openiap/src/main/java/dev/hyo/openiap/Types.kt` is generated from
  `specs/client`; never edit it by hand. Change the schema and regenerate, as
  the [root guide](../../CONTRIBUTING.md#changing-the-client-schema) describes.
- Releases ship from CI. Do not bump versions.
