const {readFileSync} = require('fs');
const {join} = require('path');
const {APP_SCHEME} = require('../src/shared/config');

// A JavaScript file, because the project has no type definitions for Node.
const read = path => readFileSync(join(__dirname, '..', path), 'utf8');

describe('the URL scheme of shared links', () => {
  test('is registered on iOS', () => {
    const plist = read('ios/RNMovieAppV2/Info.plist');
    const schemes = plist.split('<key>CFBundleURLSchemes</key>')[1];

    expect(schemes).toContain(`<string>${APP_SCHEME}</string>`);
  });

  test('is registered on Android for links from a browser', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml');

    expect(manifest).toContain(`android:scheme="${APP_SCHEME}"`);
    expect(manifest).toContain('android.intent.category.BROWSABLE');
  });
});
