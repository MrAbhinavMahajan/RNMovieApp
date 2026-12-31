import {useEffect, useReducer} from 'react';
import {Linking} from 'react-native';
import {
  onPageClickEvent,
  onPageLeaveEvent,
  onPageViewEvent,
} from '@shared/lib/telemetry';
import {useCreateRequestToken, useCreateSession} from '../api/authApi';
import {Session} from '../model/session';
import {approvalUrl, initialSignInState, signInReducer} from '../model/signIn';

const PAGE_ID = 'SIGN_IN_SCREEN';

export const useSignIn = (onSignedIn: (session: Session) => Promise<void>) => {
  const [state, dispatch] = useReducer(signInReducer, initialSignInState);
  const {mutate: createRequestToken} = useCreateRequestToken();
  const {mutate: createSession} = useCreateSession();

  useEffect(() => {
    onPageViewEvent({pageID: PAGE_ID});
    return () => onPageLeaveEvent({pageID: PAGE_ID});
  }, []);

  const start = () => {
    onPageClickEvent({pageID: PAGE_ID, name: 'START SIGN IN CTA'});
    dispatch({type: 'START'});
    createRequestToken(undefined, {
      onSuccess: requestToken =>
        dispatch({type: 'TOKEN_RECEIVED', requestToken}),
      onError: () => dispatch({type: 'REQUEST_FAILED'}),
    });
  };

  const openApproval = () => {
    if (state.step !== 'approval') {
      return;
    }
    onPageClickEvent({pageID: PAGE_ID, name: 'APPROVE CTA'});
    Linking.openURL(approvalUrl(state.requestToken)).then(
      () => dispatch({type: 'APPROVAL_OPENED'}),
      () => dispatch({type: 'APPROVAL_NOT_OPENED'}),
    );
  };

  const finish = () => {
    if (state.step !== 'approval') {
      return;
    }
    onPageClickEvent({pageID: PAGE_ID, name: 'FINISH SIGN IN CTA'});
    dispatch({type: 'FINISH'});
    const onError = () => dispatch({type: 'EXCHANGE_FAILED'});
    createSession(state.requestToken, {
      onSuccess: session => onSignedIn(session).catch(onError),
      onError,
    });
  };

  const restart = () => dispatch({type: 'RESTART'});

  return {state, start, openApproval, finish, restart};
};
