import React from 'react';
import {Linking} from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {SignInScreen} from '../src/features/auth';
import {toRequestToken, toSession} from '../src/features/auth/api/authApi';
import {
  SignInEvent,
  SignInState,
  approvalUrl,
  initialSignInState,
  signInReducer,
} from '../src/features/auth/model/signIn';
import {HttpError, request} from '../src/shared/lib/http';

jest.mock('../src/shared/lib/http', () => ({
  ...jest.requireActual('../src/shared/lib/http'),
  request: jest.fn(),
}));

const requestMock = request as jest.Mock;

const run = (events: SignInEvent[], from = initialSignInState): SignInState =>
  events.reduce(signInReducer, from);

describe('sign-in state machine', () => {
  const toApproval: SignInEvent[] = [
    {type: 'START'},
    {type: 'TOKEN_RECEIVED', requestToken: 'rt'},
  ];

  test('goes from idle to the token exchange', () => {
    expect(
      run([...toApproval, {type: 'APPROVAL_OPENED'}, {type: 'FINISH'}]),
    ).toEqual({step: 'exchanging', requestToken: 'rt'});
  });

  test('does not finish before the approval page was opened', () => {
    expect(run([...toApproval, {type: 'FINISH'}])).toEqual({
      step: 'approval',
      requestToken: 'rt',
      opened: false,
    });
  });

  test('returns to idle with an error when the request fails', () => {
    expect(run([{type: 'START'}, {type: 'REQUEST_FAILED'}])).toEqual({
      step: 'idle',
      error: 'request',
    });
  });

  test('keeps the request token when the exchange fails', () => {
    expect(
      run([
        ...toApproval,
        {type: 'APPROVAL_OPENED'},
        {type: 'FINISH'},
        {type: 'EXCHANGE_FAILED'},
      ]),
    ).toEqual({
      step: 'approval',
      requestToken: 'rt',
      opened: true,
      error: 'exchange',
    });
  });

  test('ignores a second start', () => {
    expect(run([...toApproval, {type: 'START'}])).toEqual(run(toApproval));
  });

  test('restarts from the approval step', () => {
    expect(run([...toApproval, {type: 'RESTART'}])).toEqual({step: 'idle'});
  });

  test('encodes the request token in the approval URL', () => {
    expect(approvalUrl('a b&c')).toBe(
      'https://www.themoviedb.org/auth/access?request_token=a%20b%26c',
    );
  });
});

describe('auth response mappers', () => {
  test('map a valid response to the domain', () => {
    expect(toRequestToken({request_token: 'rt'})).toBe('rt');
    expect(toSession({account_id: 'id', access_token: 'at'})).toEqual({
      accountId: 'id',
      accessToken: 'at',
    });
  });

  test.each([null, {}, {request_token: 1}, {request_token: ''}])(
    'reject the invalid response %p',
    dto => {
      expect(() => toRequestToken(dto)).toThrow('request_token');
    },
  );
});

describe('SignInScreen', () => {
  const onSignedIn = jest.fn(async () => {});
  // The default garbage-collection timer keeps Jest open for 5 minutes.
  const client = new QueryClient({
    defaultOptions: {mutations: {gcTime: Infinity}},
  });
  let renderer: ReactTestRenderer.ReactTestRenderer;

  const settle = () =>
    ReactTestRenderer.act(async () => {
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    });

  const press = async (label: string) => {
    const [button] = renderer.root.findAll(
      node =>
        node.props.accessibilityRole === 'button' &&
        node.props.accessibilityLabel === label,
    );
    await ReactTestRenderer.act(async () => button.props.onPress());
    await settle();
  };

  const alerts = () =>
    renderer.root.findAll(
      node =>
        node.props.accessibilityRole === 'alert' &&
        typeof node.type === 'string',
    );

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <QueryClientProvider client={client}>
          <SignInScreen onSignedIn={onSignedIn} />
        </QueryClientProvider>,
      );
    });
  });

  afterEach(() => ReactTestRenderer.act(() => renderer.unmount()));

  test('signs in after the three steps', async () => {
    requestMock
      .mockResolvedValueOnce({request_token: 'rt'})
      .mockResolvedValueOnce({account_id: 'id', access_token: 'at'});

    await press('Start sign-in');
    await press('Open TMDB to approve');
    await press('Finish sign-in');

    expect(Linking.openURL).toHaveBeenCalledWith(approvalUrl('rt'));
    expect(requestMock).toHaveBeenLastCalledWith('/4/auth/access_token', {
      method: 'POST',
      body: {request_token: 'rt'},
    });
    expect(onSignedIn).toHaveBeenCalledWith({
      accountId: 'id',
      accessToken: 'at',
    });
  });

  test('shows an error and permits a retry when the exchange fails', async () => {
    requestMock
      .mockResolvedValueOnce({request_token: 'rt'})
      .mockRejectedValueOnce(new HttpError(401))
      .mockResolvedValueOnce({account_id: 'id', access_token: 'at'});

    await press('Start sign-in');
    await press('Open TMDB to approve');
    await press('Finish sign-in');

    expect(alerts()).toHaveLength(1);
    expect(onSignedIn).not.toHaveBeenCalled();

    await press('Finish sign-in');

    expect(onSignedIn).toHaveBeenCalledTimes(1);
  });

  test('shows an error when the TMDB page does not open', async () => {
    requestMock.mockResolvedValueOnce({request_token: 'rt'});
    jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('no app'));

    await press('Start sign-in');
    await press('Open TMDB to approve');

    expect(alerts()).toHaveLength(1);

    await press('Open TMDB to approve');
    await press('Finish sign-in');

    expect(requestMock).toHaveBeenCalledTimes(2);
  });

  test('shows an error when the sign-in does not start', async () => {
    requestMock.mockRejectedValueOnce(new HttpError(500));

    await press('Start sign-in');

    expect(alerts()).toHaveLength(1);
    expect(Linking.openURL).not.toHaveBeenCalled();
  });
});
