# Contributing to expo-iap

Start with the [root guide](../../CONTRIBUTING.md) for forking, commits, and pull requests. This page covers what is specific to this library.

## Setup

You need Bun and Node.js 22. iOS work needs macOS with Xcode; Android work needs Android Studio. Use Bun only: never add a `package-lock.json` or `yarn.lock`.

```bash
cd libraries/expo-iap
bun install
```

## Checks

Run these from `libraries/expo-iap` before opening a pull request. CI runs the same ones.

```bash
bun run lint:tsc
bun run test
(cd example && bun install && bun run test)
```

Use `bun run test`, not `bun test`: the second runs Bun's own test runner instead of Jest. Library tests live in `src/__tests__/`, example tests in `example/__tests__/`.

To format and fix lint issues, run `bun run lint:ci`.

## Run the Example

The example uses the library source from this folder, so a change in `src/` shows up after the app reloads.

```bash
cd example
bun install
bun run ios       # or: bun run android
```

The first run generates `example/ios` and `example/android`. Product fetch and purchases need a store test account and a configured catalog; without one, the app still builds and launches. IAPKit verification settings go in `example/.env`, copied from `example/.env.example`; see [example/README.md](example/README.md).

## Code Conventions

Naming and API rules are in [AGENTS.md](./AGENTS.md). `src/types.ts` and the other files listed in the root [AGENTS.md](../../AGENTS.md#auto-generated-files-do-not-edit) are generated; never edit them by hand. Native versions in `openiap-versions.json` change only through release CI.
