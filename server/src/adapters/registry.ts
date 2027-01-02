import type {AdapterHealth} from '@cinema/contracts';
import {setupServer} from 'msw/node';
import type {RequestHandler} from 'msw';
import type {Cache} from '../cache/cache';
import type {Config} from '../config';
import type {Logger} from '../log';
import {ProviderError} from '../resilience/errors';
import {ProviderGuard, createProviderGuard} from '../resilience/guard';
import {EmbeddingsAdapter, MOCK_EMBEDDINGS_BASE, createEmbeddingsAdapter} from './embeddings';
import {
  embeddingsHandlers,
  llmHandlers,
  omdbHandlers,
  tastediveHandlers,
  tmdbHandlers,
  traktHandlers,
  watchmodeHandlers,
} from './fixtures/handlers';
import {LlmAdapter, createLlmAdapter} from './llm';
import {MusicProvider, createMockMusicProvider} from './music';
import {OmdbAdapter, createOmdbAdapter} from './omdb';
import {ShowtimeProvider, createMockShowtimeProvider} from './showtimes';
import {TasteDiveAdapter, createTasteDiveAdapter} from './tastedive';
import {TmdbAdapter, createTmdbAdapter} from './tmdb';
import {TraktAdapter, createTraktAdapter} from './trakt';
import {WatchmodeAdapter, createWatchmodeAdapter} from './watchmode';

export interface Adapters {
  tmdb: TmdbAdapter;
  omdb: OmdbAdapter;
  watchmode: WatchmodeAdapter;
  trakt: TraktAdapter;
  tastedive: TasteDiveAdapter;
  llm: LlmAdapter;
  embeddings: EmbeddingsAdapter;
  showtimes: ShowtimeProvider;
  music: MusicProvider;
  health: () => AdapterHealth;
  // Starts the fixtures of the adapters that have no key. Call it one time
  // before the first request.
  start: () => void;
  stop: () => void;
}

type Mode = 'live' | 'mock' | 'disabled';

interface Entry {
  name: string;
  requires: string[];
  mode: Mode;
  guard?: ProviderGuard;
}

const MOCK_KEY = 'mock';

export interface AdapterOptions {
  config: Config;
  cache: Cache;
  log: Logger;
  now?: () => number;
  // Tests give more handlers, which answer before the fixtures.
  extraHandlers?: RequestHandler[];
  // Tests use 'error', so a request to the real network fails the test.
  onUnhandled?: 'bypass' | 'error';
}

export const createAdapters = ({
  config,
  cache,
  log,
  now,
  extraHandlers = [],
  onUnhandled = 'bypass',
}: AdapterOptions): Adapters => {
  // Fixtures must not reach real users: in production an adapter with no
  // key is off, and the sections that need it do not show.
  const withoutKey: Mode = config.NODE_ENV === 'production' ? 'disabled' : 'mock';
  const modeOf = (...keys: (string | undefined)[]): Mode =>
    keys.every(key => key !== undefined) ? 'live' : withoutKey;

  const entries: Entry[] = [];
  const handlers: RequestHandler[] = [];

  const guardFor = (
    name: string,
    requires: string[],
    mode: Mode,
    rate: {capacity: number; perSecond: number},
    quota: {limit: number; period: 'day' | 'month'} | undefined,
    fixtures: () => RequestHandler[],
  ): ProviderGuard => {
    const guard = createProviderGuard({
      provider: name,
      cache,
      log,
      // A fixture is in the process, so it has no limit to respect.
      rate: mode === 'mock' ? {capacity: 1000, perSecond: 1000} : rate,
      // The quota of a provider counts real requests only.
      quota: mode === 'live' ? quota : undefined,
      now,
    });
    entries.push({name, requires, mode, guard});
    if (mode === 'mock') {
      handlers.push(...fixtures());
    }
    if (mode !== 'disabled') {
      return guard;
    }
    const refuse = async (): Promise<never> => {
      throw new ProviderError(name, 'disabled', `set ${requires.join(' and ')}`);
    };
    return {...guard, call: refuse, cached: refuse};
  };

  if (config.NODE_ENV === 'production' && !config.TMDB_READ_ACCESS_TOKEN) {
    throw new Error('TMDB_READ_ACCESS_TOKEN is required in production');
  }

  // TMDB: about 40 requests in 10 seconds, as other developers report. The
  // server stays below that.
  const tmdbMode = modeOf(config.TMDB_READ_ACCESS_TOKEN);
  const tmdb = createTmdbAdapter(
    guardFor(
      'tmdb',
      ['TMDB_READ_ACCESS_TOKEN'],
      tmdbMode,
      {capacity: 30, perSecond: 3},
      undefined,
      tmdbHandlers,
    ),
    config.TMDB_READ_ACCESS_TOKEN ?? MOCK_KEY,
  );

  // OMDb: 1,000 requests each day with a free key, as other developers report.
  const omdb = createOmdbAdapter(
    guardFor(
      'omdb',
      ['OMDB_API_KEY'],
      modeOf(config.OMDB_API_KEY),
      {capacity: 5, perSecond: 2},
      {limit: 1000, period: 'day'},
      omdbHandlers,
    ),
    config.OMDB_API_KEY ?? MOCK_KEY,
  );

  // Watchmode: 2,500 credits each month on the free plan.
  const watchmode = createWatchmodeAdapter(
    guardFor(
      'watchmode',
      ['WATCHMODE_API_KEY'],
      modeOf(config.WATCHMODE_API_KEY),
      {capacity: 5, perSecond: 1},
      {limit: 2500, period: 'month'},
      watchmodeHandlers,
    ),
    config.WATCHMODE_API_KEY ?? MOCK_KEY,
  );

  const trakt = createTraktAdapter(
    guardFor(
      'trakt',
      ['TRAKT_CLIENT_ID', 'TRAKT_CLIENT_SECRET'],
      modeOf(config.TRAKT_CLIENT_ID, config.TRAKT_CLIENT_SECRET),
      {capacity: 5, perSecond: 1},
      undefined,
      traktHandlers,
    ),
    config.TRAKT_CLIENT_ID ?? MOCK_KEY,
    config.TRAKT_CLIENT_SECRET ?? MOCK_KEY,
  );

  // The limit of TasteDive is not known, so the rate is low.
  const tastedive = createTasteDiveAdapter(
    guardFor(
      'tastedive',
      ['TASTEDIVE_API_KEY'],
      modeOf(config.TASTEDIVE_API_KEY),
      {capacity: 5, perSecond: 0.08},
      undefined,
      tastediveHandlers,
    ),
    config.TASTEDIVE_API_KEY ?? MOCK_KEY,
  );

  const llm = createLlmAdapter(
    guardFor(
      'llm',
      ['LLM_API_KEY'],
      modeOf(config.LLM_API_KEY),
      {capacity: 20, perSecond: 5},
      undefined,
      () => llmHandlers(config.LLM_BASE_URL),
    ),
    {baseUrl: config.LLM_BASE_URL, apiKey: config.LLM_API_KEY ?? MOCK_KEY, model: config.LLM_MODEL},
  );

  const embeddingsMode = modeOf(config.EMBEDDINGS_API_KEY, config.EMBEDDINGS_BASE_URL);
  const embeddingsBase =
    embeddingsMode === 'live' ? (config.EMBEDDINGS_BASE_URL as string) : MOCK_EMBEDDINGS_BASE;
  const embeddings = createEmbeddingsAdapter(
    guardFor(
      'embeddings',
      ['EMBEDDINGS_API_KEY', 'EMBEDDINGS_BASE_URL'],
      embeddingsMode,
      {capacity: 20, perSecond: 5},
      undefined,
      () => embeddingsHandlers(embeddingsBase),
    ),
    {
      baseUrl: embeddingsBase,
      apiKey: config.EMBEDDINGS_API_KEY ?? MOCK_KEY,
      // A mock vector must not be read as a vector of a real model.
      model: embeddingsMode === 'live' ? config.EMBEDDINGS_MODEL : 'mock-hash-v1',
      dimension: config.EMBEDDINGS_DIM,
    },
  );

  // No live source exists for these two.
  const showtimes = createMockShowtimeProvider();
  entries.push({name: 'showtimes', requires: [], mode: 'mock'});
  const music: MusicProvider =
    config.NODE_ENV === 'production'
      ? {source: 'mock', soundtrack: async () => []}
      : createMockMusicProvider();
  entries.push({name: 'music', requires: [], mode: withoutKey});

  const allHandlers = [...extraHandlers, ...handlers];
  const mockServer = allHandlers.length > 0 ? setupServer(...allHandlers) : null;
  let started = false;

  return {
    tmdb,
    omdb,
    watchmode,
    trakt,
    tastedive,
    llm,
    embeddings,
    showtimes,
    music,
    health: () => ({
      adapters: entries.map(entry => ({
        name: entry.name,
        requires: entry.requires,
        state:
          entry.mode !== 'disabled' && entry.guard && entry.guard.breaker.state() !== 'closed'
            ? 'open-circuit'
            : entry.mode,
      })),
    }),
    start: () => {
      if (mockServer && !started) {
        // A request that no fixture answers goes to the network: the
        // adapters with a key, the database, and Redis.
        mockServer.listen({onUnhandledFrame: onUnhandled});
        started = true;
        log.info('fixtures started', {
          adapters: entries.filter(entry => entry.mode === 'mock').map(entry => entry.name),
        });
      }
    },
    stop: () => {
      if (mockServer && started) {
        mockServer.close();
        started = false;
      }
    },
  };
};
