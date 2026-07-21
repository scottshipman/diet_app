/**
 * Two projects, deliberately different environments:
 *  - "data": plain Node, no RN Haste platform resolution — so WatermelonDB's
 *    SQLiteAdapter resolves to its Node/better-sqlite3 build (index.js), not
 *    index.native.js (which expects a real native module that doesn't exist
 *    under Jest). Covers src/data, src/engine, src/providers, and
 *    src/content — pure logic, no RN imports.
 *  - "app": jest-expo preset (RN environment + component rendering) for
 *    everything else, once component tests exist.
 */
module.exports = {
  projects: [
    {
      displayName: 'data',
      testEnvironment: 'node',
      testMatch: [
        '<rootDir>/src/data/**/*.test.ts',
        '<rootDir>/src/engine/**/*.test.ts',
        '<rootDir>/src/providers/**/*.test.ts',
        '<rootDir>/src/content/**/*.test.ts',
        '<rootDir>/src/__tests__/**/*.test.ts',
      ],
      transform: {
        '^.+\\.tsx?$': ['babel-jest', { configFile: require.resolve('./babel.config.js') }],
      },
    },
    {
      displayName: 'app',
      preset: 'jest-expo',
      testMatch: ['<rootDir>/src/**/*.test.tsx'],
    },
  ],
};
