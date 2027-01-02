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
jest.mock('../src/shared/lib/bff', () => ({
  ...jest.requireActual('../src/shared/lib/bff'),
  bffRequest: jest.fn(),
}));

import React from 'react';
import {Linking} from 'react-native';
import ReactTestRenderer, {act} from 'react-test-renderer';
import App from '../src/app/App';
import {queryClient} from '../src/app/queryClient';
import {useSessionStore} from '../src/features/auth';
import {bffRequest, configureBff} from '../src/shared/lib/bff';
import {resetFlags, useFlagStore} from '../src/shared/lib/flags';
import {request} from '../src/shared/lib/http';
import {pageDto, settle} from '../test-support/render';

const requestMock = request as jest.Mock;
const bffMock = bffRequest as jest.Mock;

queryClient.setDefaultOptions({
  ...queryClient.getDefaultOptions(),
  mutations: {gcTime: Infinity},
});
let renderer: ReactTestRenderer.ReactTestRenderer;

const FLAG_NAMES = [
  'bff_enabled',
  'vibe_search',
  'group_consensus',
  'ai_companion',
  'cinema_dna',
  'cinema_dna_trakt',
  'atmosphere',
  'atmosphere_audio',
  'bff_catalog',
];
const flagsAnswer = (on: string[]) => ({
  flags: Object.fromEntries(FLAG_NAMES.map(name => [name, on.includes(name)])),
  ttlSeconds: 900,
});

const withLabel = (label: string) =>
  renderer.root.findAll(
    node =>
      typeof node.props.onPress === 'function' &&
      (node.props.accessibilityLabel === label ||
        node.props.accessibilityLabel?.startsWith(`${label}, tab`)),
  );

const press = async (label: string) => {
  await act(async () => withLabel(label)[0].props.onPress());
  await settle(queryClient);
};

const launchSignedIn = async () => {
  await act(async () => {
    await useSessionStore
      .getState()
      .signIn({accountId: 'acc', accessToken: 'token'});
  });
  await act(() => {
    renderer = ReactTestRenderer.create(<App />);
  });
  await settle(queryClient);
  // The flags arrive after the first render.
  await act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  });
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
    return pageDto([]);
  });
  resetFlags();
});

afterEach(async () => {
  await act(() => renderer.unmount());
  await act(async () => useSessionStore.getState().signOut());
  queryClient.clear();
  configureBff({baseUrl: undefined, getTmdbToken: async () => undefined});
});

test('with no server, the search tab is the title search and no request goes to a server', async () => {
  await launchSignedIn();
  await press('Search');
  expect(withLabel('Visual mood')).toHaveLength(0);
  expect(bffMock).not.toHaveBeenCalled();
});

test('with the flag off, the search tab is the title search', async () => {
  configureBff({
    baseUrl: 'https://bff.test',
    getTmdbToken: async () => 'token',
  });
  bffMock.mockResolvedValue(flagsAnswer(['bff_enabled']));
  await launchSignedIn();
  await press('Search');
  expect(bffMock).toHaveBeenCalledWith('/v1/flags');
  expect(withLabel('Visual mood')).toHaveLength(0);
});

test('with the flag on, the search tab has the search by description over the title search', async () => {
  configureBff({
    baseUrl: 'https://bff.test',
    getTmdbToken: async () => 'token',
  });
  bffMock.mockResolvedValue(flagsAnswer(['bff_enabled', 'vibe_search']));
  await launchSignedIn();
  await press('Search');
  expect(withLabel('Visual mood')).not.toHaveLength(0);
  // The title search is the fallback: it read the popular movies.
  expect(
    requestMock.mock.calls.some(([path]) => path === '/3/movie/popular'),
  ).toBe(true);
  // No query was sent, so the server parsed nothing.
  expect(bffMock.mock.calls.map(([path]) => path)).toEqual(['/v1/flags']);
});

test('the server turns the feature off, and the search tab goes back to the title search', async () => {
  configureBff({
    baseUrl: 'https://bff.test',
    getTmdbToken: async () => 'token',
  });
  bffMock.mockResolvedValue(flagsAnswer(['bff_enabled', 'vibe_search']));
  await launchSignedIn();
  await press('Search');
  expect(withLabel('Visual mood')).not.toHaveLength(0);
  await act(async () => {
    useFlagStore.getState().set({bff_enabled: false}, 900, Date.now());
  });
  expect(withLabel('Visual mood')).toHaveLength(0);
});

test('the sign-out turns the flags off', async () => {
  configureBff({
    baseUrl: 'https://bff.test',
    getTmdbToken: async () => 'token',
  });
  bffMock.mockResolvedValue(flagsAnswer(['bff_enabled', 'vibe_search']));
  await launchSignedIn();
  expect(useFlagStore.getState().flags.vibe_search).toBe(true);
  await act(async () => useSessionStore.getState().signOut());
  expect(useFlagStore.getState().flags).toEqual({});
});
