type Entry = {values: Map<string, unknown>; encryptionKey?: string};

const mockFiles = new Map<string, Entry>();

// Unlike the library mock, instances with the same id share data.
jest.mock('react-native-mmkv', () => ({
  MMKV: class {
    values: Map<string, unknown>;
    constructor({id, encryptionKey}: {id: string; encryptionKey?: string}) {
      const entry = mockFiles.get(id) ?? {values: new Map(), encryptionKey};
      mockFiles.set(id, entry);
      this.values = entry.values;
    }
    set(key: string, value: unknown) {
      this.values.set(key, value);
    }
    getString(key: string) {
      return this.values.get(key);
    }
    contains(key: string) {
      return this.values.has(key);
    }
    delete(key: string) {
      this.values.delete(key);
    }
    getAllKeys() {
      return [...this.values.keys()];
    }
    clearAll() {
      this.values.clear();
    }
  },
}));

const seed = (id: string, values: Record<string, string>) =>
  mockFiles.set(id, {values: new Map(Object.entries(values))});

const launch = () => {
  jest.resetModules();
  return require('../src/shared/lib/storage') as typeof import('../src/shared/lib/storage');
};

const read = (id: string) =>
  Object.fromEntries(mockFiles.get(id)?.values ?? new Map());

beforeEach(() => {
  mockFiles.clear();
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

test('an upgrade keeps the user signed in and removes the old copies', () => {
  seed('app-storage', {
    id: 'A',
    'app-store': 'session',
    'movie-store': 'movies',
  });
  seed('userAstorage', {accountId: 'A', accessToken: 'token-A'});

  const {getUserStorage, getZustandStateStorage} = launch();

  expect(getUserStorage()?.getString('accessToken')).toBe('token-A');
  expect(getZustandStateStorage().getItem('app-store')).toBe('session');
  expect(read('app-storage')).toEqual({id: 'A'});
  expect(read('userAstorage')).toEqual({});
  expect(mockFiles.get('userAstorage-encrypted')?.encryptionKey).toBeTruthy();
});

test('a second user gets a separate store that survives a restart', () => {
  const {default: storage} = launch();
  storage.setUserStorageInstance('A');
  storage.saveToUserStorage('accessToken', 'token-A');
  storage.clearAll();
  storage.setUserStorageInstance('B');
  storage.saveToUserStorage('accessToken', 'token-B');

  expect(read('userAstorage-encrypted')).toEqual({});
  expect(launch().getUserStorage()?.getString('accessToken')).toBe('token-B');
});

test('zustand state goes to the zustand store', () => {
  launch().getZustandStateStorage().setItem('app-store', 'session');

  expect(read('zustand-storage')).toEqual({'app-store': 'session'});
  expect(read('app-storage')).toEqual({});
});

test('the access token is not logged', () => {
  const {default: storage} = launch();
  storage.setUserStorageInstance('A');
  storage.saveToUserStorage('accessToken', 'token-A');

  expect(JSON.stringify(jest.mocked(console.log).mock.calls)).not.toContain(
    'token-A',
  );
});

test('a store with nothing saved reads as null and not as broken JSON', () => {
  const {getZustandStateStorage} = launch();

  expect(getZustandStateStorage().getItem('theme-store')).toBeNull();
});
