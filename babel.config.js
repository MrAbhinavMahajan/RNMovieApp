module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    // zod has `export * as name from`, which the preset does not transform.
    '@babel/plugin-transform-export-namespace-from',
    'module:react-native-dotenv',
    [
      'module-resolver',
      {
        extensions: [
          '.ios.js',
          '.android.js',
          '.ios.jsx',
          '.android.jsx',
          '.js',
          '.jsx',
          '.json',
          '.ts',
          '.tsx',
        ],
        root: ['.'],
        alias: {
          '@app': './src/app',
          '@contracts': './packages/contracts/src',
          '@entities': './src/entities',
          '@features': './src/features',
          '@shared': './src/shared',
        },
      },
    ],
  ],
};
