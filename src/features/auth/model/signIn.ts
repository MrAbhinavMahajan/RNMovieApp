export type SignInState =
  | {step: 'idle'; error?: 'request'}
  | {step: 'requesting'}
  | {
      step: 'approval';
      requestToken: string;
      opened: boolean;
      error?: 'open' | 'exchange';
    }
  | {step: 'exchanging'; requestToken: string};

export type SignInEvent =
  | {type: 'START'}
  | {type: 'TOKEN_RECEIVED'; requestToken: string}
  | {type: 'REQUEST_FAILED'}
  | {type: 'APPROVAL_OPENED'}
  | {type: 'APPROVAL_NOT_OPENED'}
  | {type: 'FINISH'}
  | {type: 'EXCHANGE_FAILED'}
  | {type: 'RESTART'};

export const initialSignInState: SignInState = {step: 'idle'};

// An event that is not valid for the current step does not change the state.
export const signInReducer = (
  state: SignInState,
  event: SignInEvent,
): SignInState => {
  switch (event.type) {
    case 'START':
      return state.step === 'idle' ? {step: 'requesting'} : state;
    case 'TOKEN_RECEIVED':
      return state.step === 'requesting'
        ? {step: 'approval', requestToken: event.requestToken, opened: false}
        : state;
    case 'REQUEST_FAILED':
      return state.step === 'requesting'
        ? {step: 'idle', error: 'request'}
        : state;
    case 'APPROVAL_OPENED':
      return state.step === 'approval'
        ? {step: 'approval', requestToken: state.requestToken, opened: true}
        : state;
    case 'APPROVAL_NOT_OPENED':
      return state.step === 'approval' ? {...state, error: 'open'} : state;
    case 'FINISH':
      return state.step === 'approval' && state.opened
        ? {step: 'exchanging', requestToken: state.requestToken}
        : state;
    case 'EXCHANGE_FAILED':
      return state.step === 'exchanging'
        ? {
            step: 'approval',
            requestToken: state.requestToken,
            opened: true,
            error: 'exchange',
          }
        : state;
    case 'RESTART':
      return state.step === 'approval' ? initialSignInState : state;
  }
};

// The place of the user in the list of steps: start, approve, finish.
export const signInStep = (state: SignInState): 0 | 1 | 2 => {
  if (state.step === 'approval') {
    return state.opened ? 2 : 1;
  }
  return state.step === 'exchanging' ? 2 : 0;
};

export const approvalUrl = (requestToken: string): string =>
  `https://www.themoviedb.org/auth/access?request_token=${encodeURIComponent(
    requestToken,
  )}`;
