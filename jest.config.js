/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  moduleNameMapper: {
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // Reanimated's own Jest resolver: picks its non-native files so it runs without a phone.
  resolver: 'react-native-reanimated/jest/resolver',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  // Prevent UI suites from flaking at 5 s when the PC is busy (e.g. during verify with coverage).
  maxWorkers: '50%',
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
