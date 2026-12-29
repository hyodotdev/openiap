const path = require('path');
const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');
const {withRouter} = require('@crosstive/router/metro');

const library = path.resolve(__dirname, '../modules/iap');
const entry = path.join(__dirname, 'index.js');
// The folder above has its own copies for tests; the bundle needs the app's.
const shared = /^(react|react-native|crosstive)(\/|$)/;

module.exports = withRouter(
  mergeConfig(getDefaultConfig(__dirname), {
    // crosstive-iap is a link to this folder.
    watchFolders: [library],
    resolver: {
      nodeModulesPaths: [path.join(__dirname, 'node_modules')],
      resolveRequest(context, name, platform) {
        const origin = shared.test(name)
          ? {...context, originModulePath: entry}
          : context;
        return context.resolveRequest(origin, name, platform);
      },
    },
  }),
);
