// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const designScale = require('./eslint-rules/design-scale');

// Folders already moved onto the scale in src/theme/scale.ts. Add a folder here once its literals are gone.
const ON_SCALE = [
  'src/ui',
  'src/dev',
  'src/sync',
  'src/features/account',
  'src/features/hints',
  'src/features/read',
  'src/features/review',
  'src/features/river',
].map((folder) => `${folder}/**/*.{ts,tsx}`);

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
    // Navigation goes through the tap guard, so a double tap never opens a screen twice.
    files: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}'],
    ignores: ['**/__tests__/**', '**/*.test.{ts,tsx}', 'src/navigation/router.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'expo-router',
              importNames: ['router', 'useRouter'],
              message: 'Import router / useRouter from src/navigation/router (it drops repeated taps).',
            },
          ],
        },
      ],
    },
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
