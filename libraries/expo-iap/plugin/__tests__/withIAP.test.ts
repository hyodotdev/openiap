import type {ExpoConfig} from '@expo/config-types';
import {compileModsAsync, WarningAggregator} from 'expo/config-plugins';
import plugin, {
  applyOnsideInfoPlist,
  computeAutolinkModules,
  ensureOnsidePodIOS,
  modifyAppBuildGradle,
  normalizeGeneratedGroovyAppBuildGradle,
  normalizeGeneratedGroovyProjectBuildGradle,
  resolveAlternativeBillingIOS,
  resolveAmazonAppstoreKey,
  resolveAmazonPlatformFlags,
  resolveAndroidStoreSelection,
  resolveHorizonAppId,
  resolveModuleSelection,
  resolvePinnedAndroidStore,
  storeGradleProperties,
  syncAmazonAppstoreKey,
  resolveVegaProjectOptions,
  syncHorizonAppIdMetaData,
} from '../src/withIAP';
import {getAndroidLocalPathInput} from '../src/withLocalOpenIAP';
import type {
  AutolinkState,
  ExpoIapPluginOptions,
  OnsideInfoPlist,
} from '../src/withIAP';
import type {ExpoIapPluginCommonOptions} from '../src/expoConfig.augmentation';
import {
  createVegaAppJson,
  createVegaEntryPoint,
  createVegaManifest,
  isVegaTargetProject,
  mergeVegaPackageJson,
  normalizeVegaPackageId,
  resolveVegaProjectSettings,
} from '../src/withVega';

// Type-level expectations
const autoModeOptions: ExpoIapPluginCommonOptions = {
  modules: {onside: true, amazon: {fireOS: false, vegaOS: false}},
};

const groupedAmazonOptions: ExpoIapPluginCommonOptions = {
  modules: {amazon: {fireOS: true, vegaOS: true}},
};

const typedPluginOptions: ExpoIapPluginOptions = {
  iapkitApiKey: 'openiap-kit_test',
  module: 'auto',
  modules: {amazon: {fireOS: false, vegaOS: true}},
  android: {
    amazon: {
      vegaOS: {packageId: 'dev.example.vega'},
    },
  },
};

const explicitModeOptions: ExpoIapPluginCommonOptions = {
  module: 'onside',
};

const invalidExplicitOptions: ExpoIapPluginCommonOptions = {
  modules: {onside: false},
};

const explicitModeWithPlatformModules: ExpoIapPluginCommonOptions = {
  module: 'expo-iap',
  modules: {horizon: true, amazon: {fireOS: true, vegaOS: false}},
};

// @ts-expect-error the module choice already selects Onside
const explicitOnsideWithOnsideModule: ExpoIapPluginCommonOptions = {
  module: 'onside',
  modules: {onside: true},
};
void autoModeOptions;
void groupedAmazonOptions;
void typedPluginOptions;
void explicitModeOptions;
void invalidExplicitOptions;
void explicitModeWithPlatformModules;
void explicitOnsideWithOnsideModule;

jest.mock('expo/config-plugins', () => {
  const plugins = jest.requireActual('expo/config-plugins');

  return {
    ...plugins,
    WarningAggregator: {addWarningAndroid: jest.fn(), addWarningIOS: jest.fn()},
  };
});

// The plugin rewrites the tracked expo-module.config.json to match the modules
// a test selects; restore it so a failing test cannot leave the checkout dirty.
const restoreAutolinkingConfig = (() => {
  const fs = jest.requireActual('fs') as typeof import('fs');
  const path = jest.requireActual('path') as typeof import('path');
  const file = path.resolve(__dirname, '../../expo-module.config.json');
  const original = fs.readFileSync(file, 'utf8');
  return () => fs.writeFileSync(file, original, 'utf8');
})();

afterAll(restoreAutolinkingConfig);

describe('android configuration', () => {
  it('leaves an app build file without OpenIAP lines untouched', () => {
    const baseGradle =
      'android {\n    defaultConfig {\n    }\n}\ndependencies {\n}\n';
    expect(modifyAppBuildGradle(baseGradle, 'groovy')).toBe(baseGradle);
  });

  it('strips the dependency and fixed strategy that older plugin versions wrote', () => {
    const baseGradle = [
      'android {',
      '    defaultConfig {',
      '        missingDimensionStrategy "platform", "amazon"',
      '    }',
      '}',
      'dependencies {',
      '    implementation "io.github.hyochan.openiap:openiap-google-amazon:0.0.1"',
      '    implementation "io.github.hyochan.openiap:openiap-google:0.0.1"',
      '}',
      '',
    ].join('\n');
    const result = modifyAppBuildGradle(baseGradle, 'groovy');

    expect(result).not.toContain('openiap-google');
    expect(result).not.toContain('missingDimensionStrategy');
    expect(result).toContain('dependencies {');
  });

  it('strips Kotlin DSL dependency and strategy lines too', () => {
    const baseGradle = [
      'android {',
      '    defaultConfig {',
      '        missingDimensionStrategy("platform", "horizon")',
      '    }',
      '}',
      'dependencies {',
      '    implementation("io.github.hyochan.openiap:openiap-google-horizon:0.0.1")',
      '}',
      '',
    ].join('\n');
    const result = modifyAppBuildGradle(baseGradle, 'kt');

    expect(result).not.toContain('openiap-google');
    expect(result).not.toContain('missingDimensionStrategy');
  });

  it('pins the store only when a module flag asks for it', () => {
    expect(
      resolvePinnedAndroidStore({
        isFireOsEnabled: false,
        isHorizonEnabled: false,
      }),
    ).toBeNull();
    expect(
      resolvePinnedAndroidStore({
        isFireOsEnabled: false,
        isHorizonEnabled: true,
      }),
    ).toBe('horizon');
  });

  it('warns that the Horizon pin is deprecated but still applies it', () => {
    // Dropping the pin silently would move an existing Quest release to Play.
    const warn = WarningAggregator.addWarningAndroid as jest.Mock;
    warn.mockClear();
    plugin({name: 'app', slug: 'app'} as ExpoConfig, {
      modules: {horizon: true},
    });

    expect(warn).toHaveBeenCalledWith(
      'expo-iap',
      expect.stringMatching(
        /modules\.horizon \(or EXPO_IAP_HORIZON\) is deprecated and will be removed in the next major release \(expo-iap \d+\.0\.0\)\..*ORG_GRADLE_PROJECT_openiapStore=horizon/u,
      ),
    );
  });

  it('does not call android.store horizon deprecated', () => {
    const warn = WarningAggregator.addWarningAndroid as jest.Mock;
    warn.mockClear();
    plugin({name: 'app', slug: 'app'} as ExpoConfig, {
      android: {store: 'horizon'},
    });

    expect(warn).not.toHaveBeenCalled();
  });

  it('pins a Fire OS declaration without a warning', () => {
    expect(
      resolvePinnedAndroidStore({
        isFireOsEnabled: true,
        isHorizonEnabled: false,
      }),
    ).toBe('amazon');
    const warn = WarningAggregator.addWarningAndroid as jest.Mock;
    warn.mockClear();
    plugin({name: 'app', slug: 'app'} as ExpoConfig, {
      modules: {amazon: {fireOS: true}},
    });

    expect(warn).not.toHaveBeenCalled();
  });

  it('warns that the EXPO_IAP_* flags are deprecated when one decides a value', () => {
    const {version} = jest.requireActual<{version: string}>(
      '../../package.json',
    );
    const nextMajor = Number(version.split('.')[0]) + 1;
    const flags = {
      EXPO_IAP_FIREOS: 'modules.amazon.fireOS',
      EXPO_IAP_VEGA: 'modules.amazon.vegaOS',
      EXPO_IAP_ONSIDE: 'modules.onside',
    };
    const previous = Object.keys(flags).map(
      (name) => [name, process.env[name]] as const,
    );
    const android = WarningAggregator.addWarningAndroid as jest.Mock;
    const ios = WarningAggregator.addWarningIOS as jest.Mock;
    const flagsWarned = (...lists: jest.Mock[]) =>
      lists
        .flatMap((list) => list.mock.calls)
        .map(([, message]) => String(message))
        .filter((message) => message.startsWith('EXPO_IAP_'))
        .map((message) => message.split('=')[0])
        .sort();
    const warnedFlags = (
      config: Partial<ExpoConfig>,
      options: ExpoIapPluginOptions,
    ) => {
      android.mockClear();
      ios.mockClear();
      plugin({name: 'app', slug: 'app', ...config} as ExpoConfig, options);
      return flagsWarned(android, ios);
    };
    try {
      // Only the value 1 turns a flag on.
      for (const value of ['0', 'true']) {
        for (const name of Object.keys(flags)) process.env[name] = value;
        expect(warnedFlags({}, {})).toEqual([]);
      }

      for (const name of Object.keys(flags)) process.env[name] = '1';
      android.mockClear();
      ios.mockClear();
      plugin({name: 'app', slug: 'app'} as ExpoConfig, {});
      const messages = [...android.mock.calls, ...ios.mock.calls].map(
        ([, message]) => String(message),
      );
      for (const [name, replacement] of Object.entries(flags)) {
        expect(
          messages.filter((message) =>
            message.startsWith(
              `${name}=1 is deprecated and will be removed in the next major release (expo-iap ${nextMajor}.0.0); set ${replacement}`,
            ),
          ),
        ).toHaveLength(1);
      }
      // Onside is iOS only, so its warning goes to the iOS list.
      expect(flagsWarned(android)).toEqual([
        'EXPO_IAP_FIREOS',
        'EXPO_IAP_VEGA',
      ]);
      expect(flagsWarned(ios)).toEqual(['EXPO_IAP_ONSIDE']);

      // A source that outranks a flag decides its value, so that flag is not
      // reported while the other flags still are. A null Amazon key decides
      // too, as null does for modules.horizon.
      const outranked: Array<{
        flag: string;
        config?: Partial<ExpoConfig>;
        options: ExpoIapPluginOptions;
      }> = [
        {
          flag: 'EXPO_IAP_FIREOS',
          options: {modules: {amazon: {fireOS: false}}},
        },
        {
          flag: 'EXPO_IAP_FIREOS',
          options: {modules: {amazon: {fireOS: true}}},
        },
        {
          flag: 'EXPO_IAP_FIREOS',
          // @ts-expect-error app.json can hold null where the type allows only a boolean
          options: {modules: {amazon: {fireOS: null}}},
        },
        {flag: 'EXPO_IAP_VEGA', options: {modules: {amazon: {vegaOS: false}}}},
        {flag: 'EXPO_IAP_VEGA', options: {modules: {amazon: {vegaOS: true}}}},
        {
          flag: 'EXPO_IAP_VEGA',
          // @ts-expect-error app.json can hold null where the type allows only a boolean
          options: {modules: {amazon: {vegaOS: null}}},
        },
        {
          flag: 'EXPO_IAP_VEGA',
          options: {android: {amazon: {vegaOS: {enabled: false}}}},
        },
        {
          flag: 'EXPO_IAP_VEGA',
          options: {android: {amazon: {vegaOS: {enabled: true}}}},
        },
        {flag: 'EXPO_IAP_ONSIDE', options: {modules: {onside: false}}},
        {flag: 'EXPO_IAP_ONSIDE', options: {modules: {onside: true}}},
        {flag: 'EXPO_IAP_ONSIDE', options: {module: 'expo-iap'}},
        {flag: 'EXPO_IAP_ONSIDE', options: {module: 'onside'}},
        {
          flag: 'EXPO_IAP_ONSIDE',
          config: {ios: {onside: {enabled: false}}},
          options: {},
        },
        {
          flag: 'EXPO_IAP_ONSIDE',
          config: {ios: {onside: {enabled: true}}},
          options: {},
        },
      ];
      for (const {flag, config = {}, options} of outranked) {
        const expected = Object.keys(flags)
          .filter((name) => name !== flag)
          .sort();
        expect([flag, config, options, warnedFlags(config, options)]).toEqual([
          flag,
          config,
          options,
          expected,
        ]);
      }

      // These leave the value open, so every flag still decides and is
      // reported. Unlike a null Amazon key, a null modules.onside is unset.
      const undecided: Array<{
        config?: Partial<ExpoConfig>;
        options: ExpoIapPluginOptions;
      }> = [
        {options: {module: 'auto'}},
        {options: {modules: {onside: undefined}}},
        {
          // @ts-expect-error app.json can hold null where the type allows only a boolean
          options: {modules: {onside: null}},
        },
        {config: {ios: {onside: {}}}, options: {}},
        {
          options: {
            android: {amazon: {vegaOS: {packageId: 'dev.example.vega'}}},
          },
        },
      ];
      for (const {config = {}, options} of undecided) {
        expect([config, options, warnedFlags(config, options)]).toEqual([
          config,
          options,
          Object.keys(flags).sort(),
        ]);
      }

      // With every flag outranked, nothing is reported.
      expect(
        warnedFlags(
          {},
          {modules: {onside: false, amazon: {fireOS: false, vegaOS: false}}},
        ),
      ).toEqual([]);
    } finally {
      for (const [name, value] of previous) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    }
  });

  it('does not warn when nothing pins the store', () => {
    const warn = WarningAggregator.addWarningAndroid as jest.Mock;
    warn.mockClear();
    plugin({name: 'app', slug: 'app'} as ExpoConfig, {});

    expect(
      warn.mock.calls.some(([, message]) =>
        /deprecated/u.test(String(message)),
      ),
    ).toBe(false);
  });

  it('refuses two modules naming different stores', () => {
    // An APK links one billing SDK, so picking one silently would ship the
    // other store's users a build that cannot talk to their store.
    expect(() =>
      resolvePinnedAndroidStore({
        isFireOsEnabled: true,
        isHorizonEnabled: true,
      }),
    ).toThrow(/both enabled/u);
  });

  it('fails the prebuild on two store modules instead of skipping every mod', () => {
    // The plugin's catch-all once turned this into a warning and returned the
    // config with no expo-iap changes.
    expect(() =>
      plugin({name: 'app', slug: 'app'} as ExpoConfig, {
        modules: {horizon: true, amazon: {fireOS: true}},
      }),
    ).toThrow(/both enabled/u);
  });

  it('fails the prebuild on an unexpected error instead of skipping every mod', () => {
    expect(() =>
      plugin({name: 'app', slug: 'app'} as ExpoConfig, {
        enableLocalDev: true,
        // @ts-expect-error a non-string path reaches path.resolve
        localPath: {ios: 5},
      }),
    ).toThrow(/must be of type string/u);
  });

  it('keeps the published iOS setup when enableLocalDev has no localPath', () => {
    const result = plugin({name: 'app', slug: 'app'} as ExpoConfig, {
      enableLocalDev: true,
    }) as ExpoConfig & {mods?: {ios?: Record<string, unknown>}};
    expect(result.mods?.ios?.podfile).toBeDefined();
  });

  it('points the Swift package at localPath and drops the old local pod', async () => {
    const fs = jest.requireActual('fs') as typeof import('fs');
    const os = jest.requireActual('os') as typeof import('os');
    const path = jest.requireActual('path') as typeof import('path');
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'expo-iap-pod-'));
    const podfile = path.join(projectRoot, 'ios', 'Podfile');
    try {
      fs.mkdirSync(path.dirname(podfile), {recursive: true});
      fs.writeFileSync(
        podfile,
        "target 'app' do\n  use_expo_modules!\n\n  pod 'openiap', :path => '../gone/apple'\nend\n",
      );
      const apple = path.resolve(__dirname, '../../../../packages/apple');
      await compileModsAsync(
        plugin({name: 'app', slug: 'app'} as ExpoConfig, {
          enableLocalDev: true,
          localPath: {ios: apple},
        }) as ExpoConfig,
        {projectRoot, platforms: ['ios']},
      );
      const written = fs.readFileSync(podfile, 'utf8');
      expect(written).toContain(
        `ENV['OPENIAP_APPLE_PATH'] = File.expand_path('${path.relative(
          path.dirname(podfile),
          apple,
        )}', __dir__)`,
      );
      expect(written).not.toContain("pod 'openiap'");
    } finally {
      fs.rmSync(projectRoot, {recursive: true, force: true});
    }
  });

  it.each([
    {name: 'the published package', options: {}},
    {
      name: 'a missing localPath',
      options: {enableLocalDev: true, localPath: {ios: '/missing/apple'}},
    },
  ])('drops a stale local OpenIAP path for $name', async ({options}) => {
    const fs = jest.requireActual('fs') as typeof import('fs');
    const os = jest.requireActual('os') as typeof import('os');
    const path = jest.requireActual('path') as typeof import('path');
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'expo-iap-pod-'));
    const podfile = path.join(projectRoot, 'ios', 'Podfile');
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      fs.mkdirSync(path.dirname(podfile), {recursive: true});
      fs.writeFileSync(
        podfile,
        "ENV['OPENIAP_APPLE_PATH'] = File.expand_path('../old/apple', __dir__)\ntarget 'app' do\n  use_expo_modules!\n  pod \"openiap\", :path => '../old/apple'\nend\n",
      );
      await compileModsAsync(
        plugin({name: 'app', slug: 'app'} as ExpoConfig, options) as ExpoConfig,
        {projectRoot, platforms: ['ios']},
      );
      const written = fs.readFileSync(podfile, 'utf8');
      expect(written).not.toContain('OPENIAP_APPLE_PATH');
      expect(written).not.toContain('openiap');
      expect(written).toContain("target 'app' do\n  use_expo_modules!\nend\n");
    } finally {
      warn.mockRestore();
      fs.rmSync(projectRoot, {recursive: true, force: true});
    }
  });

  it('warns when the Podfile still declares the openiap pod', async () => {
    const fs = jest.requireActual('fs') as typeof import('fs');
    const os = jest.requireActual('os') as typeof import('os');
    const path = jest.requireActual('path') as typeof import('path');
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'expo-iap-pod-'));
    const podfile = path.join(projectRoot, 'ios', 'Podfile');
    const ios = WarningAggregator.addWarningIOS as jest.Mock;
    ios.mockClear();
    try {
      fs.mkdirSync(path.dirname(podfile), {recursive: true});
      fs.writeFileSync(
        podfile,
        "target 'app' do\n  use_expo_modules!\n  pod 'openiap', '4.0.7'\nend\n",
      );
      await compileModsAsync(
        plugin({name: 'app', slug: 'app'} as ExpoConfig) as ExpoConfig,
        {projectRoot, platforms: ['ios']},
      );
      expect(ios).toHaveBeenCalledWith(
        'expo-iap',
        expect.stringContaining("Remove pod 'openiap'"),
      );
    } finally {
      fs.rmSync(projectRoot, {recursive: true, force: true});
    }
  });

  const rootBuild = 'buildscript {\n  repositories {\n    google()\n  }\n}\n';
  const appBuild =
    'android {\n    defaultConfig {\n    }\n}\n\ndependencies {\n    // React Native sets this version\n    implementation("com.facebook.react:react-android")\n}\n';
  it.each([
    {
      dsl: 'Groovy',
      ext: '',
      settings: "rootProject.name = 'app'\ninclude ':app'\n",
      include: "include ':openiap-google'",
      dependency: "implementation project(':openiap-google')",
    },
    {
      dsl: 'Kotlin',
      ext: '.kts',
      settings: 'rootProject.name = "app"\ninclude(":app")\n',
      include: 'include(":openiap-google")',
      dependency: 'implementation(project(":openiap-google"))',
    },
  ])(
    "drops an earlier local build's $dsl DSL wiring on a published prebuild",
    async ({ext, settings, include, dependency}) => {
      const fs = jest.requireActual('fs') as typeof import('fs');
      const os = jest.requireActual('os') as typeof import('os');
      const path = jest.requireActual('path') as typeof import('path');
      const projectRoot = fs.mkdtempSync(
        path.join(os.tmpdir(), 'expo-iap-local-'),
      );
      const android = path.join(projectRoot, 'android');
      const settingsFile = `settings.gradle${ext}`;
      const rootFile = `build.gradle${ext}`;
      const appFile = `app/build.gradle${ext}`;
      const files: Record<string, string> = {
        [settingsFile]: settings,
        [rootFile]: rootBuild,
        [appFile]: appBuild,
        'gradle.properties': 'org.gradle.jvmargs=-Xmx2g\n',
        'app/src/main/AndroidManifest.xml':
          '<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n  <application android:name=".MainApplication"/>\n</manifest>\n',
      };
      const read = () =>
        Object.fromEntries(
          [settingsFile, rootFile, appFile].map((file) => [
            file,
            fs.readFileSync(path.join(android, file), 'utf8'),
          ]),
        );
      const prebuild = (options: ExpoIapPluginOptions) =>
        compileModsAsync(
          plugin(
            {name: 'app', slug: 'app'} as ExpoConfig,
            options,
          ) as ExpoConfig,
          {projectRoot, platforms: ['android']},
        );
      const local: ExpoIapPluginOptions = {
        enableLocalDev: true,
        localPath: {
          android: path.resolve(__dirname, '../../../../packages/google'),
        },
      };
      try {
        for (const [file, contents] of Object.entries(files)) {
          fs.mkdirSync(path.dirname(path.join(android, file)), {
            recursive: true,
          });
          fs.writeFileSync(path.join(android, file), contents);
        }

        await prebuild(local);
        const linked = read();
        expect(linked[settingsFile]).toContain(include);
        expect(linked[appFile]).toContain(dependency);
        expect(linked[rootFile]).toContain('openIapResolveStore');

        // expo-iap links an included :openiap-google in place of Maven.
        await prebuild({});
        const published = read();
        expect(published[settingsFile]).not.toContain(include);
        expect(published[settingsFile]).not.toContain('projectDir');
        expect(published[rootFile]).toBe(rootBuild);
        expect(published[appFile]).toBe(appBuild);

        await prebuild(local);
        await prebuild({});
        expect(read()).toEqual(published);

        // A local build that links only the iOS package uses the published Android one.
        await prebuild(local);
        await prebuild({
          enableLocalDev: true,
          localPath: {
            ios: path.resolve(__dirname, '../../../../packages/apple'),
          },
        });
        expect(read()).toEqual(published);
      } finally {
        fs.rmSync(projectRoot, {recursive: true, force: true});
      }
    },
  );

  it('writes the pin gradle.properties carries, and clears a stale one', () => {
    // The pin is the only file the prebuild leaves behind that selects a store,
    // so a stale key from an earlier prebuild would outrank the device.
    const properties = [
      {type: 'property', key: 'org.gradle.jvmargs', value: '-Xmx2g'},
      {type: 'property', key: 'openiapStore', value: 'horizon'},
      // A leftover opt-out would make Gradle refuse the pin outright.
      {type: 'property', key: 'openiapPlatform', value: 'none'},
      {type: 'property', key: 'horizonEnabled', value: 'true'},
      {type: 'property', key: 'fireOsEnabled', value: 'false'},
    ];
    expect(storeGradleProperties(properties, 'amazon')).toEqual([
      {type: 'property', key: 'org.gradle.jvmargs', value: '-Xmx2g'},
      {type: 'property', key: 'openiapStore', value: 'amazon'},
    ]);
    expect(storeGradleProperties(properties, null)).toEqual([
      {type: 'property', key: 'org.gradle.jvmargs', value: '-Xmx2g'},
    ]);
  });

  it('pairs a community store with its provider and removes both on auto', () => {
    const properties = [
      {type: 'property', key: 'openiapProvider', value: 'old:provider:1.0.0'},
    ];
    const result = storeGradleProperties(
      properties,
      'fixture',
      'dev.example:provider:1.0.0',
    );
    expect(result).toEqual([
      {type: 'property', key: 'openiapStore', value: 'fixture'},
      {
        type: 'property',
        key: 'openiapProvider',
        value: 'dev.example:provider:1.0.0',
      },
    ]);
    expect(storeGradleProperties(result, null)).toEqual([]);
  });

  it('leaves the pin to the module flag without an android.store', () => {
    expect(resolveAndroidStoreSelection(undefined, null)).toEqual({
      pinnedStore: null,
      provider: undefined,
    });
    expect(resolveAndroidStoreSelection({}, 'amazon')).toEqual({
      pinnedStore: 'amazon',
      provider: undefined,
    });
    expect(
      resolveAndroidStoreSelection({android: {store: 'auto'}}, 'amazon'),
    ).toEqual({pinnedStore: 'amazon', provider: undefined});
  });

  it('pins an official store id', () => {
    expect(
      resolveAndroidStoreSelection({android: {store: 'horizon'}}, null),
    ).toEqual({pinnedStore: 'horizon', provider: undefined});
  });

  it.each([
    ['google', 'play'],
    ['gplay', 'play'],
    ['googleplay', 'play'],
    ['google-play', 'play'],
    ['gms', 'play'],
    ['meta', 'horizon'],
    ['quest', 'horizon'],
    ['fire', 'amazon'],
    ['fireos', 'amazon'],
    ['fire-os', 'amazon'],
  ])(
    'resolves the %s alias to %s without provider coordinates',
    (alias, canonical) => {
      expect(
        resolveAndroidStoreSelection({android: {store: alias}}, null),
      ).toEqual({pinnedStore: canonical, provider: undefined});
    },
  );

  it('trims and lowercases the store id before resolving it', () => {
    expect(
      resolveAndroidStoreSelection({android: {store: ' Google '}}, null),
    ).toEqual({pinnedStore: 'play', provider: undefined});
  });

  it('accepts a community id with provider coordinates', () => {
    expect(
      resolveAndroidStoreSelection(
        {
          android: {
            store: 'fixture',
            provider: 'dev.example:provider:1.0.0',
          },
        },
        null,
      ),
    ).toEqual({
      pinnedStore: 'fixture',
      provider: 'dev.example:provider:1.0.0',
    });
  });

  it('rejects provider coordinates without a store id', () => {
    expect(() =>
      resolveAndroidStoreSelection(
        {android: {provider: 'dev.example:provider:1.0.0'}},
        null,
      ),
    ).toThrow(
      'expo-iap: android.provider requires a community android.store id',
    );
  });

  it.each([
    ['play'],
    ['google'],
    ['horizon'],
    ['quest'],
    ['amazon'],
    ['fire-os'],
    ['auto'],
  ])('rejects provider coordinates with the official %s store', (store) => {
    expect(() =>
      resolveAndroidStoreSelection(
        {
          android: {store, provider: 'dev.example:provider:1.0.0'},
        },
        null,
      ),
    ).toThrow(
      'expo-iap: android.provider requires a community android.store id',
    );
  });

  // google is absent on purpose: it is an alias of play, an Android store.
  it.each([
    ['apple', 'the iOS store'],
    ['microsoft', 'the Windows store'],
    ['stripe', 'a hosted-checkout payment provider'],
    ['paddle', 'a hosted-checkout payment provider'],
    ['web', 'a platform name'],
    ['android', 'a platform name'],
    ['none', 'a selection word'],
    ['unknown', 'the fallback discriminator'],
  ])(
    'rejects %s, %s, as an Android store id',
    (store) => {
      expect(() =>
        resolveAndroidStoreSelection({android: {store}}, null),
      ).toThrow(
        `expo-iap: android.store=${store} is not an Android store id; use play, horizon, amazon, or auto, or a community id`,
      );
    },
  );

  it('rejects a reserved id even with provider coordinates', () => {
    // Coordinates cannot fix a reserved id, so the error must not ask for them.
    expect(() =>
      resolveAndroidStoreSelection(
        {
          android: {store: 'apple', provider: 'dev.example:provider:1.0.0'},
        },
        null,
      ),
    ).toThrow(
      'expo-iap: android.store=apple is not an Android store id; use play, horizon, amazon, or auto, or a community id',
    );
  });

  it.each([['1store'], ['has space'], ['upper!'], ['a..b'], ['with-hyphen']])(
    'rejects the invalid %s store id grammar',
    (store) => {
      expect(() =>
        resolveAndroidStoreSelection({android: {store}}, null),
      ).toThrow(
        `expo-iap: android.store=${store} is not a store id; use play, horizon, amazon, or auto, or a lowercase community id`,
      );
    },
  );

  it('rejects malformed grammar even with provider coordinates', () => {
    expect(() =>
      resolveAndroidStoreSelection(
        {
          android: {store: '1store', provider: 'dev.example:provider:1.0.0'},
        },
        null,
      ),
    ).toThrow(
      'expo-iap: android.store=1store is not a store id; use play, horizon, amazon, or auto, or a lowercase community id',
    );
  });

  it('rejects a community id without provider coordinates', () => {
    expect(() =>
      resolveAndroidStoreSelection({android: {store: 'fixture'}}, null),
    ).toThrow(
      'expo-iap: a community android.store requires android.provider coordinates',
    );
  });

  it.each([
    ['nogroup'],
    ['group:artifact'],
    ['group:artifact:xyz'],
    ['group:artifact:1.0:extra'],
  ])('rejects the invalid %s provider coordinates', (provider) => {
    expect(() =>
      resolveAndroidStoreSelection(
        {android: {store: 'fixture', provider}},
        null,
      ),
    ).toThrow(
      'expo-iap: android.provider must be fixed group:artifact:version coordinates',
    );
  });

  it('rejects official-artifact provider coordinates', () => {
    expect(() =>
      resolveAndroidStoreSelection(
        {
          android: {
            store: 'fixture',
            provider: 'io.github.hyochan.openiap:openiap-google:1.0.0',
          },
        },
        null,
      ),
    ).toThrow(
      'expo-iap: android.provider must be fixed group:artifact:version coordinates',
    );
  });

  it('rejects a store pin that conflicts with the module pin', () => {
    expect(() =>
      resolveAndroidStoreSelection({android: {store: 'play'}}, 'amazon'),
    ).toThrow(
      'expo-iap: android.store=play conflicts with the amazon module pin',
    );
    expect(() =>
      resolveAndroidStoreSelection({android: {store: 'google'}}, 'amazon'),
    ).toThrow(
      'expo-iap: android.store=play conflicts with the amazon module pin',
    );
  });

  it('accepts an alias that matches the module pin', () => {
    expect(
      resolveAndroidStoreSelection({android: {store: 'fire'}}, 'amazon'),
    ).toEqual({pinnedStore: 'amazon', provider: undefined});
  });

  it('fails the prebuild on an alias with provider coordinates', () => {
    expect(() =>
      plugin({name: 'app', slug: 'app'} as ExpoConfig, {
        android: {store: 'google', provider: 'dev.example:provider:1.0.0'},
      }),
    ).toThrow(
      'expo-iap: android.provider requires a community android.store id',
    );
  });

  it('fails the prebuild on an alias that conflicts with the module pin', () => {
    expect(() =>
      plugin({name: 'app', slug: 'app'} as ExpoConfig, {
        modules: {amazon: {fireOS: true}},
        android: {store: 'google'},
      }),
    ).toThrow(
      'expo-iap: android.store=play conflicts with the amazon module pin',
    );
  });

  it('pins the canonical store for an alias on prebuild', async () => {
    const fs = jest.requireActual('fs') as typeof import('fs');
    const os = jest.requireActual('os') as typeof import('os');
    const path = jest.requireActual('path') as typeof import('path');
    const projectRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), 'expo-iap-store-'),
    );
    try {
      const android = path.join(projectRoot, 'android');
      fs.mkdirSync(path.join(android, 'app', 'src', 'main'), {recursive: true});
      fs.writeFileSync(
        path.join(android, 'settings.gradle'),
        "rootProject.name = 'app'\ninclude ':app'\n",
      );
      fs.writeFileSync(path.join(android, 'build.gradle'), rootBuild);
      fs.writeFileSync(path.join(android, 'app', 'build.gradle'), appBuild);
      fs.writeFileSync(
        path.join(android, 'gradle.properties'),
        'org.gradle.jvmargs=-Xmx2g\n',
      );
      fs.writeFileSync(
        path.join(android, 'app', 'src', 'main', 'AndroidManifest.xml'),
        '<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n  <application android:name=".MainApplication"/>\n</manifest>\n',
      );
      await compileModsAsync(
        plugin({name: 'app', slug: 'app'} as ExpoConfig, {
          android: {store: 'google'},
        }) as ExpoConfig,
        {projectRoot, platforms: ['android']},
      );
      expect(
        fs.readFileSync(path.join(android, 'gradle.properties'), 'utf8'),
      ).toContain('openiapStore=play');
    } finally {
      fs.rmSync(projectRoot, {recursive: true, force: true});
    }
  });

  it('reads the Amazon Appstore key path from android.amazon', () => {
    expect(
      resolveAmazonAppstoreKey({
        android: {
          amazon: {appstoreKey: './keys/AppstoreAuthenticationKey.pem'},
        },
      }),
    ).toBe('./keys/AppstoreAuthenticationKey.pem');
    expect(resolveAmazonAppstoreKey({})).toBeUndefined();
  });

  it('removes a copied Amazon key once its source is gone', () => {
    const fs = jest.requireActual('fs') as typeof import('fs');
    const os = jest.requireActual('os') as typeof import('os');
    const path = jest.requireActual('path') as typeof import('path');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'expo-iap-key-'));
    const source = path.join(dir, 'AppstoreAuthenticationKey.pem');
    const target = path.join(
      dir,
      'android',
      'assets',
      'AppstoreAuthenticationKey.pem',
    );
    try {
      fs.writeFileSync(source, 'key');
      expect(syncAmazonAppstoreKey(source, target)).toBe(true);
      expect(fs.readFileSync(target, 'utf8')).toBe('key');

      // A stale copy would keep verifying with a key the config no longer finds.
      fs.rmSync(source);
      expect(syncAmazonAppstoreKey(source, target)).toBe(false);
      expect(fs.existsSync(target)).toBe(false);
    } finally {
      fs.rmSync(dir, {recursive: true, force: true});
    }
  });

  it('normalizes Expo generated Groovy root Gradle syntax', () => {
    const result = normalizeGeneratedGroovyProjectBuildGradle(
      "allprojects {\n  repositories {\n    maven { url 'https://www.jitpack.io' }\n  }\n}\n",
    );

    expect(result).toContain("maven { url = uri('https://www.jitpack.io') }");
    expect(result).not.toContain("url 'https://www.jitpack.io'");
  });

  it('normalizes Expo generated Groovy app Gradle assignment syntax', () => {
    const result = normalizeGeneratedGroovyAppBuildGradle(
      [
        'android {',
        '    ndkVersion rootProject.ext.ndkVersion',
        '    buildToolsVersion rootProject.ext.buildToolsVersion',
        '    compileSdk rootProject.ext.compileSdkVersion',
        "    namespace = 'dev.hyo.openiap.expo.example'",
        '    defaultConfig {',
        "        applicationId = 'dev.hyo.openiap.expo.example'",
        '        minSdkVersion rootProject.ext.minSdkVersion',
        '        targetSdkVersion rootProject.ext.targetSdkVersion',
        '    }',
        '    buildTypes {',
        '        debug {',
        '            signingConfig signingConfigs.debug',
        '        }',
        '        release {',
        '            shrinkResources enableShrinkResources.toBoolean()',
        '            crunchPngs enablePngCrunchInRelease.toBoolean()',
        '        }',
        '    }',
        '    packagingOptions {',
        '        jniLibs {',
        '            useLegacyPackaging enableLegacyPackaging.toBoolean()',
        '        }',
        '    }',
        '    androidResources {',
        "        ignoreAssetsPattern '!.svn:!.git:!.ds_store:!*.scc:!CVS:!thumbs.db:!picasa.ini:!*~'",
        '    }',
        '}',
      ].join('\n'),
    );

    expect(result).toContain('ndkVersion = rootProject.ext.ndkVersion');
    expect(result).toContain('compileSdk = rootProject.ext.compileSdkVersion');
    // namespace/applicationId normalize to method-call form (see withIAP.ts):
    // AGP accepts both, but @expo/config-plugins only parses the no-`=` form.
    expect(result).toContain("namespace 'dev.hyo.openiap.expo.example'");
    expect(result).not.toContain("namespace = 'dev.hyo.openiap.expo.example'");
    expect(result).toContain("applicationId 'dev.hyo.openiap.expo.example'");
    expect(result).not.toContain(
      "applicationId = 'dev.hyo.openiap.expo.example'",
    );
    expect(result).toContain('minSdk = rootProject.ext.minSdkVersion');
    expect(result).toContain('targetSdk = rootProject.ext.targetSdkVersion');
    expect(result).toContain('signingConfig = signingConfigs.debug');
    expect(result).toContain(
      'shrinkResources = enableShrinkResources.toBoolean()',
    );
    expect(result).toContain(
      'crunchPngs = enablePngCrunchInRelease.toBoolean()',
    );
    expect(result).toContain(
      'useLegacyPackaging = enableLegacyPackaging.toBoolean()',
    );
    expect(result).toContain("ignoreAssetsPattern = '!.svn");
    expect(result).not.toContain(
      'compileSdk rootProject.ext.compileSdkVersion',
    );
    expect(result).not.toContain('minSdkVersion rootProject.ext.minSdkVersion');
  });

  it('allows Fire OS and Vega OS to be enabled as Amazon targets', () => {
    expect(
      resolveAmazonPlatformFlags({
        modules: {amazon: {fireOS: true, vegaOS: true}},
      }),
    ).toEqual({
      isFireOsEnabled: true,
      vegaOverride: true,
      isHorizonEnabled: false,
    });
  });

  it('lets a Fire OS declaration turn Vega auto-detection off', () => {
    expect(
      resolveAmazonPlatformFlags({modules: {amazon: {fireOS: true}}}),
    ).toEqual({
      isFireOsEnabled: true,
      vegaOverride: false,
      isHorizonEnabled: false,
    });
    // An explicit Vega setting still wins, so one prebuild can declare both.
    expect(
      resolveAmazonPlatformFlags({
        modules: {amazon: {fireOS: true}},
        android: {amazon: {vegaOS: {enabled: true}}},
      }).vegaOverride,
    ).toBe(true);

    const previous = process.env.EXPO_IAP_FIREOS;
    process.env.EXPO_IAP_FIREOS = '1';
    try {
      expect(resolveAmazonPlatformFlags(undefined).vegaOverride).toBe(false);
    } finally {
      if (previous === undefined) {
        delete process.env.EXPO_IAP_FIREOS;
      } else {
        process.env.EXPO_IAP_FIREOS = previous;
      }
    }
  });

  it('keeps Horizon under modules', () => {
    expect(
      resolveAmazonPlatformFlags({
        modules: {horizon: true},
      }),
    ).toEqual({
      isFireOsEnabled: false,
      vegaOverride: undefined,
      isHorizonEnabled: true,
    });
  });

  it('reports Fire OS and Horizon as both set so the pin can refuse them', () => {
    const flags = resolveAmazonPlatformFlags({
      modules: {
        horizon: true,
        amazon: {fireOS: true, vegaOS: false},
      },
    });

    expect(flags).toEqual({
      isFireOsEnabled: true,
      vegaOverride: false,
      isHorizonEnabled: true,
    });
    // Gradle and the doctor both fail this combination; silently preferring
    // Fire OS here would ship a store the config never asked for.
    expect(() => resolvePinnedAndroidStore(flags)).toThrow(/both enabled/);
  });

  it('uses Expo IAP platform env flags when module options are absent', () => {
    const previous = {
      fireOS: process.env.EXPO_IAP_FIREOS,
      vega: process.env.EXPO_IAP_VEGA,
      horizon: process.env.EXPO_IAP_HORIZON,
    };

    process.env.EXPO_IAP_FIREOS = '1';
    process.env.EXPO_IAP_VEGA = '1';
    process.env.EXPO_IAP_HORIZON = '1';

    try {
      expect(resolveAmazonPlatformFlags(undefined)).toEqual({
        isFireOsEnabled: true,
        vegaOverride: true,
        isHorizonEnabled: true,
      });
    } finally {
      if (previous.fireOS === undefined) {
        delete process.env.EXPO_IAP_FIREOS;
      } else {
        process.env.EXPO_IAP_FIREOS = previous.fireOS;
      }
      if (previous.vega === undefined) {
        delete process.env.EXPO_IAP_VEGA;
      } else {
        process.env.EXPO_IAP_VEGA = previous.vega;
      }
      if (previous.horizon === undefined) {
        delete process.env.EXPO_IAP_HORIZON;
      } else {
        process.env.EXPO_IAP_HORIZON = previous.horizon;
      }
    }
  });

  it('keeps explicit module flags ahead of Expo IAP platform env flags', () => {
    const previous = process.env.EXPO_IAP_FIREOS;
    process.env.EXPO_IAP_FIREOS = '1';

    try {
      expect(
        resolveAmazonPlatformFlags({
          modules: {amazon: {fireOS: false}},
        }),
      ).toEqual({
        isFireOsEnabled: false,
        vegaOverride: undefined,
        isHorizonEnabled: false,
      });
    } finally {
      if (previous === undefined) {
        delete process.env.EXPO_IAP_FIREOS;
      } else {
        process.env.EXPO_IAP_FIREOS = previous;
      }
    }
  });

  it('keeps an explicit null Horizon flag ahead of the Expo IAP platform env flag', () => {
    const previous = process.env.EXPO_IAP_HORIZON;
    process.env.EXPO_IAP_HORIZON = '1';

    try {
      const options = {
        modules: {horizon: null},
      } as unknown as ExpoIapPluginOptions;

      expect(resolveAmazonPlatformFlags(options)).toEqual({
        isFireOsEnabled: false,
        vegaOverride: undefined,
        isHorizonEnabled: false,
      });
    } finally {
      if (previous === undefined) {
        delete process.env.EXPO_IAP_HORIZON;
      } else {
        process.env.EXPO_IAP_HORIZON = previous;
      }
    }
  });

  it('does not use project overrides as Amazon module-selection flags', () => {
    const options = {
      android: {amazon: {fireOS: true, vegaOS: true}},
    } as unknown as ExpoIapPluginOptions;

    expect(resolveAmazonPlatformFlags(options)).toEqual({
      isFireOsEnabled: false,
      vegaOverride: undefined,
      isHorizonEnabled: false,
    });
  });

  it('does not enable Vega OS from metadata overrides alone', () => {
    expect(
      resolveAmazonPlatformFlags({
        android: {
          amazon: {
            vegaOS: {
              packageId: 'dev.example.vega',
            },
          },
        },
      }),
    ).toEqual({
      isFireOsEnabled: false,
      vegaOverride: undefined,
      isHorizonEnabled: false,
    });
  });

  it('resolves the canonical Horizon app id', () => {
    expect(
      resolveHorizonAppId({
        android: {
          horizon: {appId: 'canonical'},
        },
      }),
    ).toBe('canonical');
  });

  it('ignores removed Horizon app id aliases', () => {
    const options = {
      android: {horizonAppId: 'removed-android'},
      horizonAppId: 'deprecated-top-level',
    } as unknown as ExpoIapPluginOptions;

    expect(resolveHorizonAppId(options)).toBeUndefined();
  });

  it('does not revive removed Horizon aliases after an explicit canonical null', () => {
    const options = {
      android: {
        horizon: {appId: null},
        horizonAppId: 'removed-android',
      },
      horizonAppId: 'removed-top-level',
    } as unknown as ExpoIapPluginOptions;

    expect(resolveHorizonAppId(options)).toBeUndefined();
  });

  it('ignores the removed iOS alternative-billing alias', () => {
    const options = {
      iosAlternativeBilling: {enabled: true},
    } as unknown as ExpoIapPluginOptions;

    expect(resolveAlternativeBillingIOS(options)).toBeUndefined();
  });

  it('resolves Vega OS project options from android.amazon.vegaOS', () => {
    expect(
      resolveVegaProjectOptions({
        android: {
          amazon: {
            vegaOS: {
              packageId: 'dev.example.vega',
            },
          },
        },
        modules: {amazon: {vegaOS: true}},
      }),
    ).toEqual({packageId: 'dev.example.vega'});
  });

  it('uses Expo config defaults when Vega OS has no project overrides', () => {
    expect(
      resolveVegaProjectOptions({
        modules: {amazon: {vegaOS: true}},
      }),
    ).toBeUndefined();
  });

  it('removes Horizon App ID metadata when no app id is configured', () => {
    const manifest = {
      manifest: {
        application: [
          {
            'meta-data': [
              {
                $: {
                  'android:name': 'com.meta.horizon.platform.HORIZON_APP_ID',
                  'android:value': '123',
                },
              },
              {
                $: {
                  'android:name': 'dev.example.UNRELATED',
                  'android:value': 'preserved',
                },
              },
              {
                $: {
                  'android:name': 'dev.iapkit.API_KEY',
                  'android:value': 'key',
                },
              },
            ],
          },
        ],
      },
    };

    expect(syncHorizonAppIdMetaData(manifest, undefined)).toBe('removed');
    expect(manifest.manifest.application[0]!['meta-data']).toEqual([
      {
        $: {
          'android:name': 'dev.example.UNRELATED',
          'android:value': 'preserved',
        },
      },
      {
        $: {
          'android:name': 'dev.iapkit.API_KEY',
          'android:value': 'key',
        },
      },
    ]);
  });

  it('adds Horizon App ID metadata whenever an app id is configured', () => {
    const manifest: Parameters<typeof syncHorizonAppIdMetaData>[0] = {
      manifest: {},
    };

    expect(syncHorizonAppIdMetaData(manifest, undefined)).toBe('unchanged');
    expect(manifest.manifest).not.toHaveProperty('application');

    expect(syncHorizonAppIdMetaData(manifest, '123')).toBe('added');
    expect(manifest.manifest.application?.[0]?.['meta-data']).toEqual([
      {
        $: {
          'android:name': 'com.meta.horizon.platform.HORIZON_APP_ID',
          'android:value': '123',
        },
      },
    ]);
  });

  it('does not interpret removed Horizon metadata aliases', () => {
    const manifest = {
      manifest: {
        application: [
          {
            'meta-data': [
              {
                $: {
                  'android:name': 'com.meta.horizon.platform.ovr.OCULUS_APP_ID',
                  'android:value': 'old',
                },
              },
              {
                $: {
                  'android:name': 'com.oculus.vr.APP_ID',
                  'android:value': 'old',
                },
              },
            ],
          },
        ],
      },
    };

    expect(syncHorizonAppIdMetaData(manifest, '123')).toBe('added');
    expect(manifest.manifest.application[0]!['meta-data']).toEqual([
      {
        $: {
          'android:name': 'com.meta.horizon.platform.ovr.OCULUS_APP_ID',
          'android:value': 'old',
        },
      },
      {
        $: {
          'android:name': 'com.oculus.vr.APP_ID',
          'android:value': 'old',
        },
      },
      {
        $: {
          'android:name': 'com.meta.horizon.platform.HORIZON_APP_ID',
          'android:value': '123',
        },
      },
    ]);
  });

  it('normalizes a single meta-data object before adding Horizon metadata', () => {
    const manifest = {
      manifest: {
        application: [
          {
            'meta-data': {
              $: {
                'android:name': 'dev.iapkit.API_KEY',
                'android:value': 'key',
              },
            },
          },
        ],
      },
    };

    expect(syncHorizonAppIdMetaData(manifest, '123')).toBe('added');
    expect(manifest.manifest.application[0]!['meta-data']).toEqual([
      {
        $: {
          'android:name': 'dev.iapkit.API_KEY',
          'android:value': 'key',
        },
      },
      {
        $: {
          'android:name': 'com.meta.horizon.platform.HORIZON_APP_ID',
          'android:value': '123',
        },
      },
    ]);
  });
});

describe('Onside iOS configuration', () => {
  it('adds the Onside query and callback schemes idempotently', () => {
    const plist: OnsideInfoPlist = {
      CFBundleIdentifier: '$(PRODUCT_BUNDLE_IDENTIFIER)',
      CFBundleURLTypes: [{CFBundleURLSchemes: ['expo-iap-example']}],
    };

    applyOnsideInfoPlist(plist, 'dev.hyo.martie');
    applyOnsideInfoPlist(plist, 'dev.hyo.martie');

    expect(plist.LSApplicationQueriesSchemes).toEqual(['onside']);
    expect(plist.CFBundleURLTypes).toEqual([
      {CFBundleURLSchemes: ['expo-iap-example']},
      {CFBundleURLSchemes: ['dev.hyo.martie.onside-auth']},
    ]);
  });

  it('does not emit a build-setting placeholder as a callback scheme', () => {
    const plist: OnsideInfoPlist = {
      CFBundleIdentifier: '$(PRODUCT_BUNDLE_IDENTIFIER)',
    };

    applyOnsideInfoPlist(plist);

    expect(plist.LSApplicationQueriesSchemes).toEqual(['onside']);
    expect(plist.CFBundleURLTypes).toEqual([]);
  });
});

describe('local OpenIAP configuration', () => {
  it('uses string localPath for Android local module resolution', () => {
    expect(getAndroidLocalPathInput('/repo/packages/google')).toBe(
      '/repo/packages/google',
    );
  });

  it('uses android localPath when platform paths are split', () => {
    expect(
      getAndroidLocalPathInput({
        ios: '/repo/packages/apple',
        android: '/repo/packages/google',
      }),
    ).toBe('/repo/packages/google');
  });
});

describe('ios module selection', () => {
  const createConfig = (ios?: ExpoConfig['ios']): ExpoConfig =>
    ({name: 'test-app', slug: 'test-app', ios} as ExpoConfig);

  it('defaults to Expo IAP only when no options provided', () => {
    const result = resolveModuleSelection(createConfig(), undefined);
    expect(result).toEqual({
      selection: 'auto',
      includeExpoIap: true,
      includeOnside: false,
    });
  });

  it('inherits existing ios.onside.enabled flag in auto mode', () => {
    const result = resolveModuleSelection(
      createConfig({onside: {enabled: true}}),
      undefined,
    );
    expect(result).toEqual({
      selection: 'auto',
      includeExpoIap: true,
      includeOnside: true,
    });
  });

  it('forces Expo IAP when module option is expo-iap', () => {
    const options: ExpoIapPluginCommonOptions = {module: 'expo-iap'};
    const result = resolveModuleSelection(createConfig(), options);
    expect(result).toEqual({
      selection: 'expo-iap',
      includeExpoIap: true,
      includeOnside: false,
    });
  });

  it('forces Onside when module option is onside', () => {
    const options: ExpoIapPluginCommonOptions = {module: 'onside'};
    const result = resolveModuleSelection(createConfig(), options);
    expect(result).toEqual({
      selection: 'onside',
      includeExpoIap: false,
      includeOnside: true,
    });
  });

  it('enables Onside when modules.onside is true in auto mode', () => {
    const options: ExpoIapPluginCommonOptions = {
      modules: {onside: true},
    };
    const result = resolveModuleSelection(createConfig(), options);
    expect(result).toEqual({
      selection: 'auto',
      includeExpoIap: true,
      includeOnside: true,
    });
  });

  it('enables Onside from env fallback in auto mode', () => {
    const previous = process.env.EXPO_IAP_ONSIDE;
    process.env.EXPO_IAP_ONSIDE = '1';

    try {
      const result = resolveModuleSelection(createConfig(), undefined);
      expect(result).toEqual({
        selection: 'auto',
        includeExpoIap: true,
        includeOnside: true,
      });
    } finally {
      if (previous === undefined) {
        delete process.env.EXPO_IAP_ONSIDE;
      } else {
        process.env.EXPO_IAP_ONSIDE = previous;
      }
    }
  });

  it('disables Onside when modules.onside is false', () => {
    const options: ExpoIapPluginCommonOptions = {
      modules: {onside: false},
    };
    const result = resolveModuleSelection(createConfig(), options);
    expect(result).toEqual({
      selection: 'auto',
      includeExpoIap: true,
      includeOnside: false,
    });
  });

  it('treats a null modules.onside as unset, so ios config and then the env decide', () => {
    const options: ExpoIapPluginCommonOptions = {
      // @ts-expect-error app.json can hold null where the type allows only a boolean
      modules: {onside: null},
    };
    const includeOnside = (ios?: ExpoConfig['ios']) =>
      resolveModuleSelection(createConfig(ios), options).includeOnside;
    const previous = process.env.EXPO_IAP_ONSIDE;
    process.env.EXPO_IAP_ONSIDE = '1';

    try {
      expect(includeOnside()).toBe(true);
      expect(includeOnside({onside: {enabled: false}})).toBe(false);
      delete process.env.EXPO_IAP_ONSIDE;
      expect(includeOnside({onside: {enabled: true}})).toBe(true);
    } finally {
      if (previous === undefined) {
        delete process.env.EXPO_IAP_ONSIDE;
      } else {
        process.env.EXPO_IAP_ONSIDE = previous;
      }
    }
  });

  describe('autolinking computation', () => {
    const entries = (state: AutolinkState) => [
      {name: 'ExpoIapModule', enable: state.expoIap},
      {name: 'ExpoOnsideModule', enable: state.onside},
      {name: 'ExpoIapOnsideModule', enable: state.onside},
    ];

    it('adds missing modules when enabled', () => {
      const result = computeAutolinkModules(
        [],
        entries({
          expoIap: true,
          onside: true,
        }),
      );
      expect(result.modules).toEqual([
        'ExpoIapModule',
        'ExpoOnsideModule',
        'ExpoIapOnsideModule',
      ]);
      expect(result.added).toEqual([
        'ExpoIapModule',
        'ExpoOnsideModule',
        'ExpoIapOnsideModule',
      ]);
      expect(result.removed).toEqual([]);
    });

    it('removes disabled modules while retaining enabled ones', () => {
      const result = computeAutolinkModules(
        ['ExpoIapModule', 'ExpoOnsideModule', 'ExpoIapOnsideModule'],
        entries({expoIap: true, onside: false}),
      );
      expect(result.modules).toEqual(['ExpoIapModule']);
      expect(result.added).toEqual([]);
      expect(result.removed).toEqual([
        'ExpoOnsideModule',
        'ExpoIapOnsideModule',
      ]);
    });

    it('preserves unrelated modules when toggling state', () => {
      const result = computeAutolinkModules(
        ['CustomModule'],
        entries({expoIap: false, onside: true}),
      );
      expect(result.modules).toEqual([
        'CustomModule',
        'ExpoOnsideModule',
        'ExpoIapOnsideModule',
      ]);
      expect(result.added).toEqual(['ExpoOnsideModule', 'ExpoIapOnsideModule']);
      expect(result.removed).toEqual([]);
    });
  });
});

describe('ensureOnsidePodIOS', () => {
  const basePodfile = [
    "source 'https://cdn.cocoapods.org/'",
    '',
    "target 'MyApp' do",
    "  pod 'ExpoModulesCore'",
    'end',
    '',
  ].join('\n');

  it('prepends EXPO_IAP_ONSIDE env var', () => {
    const result = ensureOnsidePodIOS(basePodfile);
    expect(result).toContain("ENV['EXPO_IAP_ONSIDE'] = '1'");
    expect(result.indexOf("ENV['EXPO_IAP_ONSIDE']")).toBe(0);
  });

  it('skips if env var already exists', () => {
    const podfileWithEnv = `ENV['EXPO_IAP_ONSIDE'] = '1'\n${basePodfile}`;
    const result = ensureOnsidePodIOS(podfileWithEnv);
    expect(result).toBe(podfileWithEnv);
  });

  it('overwrites env var when value is not 1', () => {
    const podfileWithZero = `ENV['EXPO_IAP_ONSIDE'] = '0'\n${basePodfile}`;
    const result = ensureOnsidePodIOS(podfileWithZero);
    expect(result.startsWith("ENV['EXPO_IAP_ONSIDE'] = '1'\n")).toBe(true);
    expect(result.match(/EXPO_IAP_ONSIDE/g)).toHaveLength(1);
  });

  it('does not modify Podfile when onside is disabled (not called)', () => {
    const enableOnside = false;
    let content = basePodfile;

    if (enableOnside) {
      content = ensureOnsidePodIOS(content);
    }

    expect(content).toBe(basePodfile);
    expect(content).not.toContain('EXPO_IAP_ONSIDE');
  });

  it('modifies Podfile when onside is enabled', () => {
    const enableOnside = true;
    let content = basePodfile;

    if (enableOnside) {
      content = ensureOnsidePodIOS(content);
    }

    expect(content).not.toBe(basePodfile);
    expect(content).toContain("ENV['EXPO_IAP_ONSIDE'] = '1'");
  });
});

describe('vega project generation', () => {
  it('normalizes derived Vega package ids', () => {
    expect(normalizeVegaPackageId('dev.hyo.martie')).toBe('dev.hyo.martie');
    expect(normalizeVegaPackageId('123 bad id')).toBe('app_123.bad.id');
  });

  it('creates a manifest from Expo config defaults', () => {
    const settings = resolveVegaProjectSettings({
      name: 'Expo IAP Example',
      slug: 'expo-iap-example',
      version: '1.0.0',
      icon: './assets/images/icon.png',
      android: {package: 'dev.hyo.martie'},
    } as ExpoConfig);
    const manifest = createVegaManifest(settings);

    expect(settings.packageId).toBe('dev.hyo.martie');
    expect(settings.componentId).toBe('dev.hyo.martie.main');
    expect(settings.appName).toBe('ExpoIAPExample');
    expect(manifest).toContain('id = "dev.hyo.martie"');
    expect(manifest).toContain('icon = "@image/icon.png"');
    expect(manifest).toContain('id = "com.amazon.iap.core.service"');
    expect(manifest).toContain(
      'id = "/com.amazon.kepler.appstore.iap.purchase.core@IAppstoreIAPPurchaseCoreService"',
    );
    expect(manifest).toContain('id = "/com.amazon.vega.os@IVega_1_2"');
    expect(manifest).toContain('[os.version]\ntarget = "1.2"\nmin = "1.2"');
    expect(createVegaEntryPoint(settings)).toContain(
      'AppRegistry.registerComponent("dev.hyo.martie.main", () => App);',
    );
    expect(createVegaAppJson(settings)).toEqual({
      name: 'ExpoIAPExample',
      displayName: 'Expo IAP Example',
      expoIapGenerated: true,
    });
  });

  it('merges Vega scripts, dependency buckets, and kepler metadata', () => {
    const settings = resolveVegaProjectSettings({
      name: 'Expo IAP Example',
      slug: 'expo-iap-example',
      android: {package: 'dev.hyo.martie'},
    } as ExpoConfig);
    const result = mergeVegaPackageJson(
      {
        scripts: {start: 'expo start'},
        dependencies: {expo: '^54.0.0'},
        devDependencies: {typescript: '~5.9.2'},
      },
      settings,
    );

    expect(result.scripts?.start).toBe('expo start');
    expect(result.scripts?.['vega:prebuild']).toContain('expo prebuild');
    expect(result.scripts?.['build:vega:release']).toContain('expo prebuild');
    expect(result.scripts?.['build:vega:release']).toContain('build-vega');
    expect(result.scripts?.['run:vega:firetv']).toContain('armv7-debug');
    expect(result.scripts?.['run:vega:firetv']).toContain(
      'vega device install-app',
    );
    expect(result.scripts?.['run:vega:firetv']).toContain(
      'vega device launch-app',
    );
    expect(result.dependencies?.expo).toBe('^54.0.0');
    expect(
      result.dependencies?.['@amazon-devices/keplerscript-appstore-iap-lib'],
    ).toBe('~2.13.0');
    expect(
      result.devDependencies?.['@amazon-devices/kepler-cli-platform'],
    ).toBe('~0.22.0');
    expect(
      result.devDependencies?.['@amazon-devices/react-native-kepler'],
    ).toBeUndefined();
    expect(
      result.optionalDependencies?.['@amazon-devices/react-native-kepler'],
    ).toBe('^2.0.0');
    expect(result.kepler?.appName).toBe('ExpoIAPExample');
  });

  it('moves existing react-native-kepler direct dependency into optionalDependencies', () => {
    const settings = resolveVegaProjectSettings({
      name: 'Expo IAP Example',
      slug: 'expo-iap-example',
      android: {package: 'dev.hyo.martie'},
    } as ExpoConfig);
    const result = mergeVegaPackageJson(
      {
        dependencies: {
          '@amazon-devices/keplerscript-appstore-iap-lib': '~2.13.0',
        },
        devDependencies: {
          '@amazon-devices/kepler-cli-platform': '~0.22.0',
          '@amazon-devices/react-native-kepler': '^2.0.0',
        },
      },
      settings,
    );

    expect(
      result.dependencies?.['@amazon-devices/keplerscript-appstore-iap-lib'],
    ).toBe('~2.13.0');
    expect(
      result.devDependencies?.['@amazon-devices/kepler-cli-platform'],
    ).toBe('~0.22.0');
    expect(
      result.devDependencies?.['@amazon-devices/react-native-kepler'],
    ).toBeUndefined();
    expect(
      result.optionalDependencies?.['@amazon-devices/react-native-kepler'],
    ).toBe('^2.0.0');
  });

  it("keeps the app's Vega package versions when it moves them", () => {
    const settings = resolveVegaProjectSettings({
      name: 'Expo IAP Example',
      slug: 'expo-iap-example',
      android: {package: 'dev.hyo.martie'},
    } as ExpoConfig);
    const result = mergeVegaPackageJson(
      {
        dependencies: {'@amazon-devices/kepler-cli-platform': '0.30.1'},
        devDependencies: {
          '@amazon-devices/keplerscript-appstore-iap-lib': '2.14.2',
          '@amazon-devices/react-native-kepler': '2.4.0',
        },
      },
      settings,
    );

    expect(result.devDependencies).toMatchObject({
      '@amazon-devices/kepler-cli-platform': '0.30.1',
    });
    expect(result.dependencies).toEqual({
      '@amazon-devices/keplerscript-appstore-iap-lib': '2.14.2',
    });
    expect(result.optionalDependencies).toEqual({
      '@amazon-devices/react-native-kepler': '2.4.0',
    });
  });

  it('moves Vega CLI tooling out of optionalDependencies for command discovery', () => {
    const settings = resolveVegaProjectSettings({
      name: 'Expo IAP Example',
      slug: 'expo-iap-example',
      android: {package: 'dev.hyo.martie'},
    } as ExpoConfig);
    const result = mergeVegaPackageJson(
      {
        optionalDependencies: {
          '@amazon-devices/kepler-cli-platform': '~0.22.0',
          '@amazon-devices/kepler-compatibility-metro-config': '^0.0.7',
          '@amazon-devices/kepler-module-resolver-preset': '^0.1.15',
          '@amazon-devices/react-native-kepler': '^2.0.0',
        },
      },
      settings,
    );

    expect(
      result.devDependencies?.['@amazon-devices/kepler-cli-platform'],
    ).toBe('~0.22.0');
    expect(
      result.devDependencies?.[
        '@amazon-devices/kepler-compatibility-metro-config'
      ],
    ).toBe('^0.0.7');
    expect(
      result.devDependencies?.['@amazon-devices/kepler-module-resolver-preset'],
    ).toBe('^0.1.15');
    expect(
      result.optionalDependencies?.['@amazon-devices/kepler-cli-platform'],
    ).toBeUndefined();
    expect(
      result.optionalDependencies?.['@amazon-devices/react-native-kepler'],
    ).toBe('^2.0.0');
  });

  describe('vega target auto-detection', () => {
    const fs = jest.requireActual('fs') as typeof import('fs');
    const os = jest.requireActual('os') as typeof import('os');
    const path = jest.requireActual('path') as typeof import('path');

    const makeProjectRoot = () =>
      fs.mkdtempSync(path.join(os.tmpdir(), 'expo-iap-vega-'));

    const writeMinimalAndroid = (projectRoot: string) => {
      const android = path.join(projectRoot, 'android');
      const files: Record<string, string> = {
        'settings.gradle': "rootProject.name = 'app'\ninclude ':app'\n",
        'build.gradle':
          'buildscript {\n  repositories {\n    google()\n  }\n}\n',
        'app/build.gradle':
          'android {\n    defaultConfig {\n    }\n}\n\ndependencies {\n    implementation("com.facebook.react:react-android")\n}\n',
        'gradle.properties': 'org.gradle.jvmargs=-Xmx2g\n',
        'app/src/main/AndroidManifest.xml':
          '<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n  <application android:name=".MainApplication"/>\n</manifest>\n',
      };
      for (const [file, contents] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(android, file)), {
          recursive: true,
        });
        fs.writeFileSync(path.join(android, file), contents, 'utf8');
      }
    };

    const prebuildAndroid = (
      projectRoot: string,
      options: ExpoIapPluginOptions,
    ) =>
      compileModsAsync(
        plugin({name: 'app', slug: 'app'} as ExpoConfig, options) as ExpoConfig,
        {projectRoot, platforms: ['android']},
      );

    it('treats a root manifest.toml as a Vega target', () => {
      const projectRoot = makeProjectRoot();
      try {
        expect(isVegaTargetProject(projectRoot)).toBe(false);
        fs.writeFileSync(
          path.join(projectRoot, 'manifest.toml'),
          'schema-version = 1\n',
          'utf8',
        );
        expect(isVegaTargetProject(projectRoot)).toBe(true);
      } finally {
        fs.rmSync(projectRoot, {recursive: true, force: true});
      }
    });

    it('ignores kepler dependencies and package markers without a manifest', () => {
      // The expo-iap example root installs Kepler packages and carries a
      // kepler package.json field for its separate Vega target, yet a plain
      // prebuild there must not generate Vega files.
      const projectRoot = makeProjectRoot();
      try {
        fs.writeFileSync(
          path.join(projectRoot, 'package.json'),
          JSON.stringify({
            name: 'app',
            dependencies: {
              '@amazon-devices/keplerscript-appstore-iap-lib': '~2.13.0',
            },
            kepler: {projectType: 'application'},
          }),
          'utf8',
        );
        expect(isVegaTargetProject(projectRoot)).toBe(false);
        expect(isVegaTargetProject(path.join(projectRoot, 'gone'))).toBe(false);
      } finally {
        fs.rmSync(projectRoot, {recursive: true, force: true});
      }
    });

    it('generates the Vega target from a manifest marker without any flag', async () => {
      const projectRoot = makeProjectRoot();
      try {
        writeMinimalAndroid(projectRoot);
        const marker = 'schema-version = 1\n';
        fs.writeFileSync(
          path.join(projectRoot, 'manifest.toml'),
          marker,
          'utf8',
        );
        (WarningAggregator.addWarningAndroid as jest.Mock).mockClear();
        await prebuildAndroid(projectRoot, {});
        expect(
          fs.readFileSync(path.join(projectRoot, 'index.js'), 'utf8'),
        ).toMatch(
          /AppRegistry\.registerComponent\("[\w.]+\.main", \(\) => App\);/,
        );
        expect(
          JSON.parse(
            fs.readFileSync(path.join(projectRoot, 'app.json'), 'utf8'),
          ),
        ).toMatchObject({expoIapGenerated: true});
        // A marker the plugin did not write is still the user's file, and
        // keeping it is not worth a warning on every prebuild.
        expect(
          fs.readFileSync(path.join(projectRoot, 'manifest.toml'), 'utf8'),
        ).toBe(marker);
        expect(
          (WarningAggregator.addWarningAndroid as jest.Mock).mock.calls.some(
            ([, message]) => String(message).includes('manifest.toml'),
          ),
        ).toBe(false);
      } finally {
        fs.rmSync(projectRoot, {recursive: true, force: true});
      }
    });

    it('leaves a non-Vega project untouched without any flag', async () => {
      const projectRoot = makeProjectRoot();
      try {
        writeMinimalAndroid(projectRoot);
        await prebuildAndroid(projectRoot, {});
        expect(fs.existsSync(path.join(projectRoot, 'index.js'))).toBe(false);
        expect(fs.existsSync(path.join(projectRoot, 'app.json'))).toBe(false);
        expect(fs.existsSync(path.join(projectRoot, 'manifest.toml'))).toBe(
          false,
        );
      } finally {
        fs.rmSync(projectRoot, {recursive: true, force: true});
      }
    });

    it('lets an explicit vegaOS flag win over detection either way', async () => {
      const projectRoot = makeProjectRoot();
      try {
        writeMinimalAndroid(projectRoot);
        fs.writeFileSync(
          path.join(projectRoot, 'manifest.toml'),
          'schema-version = 1\n',
          'utf8',
        );
        await prebuildAndroid(projectRoot, {
          modules: {amazon: {vegaOS: false}},
        });
        expect(fs.existsSync(path.join(projectRoot, 'index.js'))).toBe(false);
      } finally {
        fs.rmSync(projectRoot, {recursive: true, force: true});
      }

      const plainRoot = makeProjectRoot();
      try {
        writeMinimalAndroid(plainRoot);
        await prebuildAndroid(plainRoot, {
          modules: {amazon: {vegaOS: true}},
        });
        expect(fs.existsSync(path.join(plainRoot, 'index.js'))).toBe(true);
      } finally {
        fs.rmSync(plainRoot, {recursive: true, force: true});
      }
    });

    it('skips the manifest guess when Fire OS is declared', async () => {
      const projectRoot = makeProjectRoot();
      try {
        writeMinimalAndroid(projectRoot);
        fs.writeFileSync(
          path.join(projectRoot, 'manifest.toml'),
          'schema-version = 1\n',
          'utf8',
        );
        await prebuildAndroid(projectRoot, {
          modules: {amazon: {fireOS: true}},
        });
        expect(fs.existsSync(path.join(projectRoot, 'index.js'))).toBe(false);
        expect(fs.existsSync(path.join(projectRoot, 'app.json'))).toBe(false);
        expect(
          fs.readFileSync(
            path.join(projectRoot, 'android', 'gradle.properties'),
            'utf8',
          ),
        ).toContain('openiapStore=amazon');
      } finally {
        fs.rmSync(projectRoot, {recursive: true, force: true});
      }
    });

    it('builds both targets when Fire OS and Vega are both declared', async () => {
      const projectRoot = makeProjectRoot();
      try {
        writeMinimalAndroid(projectRoot);
        await prebuildAndroid(projectRoot, {
          modules: {amazon: {fireOS: true, vegaOS: true}},
        });
        expect(fs.existsSync(path.join(projectRoot, 'index.js'))).toBe(true);
        expect(
          fs.readFileSync(
            path.join(projectRoot, 'android', 'gradle.properties'),
            'utf8',
          ),
        ).toContain('openiapStore=amazon');
      } finally {
        fs.rmSync(projectRoot, {recursive: true, force: true});
      }
    });

    it('treats EXPO_IAP_VEGA as an explicit on-switch', async () => {
      const previous = process.env.EXPO_IAP_VEGA;
      process.env.EXPO_IAP_VEGA = '1';
      const projectRoot = makeProjectRoot();
      try {
        writeMinimalAndroid(projectRoot);
        await prebuildAndroid(projectRoot, {});
        expect(fs.existsSync(path.join(projectRoot, 'index.js'))).toBe(true);
      } finally {
        if (previous === undefined) {
          delete process.env.EXPO_IAP_VEGA;
        } else {
          process.env.EXPO_IAP_VEGA = previous;
        }
        fs.rmSync(projectRoot, {recursive: true, force: true});
      }
    });

    it('honors an explicit android-level disable over the environment flag', async () => {
      const previous = process.env.EXPO_IAP_VEGA;
      process.env.EXPO_IAP_VEGA = '1';
      const projectRoot = makeProjectRoot();
      try {
        writeMinimalAndroid(projectRoot);
        await prebuildAndroid(projectRoot, {
          android: {amazon: {vegaOS: {enabled: false}}},
        });
        expect(fs.existsSync(path.join(projectRoot, 'index.js'))).toBe(false);
      } finally {
        if (previous === undefined) {
          delete process.env.EXPO_IAP_VEGA;
        } else {
          process.env.EXPO_IAP_VEGA = previous;
        }
        fs.rmSync(projectRoot, {recursive: true, force: true});
      }
    });

    it('honors an explicit android-level enable without markers', async () => {
      const projectRoot = makeProjectRoot();
      try {
        writeMinimalAndroid(projectRoot);
        await prebuildAndroid(projectRoot, {
          android: {amazon: {vegaOS: {enabled: true}}},
        });
        expect(fs.existsSync(path.join(projectRoot, 'index.js'))).toBe(true);
      } finally {
        fs.rmSync(projectRoot, {recursive: true, force: true});
      }
    });
  });
});

describe('plugin logging', () => {
  it('logs the Vega decision a Fire OS declaration made', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      // A unique app id, since logOnce prints each message once per process.
      plugin(
        {name: 'app', slug: 'app'},
        {
          android: {horizon: {appId: 'fire-os-log'}},
          modules: {amazon: {fireOS: true}},
        },
      );
      expect(
        error.mock.calls.some(([message]) =>
          /horizonAppId=fire-os-log, pinnedStore=amazon, .*vega=false/u.test(
            String(message),
          ),
        ),
      ).toBe(true);
    } finally {
      error.mockRestore();
    }
  });

  it('logs the Onside decision the plugin acts on', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const previous = process.env.EXPO_IAP_ONSIDE;
    const logged = (appId: string) =>
      error.mock.calls
        .map(([message]) => String(message))
        .find((message) => message.includes(`horizonAppId=${appId}`));

    try {
      // Unique app ids, since logOnce prints each message once per process.
      delete process.env.EXPO_IAP_ONSIDE;
      plugin(
        {name: 'app', slug: 'app'},
        {module: 'onside', android: {horizon: {appId: 'onside-forced'}}},
      );
      expect(logged('onside-forced')).toMatch(/onside=true$/u);

      process.env.EXPO_IAP_ONSIDE = '1';
      plugin(
        {name: 'app', slug: 'app'},
        {module: 'expo-iap', android: {horizon: {appId: 'onside-excluded'}}},
      );
      expect(logged('onside-excluded')).toMatch(/onside=false$/u);
    } finally {
      if (previous === undefined) {
        delete process.env.EXPO_IAP_ONSIDE;
      } else {
        process.env.EXPO_IAP_ONSIDE = previous;
      }
      error.mockRestore();
    }
  });

  it('keeps stdout clean so config can be read as JSON', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      plugin({name: 'app', slug: 'app'}, {iapkitApiKey: 'openiap-kit_test'});
      expect(log).not.toHaveBeenCalled();
      expect(error).toHaveBeenCalled();
    } finally {
      log.mockRestore();
      error.mockRestore();
    }
  });
});
