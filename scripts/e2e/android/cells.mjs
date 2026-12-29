// How each example app is built for one Android store against this checkout,
// as `.claude/commands/e2e-tests.md` prescribes. A device build links the store
// of the device ANDROID_SERIAL names, and its output must carry
// `openiap: store=<store> (source=device;`; with no device (Horizon here) the
// store is pinned and the line says `source=explicit`. Every build puts back
// the tracked files it touches (see ../restore-files.mjs).

import fs from "node:fs";
import path from "node:path";

import { readEnv } from "../env-file.mjs";
import { withRestoredFiles } from "../restore-files.mjs";

const LOOPBACK = "http://127.0.0.1:3100";
const FLAVOR = { play: "Play", amazon: "Amazon", horizon: "Horizon" };

/** Throws a preflight error naming every problem with the example's ignored IAPKit config. */
function requireConfig(
  where,
  { apiKey, baseUrl, sandbox },
  store,
  { baseUrlOverridden = false, sandboxOverridden = false } = {},
) {
  const problems = [];
  if (!apiKey) problems.push("no IAPKit API key");
  else if (!apiKey.startsWith("openiap-kit_pk_"))
    problems.push(
      "the IAPKit API key is not an openiap-kit_pk_ publishable key",
    );
  if (!baseUrlOverridden && baseUrl !== LOOPBACK)
    problems.push(
      `base URL is ${baseUrl ? `"${baseUrl}"` : "unset"}, expected ${LOOPBACK}`,
    );
  if (
    store === "amazon" &&
    !sandboxOverridden &&
    String(sandbox).toLowerCase() !== "true"
  )
    problems.push("the Amazon RVS sandbox flag is not true");
  if (problems.length)
    throw new Error(`preflight: ${where}: ${problems.join("; ")}`);
}

/** The store line every non-flavor build prints; Godot prefixes it with [GodotIap]. */
function requireStoreLine(logFile, store, source) {
  const log = fs.readFileSync(logFile, "utf8");
  const line = `openiap: store=${store} (source=${source};`;
  if (!log.includes(line)) {
    const seen = log.match(/openiap: store=\w+ \(source=\w+;/g)?.at(-1);
    throw new Error(
      `build did not link ${store}: expected "${line}", saw ${seen ? `"${seen}"` : "no store line"}`,
    );
  }
  return line;
}

// A device build follows ANDROID_SERIAL; Horizon without a Quest pins the store instead.
function storeEnv(ctx) {
  if (ctx.store === "horizon")
    return { ORG_GRADLE_PROJECT_openiapStore: "horizon", ANDROID_SERIAL: "" };
  return { ANDROID_SERIAL: ctx.serial, ORG_GRADLE_PROJECT_openiapStore: "" };
}
const storeSource = (ctx) => (ctx.store === "horizon" ? "explicit" : "device");

/** Publishes this checkout's openiap-google to a folder: a Godot export links it only from a Maven repository. */
function publishGoogle(ctx) {
  const repo = path.join(ctx.cellOut, "maven");
  const google = path.join(ctx.repoRoot, "packages/google");
  ctx.run(
    path.join(google, "gradlew"),
    [
      ":openiap-core:publishMavenPublicationToMavenLocal",
      ":openiap:publishMavenPublicationToMavenLocal",
      `-POPENIAP_PUBLISH_VARIANT=${ctx.store}`,
      `-Dmaven.repo.local=${repo}`,
    ],
    { cwd: google },
  );
  return repo;
}

// Embeds the JS bundle in the debug APK so no Metro is needed (React Native and Expo).
function embedBundleInitScript(out) {
  const file = path.join(out, "embed-js-bundle.gradle");
  fs.writeFileSync(
    file,
    "allprojects { p -> p.plugins.withId('com.facebook.react') { p.extensions.getByName('react').debuggableVariants.set([]) } }\n",
  );
  return file;
}

function apiKeyFromRnEnv(repoRoot) {
  return readEnv(path.join(repoRoot, "libraries/react-native-iap/example/.env"))
    .IAPKIT_API_KEY;
}

/** Where a canvas example's points land on this screen, as Maestro's "x%,y%". */
export function canvasPoints({ width, height, points }, screen) {
  const scale = Math.min(screen.width / width, screen.height / height);
  const percent = (at, canvas, full) =>
    `${((((at - canvas / 2) * scale) / full + 0.5) * 100).toFixed(1)}%`;
  return Object.fromEntries(
    Object.entries(points).map(([name, [x, y]]) => [
      name,
      `${percent(x, width, screen.width)},${percent(y, height, screen.height)}`,
    ]),
  );
}

export const CELLS = {
  google: {
    title: "packages/google Example",
    preflight(ctx) {
      const props = readEnv(
        path.join(ctx.repoRoot, "packages/google/local.properties"),
      );
      requireConfig(
        "packages/google/local.properties",
        {
          apiKey: props["iapkit.api.key"],
          baseUrl: props["iapkit.base.url"],
          sandbox: props["amazon.rvs.sandbox"],
        },
        ctx.store,
      );
    },
    apk: (ctx) =>
      path.join(
        ctx.repoRoot,
        `packages/google/Example/build/outputs/apk/${ctx.store}/debug/Example-${ctx.store}-debug.apk`,
      ),
    async build(ctx) {
      // The flavor in the task name picks the store; it prints no store line.
      ctx.run("./gradlew", [`:Example:assemble${FLAVOR[ctx.store]}Debug`], {
        cwd: path.join(ctx.repoRoot, "packages/google"),
        env: storeEnv(ctx),
      });
      return `flavor task assemble${FLAVOR[ctx.store]}Debug`;
    },
  },

  rn: {
    title: "react-native-iap example",
    unavailable: {
      amazon: {
        upgrade: "the example offers plan changes only for Play base plans",
      },
    },
    preflight(ctx) {
      const example = path.join(
        ctx.repoRoot,
        "libraries/react-native-iap/example",
      );
      // react-native-dotenv lets .env.local override .env.
      const env = {
        ...readEnv(path.join(example, ".env")),
        ...readEnv(path.join(example, ".env.local")),
      };
      requireConfig(
        "libraries/react-native-iap/example/.env",
        {
          apiKey: env.IAPKIT_API_KEY,
          baseUrl: env.IAPKIT_BASE_URL,
          sandbox: env.AMAZON_RVS_SANDBOX,
        },
        ctx.store,
      );
    },
    apk: (ctx) =>
      path.join(
        ctx.repoRoot,
        "libraries/react-native-iap/example/android/app/build/outputs/apk/debug/app-debug.apk",
      ),
    async build(ctx) {
      const lib = path.join(ctx.repoRoot, "libraries/react-native-iap");
      ctx.run("yarn", ["specs"], { cwd: lib });
      ctx.run(
        "./gradlew",
        [
          "--init-script",
          embedBundleInitScript(ctx.cellOut),
          ":app:assembleDebug",
        ],
        { cwd: path.join(lib, "example/android"), env: storeEnv(ctx) },
      );
      return requireStoreLine(ctx.buildLog, ctx.store, storeSource(ctx));
    },
  },

  expo: {
    title: "expo-iap example",
    preflight(ctx) {
      const example = path.join(ctx.repoRoot, "libraries/expo-iap/example");
      const env = {
        ...readEnv(path.join(example, ".env")),
        ...readEnv(path.join(example, ".env.local")),
      };
      requireConfig(
        "libraries/expo-iap/example/.env(.local)",
        {
          apiKey: env.EXPO_PUBLIC_IAPKIT_API_KEY,
          baseUrl: env.EXPO_PUBLIC_IAPKIT_BASE_URL,
          sandbox: env.EXPO_PUBLIC_AMAZON_RVS_SANDBOX,
        },
        ctx.store,
        { baseUrlOverridden: true, sandboxOverridden: true },
      );
    },
    apk: (ctx) =>
      path.join(
        ctx.repoRoot,
        "libraries/expo-iap/example/android/app/build/outputs/apk/debug/app-debug.apk",
      ),
    async build(ctx) {
      const example = path.join(ctx.repoRoot, "libraries/expo-iap/example");
      // EXPO_PUBLIC_* wins over the .env chain; a leftover EXPO_IAP_* pin would outrank the device.
      const env = {
        CI: "1",
        EXPO_PUBLIC_IAPKIT_BASE_URL: LOOPBACK,
        EXPO_PUBLIC_AMAZON_RVS_SANDBOX:
          ctx.store === "amazon" ? "true" : "false",
        EXPO_IAP_HORIZON: "",
        EXPO_IAP_FIREOS: "",
        ...storeEnv(ctx),
      };
      await withRestoredFiles(
        ctx.repoRoot,
        ["libraries/expo-iap/expo-module.config.json"],
        async () => {
          ctx.run(
            "bunx",
            ["expo", "prebuild", "--platform", "android", "--clean"],
            { cwd: example, env },
          );
          const gradleProperties = fs.readFileSync(
            path.join(example, "android/gradle.properties"),
            "utf8",
          );
          if (
            /^\s*(openiapStore|horizonEnabled|fireOsEnabled)\s*=/m.test(
              gradleProperties,
            )
          ) {
            throw new Error(
              "prebuild wrote a store pin into android/gradle.properties; unset EXPO_IAP_* and rebuild",
            );
          }
          ctx.run(
            "./gradlew",
            [
              "--init-script",
              embedBundleInitScript(ctx.cellOut),
              ":app:assembleDebug",
            ],
            { cwd: path.join(example, "android"), env },
          );
        },
      );
      return requireStoreLine(ctx.buildLog, ctx.store, storeSource(ctx));
    },
  },

  // Its screens are React Native's, so it runs the same flows.
  crosstive: {
    title: "crosstive-iap example",
    flows: "rn",
    unavailable: {
      amazon: {
        upgrade: "the example offers plan changes only for Play base plans",
      },
    },
    preflight(ctx) {
      const example = path.join(
        ctx.repoRoot,
        "libraries/crosstive-iap/example",
      );
      const env = {
        ...readEnv(path.join(example, ".env")),
        ...readEnv(path.join(example, ".env.local")),
      };
      requireConfig(
        "libraries/crosstive-iap/example/.env",
        {
          apiKey: env.IAPKIT_API_KEY,
          baseUrl: env.IAPKIT_BASE_URL,
          sandbox: env.AMAZON_RVS_SANDBOX,
        },
        ctx.store,
      );
    },
    apk: (ctx) =>
      path.join(
        ctx.repoRoot,
        "libraries/crosstive-iap/example/android/app/build/outputs/apk/debug/app-debug.apk",
      ),
    async build(ctx) {
      const example = path.join(
        ctx.repoRoot,
        "libraries/crosstive-iap/example",
      );
      ctx.run("bun", ["install", "--frozen-lockfile"], { cwd: example });
      ctx.run("bunx", ["crosstive", "build", "android", "--no-compile"], {
        cwd: example,
      });
      ctx.run(
        "./gradlew",
        [
          "--init-script",
          embedBundleInitScript(ctx.cellOut),
          ":app:assembleDebug",
        ],
        { cwd: path.join(example, "android"), env: storeEnv(ctx) },
      );
      return requireStoreLine(ctx.buildLog, ctx.store, storeSource(ctx));
    },
  },

  flutter: {
    title: "flutter_inapp_purchase example",
    preflight(ctx) {
      requireConfig(
        "libraries/react-native-iap/example/.env (Flutter takes its key as --dart-define)",
        { apiKey: apiKeyFromRnEnv(ctx.repoRoot) },
        ctx.store,
        { baseUrlOverridden: true, sandboxOverridden: true },
      );
    },
    apk: (ctx) =>
      path.join(
        ctx.repoRoot,
        "libraries/flutter_inapp_purchase/example/build/app/outputs/flutter-apk/app-debug.apk",
      ),
    async build(ctx) {
      const example = path.join(
        ctx.repoRoot,
        "libraries/flutter_inapp_purchase/example",
      );
      const defines = [
        `--dart-define=IAPKIT_API_KEY=${apiKeyFromRnEnv(ctx.repoRoot)}`,
        `--dart-define=IAPKIT_BASE_URL=${LOOPBACK}`,
        `--dart-define=AMAZON_RVS_SANDBOX=${ctx.store === "amazon"}`,
      ];
      // `flutter pub get` (also run by `flutter build`) rewrites the example's analysis_options.yaml.
      await withRestoredFiles(
        ctx.repoRoot,
        ["libraries/flutter_inapp_purchase/example/analysis_options.yaml"],
        async () => {
          ctx.run("flutter", ["pub", "get"], { cwd: example });
          ctx.run("flutter", ["build", "apk", "--debug", ...defines], {
            cwd: example,
            env: storeEnv(ctx),
            redact: defines[0],
          });
        },
      );
      return requireStoreLine(ctx.buildLog, ctx.store, storeSource(ctx));
    },
  },

  kmp: {
    title: "kmp-iap example",
    preflight(ctx) {
      // composeApp/build.gradle.kts reads only the first of these that exists.
      const candidates = [
        "libraries/kmp-iap/.env",
        "libraries/kmp-iap/example/.env",
      ];
      const file =
        candidates.find((name) =>
          fs.existsSync(path.join(ctx.repoRoot, name)),
        ) ?? candidates[1];
      const env = readEnv(path.join(ctx.repoRoot, file));
      requireConfig(
        file,
        {
          apiKey: env.IAPKIT_API_KEY,
          baseUrl: env.IAPKIT_BASE_URL,
          sandbox: env.AMAZON_RVS_SANDBOX,
        },
        ctx.store,
      );
    },
    apk: (ctx) =>
      path.join(
        ctx.repoRoot,
        `libraries/kmp-iap/example/composeApp/build/outputs/apk/${ctx.store}/debug/composeApp-${ctx.store}-debug.apk`,
      ),
    async build(ctx) {
      const flavor = FLAVOR[ctx.store];
      ctx.run(
        "./gradlew",
        [
          `:library:compile${flavor}DebugKotlinAndroid`,
          `:example:composeApp:assemble${flavor}Debug`,
        ],
        {
          cwd: path.join(ctx.repoRoot, "libraries/kmp-iap"),
          env: storeEnv(ctx),
        },
      );
      return `flavor task assemble${flavor}Debug`;
    },
  },

  maui: {
    title: "maui-iap example",
    preflight(ctx) {
      const props = fs.readFileSync(
        path.join(
          ctx.repoRoot,
          "libraries/maui-iap/example/OpenIap.Maui.Example/iapkit.props",
        ),
        "utf8",
      );
      const tag = (name) =>
        props.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1];
      // The base URL and sandbox flag are passed on the command line; the key comes from iapkit.props.
      requireConfig(
        "libraries/maui-iap/example/OpenIap.Maui.Example/iapkit.props",
        { apiKey: tag("IapkitApiKey") },
        ctx.store,
        { baseUrlOverridden: true, sandboxOverridden: true },
      );
    },
    apk: (ctx) =>
      path.join(
        ctx.repoRoot,
        "libraries/maui-iap/example/OpenIap.Maui.Example/bin/Debug/net10.0-android/dev.hyo.martie-Signed.apk",
      ),
    async build(ctx) {
      const lib = path.join(ctx.repoRoot, "libraries/maui-iap");
      const google = path.join(ctx.repoRoot, "packages/google");
      const gradlew = path.join(google, "gradlew");
      // The example links these prebuilt AARs, and dotnet does not rebuild them.
      ctx.run(
        gradlew,
        [
          ":openiap-core:assembleRelease",
          `:openiap:assemble${FLAVOR[ctx.store]}Release`,
        ],
        { cwd: google },
      );
      ctx.run(gradlew, [":openiap:assembleRelease"], {
        cwd: path.join(lib, "android"),
      });
      // An incremental build can ship stale resource ids, and the app then dies at launch with
      // Resources$NotFoundException; build the Android target from clean outputs.
      for (const dir of ["bin", "obj"])
        fs.rmSync(
          path.join(
            lib,
            `example/OpenIap.Maui.Example/${dir}/Debug/net10.0-android`,
          ),
          { recursive: true, force: true },
        );
      const store = ctx.store === "horizon" ? ["-p:OpenIapStore=horizon"] : [];
      ctx.run(
        "dotnet",
        [
          "build",
          "example/OpenIap.Maui.Example/OpenIap.Maui.Example.csproj",
          "-p:TargetFrameworks=net10.0-android",
          "-p:EmbedAssembliesIntoApk=true",
          `-p:IapkitBaseUrl=${LOOPBACK}`,
          `-p:AmazonRvsSandbox=${ctx.store === "amazon"}`,
          ...store,
          "--nologo",
        ],
        { cwd: lib, env: storeEnv(ctx) },
      );
      return requireStoreLine(ctx.buildLog, ctx.store, storeSource(ctx));
    },
  },

  godot: {
    title: "godot-iap example",
    // Positions on the 720x1280 canvas, which Godot scales to fit and centres.
    canvas: {
      width: 720,
      height: 1280,
      points: {
        STORE: [555, 77],
        CONSUMABLE: [360, 369],
        NON_CONSUMABLE: [360, 539],
        SUBSCRIPTION: [360, 624],
        UPGRADE: [360, 709],
        RESTORE: [360, 819],
        API_CHECK: [360, 989],
      },
    },
    preflight(ctx) {
      const cfg = readEnv(
        path.join(ctx.repoRoot, "libraries/godot-iap/Example/iapkit.cfg"),
      );
      requireConfig(
        "libraries/godot-iap/Example/iapkit.cfg",
        { apiKey: cfg.api_key, baseUrl: cfg.base_url },
        ctx.store,
        { sandboxOverridden: true },
      );
    },
    apk: (ctx) =>
      path.join(ctx.repoRoot, "libraries/godot-iap/Example/android/Martie.apk"),
    async build(ctx) {
      const lib = path.join(ctx.repoRoot, "libraries/godot-iap");
      const config = "libraries/godot-iap/Example/iapkit.cfg";
      const presets = "libraries/godot-iap/Example/export_presets.cfg";
      // export-android rebuilds the committed plugin AARs from this checkout; the release workflow owns committing them.
      const touched = [
        config,
        presets,
        "libraries/godot-iap/addons/godot-iap/android",
      ];
      await withRestoredFiles(ctx.repoRoot, touched, async () => {
        const file = path.join(ctx.repoRoot, config);
        const cfg = fs
          .readFileSync(file, "utf8")
          .replace(/^\s*amazon_rvs_sandbox\s*=.*\n?/gm, "");
        fs.writeFileSync(
          file,
          cfg.replace(
            /^\[iapkit\][^\S\n]*$/m,
            `[iapkit]\namazon_rvs_sandbox=${ctx.store === "amazon"}`,
          ),
        );
        if (ctx.store === "horizon") {
          const presetFile = path.join(ctx.repoRoot, presets);
          fs.writeFileSync(
            presetFile,
            fs
              .readFileSync(presetFile, "utf8")
              .replace(
                /^\[preset\.1\.options\]$/m,
                '[preset.1.options]\n\nopeniap/android_store="horizon"',
              ),
          );
        }
        ctx.run(
          "make",
          ["export-android", `OPENIAP_MAVEN_REPO=${publishGoogle(ctx)}`],
          { cwd: lib, env: storeEnv(ctx) },
        );
      });
      return requireStoreLine(ctx.buildLog, ctx.store, storeSource(ctx));
    },
  },
};
