const path = require('node:path');
const { resolveBabelOptions } = require('jest-expo/src/resolveBabelOptions');

// jest-expo's Babel setup, plus the React Compiler that the app runs (app.json
// experiments.reactCompiler). Without it, tests run code the phone never sees: a component called
// as a plain function works in Jest but crashes on the phone with "Invalid hook call".
const babelOptions = resolveBabelOptions(__dirname);

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  transform: {
    '\\.[jt]sx?$': [
      // The babel-jest that jest-expo itself uses (Jest 30), as in jest-expo/jest-preset.js.
      require.resolve('babel-jest', {
        paths: [path.dirname(require.resolve('jest-expo/package.json'))],
      }),
      { ...babelOptions, caller: { ...babelOptions.caller, supportsReactCompiler: true } },
    ],
  },
  moduleNameMapper: {
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // Reanimated's own Jest resolver: picks its non-native files so it runs without a phone.
  resolver: 'react-native-reanimated/jest/resolver',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  // 75% of the CPUs measured fastest (Dec 24, 2026, 16 threads: 50% 67 s, 75% 55 s, 15 workers
  // 59 s). testTimeout below keeps UI suites from flaking at 5 s when the PC is busy.
  maxWorkers: '75%',
  // On CI, Jest's transform cache goes to .cache/ so the workflow can keep it between runs. On
  // Windows it stays in the system temp folder: inside the project, new cache files were locked
  // (EPERM) while other programs scanned them.
  ...(process.env.CI ? { cacheDirectory: '<rootDir>/.cache/jest' } : {}),
  testTimeout: 15000,
  // Business rules need 95% branch coverage (checked by npm run verify, which runs --coverage).
  collectCoverageFrom: ['src/domain/**/*.ts', '!src/domain/**/*.test.ts'],
  coverageReporters: ['text-summary'],
  coverageThreshold: { './src/domain/': { branches: 95 } },
  // supabase/functions holds Deno tests, run by npm run functions:test (D55).
  // .claude holds local git worktrees and must not be scanned or executed as tests.
  modulePathIgnorePatterns: ['<rootDir>/.claude/'],
  testPathIgnorePatterns: ['/node_modules/', '/.expo/', '/.claude/', '/supabase/functions/'],
};
