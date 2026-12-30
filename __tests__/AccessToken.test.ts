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
jest.mock('../src/service/Navigation', () => ({navigateReplace: jest.fn()}));

import * as Keychain from 'react-native-keychain';
import {expireAccessTokenV4, fetchAccountDetails} from '../src/apis/Main';
import {getAccessToken} from '../src/service/AccessToken';
import * as NavigationService from '../src/service/Navigation';
import useSessionStore from '../src/store/useSessionStore';
import storage from '../src/utilities/Storage';

const fetchMock = jest.fn();
let logs: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  logs = jest.spyOn(console, 'log').mockImplementation(() => {});
  fetchMock.mockResolvedValue({ok: true, status: 200, json: async () => ({})});
  globalThis.fetch = fetchMock;
  storage.clearAll();
  mockCredentials = false;
  useSessionStore.setState({isSignedIn: false, accountId: null});
});

test('login saves the token only in the keychain', async () => {
  await useSessionStore.getState().login('A', 'token-A');

  expect(mockCredentials).toEqual({username: 'A', password: 'token-A'});
  expect(storage.getUserStorageInstance()?.contains('accessToken')).toBe(false);
  expect(useSessionStore.getState().isSignedIn).toBe(true);
});

test('a failed save does not sign the user in', async () => {
  jest.mocked(Keychain.setGenericPassword).mockResolvedValueOnce(false);

  await expect(
    useSessionStore.getState().login('A', 'token-A'),
  ).rejects.toThrow('Access token was not saved');
  expect(useSessionStore.getState().isSignedIn).toBe(false);
  expect(NavigationService.navigateReplace).not.toHaveBeenCalled();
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

test('sign-out revokes the token and clears the keychain', async () => {
  await useSessionStore.getState().login('A', 'token-A');
  await expireAccessTokenV4();
  useSessionStore.getState().logout();

  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toContain('/4/auth/access_token');
  expect(options.method).toBe('DELETE');
  expect(JSON.parse(options.body)).toEqual({access_token: 'token-A'});
  expect(mockCredentials).toBe(false);
});

test('API logs do not contain the token', async () => {
  await useSessionStore.getState().login('A', 'token-A');
  await fetchAccountDetails(new AbortController().signal);

  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe(
    'Bearer token-A',
  );
  expect(JSON.stringify(logs.mock.calls)).not.toContain('token-A');
});
