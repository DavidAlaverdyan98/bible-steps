// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const pure = 'src/domain is pure: pass time and randomness in (AGENTS.md #2).';

module.exports = defineConfig([
  expoConfig,
  {
    // supabase/functions is Deno code, checked by deno check (D55).
    ignores: ['dist/*', 'coverage/*', 'supabase/functions/**'],
  },
  {
    // D97: the Google sign-in package is loaded on first use with require(), never at app start,
    // because Expo Go lacks its native module. import() would do too, but Jest can't run it.
    // D92: likewise expo-iap (src/features/support/loadStore.ts, and for Bible Heroes, D108,
    // src/features/heroes/appHeroes.ts): older builds lack its module.
    files: [
      'src/api/nativeSignIn.ts',
      'src/features/support/loadStore.ts',
      'src/features/heroes/appHeroes.ts',
    ],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // Business rules: no React, Expo, Supabase or app imports; only ./file.ts siblings.
    files: ['src/domain/**/*.ts'],
    ignores: ['src/domain/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              // String.raw keeps the backslashes: only ./name.ts is allowed.
              regex: String.raw`^(?!\./[A-Za-z]+\.ts$)`,
              message: 'src/domain imports only from src/domain, as ./name.ts (AGENTS.md #2).',
            },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: pure },
        { object: 'Math', property: 'random', message: pure },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: pure },
        { selector: "CallExpression[callee.name='Date']", message: pure },
        { selector: 'ImportExpression', message: 'No dynamic import in src/domain.' },
      ],
    },
  },
]);
