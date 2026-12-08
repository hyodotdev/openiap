# Contributing to OpenIAP Android

Start with the [root guide](../../CONTRIBUTING.md) for forking, commits, and
pull requests. This page covers what is specific to this package.

## Setup

You need JDK 17 and Android Studio with the Android SDK. Open
`packages/google` in Android Studio and let it sync Gradle, or open it with:

```bash
cd packages/google
./scripts/open-android-studio.sh
```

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

Local settings go in `local.properties`, copied from
`local.properties.example`. Horizon billing needs `EXAMPLE_HORIZON_APP_ID`,
which comes from an app in a Meta developer account; without it, the Horizon
billing client cannot connect.

## Code Conventions

- Follow the [Kotlin coding conventions](https://kotlinlang.org/docs/coding-conventions.html)
  and the package rules in [CONVENTION.md](CONVENTION.md).
- `openiap/src/main/java/dev/hyo/openiap/Types.kt` is generated from
  `specs/client`; never edit it by hand. Change the schema and regenerate, as
  the [root guide](../../CONTRIBUTING.md#changing-the-client-schema) describes.
- Releases ship from CI. Do not bump versions.
