import {loadConfig} from './config';
import {createContainer} from './container';
import {buildApp} from './http/app';
import {jsonLogger} from './log';

const config = loadConfig();
const container = await createContainer(config, jsonLogger);
const app = buildApp({
  db: container.db,
  cache: container.cache,
  adapters: container.adapters,
  services: container.services,
  vibe: container.vibe,
  rooms: container.rooms,
  companion: container.companion,
  graph: container.graph,
  atmosphere: container.atmosphere,
  adminToken: config.ADMIN_TOKEN,
  log: jsonLogger,
  sessionSecret: config.SESSION_SECRET,
  regions: config.regions,
  flagsOn: config.flagsOn,
});

const shutdown = async (): Promise<void> => {
  await app.close();
  await container.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({port: config.PORT, host: '0.0.0.0'});
jsonLogger.info('server started', {
  port: config.PORT,
  db: container.db.driver,
  cache: config.REDIS_URL ? 'redis' : 'memory',
  adapters: Object.fromEntries(
    container.adapters.health().adapters.map(adapter => [adapter.name, adapter.state]),
  ),
});
