module.exports = {
  preset: '@react-native/jest-preset',
  globalSetup: './jest.global-setup.js',
  setupFiles: ['./jest.setup.js'],
  // The first screen test of a run with no cache needs more than 5 seconds.
  testTimeout: 20000,
  // The server and the shared contracts have their own tests (Vitest).
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/server/',
    '<rootDir>/packages/',
  ],
  modulePathIgnorePatterns: ['<rootDir>/server/', '<rootDir>/ios/'],
  transform: {
    '^.+\\.jsx$': 'babel-jest',
    '^.+\\.ttf$': require.resolve(
      '@react-native/jest-preset/jest/assetFileTransformer.js',
    ),
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community|-vector-icons)?|@react-navigation)(/|-))',
  ],
};
