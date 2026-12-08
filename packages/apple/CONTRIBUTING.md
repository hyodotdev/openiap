# Contributing to OpenIAP Apple

Start with the [root guide](../../CONTRIBUTING.md) for forking, commits, and
pull requests. This page covers what is specific to this package.

## Setup

You need macOS with Xcode 26. Open the package in Xcode:

```bash
cd packages/apple
open Package.swift
```

## Checks

Run these before opening a pull request. CI runs the same ones.

```bash
swift build
swift test
```

New behavior needs a test under `Tests/`.

## Run the Example

Open `Example/Martie.xcodeproj` in Xcode and run it on a simulator or device.
Product fetch and purchases need an App Store Connect sandbox account and a
configured catalog; without one, the app still builds and launches.

## Code Conventions

- Naming rules are in [CONVENTION.md](CONVENTION.md). In short: an acronym at
  the start or middle of a name is PascalCase (`IapModule`), and at the end it
  is all caps (`ProductIAP`, `ManagerIOS`).
- `Sources/Models/Types.swift` is generated from `specs/client`; never edit it
  by hand. Change the schema and regenerate, as the
  [root guide](../../CONTRIBUTING.md#changing-the-client-schema) describes.
- Releases ship through Swift Package Manager from CI. Do not bump versions.
