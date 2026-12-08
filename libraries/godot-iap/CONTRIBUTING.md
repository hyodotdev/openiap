# Contributing to godot-iap

Start with the [root guide](../../CONTRIBUTING.md) for forking, commits, and
pull requests. This page covers what is specific to this library.

## Setup

You need [Godot 4.7.1](https://godotengine.org/download); the released plugin
still supports Godot 4.3 and newer. Android work needs Android Studio and
JDK 17. iOS and macOS work needs macOS with Xcode 26.5 or newer.

```bash
cd libraries/godot-iap
make setup
```

`make setup` downloads `godot-lib.aar` for Android builds and the pinned
SwiftGodot source for the iOS extension.

## Checks

Run the headless GDScript tests before opening a pull request. CI runs most of
these suites but not all, so run them locally.

```bash
make test
```

`make test` looks for Godot at `/Applications/Godot.app`. Set `GODOT` if it is
elsewhere, for example `make test GODOT=$(which godot)`.

## Where Code Lives

```text
godot-iap/
├── addons/godot-iap/   # Plugin source; Example/addons links here
├── android/            # Android plugin (Kotlin)
├── ios-gdextension/    # iOS and macOS extension (Swift)
├── Example/            # Development project
└── scripts/            # Build and test scripts
```

Edit `addons/godot-iap/` only; `Example/addons` is a link to it.

## Build and Run the Example

```bash
make help          # List every command
make android       # Build the Android AAR
make ios           # Build the iOS frameworks
make run-android   # Build, export, and run on a connected Android device
make run-ios       # Export the iOS project and open it in Xcode
```

Running on a device needs that device connected. `make run-android` needs the
Godot 4.7.1 export templates (Editor > Manage Export Templates) and calls `adb`
from `~/Library/Android/sdk`, the macOS Android Studio default. Product fetch and purchases
also need a store test account and a configured catalog.

The iOS and macOS frameworks under `addons/godot-iap/bin/` are prebuilt and
committed. If you change `ios-gdextension/`, build them with `make ios` or
`make macos` to test locally, but leave the committed binaries for the maintainer to update; CI does
not build frameworks for pull requests from forks.

## Code Conventions

Naming and API rules are in [AGENTS.md](AGENTS.md). `addons/godot-iap/types.gd`
is generated; never edit it by hand.
