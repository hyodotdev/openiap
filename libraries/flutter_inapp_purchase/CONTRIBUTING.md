# Contributing to flutter_inapp_purchase

Start with the [root guide](../../CONTRIBUTING.md) for forking, commits, and
pull requests. This page covers what is specific to this library.

## Setup

You need Flutter 3.44 or newer. From the repository root:

```bash
cd libraries/flutter_inapp_purchase
flutter pub get
```

- iOS and macOS use the OpenIAP Apple module through Swift Package Manager,
  which Flutter 3.44 enables by default; if you turned it off, run
  `flutter config --enable-swift-package-manager`. There is no CocoaPods path.
  Minimum targets are iOS 15.0 and macOS 14.0.
- Android builds against `packages/google` from this repository, so a change
  there is picked up without extra setup.

## Checks

Run these before opening a pull request. CI fails on analyzer warnings.

```bash
git ls-files '*.dart' | grep -v '^lib/types.dart$' | xargs dart format --page-width 80
flutter analyze
flutter test
```

Run them before you stage your changes, so the commit gets the formatted code.
The format command covers tracked files and skips the generated
`lib/types.dart`; run `git add -N <file>` on a new Dart file first. CI does not
check formatting.

## Run the Example

```bash
cd example
flutter pub get
flutter run
```

The example reads settings from `example/env.example`. Product fetch and
purchases need a store test account and a configured catalog; without one, the
app still builds and launches, which is enough for most changes.

## Code Conventions

Naming and API rules are in [AGENTS.md](./AGENTS.md). `lib/types.dart` is
generated; never edit it by hand.
