module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest.setup.js'],
  moduleNameMapper: {
    // Reanimated's native initializer needs the native runtime.
    '^\\./initializers$': 'react-native-reanimated/src/initializers.ts',
  },
  transform: {
    '^.+\\.jsx$': 'babel-jest',
    '^.+\\.ttf$': require.resolve(
      '@react-native/jest-preset/jest/assetFileTransformer.js',
    ),
  },
  transformIgnorePatterns: [
    'node_modules/(?!(immer|(jest-)?react-native|@react-native(-community|-masked-view|-vector-icons)?|@react-navigation)(/|-))',
  ],
};
