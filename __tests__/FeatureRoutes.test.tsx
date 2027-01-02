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
  bffGuestSignIn: jest.fn(async () => undefined),
  bffSessionToken: jest.fn(async () => 'session-token'),
  bffSocketUrl: jest.fn(() => 'wss://bff.test/v1/ws'),
}));

import React from 'react';
import {Linking} from 'react-native';
import ReactTestRenderer, {act} from 'react-test-renderer';
import App from '../src/app/App';
import {queryClient} from '../src/app/queryClient';
import {useSessionStore} from '../src/features/auth';
import {shareUrl} from '../src/features/trailers/model/trailer';
import {dropEvents} from '../src/shared/lib/analytics';
import {bffGuestSignIn, bffRequest, configureBff} from '../src/shared/lib/bff';
import {resetFlags} from '../src/shared/lib/flags';
import {request} from '../src/shared/lib/http';
import {installFakeSockets} from '../test-support/fakeSocket';
import {pageDto, settle} from '../test-support/render';

const requestMock = request as jest.Mock;
const bffMock = bffRequest as jest.Mock;
const guestMock = bffGuestSignIn as jest.Mock;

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
  // The flags arrive after the first render, so the act waits for them.
  await act(async () => {
    renderer = ReactTestRenderer.create(<App />);
    await new Promise<void>(resolve => setTimeout(resolve, 0));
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
      return {favorite: false, watchlist: false, rated: false};
    }
    if (path === '/3/movie/9/credits') {
      return {cast: []};
    }
    return pageDto([]);
  });
  resetFlags();
});

afterEach(async () => {
  await act(() => renderer.unmount());
  await act(async () => useSessionStore.getState().signOut());
  queryClient.clear();
  // The events wait on a timer, which keeps Jest open.
  dropEvents();
  configureBff({baseUrl: undefined, getTmdbToken: async () => undefined});
});

const ALL = [
  'bff_enabled',
  'group_consensus',
  'ai_companion',
  'cinema_dna',
  'atmosphere',
];
const server = (on: string[]) => {
  configureBff({
    baseUrl: 'https://bff.test',
    getTmdbToken: async () => 'token',
  });
  bffMock.mockImplementation(async (path: string) => {
    if (path === '/v1/flags') {
      return flagsAnswer(on);
    }
    if (path === '/v1/alerts') {
      return {alerts: []};
    }
    if (path === '/v1/graph/taste') {
      return {clusters: [], known: 0};
    }
    if (path === '/v1/movies/9/atmosphere') {
      return {tmdbId: 9, tracks: [], crossMedia: [], degraded: []};
    }
    if (path === '/v1/movies/9/companion') {
      return {
        tmdbId: 9,
        recap: null,
        postCredits: 'none',
        peeBreaks: null,
        canAnswer: true,
        degraded: [],
      };
    }
    if (path === '/v1/graph/node/movie/9') {
      return {
        center: {key: 'movie:9', type: 'movie', id: 9, label: 'Nine'},
        neighbours: [],
        truncated: false,
      };
    }
    throw new Error(`No answer for ${path}`);
  });
};
const hasText = (text: string) =>
  renderer.root.findAll(
    node =>
      (node.type as unknown) === 'Text' &&
      [node.props.children].flat().join('') === text,
  ).length > 0;
const movieLink = shareUrl(9, 'Nine');

test('with no server, the app has no entry of the new features and asks no server', async () => {
  await launchSignedIn();
  await press('Profile');
  expect(withLabel('Decide together')).toHaveLength(0);
  expect(withLabel('Your taste DNA')).toHaveLength(0);
  expect(bffMock).not.toHaveBeenCalled();
});

test('with the flags off, the Profile tab and the movie page are as they were', async () => {
  server(['bff_enabled']);
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(movieLink);
  await launchSignedIn();
  expect(withLabel('Share')).not.toHaveLength(0);
  expect(withLabel('Companion')).toHaveLength(0);
  expect(withLabel('Cinema DNA')).toHaveLength(0);
  expect(withLabel('On streaming')).toHaveLength(0);
  expect(bffMock.mock.calls.map(([path]) => path)).toEqual(['/v1/flags']);
});

test('the Profile tab opens a new room and the taste of the user', async () => {
  server(ALL);
  await launchSignedIn();
  await press('Profile');
  await press('Decide together');
  expect(withLabel('Start the room')).not.toHaveLength(0);
  await press('Back');
  await press('Your taste DNA');
  expect(bffMock).toHaveBeenCalledWith(
    '/v1/graph/taste',
    expect.objectContaining({method: 'POST'}),
  );
});

test('one flag gives the entries of its feature only', async () => {
  server(['bff_enabled', 'cinema_dna']);
  await launchSignedIn();
  await press('Profile');
  expect(withLabel('Your taste DNA')).not.toHaveLength(0);
  expect(withLabel('Decide together')).toHaveLength(0);
  expect(bffMock).not.toHaveBeenCalledWith('/v1/alerts', expect.anything());
});

test('the movie page has the companion, the graph and the alerts', async () => {
  server(ALL);
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(movieLink);
  await launchSignedIn();
  expect(withLabel('On streaming')).not.toHaveLength(0);
  // The companion reads nothing before the user opens it.
  expect(bffMock).not.toHaveBeenCalledWith(
    '/v1/movies/9/companion',
    expect.anything(),
  );
  await press('Companion');
  expect(bffMock).toHaveBeenCalledWith(
    '/v1/movies/9/companion',
    expect.anything(),
  );
  expect(hasText('No scene. You can leave at the credits.')).toBe(true);
  await press('Close');
  await press('Cinema DNA');
  expect(bffMock).toHaveBeenCalledWith(
    '/v1/graph/node/movie/9',
    expect.anything(),
  );
});

describe('a room link', () => {
  const roomLink = 'rn-movie-app://room/abcdefghij';
  const launchSignedOut = async () => {
    await act(() => {
      renderer = ReactTestRenderer.create(<App />);
    });
    await settle(queryClient);
  };

  test('a person with no account joins as a guest, and goes back to the sign-in', async () => {
    server(ALL);
    const fake = installFakeSockets();
    jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(roomLink);
    await launchSignedOut();
    expect(hasText('Join the room')).toBe(true);
    const [field] = renderer.root.findAll(
      node =>
        typeof node.props.onChangeText === 'function' &&
        node.props.accessibilityLabel === 'Your name in the room',
    );
    await act(async () => field.props.onChangeText('Ben'));
    await press('Join');
    expect(guestMock).toHaveBeenCalledWith('abcdefghij');
    expect(fake.last().sent).toEqual([
      {type: 'room.join', roomId: 'abcdefghij', displayName: 'Ben'},
    ]);
    // The flags need an account, so a guest asks for none.
    expect(bffMock).not.toHaveBeenCalledWith('/v1/flags');
    await press('Back');
    expect(withLabel('Start sign-in')).not.toHaveLength(0);
    expect(fake.last().closed).toBe(true);
  });

  test('with no server, the link shows the sign-in', async () => {
    jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(roomLink);
    await launchSignedOut();
    expect(hasText('Join the room')).toBe(false);
    expect(withLabel('Start sign-in')).not.toHaveLength(0);
  });

  test('a member joins with the account', async () => {
    server(ALL);
    const fake = installFakeSockets();
    jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(roomLink);
    await launchSignedIn();
    expect(hasText('Join the room')).toBe(true);
    const [field] = renderer.root.findAll(
      node =>
        typeof node.props.onChangeText === 'function' &&
        node.props.accessibilityLabel === 'Your name in the room',
    );
    await act(async () => field.props.onChangeText('Asha'));
    await press('Join');
    expect(guestMock).not.toHaveBeenCalled();
    expect(fake.last().sent[0]).toMatchObject({type: 'room.join'});
  });
});
