/* eslint-env jest */
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock'),
);
jest.mock('react-native-device-info', () =>
  require('react-native-device-info/jest/react-native-device-info-mock'),
);
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () =>
  require('react-native-worklets/src/mock'),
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
jest.mock('lottie-react-native', () => 'LottieView');
