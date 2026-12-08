# Contributing to maui-iap

Start with the [root guide](../../CONTRIBUTING.md) for forking, commits, and
pull requests. This page covers what is specific to this library.

## Setup

You need the .NET 10 SDK. Running the example also needs the MAUI workload,
plus Xcode for iOS and macCatalyst or JDK 17 and the Android SDK for Android.

```bash
sudo dotnet workload install maui
```

## Checks

Run these from `libraries/maui-iap` before opening a pull request. CI runs the
same ones.

```bash
dotnet build src/OpenIap.Maui/OpenIap.Maui.csproj -p:TargetFrameworks=net10.0
dotnet test tests/OpenIap.Maui.Tests/OpenIap.Maui.Tests.csproj -p:TargetFrameworks=net10.0
dotnet run --project tests/OpenIap.Maui.ContractTests/OpenIap.Maui.ContractTests.csproj --framework net10.0 -p:TargetFrameworks=net10.0 --no-launch-profile
```

## Run the Example

See [example/README.md](example/README.md). Android runs need the Google AARs
built first, as the [Example app](README.md#example-app) section shows.
Product fetch and purchases need a store test account and a configured
catalog; without one, the app still builds and launches.

## Code Conventions

Naming and API rules are in [AGENTS.md](AGENTS.md). `src/OpenIap.Maui/Types.cs`
is generated; never edit it by hand.
