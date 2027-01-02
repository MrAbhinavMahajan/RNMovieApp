import {MMKV} from 'react-native-mmkv';
import {logDebug, logError} from './telemetry';
import {StateStorage} from 'zustand/middleware';

// The zustand stores that older versions saved in App Storage.
const ZUSTAND_KEYS = ['app-store', 'movie-store'];
const USER_KEYS = ['accountId', 'accessToken'];
const MAX_PAGE_SIZE = 16 * 1024;

const encryptionKey = process.env.MMKV_STORAGE_ENCRYPTION_KEY || 'STORAGE';
const openStorage = (id: string) => new MMKV({id, encryptionKey});

// Copies before the caller clears the source, so an interrupted move is retried.
const copyMissingKeys = (from: MMKV, to: MMKV, keys: string[]): void =>
  keys.forEach(key => {
    const value = from.getString(key);
    if (value !== undefined && !to.contains(key)) {
      to.set(key, value);
    }
  });

// Older versions saved user data in an unencrypted store.
const migrateUserKeys = (id: string, userStorage: MMKV): void => {
  const legacyStorage = new MMKV({id: `user${id}storage`});
  if (legacyStorage.getAllKeys().length > 0) {
    copyMissingKeys(legacyStorage, userStorage, USER_KEYS);
    // clearAll() shrinks the file to one page but leaves the token readable.
    legacyStorage.clearAll();
    legacyStorage.set('erased', '0'.repeat(MAX_PAGE_SIZE));
    legacyStorage.clearAll();
  }
};

class Storage {
  private readonly app = openStorage('app-storage');
  private readonly zustand = openStorage('zustand-storage');
  private user: MMKV | null = null;
  private userId: string | null = null;

  constructor() {
    logDebug('App Storage | INIT');
    // Older versions saved zustand state in App Storage.
    copyMissingKeys(this.app, this.zustand, ZUSTAND_KEYS);
    ZUSTAND_KEYS.filter(key => this.app.contains(key)).forEach(key =>
      this.app.delete(key),
    );
    logDebug('Zustand Storage | INIT');
    const id = this.app.getString('id');
    if (id) {
      this.setUserStorageInstance(id);
    }
    logDebug(`User Storage | INIT - ${id ? 'restored' : 'none'}`);
  }

  setUserStorageInstance(id: string): void {
    if (this.userId === id) {
      return;
    }
    const userStorage = openStorage(`user${id}storage-encrypted`);
    migrateUserKeys(id, userStorage);
    this.user = userStorage;
    this.userId = id;
    this.saveToAppStorage('id', id); // The next start opens this user again.
  }

  saveToUserStorage(key: string, value: string | number | boolean): void {
    this.user?.set(key, value);
    logDebug(`User Storage | SET - key: ${key}`);
  }

  saveToAppStorage(key: string, value: string | number | boolean): void {
    this.app.set(key, value);
    logDebug(`App Storage | SET - key: ${key}`);
  }

  getUserStorageInstance(): MMKV | null {
    if (!this.user) {
      logError('User storage not initialized');
    }
    return this.user;
  }

  getAppStorageInstance(): MMKV {
    return this.app;
  }

  getZustandStorageInstance(): MMKV {
    return this.zustand;
  }

  // Removes the data of the signed-in user. Device settings such as the theme stay.
  clearSession(): void {
    this.app.clearAll();
    logDebug('App storage | CLEAR_ALL');
    if (this.user) {
      this.user.clearAll();
      this.user = null;
      this.userId = null;
      logDebug('User storage | CLEAR_ALL');
    }
  }

  clearAll(): void {
    this.clearSession();
    this.zustand.clearAll();
    logDebug('Zustand storage | CLEAR_ALL');
  }
}

const storageInstance = new Storage();
export default storageInstance;
export const getUserStorage = () => storageInstance.getUserStorageInstance();
export const getZustandStateStorage = (): StateStorage => {
  const storage = storageInstance.getZustandStorageInstance();
  return {
    setItem: (name, value) => storage.set(name, value),
    // null tells zustand that nothing is saved. An empty string is not valid JSON.
    getItem: name => storage.getString(name) ?? null,
    removeItem: name => storage.delete(name),
  };
};
