const fs = require('fs');
const path = require('path');
const {resolve} = require('metro-resolver');

const root = path.resolve(__dirname, '../..');
const manifest = require('../../package.json');

// Metro resolves the published package from an app the way this context does.
const resolveIn = (from, name, platform, packageExports) =>
  resolve(
    {
      allowHaste: false,
      assetExts: new Set(),
      customResolverOptions: {},
      disableHierarchicalLookup: false,
      doesFileExist: (file) => fs.existsSync(file),
      extraNodeModules: {'react-native-iap': root},
      fileSystemLookup: (file) => {
        const stat = fs.statSync(file, {throwIfNoEntry: false});
        return stat
          ? {
              exists: true,
              realPath: file,
              type: stat.isDirectory() ? 'd' : 'f',
            }
          : {exists: false};
      },
      getPackage: (file) =>
        file === path.join(root, 'package.json') ? manifest : null,
      getPackageForModule: (file) =>
        file.startsWith(root + path.sep)
          ? {
              packageJson: manifest,
              rootPath: root,
              packageRelativePath: path.relative(root, file),
            }
          : null,
      isESMImport: true,
      mainFields: ['react-native', 'browser', 'main'],
      nodeModulesPaths: [],
      originModulePath: from,
      preferNativePlatform: true,
      resolveHasteModule: () => null,
      resolveHastePackage: () => null,
      sourceExts: ['js', 'jsx', 'ts', 'tsx', 'json'],
      unstable_conditionNames: ['react-native'],
      unstable_conditionsByPlatform: {},
      unstable_enablePackageExports: packageExports,
      unstable_incrementalResolution: false,
      unstable_logWarning: () => {},
    },
    name,
    platform,
  ).filePath;

describe('published package entry', () => {
  // React Native 0.72, which Vega apps use, keeps package exports off.
  it.each([false, true])(
    'gives a Vega app the Vega module with package exports %s',
    (packageExports) => {
      const entry = resolveIn(
        '/app/index.js',
        'react-native-iap',
        'kepler',
        packageExports,
      );
      const specifier = fs
        .readFileSync(entry, 'utf8')
        .match(/from '(\.\/vega[^']*)'/)[1];

      expect(resolveIn(entry, specifier, 'kepler', packageExports)).toBe(
        path.join(root, 'src/vega.kepler.ts'),
      );
      expect(resolveIn(entry, specifier, 'android', packageExports)).toBe(
        path.join(root, 'src/vega.ts'),
      );
    },
  );
});
