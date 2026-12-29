// Builds the example as a Vega OS app. Vega OS runs React Native 0.72, so the
// build happens in a temporary project with its own locked dependencies.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const exampleRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const libraryRoot = path.resolve(exampleRoot, '../modules/iap/lib');
const vegaDependencyRoot = path.join(exampleRoot, 'vega');
const buildType = process.argv[2] === 'Release' ? 'Release' : 'Debug';
const componentId = 'dev.hyo.openiap.crosstive.example.main';

const envFile = path.join(exampleRoot, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const tempRoot = fs.mkdtempSync(
  path.join(os.tmpdir(), 'openiap-crosstive-iap-vega-example-'),
);
// Unpredictable name, so print and keep the workspace when the build fails.
process.on('exit', (code) => {
  if (code === 0) fs.rmSync(tempRoot, {force: true, recursive: true});
  else console.log(`Vega build workspace kept at ${tempRoot}`);
});
// Default signal terminate skips exit listeners; route aborts through them.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => process.exit(1));
}

const copyFile = (source, destination = path.basename(source)) =>
  fs.cpSync(source, path.join(tempRoot, destination), {recursive: true});
const writeFile = (name, contents) => {
  const file = path.join(tempRoot, name);
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, contents, 'utf8');
};
const run = (command, args) =>
  execFileSync(command, args, {cwd: tempRoot, stdio: 'inherit'});

copyFile(path.join(vegaDependencyRoot, 'package.json'));
copyFile(path.join(vegaDependencyRoot, 'bun.lock'));
copyFile(path.join(vegaDependencyRoot, 'patches'));
for (const name of [
  'app',
  'src',
  'assets',
  'vega-shims',
  'amazon.sdktester.json',
  'manifest.toml',
]) {
  copyFile(path.join(exampleRoot, name));
}
copyFile(path.join(exampleRoot, 'App.kepler.tsx'), 'App.tsx');
copyFile(libraryRoot, 'crosstive-iap');

writeFile(
  'app.json',
  // Vega OS finds the app by its component id.
  JSON.stringify({
    name: componentId,
    displayName: 'Crosstive IAP Vega Example',
  }),
);
writeFile(
  'index.js',
  `import {AppRegistry} from 'react-native';
import App from './App';
import {name} from './app.json';

AppRegistry.registerComponent(name, () => App);
`,
);
writeFile(
  'babel.config.js',
  `module.exports = {presets: ['module:@react-native/babel-preset']};
`,
);
writeFile(
  'env.js',
  [
    'AMAZON_RVS_SANDBOX',
    'AMAZON_EXPECTED_ENVIRONMENT',
    'IAPKIT_API_KEY',
    'IAPKIT_BASE_URL',
  ]
    .map(
      (name) =>
        `export const ${name} = ${JSON.stringify(process.env[name])};\n`,
    )
    .join(''),
);
// Vega OS has no clipboard, so the example keeps the copied text itself.
writeFile(
  'clipboard.js',
  `let text = '';

export const Clipboard = {
  getText: () => text,
  setText: (value) => {
    text = value;
  },
};
`,
);
writeFile(
  'metro.config.js',
  `const {getDefaultConfig} = require('@react-native/metro-config');

module.exports = getDefaultConfig(__dirname);
`,
);

run('bun', ['install', '--frozen-lockfile']);
// The Vega build ignores Metro's `resolveRequest`, so these are packages.
for (const [name, file] of Object.entries({
  'crosstive-iap': 'crosstive-iap/index',
  '@crosstive/router': 'vega-shims/crosstive-router',
  '@crosstive/clipboard': 'clipboard',
  '@env': 'env',
})) {
  const folder = path.join('node_modules', name);
  writeFile(
    path.join(folder, 'index.js'),
    `export * from '${path.relative(folder, file)}';\n`,
  );
}
run('./node_modules/.bin/react-native', [
  'build-vega',
  '--build-type',
  buildType,
  '--reset-cache',
]);

const output = path.join('build', `armv7-${buildType.toLowerCase()}`);
const outputRoot = path.join(exampleRoot, output);
fs.rmSync(outputRoot, {force: true, recursive: true});
fs.mkdirSync(outputRoot, {recursive: true});
for (const name of fs.readdirSync(path.join(tempRoot, output))) {
  if (name.endsWith('.vpkg')) {
    fs.copyFileSync(
      path.join(tempRoot, output, name),
      path.join(outputRoot, name),
    );
  }
}
console.log(`Vega ${buildType} build copied to ${outputRoot}`);
