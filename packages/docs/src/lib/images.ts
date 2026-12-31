// =============================================================================
// Library Images and Metadata
// =============================================================================
// Centralized image URLs and framework ordering for the documentation site.
// Keep framework listings in pages derived from LIBRARIES to avoid drift.
// =============================================================================

import {
  CROSSTIVE_PACKAGE,
  EXPO_PACKAGE,
  FLUTTER_PACKAGE,
  GODOT_PACKAGE,
  KMP_PACKAGE,
  MAUI_PACKAGE,
  REACT_NATIVE_PACKAGE,
} from './versioning';

export const LIBRARY_IMAGES = {
  'openiap-apple': '/frameworks/apple.svg',
  'openiap-google': '/frameworks/google.svg',
  'expo-iap': '/frameworks/expo.svg',
  'react-native-iap': '/frameworks/react-native.webp',
  'crosstive-iap': '/frameworks/crosstive.svg',
  flutter_inapp_purchase: '/frameworks/flutter.svg',
  'kmp-iap': '/frameworks/kmp.svg',
  'maui-iap': '/frameworks/maui.webp',
  'godot-iap': '/frameworks/godot.webp',
} as const;

export type LibraryName = keyof typeof LIBRARY_IMAGES;

// =============================================================================
// Framework Library Metadata
// =============================================================================

export type FrameworkLibraryName =
  | 'expo-iap'
  | 'react-native-iap'
  | 'crosstive-iap'
  | 'flutter_inapp_purchase'
  | 'kmp-iap'
  | 'maui-iap'
  | 'godot-iap';

export interface LibraryModuleInfo {
  name: string;
  description: string;
  setupPath: string;
}

export interface LibraryInfo {
  name: FrameworkLibraryName;
  displayName: string;
  frameworkName: string;
  homeLabel: string;
  modules?: readonly LibraryModuleInfo[];
  version: string;
  /** Absent when the package was first published without the removed APIs. */
  deprecatedApiRemovalVersion?: string;
  setupPath: string;
  language: string;
  description: string;
  languagesDescription: string;
  setupDescription: string;
  installCommand?: string;
  releaseUrl?: string;
  documentationUrl: string;
  url: string;
  image: string;
  imageAlt: string;
}

export const LIBRARIES: LibraryInfo[] = [
  {
    name: 'expo-iap',
    displayName: 'expo-iap',
    frameworkName: 'Expo',
    homeLabel: 'Expo',
    modules: [
      {
        name: 'Vega OS',
        description: 'Amazon Fire TV (Kepler) build target',
        setupPath: '/docs/setup/store/amazon#vega-os',
      },
      {
        name: 'Onside',
        description: 'Alternative iOS marketplace integration',
        setupPath: '/docs/setup/store/onside',
      },
    ],
    version: EXPO_PACKAGE.version,
    deprecatedApiRemovalVersion: '5.0.0',
    setupPath: '/docs/setup/framework/expo',
    language: 'TypeScript',
    description: 'React Native & Expo (Expo Modules)',
    languagesDescription:
      'React Native & Expo implementation of the OpenIAP Client Protocol (Expo Modules)',
    setupDescription:
      'Expo SDK projects via Expo Modules. Same API surface as react-native-iap, including the `useIAP` hook, with managed-workflow-friendly install. Recommended for any Expo app.',
    installCommand: EXPO_PACKAGE.installCommand,
    documentationUrl: 'https://openiap.dev/docs/setup/framework/expo',
    url: 'https://github.com/hyodotdev/openiap/tree/main/libraries/expo-iap',
    image: LIBRARY_IMAGES['expo-iap'],
    imageAlt: 'Expo IAP',
  },
  {
    name: 'react-native-iap',
    displayName: 'react-native-iap',
    frameworkName: 'React Native',
    homeLabel: 'React Native',
    modules: [
      {
        name: 'Vega OS',
        description: 'Amazon Fire TV (Kepler) build target',
        setupPath: '/docs/setup/store/amazon#vega-os',
      },
    ],
    version: REACT_NATIVE_PACKAGE.version,
    deprecatedApiRemovalVersion: '16.0.0',
    setupPath: '/docs/setup/framework/react-native',
    language: 'TypeScript',
    description: 'Bare React Native (Nitro Modules)',
    languagesDescription:
      'Bare React Native implementation of the OpenIAP Client Protocol (Nitro Modules)',
    setupDescription:
      'Bare React Native CLI projects (RN 0.79+). Built on Nitro Modules with the `useIAP` hook, error normalization, and full StoreKit 2 / Play Billing 9.1 coverage.',
    installCommand: REACT_NATIVE_PACKAGE.installCommand,
    documentationUrl: 'https://openiap.dev/docs/setup/framework/react-native',
    url: 'https://github.com/hyodotdev/openiap/tree/main/libraries/react-native-iap',
    image: LIBRARY_IMAGES['react-native-iap'],
    imageAlt: 'React Native IAP',
  },
  {
    name: 'crosstive-iap',
    displayName: 'crosstive-iap',
    frameworkName: 'Crosstive',
    homeLabel: 'Crosstive',
    version: CROSSTIVE_PACKAGE.version,
    setupPath: '/docs/setup/framework/crosstive',
    language: 'TypeScript',
    description: 'Crosstive (React Native)',
    languagesDescription:
      'Crosstive implementation of the OpenIAP Client Protocol',
    setupDescription:
      'React Native apps built with Crosstive. Same functions and `useIAP` hook as react-native-iap, linked as a Crosstive module.',
    installCommand: CROSSTIVE_PACKAGE.installCommand,
    documentationUrl: 'https://openiap.dev/docs/setup/framework/crosstive',
    url: 'https://github.com/hyodotdev/openiap/tree/main/libraries/crosstive-iap',
    image: LIBRARY_IMAGES['crosstive-iap'],
    imageAlt: 'Crosstive IAP',
  },
  {
    name: 'flutter_inapp_purchase',
    displayName: 'flutter_inapp_purchase',
    frameworkName: 'Flutter',
    homeLabel: 'Flutter',
    version: FLUTTER_PACKAGE.version,
    deprecatedApiRemovalVersion: '10.0.0',
    setupPath: '/docs/setup/framework/flutter',
    language: 'Dart',
    description: 'Flutter',
    languagesDescription:
      'Flutter implementation of the OpenIAP Client Protocol',
    setupDescription:
      'Flutter apps via the `flutter_inapp_purchase` package. Generated `types.dart`, sealed-class results, and a Stream-based event API that mirrors the OpenIAP schema.',
    installCommand: FLUTTER_PACKAGE.installCommand,
    documentationUrl: 'https://openiap.dev/docs/setup/framework/flutter',
    url: 'https://github.com/hyodotdev/openiap/tree/main/libraries/flutter_inapp_purchase',
    image: LIBRARY_IMAGES['flutter_inapp_purchase'],
    imageAlt: 'Flutter IAP',
  },
  {
    name: 'kmp-iap',
    displayName: 'kmp-iap',
    frameworkName: 'Kotlin Multiplatform',
    homeLabel: 'KMP',
    version: KMP_PACKAGE.version,
    deprecatedApiRemovalVersion: '3.0.0',
    setupPath: '/docs/setup/framework/kmp',
    language: 'Kotlin',
    description: 'Kotlin Multiplatform',
    languagesDescription:
      'Kotlin Multiplatform implementation of the OpenIAP Client Protocol',
    setupDescription:
      'KMP / Compose Multiplatform via the `kmp-iap` library. Flow-based API on top of OpenIAP, with SwiftPM integration for iOS targets and shared business logic across platforms.',
    installCommand: KMP_PACKAGE.installCommand,
    documentationUrl: 'https://openiap.dev/docs/setup/framework/kmp',
    url: 'https://github.com/hyodotdev/openiap/tree/main/libraries/kmp-iap',
    image: LIBRARY_IMAGES['kmp-iap'],
    imageAlt: 'KMP IAP',
  },
  {
    name: 'maui-iap',
    displayName: 'maui-iap',
    frameworkName: '.NET MAUI',
    homeLabel: '.NET MAUI',
    version: MAUI_PACKAGE.version,
    deprecatedApiRemovalVersion: '2.0.0',
    setupPath: '/docs/setup/framework/maui',
    language: 'C#',
    description: '.NET MAUI / C#',
    languagesDescription:
      '.NET MAUI / C# implementation of the OpenIAP Client Protocol',
    setupDescription:
      '.NET MAUI / C# 12 via the `maui-iap` library (OpenIap.Maui on NuGet). Ships as one NuGet package with generated `Types.cs`, flattened Android AAR bindings, and StoreKit xcframework resources for iOS / macCatalyst.',
    installCommand: MAUI_PACKAGE.installCommand,
    documentationUrl: '/docs/setup/framework/maui',
    url: 'https://github.com/hyodotdev/openiap/tree/main/libraries/maui-iap',
    image: LIBRARY_IMAGES['maui-iap'],
    imageAlt: '.NET MAUI IAP',
  },
  {
    name: 'godot-iap',
    displayName: 'godot-iap',
    frameworkName: 'Godot',
    homeLabel: 'Godot',
    version: GODOT_PACKAGE.version,
    deprecatedApiRemovalVersion: '3.0.0',
    setupPath: '/docs/setup/framework/godot',
    language: 'GDScript',
    description: 'Godot (GDScript)',
    languagesDescription:
      'Godot implementation of the OpenIAP Client Protocol (GDScript)',
    setupDescription:
      'Godot 4.x via the `godot-iap` plugin (iOS GDExtension + Android AAR). Exposes the same OpenIAP function set so the same purchase flow can ship across mobile + console targets.',
    releaseUrl: GODOT_PACKAGE.releaseUrl,
    documentationUrl: 'https://openiap.dev/docs/setup/framework/godot',
    url: 'https://github.com/hyodotdev/openiap/tree/main/libraries/godot-iap',
    image: LIBRARY_IMAGES['godot-iap'],
    imageAlt: 'Godot IAP',
  },
];
