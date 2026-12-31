import * as Keychain from 'react-native-keychain';
import storageInstance from '@shared/lib/storage';

const SERVICE = 'access-token';

export async function saveAccessToken(
  accountId: string,
  accessToken: string,
): Promise<void> {
  const result = await Keychain.setGenericPassword(accountId, accessToken, {
    service: SERVICE,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH,
  });
  if (!result) {
    throw new Error('Access token was not saved');
  }
  storageInstance.getUserStorageInstance()?.delete('accessToken');
}

export async function getAccessToken(): Promise<string | undefined> {
  const userStorage = storageInstance.getUserStorageInstance();
  const accountId = userStorage?.getString('accountId');
  if (!accountId) {
    return undefined;
  }
  // The iOS Keychain survives an uninstall, so check the owner.
  const credentials = await Keychain.getGenericPassword({service: SERVICE});
  if (credentials && credentials.username === accountId) {
    return credentials.password;
  }
  // Older versions saved the token in MMKV.
  const legacyToken = userStorage?.getString('accessToken');
  if (legacyToken) {
    await saveAccessToken(accountId, legacyToken);
  }
  return legacyToken;
}

export async function clearAccessToken(): Promise<void> {
  await Keychain.resetGenericPassword({service: SERVICE});
}
