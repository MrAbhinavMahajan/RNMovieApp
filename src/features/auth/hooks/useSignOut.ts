import {getAccessToken} from '../api/accessToken';
import {useRevokeSession} from '../api/authApi';
import {useSessionStore} from '../model/session';

// The local session stays when TMDB does not revoke the token.
export const useSignOut = () => {
  const {mutate, isPending, isError} = useRevokeSession();
  const signOut = async () => {
    const {signOut: clearSession} = useSessionStore.getState();
    // A token that cannot be read cannot be revoked, so only the local session ends.
    const accessToken = await getAccessToken().catch(() => undefined);
    if (!accessToken) {
      clearSession();
      return;
    }
    mutate(accessToken, {onSuccess: clearSession});
  };
  return {signOut, isSigningOut: isPending, signOutFailed: isError};
};
