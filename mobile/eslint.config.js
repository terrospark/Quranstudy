// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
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
