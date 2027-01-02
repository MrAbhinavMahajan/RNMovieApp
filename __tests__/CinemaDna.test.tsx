jest.mock('../src/shared/lib/bff', () => ({
  ...jest.requireActual('../src/shared/lib/bff'),
  bffRequest: jest.fn(),
}));

import React from 'react';
import {AccessibilityInfo} from 'react-native';
import {DnaScreen} from '../src/features/cinema-dna';
import {
  edgeGeometry,
  groupByRole,
  parseNodeKey,
  roleLabel,
  rolesLabel,
} from '../src/features/cinema-dna/model/dna';
import {BffError, bffRequest} from '../src/shared/lib/bff';
import {renderScreen, typeIn} from '../test-support/render';

const bffMock = bffRequest as jest.Mock;

const node = (key: string, label: string) => {
  const [type, id] = key.split(':');
  return {key, type, id: Number(id), label};
};
const MOVIE = node('movie:9004', 'Rainlight');
const DIRECTOR = node('person:501', 'Mira Vale');
const OTHER = node('movie:9001', 'The Quiet Orchard');

const HOODS: Record<string, unknown> = {
  '/v1/graph/node/movie/9004': {
    center: MOVIE,
    neighbours: [
      {...DIRECTOR, roles: ['director', 'writer'], x: 0.5, y: 0.1},
      {...node('person:502', 'Ira Sen'), roles: ['composer'], x: 0.9, y: 0.5},
      {...node('company:801', 'Lowlight'), roles: ['company'], x: 0.1, y: 0.5},
    ],
    truncated: true,
  },
  '/v1/graph/node/person/501': {
    center: DIRECTOR,
    neighbours: [
      {...MOVIE, roles: ['director', 'writer'], x: 0.5, y: 0.1},
      {...OTHER, roles: ['director'], x: 0.5, y: 0.9},
    ],
    truncated: false,
  },
};

type Options = {query?: Record<string, string>; body?: {movieIds: number[]}};
const serve = (extra: (path: string, options: Options) => unknown = () => {}) =>
  bffMock.mockImplementation(async (path: string, options: Options = {}) => {
    const answer = HOODS[path] ?? extra(path, options);
    if (answer === undefined) {
      throw new BffError(404, 'node_not_found');
    }
    return answer;
  });

const render = (props: Partial<React.ComponentProps<typeof DnaScreen>> = {}) =>
  renderScreen(
    <DnaScreen
      tasteMovieIds={[9001, 9004]}
      onOpenMovie={jest.fn()}
      onBack={jest.fn()}
      {...props}
    />,
  );

let screenReader = false;
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  screenReader = false;
  jest
    .spyOn(AccessibilityInfo, 'isScreenReaderEnabled')
    // The answer comes in the effect that asks, so it is in the act of the
    // render.
    .mockImplementation(
      () =>
        ({
          then: (resolve: (value: boolean) => void) => resolve(screenReader),
        } as Promise<boolean>),
    );
  jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
  serve();
});

describe('the model of the graph', () => {
  test('reads the key of a node', () => {
    expect(parseNodeKey('movie:9004')).toEqual({type: 'movie', id: 9004});
    expect(parseNodeKey('person:501')).toEqual({type: 'person', id: 501});
    expect(parseNodeKey('show:1')).toBeNull();
    expect(parseNodeKey('movie:x')).toBeNull();
  });

  test('roles have names, and a role of a newer server shows as it is', () => {
    expect(roleLabel('dop')).toBe('Cinematographer');
    expect(roleLabel('stunts')).toBe('stunts');
    expect(rolesLabel(['director', 'writer'])).toBe('Director, Writer');
  });

  test('groups the links by the first role, in the order of the server', () => {
    const groups = groupByRole([
      {...DIRECTOR, roles: ['director'], x: 0, y: 0},
      {...node('person:502', 'Ira Sen'), roles: ['composer'], x: 0, y: 0},
      {...node('person:503', 'Jo Pike'), roles: ['director'], x: 0, y: 0},
    ] as never);
    expect(groups.map(group => group.role)).toEqual(['director', 'composer']);
    expect(groups[0].nodes.map(item => item.label)).toEqual([
      'Mira Vale',
      'Jo Pike',
    ]);
  });

  test('a line goes from the center to the node', () => {
    const right = edgeGeometry({x: 1, y: 0.5}, 200);
    expect(right.length).toBeCloseTo(100);
    expect(right.angle).toBe('0rad');
    expect(right.left).toBeCloseTo(100);
    expect(right.top).toBeCloseTo(100);
    const down = edgeGeometry({x: 0.5, y: 1}, 200);
    expect(down.length).toBeCloseTo(100);
    expect(down.angle).toBe(`${Math.PI / 2}rad`);
    // The middle of the line is half of the way down.
    expect(down.top).toBeCloseTo(150);
    expect(down.left + down.length / 2).toBeCloseTo(100);
  });
});

describe('the graph of a movie', () => {
  test('shows the links, and a press goes to the links of that node', async () => {
    const screen = await render({
      startKey: 'movie:9004',
      startLabel: 'Rainlight',
    });
    expect(screen.hasText('Only the first 30 links show.')).toBe(true);
    expect(
      screen.hasText(
        'This product uses the TMDB API but is not endorsed or certified by TMDB.',
      ),
    ).toBe(true);
    await screen.press('Show the links of Mira Vale, Director, Writer');
    expect(bffMock).toHaveBeenCalledWith(
      '/v1/graph/node/person/501',
      expect.anything(),
    );
    expect(
      screen.byLabel('Show the links of The Quiet Orchard, Director'),
    ).not.toHaveLength(0);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      'Mira Vale',
    );
  });

  test('the list view has the same links in groups, and each user can switch', async () => {
    const screen = await render({startKey: 'movie:9004'});
    expect(screen.hasText('Composer')).toBe(false);
    await screen.press('List view');
    expect(screen.hasText('Director')).toBe(true);
    expect(screen.hasText('Composer')).toBe(true);
    expect(screen.hasText('Production house')).toBe(true);
    expect(
      screen.byLabel('Show the links of Ira Sen, Composer'),
    ).not.toHaveLength(0);
    await screen.press('Graph view');
    expect(screen.hasText('Composer')).toBe(false);
  });

  test('a screen reader starts in the list view', async () => {
    screenReader = true;
    const screen = await render({startKey: 'movie:9004'});
    expect(screen.hasText('Composer')).toBe(true);
    expect(screen.byLabel('Graph view')).not.toHaveLength(0);
  });

  test('the movie in the center opens its page', async () => {
    const onOpenMovie = jest.fn();
    const screen = await render({startKey: 'movie:9004', onOpenMovie});
    await screen.press('Open the movie');
    expect(onOpenMovie).toHaveBeenCalledWith({id: 9004, title: 'Rainlight'});
  });

  test('a movie that the graph does not have says so', async () => {
    const screen = await render({startKey: 'movie:1'});
    expect(
      screen.hasText(
        'The graph does not have this yet. Open it again in a minute.',
      ),
    ).toBe(true);
  });

  test('a failure of the server shows a retry', async () => {
    bffMock.mockRejectedValue(new BffError(503, 'unavailable'));
    const screen = await render({startKey: 'movie:9004'});
    expect(screen.byLabel('Retry')).not.toHaveLength(0);
  });
});

describe('six degrees', () => {
  const pathServer = (path: unknown) =>
    serve((route, options) => {
      if (route === '/v1/graph/search') {
        return {
          results: options.query?.q === 'orch' ? [OTHER] : [],
        };
      }
      if (route === '/v1/graph/path') {
        return {path};
      }
      return undefined;
    });

  test('finds the path from the movie of the page to a movie of the search', async () => {
    pathServer([
      {...MOVIE, linkToNext: 'director, writer'},
      {...DIRECTOR, linkToNext: 'director'},
      {...OTHER, linkToNext: null},
    ]);
    const screen = await render({
      startKey: 'movie:9004',
      startLabel: 'Rainlight',
    });
    await screen.press('Six degrees');
    await typeIn(screen.renderer, 'To: A person or a movie', 'orch');
    await screen.settle();
    await screen.press('Select The Quiet Orchard');
    expect(bffMock).toHaveBeenCalledWith('/v1/graph/path', {
      query: {from: 'movie:9004', to: 'movie:9001'},
      signal: expect.anything(),
    });
    expect(screen.hasText('2 steps')).toBe(true);
    expect(screen.hasText('↓ Director, Writer')).toBe(true);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      '2 steps',
    );
    // A step of the path opens its links.
    await screen.press('Show the links of Mira Vale, Director');
    expect(
      screen.byLabel('Show the links of The Quiet Orchard, Director'),
    ).not.toHaveLength(0);
  });

  test('says when no path exists', async () => {
    pathServer(null);
    const screen = await render({
      startKey: 'movie:9004',
      startLabel: 'Rainlight',
    });
    await screen.press('Six degrees');
    await typeIn(screen.renderer, 'To: A person or a movie', 'orch');
    await screen.settle();
    await screen.press('Select The Quiet Orchard');
    expect(screen.hasText('No link of 6 steps or less in the catalogue.')).toBe(
      true,
    );
  });

  test('one letter does not search', async () => {
    pathServer(null);
    const screen = await render({startKey: 'movie:9004'});
    await screen.press('Six degrees');
    bffMock.mockClear();
    await typeIn(screen.renderer, 'To: A person or a movie', 'o');
    await screen.settle();
    expect(bffMock).not.toHaveBeenCalled();
  });
});

describe('the taste of the user', () => {
  const taste = (clusters: unknown[]) =>
    serve(route =>
      route === '/v1/graph/taste' ? {clusters, known: 2} : undefined,
    );

  test('with no start node, shows the people of the lists of the user', async () => {
    taste([
      {
        person: DIRECTOR,
        roles: ['director'],
        movies: [
          {tmdbId: 9001, title: 'The Quiet Orchard'},
          {tmdbId: 9004, title: 'Rainlight'},
        ],
      },
    ]);
    const screen = await render();
    expect(bffMock).toHaveBeenCalledWith('/v1/graph/taste', {
      method: 'POST',
      body: {movieIds: [9001, 9004]},
      signal: expect.anything(),
    });
    const label =
      'Show the links of Mira Vale, Director · 2 of your movies: The Quiet Orchard, Rainlight';
    expect(screen.byLabel(label)).not.toHaveLength(0);
    await screen.press(label);
    expect(
      screen.byLabel('Show the links of The Quiet Orchard, Director'),
    ).not.toHaveLength(0);
  });

  test('sends 200 movies at the most', async () => {
    taste([]);
    await render({
      tasteMovieIds: Array.from({length: 260}, (_item, index) => index + 1),
    });
    const [, options] = bffMock.mock.calls.find(
      ([route]) => route === '/v1/graph/taste',
    );
    expect(options.body.movieIds).toHaveLength(200);
  });

  test('waits for the lists, and says when they give no pattern', async () => {
    taste([]);
    const waiting = await render({tasteMovieIds: undefined});
    expect(bffMock).not.toHaveBeenCalled();
    await waiting.unmount();
    const screen = await render({tasteMovieIds: []});
    expect(screen.byLabel('Retry')).toHaveLength(0);
    expect(bffMock).toHaveBeenCalledTimes(1);
  });
});
