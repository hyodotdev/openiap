// How each example app is built for a physical iPhone against this checkout's
// packages/apple and a local IAPKit server at ctx.iapkitUrl. Every build puts
// back the tracked files it touches. Each cell's Maestro flows live in
// flows/<cell>/<scenario>.yaml; `taps` finishes a scenario through WDA where a
// flow cannot tap reliably (every card's button shares a label, or a long list).

import fs from "node:fs";
import path from "node:path";

import { readIfPresent, withRestoredFiles } from "../restore-files.mjs";

// StoreKit returns products in any order, so the first card can be Certified.
const TEN_BULBS = /^10 Bulbs(\n|$)/;

// StoreKit returns products in no fixed order, so tap the monthly plan's button by its title.
const SUBSCRIBE_MONTHLY = { below: /^Premium(\n|$)/, target: /^Subscribe$/ };

const xcodeSigning = (ctx) => [
  "-destination",
  `id=${ctx.udid}`,
  `DEVELOPMENT_TEAM=${ctx.team}`,
  "-allowProvisioningUpdates",
  "-allowProvisioningDeviceRegistration",
];

function setPlistString(ctx, plist, key, value) {
  const set = ctx.runQuiet("/usr/libexec/PlistBuddy", [
    "-c",
    `Set :${key} ${value}`,
    plist,
  ]);
  if (!set)
    ctx.run("/usr/libexec/PlistBuddy", [
      "-c",
      `Add :${key} string ${value}`,
      plist,
    ]);
}

export const CELLS = {
  apple: {
    taps: {
      consumable: { below: TEN_BULBS, target: /^Purchase$/ },
      "non-consumable": { below: "Certified Badge", target: /^Purchase$/ },
      subscription: { below: "dev.hyo.martie.premium", target: /^Subscribe$/ },
      manage: { target: /^Manage Subscription$/ },
      restore: { target: /^Restore Purchases$/ },
    },
    // Its restore only reloads the store's list; the purchase screens verify.
    restoreShows: {
      done: /^Purchases restored\.$/,
      failed: /^Restore failed:/,
      purchase: /^dev\.hyo\.martie\./,
    },
    app: (ctx) =>
      path.join(
        ctx.repoRoot,
        "packages/apple/Example/build/DerivedData/Build/Products/Debug-iphoneos/OpenIapExample.app",
      ),
    async build(ctx) {
      const example = path.join(ctx.repoRoot, "packages/apple/Example");
      const plist = "packages/apple/Example/OpenIapExample/Info.plist";
      if (!fs.existsSync(path.join(ctx.repoRoot, plist))) {
        throw new Error(
          `${plist} is missing; copy Info.plist.example and set IAPKIT_API_KEY`,
        );
      }
      await withRestoredFiles(ctx.repoRoot, [plist], () => {
        setPlistString(
          ctx,
          path.join(ctx.repoRoot, plist),
          "IAPKIT_BASE_URL",
          ctx.iapkitUrl,
        );
        ctx.run(
          "xcodebuild",
          [
            "-project",
            "Martie.xcodeproj",
            "-configuration",
            "Debug",
            "-scheme",
            "OpenIapExample",
            "-derivedDataPath",
            "build/DerivedData",
            ...xcodeSigning(ctx),
          ],
          { cwd: example },
        );
      });
      return this.app(ctx);
    },
  },

  rn: {
    taps: {
      consumable: { below: TEN_BULBS, target: /^Purchase$/ },
      "non-consumable": { below: "Certified Badge", target: /^Purchase$/ },
      subscription: SUBSCRIBE_MONTHLY,
      manage: { target: /^Manage$/ },
      restore: { target: /^Restore Purchases$/ },
    },
    app: (ctx) =>
      path.join(
        ctx.repoRoot,
        "libraries/react-native-iap/example/build/DerivedData/Build/Products/Release-iphoneos/example.app",
      ),
    async build(ctx) {
      const lib = path.join(ctx.repoRoot, "libraries/react-native-iap");
      const example = path.join(lib, "example");
      ctx.run("yarn", ["specs"], { cwd: lib });
      // The Gemfile needs Ruby 3.3+; prefer Homebrew's when the default is older.
      const ruby = [
        "/opt/homebrew/opt/ruby@3.4/bin",
        "/opt/homebrew/opt/ruby/bin",
      ].find((dir) => fs.existsSync(path.join(dir, "ruby")));
      const env = {
        LANG: "en_US.UTF-8",
        ...(ruby ? { PATH: `${ruby}:${process.env.PATH}` } : {}),
      };
      ctx.run("bundle", ["install"], { cwd: example, env });
      ctx.run("bundle", ["exec", "pod", "install"], {
        cwd: path.join(example, "ios"),
        env,
      });
      // A stale NODE_BINARY (an uninstalled Homebrew node) fails the Hermes build phase.
      const xcodeEnvLocal = path.join(example, "ios/.xcode.env.local");
      const nodeBinary = readIfPresent(xcodeEnvLocal)
        ?.toString()
        .match(/NODE_BINARY=(\S+)/)?.[1];
      if (!nodeBinary || !fs.existsSync(nodeBinary)) {
        fs.writeFileSync(
          xcodeEnvLocal,
          `export NODE_BINARY=${process.execPath}\n`,
        );
      }
      // Release embeds the JS bundle, so no Metro; .env.local overrides .env's Android loopback URL.
      await withRestoredFiles(
        ctx.repoRoot,
        ["libraries/react-native-iap/example/.env.local"],
        () => {
          fs.writeFileSync(
            path.join(example, ".env.local"),
            `IAPKIT_BASE_URL=${ctx.iapkitUrl}\n`,
          );
          ctx.run(
            "xcodebuild",
            [
              "-workspace",
              "ios/example.xcworkspace",
              "-configuration",
              "Release",
              "-scheme",
              "example",
              "-derivedDataPath",
              "build/DerivedData",
              ...xcodeSigning(ctx),
            ],
            { cwd: example },
          );
        },
      );
      return this.app(ctx);
    },
  },

  expo: {
    taps: {
      consumable: { target: /^Purchase (10|30) Bulbs$/ },
      "non-consumable": { target: /^Purchase Certified Badge$/ },
      subscription: SUBSCRIBE_MONTHLY,
      manage: { target: /Manage Subscription$/ },
      restore: { target: /Restore Purchases$/ },
    },
    app: (ctx) =>
      path.join(
        ctx.repoRoot,
        "libraries/expo-iap/example/build/DerivedData/Build/Products/Release-iphoneos/ExpoIAPExample.app",
      ),
    async build(ctx) {
      const example = path.join(ctx.repoRoot, "libraries/expo-iap/example");
      const env = {
        LANG: "en_US.UTF-8",
        CI: "1",
        EXPO_PUBLIC_IAPKIT_BASE_URL: ctx.iapkitUrl,
      };
      await withRestoredFiles(
        ctx.repoRoot,
        ["libraries/expo-iap/expo-module.config.json"],
        () => {
          ctx.run(
            "bunx",
            ["expo", "prebuild", "--platform", "ios", "--clean"],
            { cwd: example, env },
          );
          ctx.run("bunx", ["pod-install", "ios"], { cwd: example, env });
          ctx.run(
            "xcodebuild",
            [
              "-workspace",
              "ios/ExpoIAPExample.xcworkspace",
              "-configuration",
              "Release",
              "-scheme",
              "ExpoIAPExample",
              "-derivedDataPath",
              "build/DerivedData",
              ...xcodeSigning(ctx),
            ],
            { cwd: example, env },
          );
        },
      );
      const app = this.app(ctx);
      const config = fs.readFileSync(
        path.join(app, "EXConstants.bundle/app.config"),
        "utf8",
      );
      if (!config.includes(`"iapkitBaseUrl":"${ctx.iapkitUrl}"`)) {
        throw new Error(
          `Expo build did not take EXPO_PUBLIC_IAPKIT_BASE_URL=${ctx.iapkitUrl}`,
        );
      }
      return app;
    },
  },

  "expo-onside": {
    buildOnly: true,
    async build(ctx) {
      const example = path.join(ctx.repoRoot, "libraries/expo-iap/example");
      const env = { LANG: "en_US.UTF-8", CI: "1", EXPO_IAP_ONSIDE: "1" };
      await withRestoredFiles(
        ctx.repoRoot,
        ["libraries/expo-iap/expo-module.config.json"],
        () => {
          ctx.run(
            "bunx",
            ["expo", "prebuild", "--platform", "ios", "--clean"],
            { cwd: example, env },
          );
          ctx.run("bunx", ["pod-install", "ios"], { cwd: example, env });
          ctx.run(
            "xcodebuild",
            [
              "-workspace",
              "ios/ExpoIAPExample.xcworkspace",
              "-configuration",
              "Debug",
              "-scheme",
              "ExpoIAPExample",
              "-destination",
              "generic/platform=iOS",
              "-derivedDataPath",
              "build/DerivedDataOnside",
              "CODE_SIGNING_ALLOWED=NO",
            ],
            { cwd: example, env },
          );
        },
      );
      const framework = path.join(
        example,
        "build/DerivedDataOnside/Build/Products/Debug-iphoneos/ExpoIAPExample.app/Frameworks/OnsideKit.framework/OnsideKit",
      );
      if (!fs.existsSync(framework))
        throw new Error(
          "OnsideKit.framework is not embedded in the Onside build",
        );
      return null;
    },
  },

  // Its screens are React Native's, so it runs the same flows. It links the
  // published openiap-apple, not this checkout's.
  crosstive: {
    flows: "rn",
    taps: {
      consumable: { below: TEN_BULBS, target: /^Purchase$/ },
      "non-consumable": { below: "Certified Badge", target: /^Purchase$/ },
      subscription: SUBSCRIBE_MONTHLY,
      manage: { target: /^Manage$/ },
      restore: { target: /^Restore Purchases$/ },
    },
    app: (ctx) =>
      path.join(
        ctx.repoRoot,
        "libraries/crosstive-iap/example/build/DerivedData/Build/Products/Release-iphoneos/CrosstiveIapExample.app",
      ),
    async build(ctx) {
      const example = path.join(
        ctx.repoRoot,
        "libraries/crosstive-iap/example",
      );
      ctx.run("bun", ["install", "--frozen-lockfile"], { cwd: example });
      ctx.run("bunx", ["crosstive", "build", "ios", "--no-compile"], {
        cwd: example,
      });
      // Release embeds the JS bundle, so no Metro; .env.local overrides .env's Android loopback URL.
      await withRestoredFiles(
        ctx.repoRoot,
        ["libraries/crosstive-iap/example/.env.local"],
        () => {
          fs.writeFileSync(
            path.join(example, ".env.local"),
            `IAPKIT_BASE_URL=${ctx.iapkitUrl}\n`,
          );
          ctx.run(
            "xcodebuild",
            [
              "-project",
              "ios/CrosstiveIapExample.xcodeproj",
              "-configuration",
              "Release",
              "-scheme",
              "CrosstiveIapExample",
              "-derivedDataPath",
              "build/DerivedData",
              ...xcodeSigning(ctx),
            ],
            { cwd: example },
          );
        },
      );
      return this.app(ctx);
    },
  },

  flutter: {
    taps: {
      consumable: { below: TEN_BULBS, target: /^Buy$/ },
      "non-consumable": {
        below: /^Certified Badge(\n|$)/,
        target: /^Buy$/,
      },
      subscription: SUBSCRIBE_MONTHLY,
      manage: { target: /^Manage Subscriptions$/ },
      restore: { target: /Restore Purchases$/ },
    },
    app: (ctx) =>
      path.join(
        ctx.repoRoot,
        "libraries/flutter_inapp_purchase/example/build/ios/iphoneos/Runner.app",
      ),
    async build(ctx) {
      const lib = path.join(ctx.repoRoot, "libraries/flutter_inapp_purchase");
      const example = path.join(lib, "example");
      const packageSwift =
        "libraries/flutter_inapp_purchase/ios/flutter_inapp_purchase/Package.swift";
      const touched = [
        packageSwift,
        "libraries/flutter_inapp_purchase/example/analysis_options.yaml",
        "libraries/flutter_inapp_purchase/example/ios/Flutter/Flutter.podspec",
      ];
      await withRestoredFiles(ctx.repoRoot, touched, () => {
        // Build against this checkout's packages/apple, as verify-apple-swiftpm-consumer-build.sh does.
        const file = path.join(ctx.repoRoot, packageSwift);
        fs.writeFileSync(
          file,
          fs
            .readFileSync(file, "utf8")
            .replace(
              /\.package\(url: "https:\/\/github\.com\/hyodotdev\/openiap\.git", from: "[^"]+"\),/,
              '.package(name: "OpenIAP", path: "../../../../packages/apple"),',
            ),
        );
        for (const resolved of [
          "ios/Runner.xcworkspace/xcshareddata/swiftpm/Package.resolved",
          "ios/Runner.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved",
        ]) {
          fs.rmSync(path.join(example, resolved), { force: true });
        }
        ctx.run("flutter", ["pub", "get"], { cwd: example });
        ctx.run(
          "flutter",
          [
            "build",
            "ios",
            "--release",
            // Without a key here the example falls back to its own .env.
            ...(ctx.iapkitApiKey
              ? [`--dart-define=IAPKIT_API_KEY=${ctx.iapkitApiKey}`]
              : []),
            `--dart-define=IAPKIT_BASE_URL=${ctx.iapkitUrl}`,
          ],
          { cwd: example },
        );
      });
      return this.app(ctx);
    },
  },

  kmp: {
    taps: {
      consumable: { below: TEN_BULBS, target: /^Purchase$/ },
      "non-consumable": { below: "Certified Badge", target: /^Purchase$/ },
      subscription: SUBSCRIBE_MONTHLY,
      // It lists every purchase the account ever made, above the button.
      restore: { target: /^Restore Purchases$/, atEnd: true },
    },
    app: (ctx) =>
      path.join(
        ctx.repoRoot,
        "libraries/kmp-iap/example/iosApp/build/DerivedData/Build/Products/Debug-iphoneos/kmp-iap-example.app",
      ),
    async build(ctx) {
      const iosApp = path.join(
        ctx.repoRoot,
        "libraries/kmp-iap/example/iosApp",
      );
      if (!fs.existsSync(path.join(iosApp, "Configuration/Secrets.xcconfig"))) {
        throw new Error(
          "libraries/kmp-iap/example/iosApp/Configuration/Secrets.xcconfig is missing; copy Secrets.xcconfig.example",
        );
      }
      await withRestoredFiles(
        ctx.repoRoot,
        [
          "libraries/kmp-iap/.swiftpm-locks/default/swiftImport/Package.resolved",
        ],
        () => {
          // `//` starts an xcconfig comment, so the URL is written http:/$()/host.
          const url = ctx.iapkitUrl.replace("://", ":/$()/");
          ctx.run(
            "xcodebuild",
            [
              "-project",
              "iosApp.xcodeproj",
              "-configuration",
              "Debug",
              "-scheme",
              "iosApp",
              "-derivedDataPath",
              "build/DerivedData",
              `IAPKIT_BASE_URL=${url}`,
              ...xcodeSigning(ctx),
            ],
            { cwd: iosApp },
          );
        },
      );
      return this.app(ctx);
    },
  },

  maui: {
    taps: {
      consumable: { below: TEN_BULBS, target: /^Purchase$/ },
      "non-consumable": { below: "Certified Badge", target: /^Purchase$/ },
      subscription: SUBSCRIBE_MONTHLY,
      manage: { target: /Manage Subscriptions$/ },
      restore: { target: /Restore Purchases$/ },
    },
    app: (ctx) =>
      path.join(
        ctx.repoRoot,
        "libraries/maui-iap/example/OpenIap.Maui.Example/bin/Debug/net10.0-ios/ios-arm64/OpenIap.Maui.Example.app",
      ),
    async build(ctx) {
      // The iOS binding links packages/apple's xcframework; rebuild it from this checkout.
      ctx.run("bash", ["packages/apple/scripts/build-xcframework.sh"]);
      const example = path.join(
        ctx.repoRoot,
        "libraries/maui-iap/example/OpenIap.Maui.Example",
      );
      ctx.run(
        "dotnet",
        [
          "build",
          "-f",
          "net10.0-ios",
          "-p:RuntimeIdentifier=ios-arm64",
          `-p:IapkitBaseUrl=${ctx.iapkitUrl}`,
          "--nologo",
        ],
        { cwd: example },
      );
      return this.app(ctx);
    },
  },

  godot: {
    // The canvas shows no text to WDA, so the API check is read from this file in the app's data.
    logFile: "Documents/logs/godot.log",
    // The canvas is letterboxed, so the flows' positions only fit tall iPhones.
    screenRatio: { min: 2.05, max: 2.27 },
    app: (ctx) =>
      path.join(
        ctx.repoRoot,
        "libraries/godot-iap/Example/ios/DerivedData/Build/Products/Debug-iphoneos/Martie.app",
      ),
    async build(ctx) {
      const lib = path.join(ctx.repoRoot, "libraries/godot-iap");
      const config = "libraries/godot-iap/Example/iapkit.cfg";
      if (!fs.existsSync(path.join(ctx.repoRoot, config))) {
        throw new Error(
          `${config} is missing; copy iapkit.cfg.example and set api_key`,
        );
      }
      // export-ios rebuilds the committed frameworks from this checkout; the release workflow owns committing them.
      await withRestoredFiles(
        ctx.repoRoot,
        [config, "libraries/godot-iap/addons/godot-iap/bin/ios"],
        () => {
          const file = path.join(ctx.repoRoot, config);
          fs.writeFileSync(
            file,
            fs
              .readFileSync(file, "utf8")
              .replace(/^base_url=.*$/m, `base_url="${ctx.iapkitUrl}"`),
          );
          ctx.run("make", ["export-ios"], { cwd: lib });
        },
      );
      ctx.run(
        "xcodebuild",
        [
          "-project",
          "Example/ios/Martie.xcodeproj",
          "-configuration",
          "Debug",
          "-scheme",
          "Martie",
          "-derivedDataPath",
          "Example/ios/DerivedData",
          ...xcodeSigning(ctx),
        ],
        { cwd: lib },
      );
      return this.app(ctx);
    },
  },
};
