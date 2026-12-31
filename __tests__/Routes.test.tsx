let mockCredentials: {username: string; password: string} | false = false;

jest.mock('react-native-keychain', () => ({
  ACCESSIBLE: {},
  STORAGE_TYPE: {},
  setGenericPassword: jest.fn(async (username: string, password: string) => {
    mockCredentials = {username, password};
    return {};
  }),
  getGenericPassword: jest.fn(async () => mockCredentials),
  resetGenericPassword: jest.fn(async () => {
    mockCredentials = false;
    return true;
  }),
}));
jest.mock('../src/shared/lib/http', () => ({
  ...jest.requireActual('../src/shared/lib/http'),
  request: jest.fn(),
}));

import React from 'react';
import {Alert, Linking} from 'react-native';
import ReactTestRenderer, {act} from 'react-test-renderer';
import App from '../src/app/App';
import {queryClient} from '../src/app/queryClient';
import {onlineManager} from '@tanstack/react-query';
import {useSessionStore} from '../src/features/auth';
import {shareUrl} from '../src/features/trailers/model/trailer';
import {request} from '../src/shared/lib/http';
import {movieDto, pageDto, settle} from '../test-support/render';

const requestMock = request as jest.Mock;

// The default garbage-collection timer keeps Jest open for 5 minutes.
queryClient.setDefaultOptions({
  ...queryClient.getDefaultOptions(),
  mutations: {gcTime: Infinity},
});
let renderer: ReactTestRenderer.ReactTestRenderer;

// A tab button has a label such as "Profile, tab, 4 of 4".
const pressables = (label: string) =>
  renderer.root.findAll(
    node =>
      typeof node.props.onPress === 'function' &&
      (node.props.accessibilityLabel === label ||
        node.props.accessibilityLabel?.startsWith(`${label}, tab`)),
  );

const press = async (label: string) => {
  const [target] = pressables(label);
  if (!target) {
    throw new Error(`No pressable element has the label "${label}"`);
  }
  await act(async () => target.props.onPress());
  await settle(queryClient);
};

const launch = async () => {
  await act(() => {
    renderer = ReactTestRenderer.create(<App />);
  });
  await settle(queryClient);
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  requestMock.mockImplementation(async (path: string) => {
    if (path === '/3/genre/movie/list') {
      return {genres: []};
    }
    if (path === '/3/account/acc') {
      return {username: 'user'};
    }
    if (path === '/3/movie/9') {
      return {title: 'Nine', overview: '', genres: []};
    }
    if (path === '/3/movie/9/account_states') {
      return {favorite: false, watchlist: false, rated: {value: 8}};
    }
    if (path === '/3/movie/9/videos') {
      return {results: []};
    }
    if (path === '/4/auth/access_token') {
      return {};
    }
    return pageDto(path === '/3/movie/top_rated' ? [movieDto(9, 'Nine')] : []);
  });
});

afterEach(async () => {
  await act(() => renderer.unmount());
  await act(async () => useSessionStore.getState().signOut());
  queryClient.clear();
});

const signIn = () =>
  act(async () => {
    await useSessionStore
      .getState()
      .signIn({accountId: 'acc', accessToken: 'token'});
  });

const withLabel = (label: string) =>
  renderer.root.findAll(
    node =>
      typeof node.props.onPress === 'function' &&
      node.props.accessibilityLabel === label,
  );

const hasText = (text: string) =>
  renderer.root.findAll(
    node =>
      (node.type as unknown) === 'Text' &&
      [node.props.children].flat().join('') === text,
  ).length > 0;

test('the search button of a list goes back to the tabs', async () => {
  await signIn();
  await launch();
  const tabs = pressables('Home').length;
  await press('View all: Top Rated Movies');

  await act(async () => withLabel('Search')[0].props.onPress());
  await settle(queryClient);

  // The list is gone, and there is still one set of tabs.
  expect(withLabel('Back')).toHaveLength(0);
  expect(pressables('Home')).toHaveLength(tabs);
  expect(
    renderer.root.findAll(
      node =>
        node.props.accessibilityLabel?.startsWith('Search, tab') &&
        node.props.accessibilityState?.selected === true,
    ),
  ).not.toHaveLength(0);
});

test('a link that arrives before the sign-in opens after it', async () => {
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(shareUrl(9, 'Nine'));

  await launch();
  expect(pressables('Start sign-in')).not.toHaveLength(0);

  await signIn();
  await settle(queryClient);

  expect(pressables('Share')).not.toHaveLength(0);
  expect(requestMock).toHaveBeenCalledWith('/3/movie/9', expect.anything());
});

test('a link without a movie shows a message and a way back', async () => {
  jest
    .spyOn(Linking, 'getInitialURL')
    .mockResolvedValue('rn-movie-app://MOVIE_DETAILS_SCREEN/nothing');
  await signIn();

  await launch();

  expect(hasText('This link does not work')).toBe(true);

  await act(async () => withLabel('Back')[0].props.onPress());
  await settle(queryClient);

  expect(hasText('This link does not work')).toBe(false);
  expect(pressables('Home')).not.toHaveLength(0);
});

test('the app says when it is offline', async () => {
  await launch();
  await act(() => onlineManager.setOnline(false));

  expect(hasText('You are offline. Some content cannot load.')).toBe(true);

  await act(() => onlineManager.setOnline(true));
});

test('a signed-out user sees only the sign-in screen', async () => {
  await launch();

  expect(pressables('Start sign-in')).not.toHaveLength(0);
  expect(pressables('Sign out')).toHaveLength(0);
});

test('a signed-in user can browse, open a movie, and sign out', async () => {
  await useSessionStore
    .getState()
    .signIn({accountId: 'acc', accessToken: 'token'});
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

  await launch();
  await press('View all: Top Rated Movies');

  expect(pressables('Search')).not.toHaveLength(0);

  await press('Nine');

  expect(pressables('Share')).not.toHaveLength(0);
  expect(pressables('Favorite')).not.toHaveLength(0);

  await press('Profile');
  await press('Sign out');
  const buttons = alert.mock.calls[0][2] ?? [];
  await act(async () =>
    buttons.find(button => button.text === 'Confirm')?.onPress?.(),
  );
  await settle(queryClient);

  expect(requestMock).toHaveBeenCalledWith('/4/auth/access_token', {
    method: 'DELETE',
    body: {access_token: 'token'},
  });
  expect(mockCredentials).toBe(false);
  expect(pressables('Start sign-in')).not.toHaveLength(0);
  expect(pressables('Sign out')).toHaveLength(0);
});
