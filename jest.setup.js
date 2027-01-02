/* eslint-env jest */
// Telemetry writes to the console in development. Tests that check the
// output replace this mock with their own spy.
global.console.log = jest.fn();

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock'),
);
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-keychain', () => ({
  ACCESSIBLE: {},
  STORAGE_TYPE: {},
  setGenericPassword: jest.fn(async () => ({})),
  getGenericPassword: jest.fn(async () => false),
  resetGenericPassword: jest.fn(async () => true),
}));
jest.mock('react-native-webview', () => 'WebView');
jest.mock('react-native-share', () => ({open: jest.fn()}));
// The tests run with reduced motion, so no animation is in progress when a
// test reads the screen. The tests of the motion layer use the real module.
jest.mock('./src/shared/motion/reduceMotion', () => ({
  useReduceMotion: () => true,
}));
