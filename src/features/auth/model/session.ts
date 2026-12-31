import {create} from 'zustand';
import {createJSONStorage, persist} from 'zustand/middleware';
import storage, {getZustandStateStorage} from '@shared/lib/storage';
import {logError} from '@shared/lib/telemetry';
import {clearAccessToken, saveAccessToken} from '../api/accessToken';

export interface Session {
  accountId: string;
  accessToken: string;
}

interface SessionStore {
  accountId: string | null;
  signIn: (session: Session) => Promise<void>;
  signOut: () => void;
}

// The store name is the legacy one, so a signed-in user stays signed in.
export const useSessionStore = create<SessionStore>()(
  persist(
    set => ({
      accountId: null,
      signIn: async ({accountId, accessToken}) => {
        storage.setUserStorageInstance(accountId);
        storage.saveToUserStorage('accountId', accountId);
        await saveAccessToken(accountId, accessToken);
        set({accountId});
      },
      signOut: () => {
        set({accountId: null});
        storage.clearSession();
        clearAccessToken().catch(error =>
          logError(`Access token not cleared: ${error}`),
        );
      },
    }),
    {
      name: 'app-store',
      storage: createJSONStorage(() => getZustandStateStorage()),
      partialize: ({accountId}) => ({accountId}),
    },
  ),
);

export const expireSession = (): void => {
  const {accountId, signOut} = useSessionStore.getState();
  if (accountId !== null) {
    signOut();
  }
};
