import {Adapters, createAdapters} from './adapters/registry';
import {Cache, createMemoryCache, createRedisCache} from './cache/cache';
import type {Config} from './config';
import type {Db} from './db/db';
import {migrate} from './db/migrate';
import {openDb} from './db/open';
import type {Logger} from './log';
import {Services, createServices} from './services';
import {VibeService, createVibeService} from './vibe';
import {CompanionService, createCompanionService} from './ai/companion';
import {AtmosphereService, createAtmosphereService} from './atmosphere';
import {createTextEmbedder} from './embedText';
import {GraphService, createGraphService} from './graph';
import {RoomsService, createRoomsService} from './rooms';

export interface Container {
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
  log: Logger;
  close: () => Promise<void>;
}

// Opens the database and the cache, runs the migrations, and starts the
// fixtures of the adapters that have no key.
export const createContainer = async (config: Config, log: Logger): Promise<Container> => {
  const db = await openDb(config);
  await migrate(db, config.EMBEDDINGS_DIM);
  if (config.NODE_ENV === 'production' && !config.REDIS_URL) {
    log.warn('REDIS_URL is not set: the cache is in memory, for one instance only');
  }
  const cache = config.REDIS_URL ? createRedisCache(config.REDIS_URL) : createMemoryCache();
  const adapters = createAdapters({config, cache, log});
  adapters.start();
  const services = createServices({db, cache, adapters, regions: config.regions, log});
  const vibe = createVibeService({db, cache, adapters, regions: config.regions, log});
  const embed = createTextEmbedder({cache, adapters, log});
  const rooms = createRoomsService({db, cache, adapters, embed, log});
  const companion = createCompanionService({db, cache, adapters, embed, log});
  const graph = createGraphService({db});
  const atmosphere = createAtmosphereService({db, adapters, log});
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
    log,
    close: async () => {
      await rooms.idle();
      await services.idle();
      adapters.stop();
      await cache.close();
      await db.close();
    },
  };
};
