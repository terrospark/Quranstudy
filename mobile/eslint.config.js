// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const designScale = require('./eslint-rules/design-scale');

// Folders already moved onto the scale in src/theme/scale.ts. Add a folder here once its literals are gone.
const ON_SCALE = ['src/ui/**/*.{ts,tsx}'];

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    files: ON_SCALE,
    ignores: ['**/__tests__/**'],
    plugins: { jariya: { rules: { 'design-scale': designScale } } },
    rules: { 'jariya/design-scale': 'error' },
  },
  {
    // Plain-JS tests (the config plugins) get no jest globals from the Expo preset.
    files: ['**/__tests__/**/*.js', '**/*.test.js'],
    languageOptions: {
      globals: Object.fromEntries(
        ['jest', 'describe', 'it', 'test', 'expect', 'beforeAll', 'beforeEach', 'afterAll', 'afterEach'].map((name) => [name, 'readonly']),
      ),
    },
  },
]);
