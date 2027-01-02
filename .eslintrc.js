// A slice gets its text and its controls from shared/ui: they have the theme,
// the touch target and the screen-reader label.
const primitives = {
  name: 'react-native',
  importNames: ['Text', 'Pressable', 'TextInput'],
  message: 'Use Text, Pressable and TextField of @shared/ui.',
};

const restrict = (files, patterns, message, paths = []) => ({
  files,
  rules: {
    'no-restricted-imports': [
      'error',
      {
        paths,
        patterns: [
          {group: patterns, message},
          {
            group: ['**/server/**'],
            message:
              'The app must not import from the server. Shared code is in packages/contracts.',
          },
        ],
      },
    ],
  },
});

module.exports = {
  root: true,
  extends: '@react-native',
  // The server and the shared contracts have their own checks.
  // ios/build has links to the sources of the native libraries.
  ignorePatterns: ['server/', 'packages/', 'ios/', 'android/'],
  overrides: [
    {
      // SHA-1 is defined with bit operations.
      files: ['src/entities/booking/model/totp.ts'],
      rules: {'no-bitwise': 'off'},
    },
    restrict(
      ['src/shared/**'],
      ['@app/*', '@features/*', '@entities/*'],
      'shared must not import from a higher layer.',
    ),
    restrict(
      ['src/entities/**'],
      ['@app/*', '@features/*'],
      'entities import from shared only.',
      [primitives],
    ),
    restrict(
      ['src/features/**'],
      ['@app/*', '@features/*', '@entities/*/*'],
      'A feature imports from shared and from the index of an entity only. The app layer connects features.',
      [primitives],
    ),
    restrict(
      ['src/app/**'],
      ['@features/*/*', '@entities/*/*'],
      'Import a slice from its index.',
    ),
  ],
};
