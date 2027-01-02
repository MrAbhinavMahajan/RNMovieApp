jest.mock('../src/shared/lib/bff', () => ({
  ...jest.requireActual('../src/shared/lib/bff'),
  bffRequest: jest.fn(),
}));

import {TelemetryBatchSchema} from '@contracts';
import {dropEvents, flushEvents, trackEvent} from '../src/shared/lib/analytics';
import {bffRequest, configureBff} from '../src/shared/lib/bff';
import {resetFlags, useFlagStore} from '../src/shared/lib/flags';

const bffMock = bffRequest as jest.Mock;
const sent = () =>
  bffMock.mock.calls.filter(([path]) => path === '/v1/telemetry');

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  bffMock.mockResolvedValue({accepted: 1});
  dropEvents();
  configureBff({
    baseUrl: 'https://bff.test',
    getTmdbToken: async () => 'tmdb',
  });
  useFlagStore.getState().set({bff_enabled: true}, 900, Date.now());
});
afterEach(() => {
  dropEvents();
  resetFlags();
  configureBff({baseUrl: undefined, getTmdbToken: async () => undefined});
  jest.useRealTimers();
});

test('no event leaves the app when the main switch is off', async () => {
  resetFlags();
  trackEvent('dna_opened', {tab: 'taste'});
  jest.advanceTimersByTime(60000);
  await flushEvents();
  expect(bffMock).not.toHaveBeenCalled();
});

test('sends the events after 15 seconds, in the form of the contract', async () => {
  trackEvent('vibe_search_submitted', {length: 12});
  trackEvent('alert_set', {kind: 'ott'});
  jest.advanceTimersByTime(14999);
  expect(sent()).toHaveLength(0);
  jest.advanceTimersByTime(1);
  expect(sent()).toHaveLength(1);
  const body = sent()[0][1].body;
  expect(() => TelemetryBatchSchema.parse(body)).not.toThrow();
  expect(body.events.map((event: {name: string}) => event.name)).toEqual([
    'vibe_search_submitted',
    'alert_set',
  ]);
  expect(body.events[0].properties).toEqual({length: 12});
});

test('sends at once at 10 events, and each event one time', async () => {
  for (let index = 0; index < 10; index++) {
    trackEvent('companion_asked', {mode: 'pre'});
  }
  expect(sent()).toHaveLength(1);
  expect(sent()[0][1].body.events).toHaveLength(10);
  await flushEvents();
  jest.advanceTimersByTime(60000);
  expect(sent()).toHaveLength(1);
});

test('a failure drops the events, with no error and no retry', async () => {
  bffMock.mockRejectedValueOnce(new Error('offline'));
  trackEvent('room_created', {services: 1, theatres: false});
  await expect(flushEvents()).resolves.toBeUndefined();
  await flushEvents();
  expect(sent()).toHaveLength(1);
});

test('the events of a user who signed out are not sent', async () => {
  trackEvent('room_joined', {guest: false});
  dropEvents();
  jest.advanceTimersByTime(60000);
  await flushEvents();
  expect(sent()).toHaveLength(0);
});
