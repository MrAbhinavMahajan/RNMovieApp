import {MMKV} from 'react-native-mmkv';
import {logDebug, logError} from './telemetry';
import {StateStorage} from 'zustand/middleware';

// The zustand stores that older versions saved in App Storage.
const ZUSTAND_KEYS = ['app-store', 'movie-store'];
const USER_KEYS = ['accountId', 'accessToken'];
// The zustand stores that belong to one account, and that a sign-out keeps.
const VAULT_KEYS = ['booking-store'];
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

// The app has two kinds of saved data. The vault has what the user cannot
// get again: the tickets of an account. A sign-out closes it and does not
// clear it, and a "clear cache" never opens it. All other data can be read
// again from a server, or is a setting of the device.
class Storage {
  private readonly app = openStorage('app-storage');
  private readonly zustand = openStorage('zustand-storage');
  private user: MMKV | null = null;
  private userId: string | null = null;
  private vault: MMKV | null = null;
  private readonly vaultListeners = new Set<() => void>();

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
    this.openVault(id);
  }

  // Older versions saved the tickets in the zustand store of the device.
  // They are the tickets of the account that is signed in now.
  private openVault(id: string): void {
    // The stores of the last account empty before the next account opens.
    if (this.vault) {
      this.setVault(null);
    }
    const vault = openStorage(`vault-${id}`);
    copyMissingKeys(this.zustand, vault, VAULT_KEYS);
    VAULT_KEYS.forEach(key => this.zustand.delete(key));
    this.setVault(vault);
    logDebug('Vault | OPEN');
  }

  private setVault(vault: MMKV | null): void {
    this.vault = vault;
    this.vaultListeners.forEach(listener => listener());
  }

  getVaultInstance(): MMKV | null {
    return this.vault;
  }

  // The listener runs when an account opens its vault and when a sign-out
  // closes it: a store that is in the vault then reads its state again.
  subscribeToVault(listener: () => void): () => void {
    this.vaultListeners.add(listener);
    return () => this.vaultListeners.delete(listener);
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

  // Removes the data of the signed-in user. Device settings such as the
  // theme stay. The vault closes with its data, for the next sign-in of the
  // same account.
  clearSession(): void {
    this.app.clearAll();
    logDebug('App storage | CLEAR_ALL');
    if (this.user) {
      this.user.clearAll();
      this.user = null;
      this.userId = null;
      logDebug('User storage | CLEAR_ALL');
    }
    if (this.vault) {
      this.setVault(null);
      logDebug('Vault | CLOSE');
    }
  }

  // Removes all data of the app on the device, also the open vault.
  clearAll(): void {
    this.vault?.clearAll();
    this.clearSession();
    this.zustand.clearAll();
    logDebug('Zustand storage | CLEAR_ALL');
  }
}

const storageInstance = new Storage();
export default storageInstance;
export const getUserStorage = () => storageInstance.getUserStorageInstance();
export const subscribeToVault = (listener: () => void) =>
  storageInstance.subscribeToVault(listener);
export const isVaultOpen = (): boolean =>
  storageInstance.getVaultInstance() !== null;
// The storage of a zustand store that belongs to the account. With no
// account it saves nothing and has nothing.
export const getVaultStateStorage = (): StateStorage => ({
  setItem: (name, value) =>
    storageInstance.getVaultInstance()?.set(name, value),
  getItem: name => storageInstance.getVaultInstance()?.getString(name) ?? null,
  removeItem: name => storageInstance.getVaultInstance()?.delete(name),
});
export const getZustandStateStorage = (): StateStorage => {
  const storage = storageInstance.getZustandStorageInstance();
  return {
    setItem: (name, value) => storage.set(name, value),
    // null tells zustand that nothing is saved. An empty string is not valid JSON.
    getItem: name => storage.getString(name) ?? null,
    removeItem: name => storage.delete(name),
  };
};
