const prettier = require('eslint-config-prettier/flat');
const reactHooks = require('eslint-plugin-react-hooks');
const tseslint = require('typescript-eslint');

module.exports = tseslint.config(
  {
    ignores: [
      'modules/iap/dist',
      'modules/iap/src',
      'modules/iap/types',
      'modules/iap/generated',
      'modules/iap/lib/types.ts',
      'modules/iap/lib/kit-api.ts',
      'modules/iap/lib/purchase-flow-*.ts',
      'modules/iap/lib/vega-adapter.ts',
    ],
  },
  ...tseslint.configs.recommended,
  reactHooks.configs.flat['recommended-latest'],
  prettier,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', {argsIgnorePattern: '^_'}],
    },
  },
);
