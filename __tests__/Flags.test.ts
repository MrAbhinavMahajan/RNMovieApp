jest.mock('../src/shared/lib/bff', () => ({
  ...jest.requireActual('../src/shared/lib/bff'),
  bffRequest: jest.fn(),
}));

import {bffRequest, configureBff} from '../src/shared/lib/bff';
import {
  isFlagOn,
  refreshFlags,
  resetFlags,
  useFlagStore,
} from '../src/shared/lib/flags';

const bffMock = bffRequest as jest.Mock;
const getTmdbToken = async () => 'tmdb';

const answer = (on: string[], ttlSeconds = 900) => ({
  flags: Object.fromEntries(
    [
      'bff_enabled',
      'vibe_search',
      'group_consensus',
      'ai_companion',
      'cinema_dna',
      'cinema_dna_trakt',
      'atmosphere',
      'atmosphere_audio',
      'bff_catalog',
    ].map(name => [name, on.includes(name)]),
  ),
  ttlSeconds,
});

const flag = (name: Parameters<typeof isFlagOn>[1]) =>
  isFlagOn(useFlagStore.getState().flags, name);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  configureBff({baseUrl: 'https://bff.test', getTmdbToken});
  resetFlags();
});

test('each flag is off before the server answers', () => {
  expect(flag('bff_enabled')).toBe(false);
  expect(flag('vibe_search')).toBe(false);
});

test('reads the flags of the server', async () => {
  bffMock.mockResolvedValueOnce(answer(['bff_enabled', 'vibe_search']));
  await refreshFlags();
  expect(bffMock).toHaveBeenCalledWith('/v1/flags');
  expect(flag('vibe_search')).toBe(true);
  expect(flag('group_consensus')).toBe(false);
});

test('a flag is off when the main switch is off', async () => {
  bffMock.mockResolvedValueOnce(answer(['vibe_search']));
  await refreshFlags();
  expect(flag('vibe_search')).toBe(false);
});

test('does not read again before the time limit, but with force', async () => {
  bffMock.mockResolvedValue(answer(['bff_enabled']));
  await refreshFlags();
  await refreshFlags();
  expect(bffMock).toHaveBeenCalledTimes(1);
  await refreshFlags(true);
  expect(bffMock).toHaveBeenCalledTimes(2);
});

test('reads again after the time limit', async () => {
  bffMock.mockResolvedValue(answer(['bff_enabled'], 60));
  await refreshFlags();
  const now = Date.now();
  jest.spyOn(Date, 'now').mockReturnValue(now + 61 * 1000);
  await refreshFlags();
  expect(bffMock).toHaveBeenCalledTimes(2);
  jest.restoreAllMocks();
});

test('keeps the saved flags when the server fails or gives an invalid answer', async () => {
  bffMock.mockResolvedValueOnce(answer(['bff_enabled', 'vibe_search']));
  await refreshFlags();
  bffMock.mockRejectedValueOnce(new Error('down'));
  await refreshFlags(true);
  expect(flag('vibe_search')).toBe(true);
  bffMock.mockResolvedValueOnce({flags: {vibe_search: 'yes'}});
  await refreshFlags(true);
  expect(flag('vibe_search')).toBe(true);
});

test('makes one request for calls at the same time', async () => {
  bffMock.mockResolvedValue(answer(['bff_enabled']));
  await Promise.all([refreshFlags(true), refreshFlags(true)]);
  expect(bffMock).toHaveBeenCalledTimes(1);
});

test('the sign-out turns each flag off', async () => {
  bffMock.mockResolvedValueOnce(answer(['bff_enabled', 'vibe_search']));
  await refreshFlags();
  resetFlags();
  expect(flag('vibe_search')).toBe(false);
  expect(useFlagStore.getState().fetchedAt).toBe(0);
});

test('with no server, the flags are off and no request is made', async () => {
  bffMock.mockResolvedValueOnce(answer(['bff_enabled', 'vibe_search']));
  await refreshFlags();
  configureBff({baseUrl: undefined, getTmdbToken});
  expect(flag('vibe_search')).toBe(false);
  await refreshFlags(true);
  expect(bffMock).toHaveBeenCalledTimes(1);
});
