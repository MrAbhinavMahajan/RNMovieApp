jest.mock('../src/shared/lib/bff', () => ({
  ...jest.requireActual('../src/shared/lib/bff'),
  bffRequest: jest.fn(),
}));

import type {VibeParsed, VibeResult} from '@contracts';
import React from 'react';
import {AccessibilityInfo, Text} from 'react-native';
import {VibeSearchScreen} from '../src/features/vibe-search';
import {
  NO_EDITS,
  applyEdits,
  filterChips,
  moodOnly,
  resultCountLabel,
  resultDetails,
  whereToWatch,
} from '../src/features/vibe-search/model/vibe';
import {BffError, bffRequest} from '../src/shared/lib/bff';
import {renderScreen} from '../test-support/render';

const bffMock = bffRequest as jest.Mock;

const parsed = (changes: Partial<VibeParsed['filters']> = {}): VibeParsed => ({
  filters: {
    runtimeMinMin: null,
    runtimeMaxMin: 100,
    yearFrom: null,
    yearTo: null,
    languages: [],
    availability: 'streaming',
    providerNames: [],
    region: 'IN',
    mood: null,
    ...changes,
  },
  semanticText: 'mystery',
  tropes: ['rain-soaked'],
  parser: 'llm',
});

const result = (changes: Partial<VibeResult> = {}): VibeResult => ({
  tmdbId: 9004,
  title: 'Rainlight',
  overview: 'One night of rain.',
  posterPath: '/poster9004.jpg',
  backdropPath: null,
  releaseDate: '2024-07-19',
  rating: 7.2,
  genreIds: [9648],
  runtimeMin: 94,
  mood: 'neon-noir',
  swatches: ['#07050c'],
  matchedTropes: ['rain-soaked'],
  microTropes: ['rain-soaked', 'one-location'],
  inTheatres: false,
  streamingOn: ['Amazon Prime Video'],
  ...changes,
});

const page = (items: VibeResult[], nextCursor: string | null = null) => ({
  items,
  nextCursor,
  attribution: ['TMDB notice', 'JustWatch notice'],
  degraded: [],
});

const MOODS = {
  moods: [
    {mood: 'neon-noir', count: 2, swatches: ['#07050c', '#c81d77']},
    {mood: 'warm-pastel', count: 1, swatches: ['#ecd6c4']},
    {mood: 'a-mood-of-a-newer-server', count: 9, swatches: []},
  ],
};

type Handler = (options: {body?: Record<string, unknown>}) => unknown;
const serve = (routes: Record<string, Handler>) =>
  bffMock.mockImplementation(async (path: string, options = {}) => {
    const route = routes[path];
    if (!route) {
      throw new Error(`No mock for ${path}`);
    }
    return route(options);
  });
const bodiesOf = (path: string): Record<string, any>[] =>
  bffMock.mock.calls
    .filter(([called]) => called === path)
    .map(([, options]) => options.body);

const openMovie = jest.fn();
let screen: Awaited<ReturnType<typeof renderScreen>>;

const render = (
  typed: string,
  submitted: string,
  cityId: string | null = null,
) =>
  renderScreen(
    <VibeSearchScreen
      typed={typed}
      submitted={submitted}
      cityId={cityId}
      topInset={0}
      onOpenMovie={openMovie}
      fallback={<Text>title search</Text>}
    />,
  );

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
});
afterEach(() => screen?.unmount());

describe('model', () => {
  test('makes one chip for each filter and each trope', () => {
    expect(
      filterChips({
        ...parsed({
          runtimeMinMin: 60,
          yearFrom: 1990,
          yearTo: 1999,
          languages: ['hi'],
          providerNames: ['netflix'],
        }),
        tropes: ['slow-burn'],
      }),
    ).toEqual([
      {key: 'runtimeMax', label: 'Under 100 min'},
      {key: 'runtimeMin', label: 'Over 60 min'},
      {key: 'years', label: '1990 to 1999'},
      {key: 'provider:netflix', label: 'On netflix'},
      {key: 'language:hi', label: 'Language: HI'},
      {key: 'trope:slow-burn', label: 'slow-burn'},
    ]);
    expect(filterChips(parsed({yearFrom: 2019, yearTo: 2019}))[1].label).toBe(
      '2019',
    );
    expect(filterChips(parsed({yearFrom: 2016}))[1].label).toBe('From 2016');
    expect(filterChips(parsed({yearTo: 1969}))[1].label).toBe('To 1969');
    expect(filterChips(parsed({availability: 'theatres'}))[1]).toEqual({
      key: 'availability',
      label: 'In theatres',
    });
    expect(filterChips(moodOnly('neon-noir', 'IN'))).toEqual([]);
  });

  test('removes the filter of a chip, and keeps the others', () => {
    const start = parsed({providerNames: ['netflix', 'prime']});
    const edited = applyEdits(start, {
      removed: ['runtimeMax', 'provider:netflix', 'trope:rain-soaked'],
      mood: undefined,
    });
    expect(edited.filters).toMatchObject({
      runtimeMaxMin: null,
      providerNames: ['prime'],
      availability: 'streaming',
    });
    expect(edited.tropes).toEqual([]);
    expect(applyEdits(start, NO_EDITS)).toEqual(start);
  });

  test('the last provider that goes takes the streaming filter with it', () => {
    const edited = applyEdits(parsed({providerNames: ['netflix']}), {
      removed: ['provider:netflix'],
      mood: undefined,
    });
    expect(edited.filters).toMatchObject({
      providerNames: [],
      availability: 'any',
    });
  });

  test('the mood of the user replaces the mood of the parse, and null removes it', () => {
    const start = parsed({mood: 'neon-noir'});
    expect(applyEdits(start, {removed: [], mood: 'earthy'}).filters.mood).toBe(
      'earthy',
    );
    expect(
      applyEdits(start, {removed: [], mood: null}).filters.mood,
    ).toBeNull();
    expect(applyEdits(start, NO_EDITS).filters.mood).toBe('neon-noir');
  });

  test('describes a result in words', () => {
    expect(resultDetails(result())).toBe(
      '94 min · Neon noir · Matches: rain-soaked',
    );
    expect(
      resultDetails(result({runtimeMin: null, mood: null, matchedTropes: []})),
    ).toBe('');
    expect(whereToWatch(result({inTheatres: true}))).toBe(
      'In theatres · On Amazon Prime Video',
    );
    expect(whereToWatch(result({streamingOn: []}))).toBeNull();
    expect([0, 1, 5].map(resultCountLabel)).toEqual([
      'No movies found',
      '1 movie found',
      '5 movies found',
    ]);
  });
});

describe('screen', () => {
  test('shows the title search, and asks nothing of the server, with no sent query', async () => {
    serve({});
    screen = await render('', '');
    expect(screen.hasText('title search')).toBe(true);
    expect(screen.byLabel('Visual mood')).not.toHaveLength(0);
    expect(bffMock).not.toHaveBeenCalled();
  });

  test('shows the title search and a hint while the user types', async () => {
    serve({});
    screen = await render('rain soa', '');
    expect(screen.hasText('title search')).toBe(true);
    expect(
      screen.hasText('Press Search to find movies that fit this description.'),
    ).toBe(true);
    expect(bffMock).not.toHaveBeenCalled();
  });

  test('parses the sent query, then shows the results with their details', async () => {
    serve({
      '/v1/vibe/parse': () => parsed(),
      '/v1/vibe/search': () =>
        page([
          result(),
          result({
            tmdbId: 9006,
            title: 'Salt and Static',
            streamingOn: [],
            matchedTropes: [],
          }),
        ]),
    });
    screen = await render(
      'rainy mystery under 100 min',
      'rainy mystery under 100 min',
      'blr',
    );
    expect(bodiesOf('/v1/vibe/parse')).toEqual([
      {query: 'rainy mystery under 100 min'},
    ]);
    expect(bodiesOf('/v1/vibe/search')).toEqual([
      {
        filters: parsed().filters,
        semanticText: 'mystery',
        tropes: ['rain-soaked'],
        cityId: 'blr',
      },
    ]);
    expect(screen.hasText('title search')).toBe(false);
    expect(
      screen.byLabel(
        'Rainlight, 94 min · Neon noir · Matches: rain-soaked, On Amazon Prime Video',
      ),
    ).not.toHaveLength(0);
    expect(
      screen.byLabel('Salt and Static, 94 min · Neon noir'),
    ).not.toHaveLength(0);
    expect(screen.hasText('TMDB notice')).toBe(true);
    expect(screen.hasText('JustWatch notice')).toBe(true);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith(
      '2 movies found',
    );
  });

  test('opens the movie of a result', async () => {
    serve({
      '/v1/vibe/parse': () => parsed(),
      '/v1/vibe/search': () => page([result()]),
    });
    screen = await render('rain', 'rain');
    await screen.press(
      'Rainlight, 94 min · Neon noir · Matches: rain-soaked, On Amazon Prime Video',
    );
    expect(openMovie).toHaveBeenCalledWith({id: 9004, title: 'Rainlight'});
  });

  test('removes a filter with its chip, and searches again without it', async () => {
    serve({
      '/v1/vibe/parse': () => parsed(),
      '/v1/vibe/search': () => page([result()]),
    });
    screen = await render('rain', 'rain');
    expect(screen.byLabel('Remove the filter: Streaming')).not.toHaveLength(0);
    await screen.press('Remove the filter: Under 100 min');
    expect(screen.byLabel('Remove the filter: Under 100 min')).toHaveLength(0);
    const searches = bodiesOf('/v1/vibe/search');
    expect(searches).toHaveLength(2);
    expect(searches[1].filters.runtimeMaxMin).toBeNull();
    expect(searches[1].filters.availability).toBe('streaming');
    // The parse of the query is not asked again.
    expect(bodiesOf('/v1/vibe/parse')).not.toHaveLength(0);
  });

  test('selects a mood in the sheet, with no query, and searches by the mood', async () => {
    serve({
      '/v1/vibe/moods': () => MOODS,
      '/v1/vibe/search': () => page([result()]),
    });
    screen = await render('', '');
    await screen.press('Visual mood');
    expect(screen.byLabel('Any mood')).not.toHaveLength(0);
    expect(screen.byLabel('Warm pastel, 1 movies')).not.toHaveLength(0);
    // A mood that this version does not know has no row.
    expect(screen.byLabel('a-mood-of-a-newer-server, 9 movies')).toHaveLength(
      0,
    );
    await screen.press('Neon noir, 2 movies');
    expect(bodiesOf('/v1/vibe/search')[0]).toMatchObject({
      filters: {mood: 'neon-noir', region: 'IN', availability: 'any'},
      semanticText: '',
    });
    expect(screen.byLabel('Visual mood: Neon noir')).not.toHaveLength(0);
    expect(screen.byLabel('Any mood')).toHaveLength(0);
    expect(screen.hasText('title search')).toBe(false);
  });

  test('goes back to the title search when the mood is removed', async () => {
    serve({
      '/v1/vibe/moods': () => MOODS,
      '/v1/vibe/search': () => page([result()]),
    });
    screen = await render('', '');
    await screen.press('Visual mood');
    await screen.press('Neon noir, 2 movies');
    await screen.press('Visual mood: Neon noir');
    await screen.press('Any mood');
    expect(screen.hasText('title search')).toBe(true);
    expect(screen.byLabel('Visual mood')).not.toHaveLength(0);
  });

  test('shows a message, and not the title search, when no movie fits', async () => {
    serve({
      '/v1/vibe/parse': () => parsed(),
      '/v1/vibe/search': () => page([]),
    });
    screen = await render('rain', 'rain');
    expect(screen.hasText('No movies found')).toBe(true);
    expect(
      screen.hasText(
        'Remove a filter, or describe the movie in different words.',
      ),
    ).toBe(true);
    expect(screen.hasText('title search')).toBe(false);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith(
      'No movies found',
    );
  });

  test('shows the title search with a notice when the server does not answer', async () => {
    serve({
      '/v1/vibe/parse': () => {
        throw new BffError(503, 'bff_off');
      },
    });
    screen = await render('rain', 'rain');
    expect(screen.hasText('title search')).toBe(true);
    expect(
      screen.hasText(
        'The search by description is not available. These are the title matches.',
      ),
    ).toBe(true);
  });

  test('shows the title search when the search fails after the parse', async () => {
    serve({
      '/v1/vibe/parse': () => parsed(),
      '/v1/vibe/search': () => {
        throw new BffError(404, 'feature_off');
      },
    });
    screen = await render('rain', 'rain');
    expect(screen.hasText('title search')).toBe(true);
  });

  test('rejects an answer of the server that does not match the contract', async () => {
    serve({
      '/v1/vibe/parse': () => parsed(),
      '/v1/vibe/search': () => ({items: [{tmdbId: 'x'}], nextCursor: null}),
    });
    screen = await render('rain', 'rain');
    expect(screen.hasText('title search')).toBe(true);
  });

  test('reads the next page with the cursor of the server', async () => {
    serve({
      '/v1/vibe/parse': () => parsed(),
      '/v1/vibe/search': ({body}) =>
        body?.cursor === '20'
          ? page([result({tmdbId: 2, title: 'Second'})])
          : page([result()], '20'),
    });
    screen = await render('rain', 'rain');
    const list = screen.renderer.root.find(
      node =>
        node.props.accessibilityLabel === 'Movies for your description' &&
        typeof node.props.onEndReached === 'function',
    );
    const {act} = require('react-test-renderer');
    await act(async () => list.props.onEndReached());
    await screen.settle();
    expect(bodiesOf('/v1/vibe/search').map(body => body.cursor)).toEqual([
      undefined,
      '20',
    ]);
    expect(screen.hasText('Second')).toBe(true);
    expect(screen.hasText('Rainlight')).toBe(true);
  });
});
