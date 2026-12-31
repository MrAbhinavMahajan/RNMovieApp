const restrict = (files, patterns, message) => ({
  files,
  rules: {
    'no-restricted-imports': [
      'error',
      {patterns: [{group: patterns, message}]},
    ],
  },
});

module.exports = {
  root: true,
  extends: '@react-native',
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
    ),
    restrict(
      ['src/features/**'],
      ['@app/*', '@features/*', '@entities/*/*'],
      'A feature imports from shared and from the index of an entity only. The app layer connects features.',
    ),
    restrict(
      ['src/app/**'],
      ['@features/*/*', '@entities/*/*'],
      'Import a slice from its index.',
    ),
  ],
};
