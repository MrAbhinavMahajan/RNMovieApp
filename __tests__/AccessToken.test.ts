let mockCredentials: {username: string; password: string} | false = false;

jest.mock('react-native-keychain', () => ({
  ACCESSIBLE: {},
  STORAGE_TYPE: {},
  setGenericPassword: jest.fn(async (username: string, password: string) => {
    mockCredentials = {username, password};
    return {};
  }),
  getGenericPassword: jest.fn(async () => mockCredentials),
  resetGenericPassword: jest.fn(async () => {
    mockCredentials = false;
    return true;
  }),
}));

import * as Keychain from 'react-native-keychain';
import {
  expireSession,
  getAccessToken,
  useSessionStore,
} from '../src/features/auth';
import {HttpError, configureHttp, request} from '../src/shared/lib/http';
import storage from '../src/shared/lib/storage';
import {useThemeStore} from '../src/shared/theme/useTheme';

const fetchMock = jest.fn();
let logs: jest.SpyInstance;
const signIn = () =>
  useSessionStore.getState().signIn({accountId: 'A', accessToken: 'token-A'});

beforeEach(() => {
  jest.clearAllMocks();
  logs = jest.spyOn(console, 'log').mockImplementation(() => {});
  fetchMock.mockResolvedValue({ok: true, status: 200, json: async () => ({})});
  globalThis.fetch = fetchMock;
  configureHttp({
    baseUrl: 'https://api.test',
    getToken: getAccessToken,
    onUnauthorized: expireSession,
  });
  storage.clearAll();
  mockCredentials = false;
  useSessionStore.setState({accountId: null});
});

test('sign-in saves the token only in the keychain', async () => {
  await signIn();

  expect(mockCredentials).toEqual({username: 'A', password: 'token-A'});
  expect(storage.getUserStorageInstance()?.contains('accessToken')).toBe(false);
  expect(useSessionStore.getState().accountId).toBe('A');
});

test('a failed save does not sign the user in', async () => {
  jest.mocked(Keychain.setGenericPassword).mockResolvedValueOnce(false);

  await expect(signIn()).rejects.toThrow('Access token was not saved');
  expect(useSessionStore.getState().accountId).toBeNull();
});

test('a token from an older version moves to the keychain', async () => {
  storage.setUserStorageInstance('A');
  storage.saveToUserStorage('accountId', 'A');
  storage.saveToUserStorage('accessToken', 'token-A');

  expect(await getAccessToken()).toBe('token-A');
  expect(mockCredentials).toEqual({username: 'A', password: 'token-A'});
  expect(storage.getUserStorageInstance()?.contains('accessToken')).toBe(false);
});

test("another account's token is not used", async () => {
  mockCredentials = {username: 'B', password: 'token-B'};
  storage.setUserStorageInstance('A');
  storage.saveToUserStorage('accountId', 'A');

  expect(await getAccessToken()).toBeUndefined();
});

test('sign-out clears the session and the keychain', async () => {
  await signIn();

  useSessionStore.getState().signOut();

  expect(useSessionStore.getState().accountId).toBeNull();
  expect(mockCredentials).toBe(false);
  expect(await getAccessToken()).toBeUndefined();
});

test('sign-out keeps the theme, and the same account can sign in again', async () => {
  useThemeStore.getState().setMode('dark-cinema');
  await signIn();

  useSessionStore.getState().signOut();
  await signIn();

  expect(
    useThemeStore.persist.getOptions().storage?.getItem('theme-store'),
  ).toMatchObject({state: {mode: 'dark-cinema'}});
  expect(storage.getAppStorageInstance()?.getString('id')).toBe('A');
  expect(await getAccessToken()).toBe('token-A');
});

test('a 401 response ends the session', async () => {
  await signIn();
  fetchMock.mockResolvedValueOnce({ok: false, status: 401});

  await expect(request('/3/account/A', {auth: 'user'})).rejects.toEqual(
    new HttpError(401),
  );
  expect(useSessionStore.getState().accountId).toBeNull();
});

test('logs do not contain the token', async () => {
  await signIn();
  await request('/3/account/A', {auth: 'user'});

  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe(
    'Bearer token-A',
  );
  expect(JSON.stringify(logs.mock.calls)).not.toContain('token-A');
});
