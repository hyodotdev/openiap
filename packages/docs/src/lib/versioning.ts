import versionsFile from '../../openiap-versions.json';
import * as versionMetadata from '../generated/version-metadata.json';

type VersionKey = 'clientProtocol' | 'google' | 'apple';

type VersionRecord = Record<VersionKey, string>;

const REQUIRED_KEYS: readonly VersionKey[] = [
  'clientProtocol',
  'google',
  'apple',
] as const;

function ensureVersions(data: Record<string, unknown>): VersionRecord {
  return REQUIRED_KEYS.reduce<Partial<VersionRecord>>((accumulator, key) => {
    const value = data[key];

    if (typeof value !== 'string' || value.trim() === '') {
      throw new Error(`openiap-versions.json missing "${key}" version string`);
    }

    accumulator[key] = value;
    return accumulator;
  }, {}) as VersionRecord;
}

function readRequiredString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`version-metadata.json missing "${label}" string`);
  }

  return value;
}

function readRequiredMetadataString(
  key: keyof typeof versionMetadata,
  label: string
): string {
  return readRequiredString(versionMetadata[key], label);
}

const CLIENT_PROTOCOL_VERSION = readRequiredMetadataString(
  'clientProtocolPackageVersion',
  'clientProtocolPackageVersion'
);
const COMMERCE_PROTOCOL_VERSION = readRequiredMetadataString(
  'commerceProtocolPackageVersion',
  'commerceProtocolPackageVersion'
);
const EXPO_PACKAGE_VERSION = readRequiredMetadataString(
  'expoPackageVersion',
  'expoPackageVersion'
);
const CROSSTIVE_PACKAGE_VERSION = readRequiredMetadataString(
  'crosstivePackageVersion',
  'crosstivePackageVersion'
);
const REACT_NATIVE_PACKAGE_VERSION = readRequiredMetadataString(
  'reactNativePackageVersion',
  'reactNativePackageVersion'
);
const MAUI_PACKAGE_ID = readRequiredString(
  versionMetadata.mauiPackageId,
  'mauiPackageId'
);
const MAUI_PACKAGE_VERSION = readRequiredString(
  versionMetadata.mauiPackageVersion,
  'mauiPackageVersion'
);
const FLUTTER_PACKAGE_VERSION = readRequiredMetadataString(
  'flutterPackageVersion',
  'flutterPackageVersion'
);
const GODOT_PACKAGE_VERSION = readRequiredMetadataString(
  'godotPackageVersion',
  'godotPackageVersion'
);
const KMP_PACKAGE_VERSION = readRequiredMetadataString(
  'kmpPackageVersion',
  'kmpPackageVersion'
);
const GOOGLE_COMPILE_SDK = readRequiredMetadataString(
  'googleCompileSdk',
  'googleCompileSdk'
);
const GOOGLE_MIN_SDK = readRequiredMetadataString(
  'googleMinSdk',
  'googleMinSdk'
);
const GOOGLE_PLAY_BILLING_VERSION = readRequiredMetadataString(
  'googlePlayBillingVersion',
  'googlePlayBillingVersion'
);
const KMP_COMPILE_SDK = readRequiredMetadataString(
  'kmpCompileSdk',
  'kmpCompileSdk'
);
const KMP_MIN_SDK = readRequiredMetadataString('kmpMinSdk', 'kmpMinSdk');
const KMP_TARGET_SDK = readRequiredMetadataString(
  'kmpTargetSdk',
  'kmpTargetSdk'
);

if (!FLUTTER_PACKAGE_VERSION) {
  throw new Error('flutter_inapp_purchase pubspec.yaml missing version');
}

if (!GODOT_PACKAGE_VERSION) {
  throw new Error('godot-iap plugin.cfg missing version');
}

if (!KMP_PACKAGE_VERSION) {
  throw new Error('kmp-iap gradle.properties missing libraryVersion');
}

export const OPENIAP_VERSIONS = Object.freeze(ensureVersions(versionsFile));

/** The two protocols OpenIAP governs. Versions come from each spec's own package manifest. */
export const OPENIAP_PROTOCOLS = Object.freeze({
  client: Object.freeze({
    name: 'Client Protocol',
    package: '@hyodotdev/openiap-client-protocol',
    npm: 'https://www.npmjs.com/package/@hyodotdev/openiap-client-protocol',
    version: CLIENT_PROTOCOL_VERSION,
    to: '/protocols/client',
    blurb: 'The purchase API every SDK implements.',
  }),
  commerce: Object.freeze({
    name: 'Commerce Protocol',
    package: '@hyodotdev/openiap-commerce-protocol',
    npm: 'https://www.npmjs.com/package/@hyodotdev/openiap-commerce-protocol',
    version: COMMERCE_PROTOCOL_VERSION,
    to: '/protocols/commerce',
    blurb: 'The server-side contract backends implement.',
  }),
});

export const ANDROID_SDK = Object.freeze({
  minSdk: GOOGLE_MIN_SDK,
  compileSdk: GOOGLE_COMPILE_SDK,
  targetSdk: GOOGLE_COMPILE_SDK,
  /** The lowest compileSdk an app can link openiap-google with; packages/google/compatibility/release-consumer proves it. */
  appCompileSdk: '35',
});

export const GOOGLE_PLAY_BILLING = Object.freeze({
  version: GOOGLE_PLAY_BILLING_VERSION,
});

export const KMP_ANDROID_SDK = Object.freeze({
  minSdk: KMP_MIN_SDK,
  compileSdk: KMP_COMPILE_SDK,
  targetSdk: KMP_TARGET_SDK,
});

export const FLUTTER_PACKAGE = Object.freeze({
  name: 'flutter_inapp_purchase',
  version: FLUTTER_PACKAGE_VERSION,
  installCommand: 'flutter pub add flutter_inapp_purchase',
  dependencyLine: `flutter_inapp_purchase: ^${FLUTTER_PACKAGE_VERSION}`,
  pubUrl: 'https://pub.dev/packages/flutter_inapp_purchase',
});

export const EXPO_PACKAGE = Object.freeze({
  name: 'expo-iap',
  version: EXPO_PACKAGE_VERSION,
  installCommand: 'npx expo install expo-iap',
  dependencyLine: `"expo-iap": "^${EXPO_PACKAGE_VERSION}"`,
  npmUrl: 'https://www.npmjs.com/package/expo-iap',
});

export const REACT_NATIVE_PACKAGE = Object.freeze({
  name: 'react-native-iap',
  version: REACT_NATIVE_PACKAGE_VERSION,
  installCommand: 'npm install react-native-iap react-native-nitro-modules',
  dependencyLine: `"react-native-iap": "^${REACT_NATIVE_PACKAGE_VERSION}"`,
  npmUrl: 'https://www.npmjs.com/package/react-native-iap',
});

export const CROSSTIVE_PACKAGE = Object.freeze({
  name: 'crosstive-iap',
  version: CROSSTIVE_PACKAGE_VERSION,
  installCommand: 'npm install crosstive-iap',
  dependencyLine: `"crosstive-iap": "^${CROSSTIVE_PACKAGE_VERSION}"`,
  npmUrl: 'https://www.npmjs.com/package/crosstive-iap',
});

export const GODOT_PACKAGE = Object.freeze({
  name: 'godot-iap',
  version: GODOT_PACKAGE_VERSION,
  releaseUrl: `https://github.com/hyodotdev/openiap/releases/tag/godot-iap-${GODOT_PACKAGE_VERSION}`,
  downloadUrl: `https://github.com/hyodotdev/openiap/releases/download/godot-iap-${GODOT_PACKAGE_VERSION}/godot-iap-${GODOT_PACKAGE_VERSION}.zip`,
});

export const KMP_PACKAGE = Object.freeze({
  coordinate: 'io.github.hyochan:kmp-iap',
  version: KMP_PACKAGE_VERSION,
  installCommand: `implementation("io.github.hyochan:kmp-iap:${KMP_PACKAGE_VERSION}")`,
  mavenUrl: `https://central.sonatype.com/artifact/io.github.hyochan/kmp-iap/${KMP_PACKAGE_VERSION}`,
});

export const MAUI_PACKAGE = Object.freeze({
  id: MAUI_PACKAGE_ID,
  version: MAUI_PACKAGE_VERSION,
  installCommand: `dotnet add package ${MAUI_PACKAGE_ID}`,
  pinnedInstallCommand: `dotnet add package ${MAUI_PACKAGE_ID} --version ${MAUI_PACKAGE_VERSION}`,
  packageReference: `<PackageReference Include="${MAUI_PACKAGE_ID}" Version="${MAUI_PACKAGE_VERSION}" />`,
  nugetUrl: `https://www.nuget.org/packages/${MAUI_PACKAGE_ID}`,
  versionedNugetUrl: `https://www.nuget.org/packages/${MAUI_PACKAGE_ID}/${MAUI_PACKAGE_VERSION}`,
});
