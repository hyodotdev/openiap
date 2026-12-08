# Contributing to react-native-iap

Start with the [root guide](../../CONTRIBUTING.md) for forking, commits, and pull requests. This page covers what is specific to this library.

## Setup

You need Node.js 22.13 or newer and Yarn 3 through Corepack. iOS work needs macOS, Xcode, and Ruby 3.3 or newer; Android work needs Android Studio.

```bash
cd libraries/react-native-iap
corepack enable
yarn install
yarn specs
```

`yarn install` also installs the example app. `yarn specs` generates the Nitro bridge files; run it again after changing a `src/specs/*.nitro.ts` file.

## Checks

Run these before opening a pull request. CI runs the same ones.

```bash
yarn lint:tsc
yarn test:ci
```

## Run the Example

The example uses the library source from this folder.

```bash
cd example
yarn android
```

For iOS, install the pods first. Rerun `bundle exec pod install` after native dependencies change.

```bash
cd example
bundle install
(cd ios && bundle exec pod install)
yarn ios
```

Product fetch and purchases need a store test account and a configured catalog; without one, the app still builds and launches. IAPKit verification settings go in `example/.env`, copied from `example/.env.example`; see [example/README.md](example/README.md).

## Code Conventions

Naming, API, and error-handling rules are in [AGENTS.md](./AGENTS.md). `src/types.ts` and `nitrogen/generated/` are generated; never edit them by hand.
