import type {RequestHandler} from 'msw';
import {Adapters, createAdapters} from '../src/adapters/registry';
import {Cache, createMemoryCache} from '../src/cache/cache';
import {Config, loadConfig} from '../src/config';
import {Db, createPgliteDb} from '../src/db/db';
import {migrate} from '../src/db/migrate';
import {buildApp} from '../src/http/app';
import {Logger, silentLogger} from '../src/log';
import {Services, createServices} from '../src/services';
import {VibeService, createVibeService} from '../src/vibe';
import {CompanionService, createCompanionService} from '../src/ai/companion';
import {AtmosphereService, createAtmosphereService} from '../src/atmosphere';
import {createTextEmbedder} from '../src/embedText';
import {GraphService, createGraphService} from '../src/graph';
import {RoomsService, createRoomsService} from '../src/rooms';

// Small vectors keep the tests fast.
export const TEST_DIM = 64;

export const testConfig = (env: Record<string, string> = {}): Config =>
  loadConfig({
    NODE_ENV: 'test',
    SESSION_SECRET: 'test-secret',
    EMBEDDINGS_DIM: String(TEST_DIM),
    ...env,
  });

export interface TestWorld {
  config: Config;
  db: Db;
  cache: Cache;
  adapters: Adapters;
  services: Services;
  vibe: VibeService;
  rooms: RoomsService;
  companion: CompanionService;
  graph: GraphService;
  atmosphere: AtmosphereService;
  warnings: {message: string; data?: Record<string, unknown>}[];
  log: Logger;
  app: ReturnType<typeof buildApp>;
  // A session token of the fixture user.
  signIn: () => Promise<string>;
  close: () => Promise<void>;
}

// A server with a database in memory and the fixtures of each adapter.
// `handlers` answer before the fixtures, so a test can make a provider fail.
export const createWorld = async ({
  env = {},
  handlers = [],
  flagsOn = [],
  now,
  db: givenDb,
}: {
  env?: Record<string, string>;
  handlers?: RequestHandler[];
  flagsOn?: string[];
  now?: () => number;
  // Without it, a new PGlite database in memory.
  db?: Db;
} = {}): Promise<TestWorld> => {
  const config = testConfig(env);
  const warnings: TestWorld['warnings'] = [];
  const log: Logger = {
    ...silentLogger,
    warn: (message, data) => warnings.push({message, data}),
  };
  const db = givenDb ?? (await createPgliteDb());
  await migrate(db, config.EMBEDDINGS_DIM);
  const cache = createMemoryCache(now);
  // 'error': a request that no fixture answers fails the test.
  const adapters = createAdapters({
    config,
    cache,
    log,
    extraHandlers: handlers,
    onUnhandled: 'error',
  });
  adapters.start();
  const services = createServices({db, cache, adapters, regions: config.regions, log});
  const vibe = createVibeService({db, cache, adapters, regions: config.regions, log, now});
  const embed = createTextEmbedder({cache, adapters, log});
  const rooms = createRoomsService({db, cache, adapters, embed, log, now});
  const companion = createCompanionService({db, cache, adapters, embed, log, now});
  const graph = createGraphService({db, now});
  const atmosphere = createAtmosphereService({db, adapters, log, now});
  const app = buildApp({
    db,
    cache,
    adapters,
    services,
    vibe,
    rooms,
    companion,
    graph,
    atmosphere,
    adminToken: 'admin-secret',
    log,
    sessionSecret: config.SESSION_SECRET,
    regions: config.regions,
    flagsOn,
    now,
  });
  return {
    config,
    db,
    cache,
    adapters,
    services,
    vibe,
    rooms,
    companion,
    graph,
    atmosphere,
    warnings,
    log,
    app,
    signIn: async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/session',
        payload: {tmdbAccessToken: 'fixture-user-token'},
      });
      return (response.json() as {token: string}).token;
    },
    close: async () => {
      await rooms.idle();
      await services.idle();
      await app.close();
      adapters.stop();
      await cache.close();
      await db.close();
    },
  };
};
