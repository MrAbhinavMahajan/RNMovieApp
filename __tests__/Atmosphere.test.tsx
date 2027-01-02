jest.mock('../src/shared/lib/bff', () => ({
  ...jest.requireActual('../src/shared/lib/bff'),
  bffRequest: jest.fn(),
}));

import React from 'react';
import {Linking} from 'react-native';
import {AlertsInbox, AtmosphereSection} from '../src/features/atmosphere';
import {
  alertKindsOf,
  byKind,
  firedAlerts,
  firedMessage,
  toggleKind,
} from '../src/features/atmosphere/model/atmosphere';
import {BffError, bffRequest} from '../src/shared/lib/bff';
import {renderScreen} from '../test-support/render';

const bffMock = bffRequest as jest.Mock;

const ATMOSPHERE = {
  tmdbId: 9004,
  tracks: [
    {
      title: 'Night Bus',
      artist: 'Ira Sen',
      previewUrl: null,
      externalUrl: 'https://music.example/night-bus',
    },
    {
      title: 'Rain Coda',
      artist: 'Ira Sen',
      previewUrl: null,
      externalUrl: null,
    },
  ],
  crossMedia: [
    {kind: 'game', name: 'Wet Streets', reason: 'The same city at night.'},
    {kind: 'book', name: 'The Long Rain', reason: null},
  ],
  attribution: [],
  degraded: [],
};

type Options = {method?: string; body?: Record<string, unknown>};
let alerts: {
  tmdbId: number;
  title: string | null;
  kind: string;
  firedAt: string | null;
}[];
const serve = (atmosphere: unknown = ATMOSPHERE) =>
  bffMock.mockImplementation(async (path: string, options: Options = {}) => {
    if (path === '/v1/movies/9004/atmosphere') {
      if (atmosphere instanceof Error) {
        throw atmosphere;
      }
      return atmosphere;
    }
    if (path === '/v1/alerts') {
      return {alerts};
    }
    if (path === '/v1/alerts/9004' && options.method === 'PUT') {
      alerts = (options.body?.kinds as string[]).map(kind => ({
        tmdbId: 9004,
        title: 'Rainlight',
        kind,
        firedAt: null,
      }));
      return {alerts};
    }
    if (path === '/v1/alerts/9004' && options.method === 'DELETE') {
      alerts = [];
      return {alerts};
    }
    throw new BffError(404, 'not_found');
  });

const selected = (screen: {byLabel: (label: string) => any[]}, label: string) =>
  screen.byLabel(label)[0].props.accessibilityState?.selected === true;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  alerts = [];
  serve();
});

describe('the model', () => {
  const list = [
    {tmdbId: 9004, title: 'Rainlight', kind: 'ott' as const, firedAt: null},
    {
      tmdbId: 9001,
      title: 'The Quiet Orchard',
      kind: 'theatre' as const,
      firedAt: '2026-12-30T10:00:00.000Z',
    },
  ];

  test('the alerts of one movie, and a toggle', () => {
    expect(alertKindsOf(list, 9004)).toEqual(['ott']);
    expect(alertKindsOf(undefined, 9004)).toEqual([]);
    expect(toggleKind(['ott'], 'theatre')).toEqual(['ott', 'theatre']);
    expect(toggleKind(['ott'], 'ott')).toEqual([]);
  });

  test('the alerts that arrived, with their message', () => {
    expect(firedAlerts(list)).toEqual([list[1]]);
    expect(firedMessage(list[1])).toBe('The Quiet Orchard is in theatres');
    expect(firedMessage({...list[0], firedAt: 'x'})).toBe(
      'Rainlight is on streaming',
    );
  });

  test('books, albums and games in a fixed order', () => {
    expect(
      byKind(ATMOSPHERE.crossMedia as never).map(group => group.kind),
    ).toEqual(['book', 'game']);
    expect(byKind([])).toEqual([]);
  });
});

describe('the section of the movie page', () => {
  test('shows the soundtrack, the other media with reasons, and the alerts', async () => {
    const screen = await renderScreen(
      <AtmosphereSection movieId={9004} cityId="BLR" />,
    );
    expect(screen.hasText('Soundtrack')).toBe(true);
    expect(screen.hasText('Rain Coda · Ira Sen')).toBe(true);
    expect(screen.hasText('Wet Streets')).toBe(true);
    expect(screen.hasText('The same city at night.')).toBe(true);
    expect(screen.hasText('The Long Rain')).toBe(true);
    expect(screen.hasText('Tell me when it arrives')).toBe(true);
    expect(
      screen.hasText('The app shows it here. It sends no notification.'),
    ).toBe(true);
  });

  test('a track with a link opens the music app, and one with no link is text', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const screen = await renderScreen(
      <AtmosphereSection movieId={9004} cityId={null} />,
    );
    expect(screen.byLabel('Open Rain Coda in a music app')).toHaveLength(0);
    await screen.press('Open Night Bus in a music app');
    expect(openURL).toHaveBeenCalledWith('https://music.example/night-bus');
  });

  test('an alert is set with the city, a second kind is added, and the last removal deletes', async () => {
    const screen = await renderScreen(
      <AtmosphereSection movieId={9004} cityId="BLR" />,
    );
    expect(selected(screen, 'On streaming')).toBe(false);
    await screen.press('On streaming');
    expect(bffMock).toHaveBeenCalledWith('/v1/alerts/9004', {
      method: 'PUT',
      body: {kinds: ['ott'], cityId: 'BLR'},
    });
    expect(selected(screen, 'On streaming')).toBe(true);

    await screen.press('In theatres');
    expect(bffMock).toHaveBeenLastCalledWith('/v1/alerts/9004', {
      method: 'PUT',
      body: {kinds: ['ott', 'theatre'], cityId: 'BLR'},
    });
    await screen.press('On streaming');
    await screen.press('In theatres');
    expect(bffMock).toHaveBeenLastCalledWith('/v1/alerts/9004', {
      method: 'DELETE',
    });
    expect(selected(screen, 'In theatres')).toBe(false);
  });

  test('a refused alert says so and stays off', async () => {
    const screen = await renderScreen(
      <AtmosphereSection movieId={9004} cityId={null} />,
    );
    bffMock.mockImplementation(async (path: string, options: Options = {}) => {
      if (options.method === 'PUT') {
        throw new BffError(400, 'city_required');
      }
      return path === '/v1/alerts' ? {alerts: []} : ATMOSPHERE;
    });
    await screen.press('In theatres');
    expect(selected(screen, 'In theatres')).toBe(false);
    expect(
      screen.renderer.root.findAll(
        node => node.props.accessibilityRole === 'alert',
      ).length,
    ).toBeGreaterThan(0);
  });

  test('with no answer for the movie, the alerts still show and nothing else', async () => {
    serve(new BffError(503, 'unavailable'));
    const screen = await renderScreen(
      <AtmosphereSection movieId={9004} cityId={null} />,
    );
    expect(screen.hasText('Soundtrack')).toBe(false);
    expect(screen.hasText('If you like the feel of this movie')).toBe(false);
    expect(screen.byLabel('On streaming')).not.toHaveLength(0);
  });

  test('a movie with no tracks and no media shows the alerts only', async () => {
    serve({...ATMOSPHERE, tracks: [], crossMedia: []});
    const screen = await renderScreen(
      <AtmosphereSection movieId={9004} cityId={null} />,
    );
    expect(screen.hasText('Soundtrack')).toBe(false);
    expect(screen.hasText('If you like the feel of this movie')).toBe(false);
  });
});

describe('the alerts that arrived', () => {
  test('shows nothing when no movie arrived', async () => {
    alerts = [{tmdbId: 9004, title: 'Rainlight', kind: 'ott', firedAt: null}];
    const screen = await renderScreen(<AlertsInbox onOpenMovie={jest.fn()} />);
    expect(screen.hasText('Arrived')).toBe(false);
  });

  test('a movie that arrived opens its page', async () => {
    alerts = [
      {
        tmdbId: 9004,
        title: 'Rainlight',
        kind: 'ott',
        firedAt: '2026-12-30T10:00:00.000Z',
      },
    ];
    const onOpenMovie = jest.fn();
    const screen = await renderScreen(
      <AlertsInbox onOpenMovie={onOpenMovie} />,
    );
    expect(screen.hasText('Arrived')).toBe(true);
    await screen.press('Rainlight is on streaming');
    expect(onOpenMovie).toHaveBeenCalledWith({id: 9004, title: 'Rainlight'});
  });
});
