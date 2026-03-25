import type { Config } from 'jest';

const config: Config = {
  preset:          'ts-jest',
  testEnvironment: 'node',
  roots:           ['<rootDir>/tests'],
  testMatch:       ['**/*.test.ts', '**/*.spec.ts'],

  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig:    'tsconfig.json',
        diagnostics: process.env['CI'] === 'true',
      },
    ],
  },

  globalSetup:    './tests/helpers/globalSetup.ts',
  globalTeardown: './tests/helpers/globalTeardown.ts',


  maxWorkers: 1,

  testTimeout: 60_000,

  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/server.ts',
    '!**/*.d.ts',
  ],
  coverageDirectory:  'coverage',
  coverageReporters:  ['text', 'lcov', 'html'],

  verbose:       true,
  clearMocks:    true,
  restoreMocks:  true,
};

export default config;
