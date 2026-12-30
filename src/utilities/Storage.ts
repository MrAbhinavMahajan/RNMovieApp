import {MMKV} from 'react-native-mmkv';
import {logDebug, logError} from '../analytics';
import {StateStorage} from 'zustand/middleware';

// Must match the `name` of each persisted zustand store.
const ZUSTAND_KEYS = ['app-store', 'movie-store'];
const USER_KEYS = ['accountId', 'accessToken'];
const MAX_PAGE_SIZE = 16 * 1024;

// Copies before the caller clears the source, so an interrupted move is retried.
function copyMissingKeys(from: MMKV, to: MMKV, keys: string[]): void {
  keys.forEach(key => {
    const value = from.getString(key);
    if (value !== undefined && !to.contains(key)) {
      to.set(key, value);
    }
  });
}

class Storage {
  private static instance: Storage;
  private static encryptionKey: string;
  private appStorageInstance: MMKV | null;
  private userStorageInstance: MMKV | null;
  private userId: string | null;
  private zustandStorageInstance: MMKV | null;

  private constructor(encryptionKey: string) {
    Storage.encryptionKey = encryptionKey;
    this.appStorageInstance = null;
    this.userStorageInstance = null;
    this.userId = null;
    this.zustandStorageInstance = null;
    this.initializeStorage();
  }

  public static getInstance(encryptionKey: string): Storage {
    if (!Storage.instance) {
      Storage.instance = new Storage(encryptionKey);
    }
    return Storage.instance;
  }

  private initializeStorage(): void {
    if (!this.appStorageInstance) {
      // App Storage init
      this.appStorageInstance = new MMKV({
        id: 'app-storage',
        encryptionKey: Storage.encryptionKey,
      });
      logDebug(`App Storage | INIT - ${this.appStorageInstance}`);
    }
    if (!this.zustandStorageInstance) {
      // App Storage init
      this.zustandStorageInstance = new MMKV({
        id: 'zustand-storage',
        encryptionKey: Storage.encryptionKey,
      });
      this.migrateZustandKeys(
        this.appStorageInstance,
        this.zustandStorageInstance,
      );
      logDebug(`Zustand Storage | INIT - ${this.zustandStorageInstance}`);
    }
    if (!this.userStorageInstance) {
      // User Storage init
      const id: string | undefined = this.appStorageInstance?.getString('id');
      if (id) {
        this.setUserStorageInstance(id);
      }
      logDebug(`User Storage | INIT - ${this.userStorageInstance}`);
    }
  }

  public setUserStorageInstance(id: string): void {
    if (this.userId === id) {
      return;
    }
    const userStorage = new MMKV({
      id: `user${id}storage-encrypted`,
      encryptionKey: Storage.encryptionKey,
    });
    this.migrateUserKeys(id, userStorage);
    this.userStorageInstance = userStorage;
    this.userId = id;
    this.saveToAppStorage('id', id); // Storing to App Storage for init
  }

  // Older versions saved zustand state in App Storage.
  private migrateZustandKeys(appStorage: MMKV, zustandStorage: MMKV): void {
    copyMissingKeys(appStorage, zustandStorage, ZUSTAND_KEYS);
    ZUSTAND_KEYS.filter(key => appStorage.contains(key)).forEach(key =>
      appStorage.delete(key),
    );
  }

  // Older versions saved user data in an unencrypted store.
  private migrateUserKeys(id: string, userStorage: MMKV): void {
    const legacyStorage = new MMKV({id: `user${id}storage`});
    if (legacyStorage.getAllKeys().length > 0) {
      copyMissingKeys(legacyStorage, userStorage, USER_KEYS);
      // clearAll() shrinks the file to one page but leaves the token readable.
      legacyStorage.clearAll();
      legacyStorage.set('erased', '0'.repeat(MAX_PAGE_SIZE));
      legacyStorage.clearAll();
    }
  }

  public saveToUserStorage(
    key: string,
    value: string | number | boolean,
  ): void {
    this.userStorageInstance?.set(key, value);
    logDebug(`User Storage | SET - key: ${key}`);
  }

  public saveToAppStorage(key: string, value: string | number | boolean): void {
    this.appStorageInstance?.set(key, value);
    logDebug(`App Storage | SET - key: ${key} | value: ${value}`);
  }

  public getUserStorageInstance(): MMKV | null {
    if (!this.userStorageInstance) {
      logError('User storage not initialized');
      return null;
    }
    return this.userStorageInstance;
  }

  public getAppStorageInstance(): MMKV | null {
    if (!this.appStorageInstance) {
      logError('App storage not initialized');
      return null;
    }
    return this.appStorageInstance;
  }

  public getZustandStorageInstance(): MMKV | null {
    if (!this.zustandStorageInstance) {
      logError('Zustand storage not initialized');
      return null;
    }
    return this.zustandStorageInstance;
  }

  public clearAppStorage(): void {
    if (this.appStorageInstance) {
      this.appStorageInstance.clearAll();
      logDebug('App storage | CLEAR');
    }
  }

  public clearZustandStorage(): void {
    if (this.zustandStorageInstance) {
      this.zustandStorageInstance.clearAll();
      logDebug('Zustand storage | CLEAR');
    }
  }

  public clearUserStorage(): void {
    if (this.userStorageInstance) {
      this.userStorageInstance.clearAll();
      logDebug('User storage | CLEAR');
    }
  }

  public clearAll(): void {
    if (this.appStorageInstance) {
      this.appStorageInstance.clearAll();
      logDebug('App storage | CLEAR_ALL');
    }
    if (this.userStorageInstance) {
      this.userStorageInstance.clearAll();
      this.userStorageInstance = null;
      this.userId = null;
      logDebug('User storage | CLEAR_ALL');
    }
    if (this.zustandStorageInstance) {
      this.zustandStorageInstance.clearAll();
      logDebug('Zustand storage | CLEAR_ALL');
    }
  }
}

const encryptionKey = process.env.MMKV_STORAGE_ENCRYPTION_KEY || 'STORAGE';
const storageInstance = Storage.getInstance(encryptionKey);
export default storageInstance;
export const getAppStorage = () => storageInstance.getAppStorageInstance();
export const getUserStorage = () => storageInstance.getUserStorageInstance();
export const getZustandStateStorage = (): StateStorage => {
  const storage = storageInstance.getZustandStorageInstance();
  return {
    setItem: (name: string, value: string) => {
      return storage?.set(name, value);
    },
    getItem: (name: string) => {
      const value = storage?.getString(name);
      return value ?? '';
    },
    removeItem: (name: string) => {
      return storage?.delete(name);
    },
  };
};
