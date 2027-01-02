import {mkdirSync} from 'node:fs';
import type {Config} from '../config';
import {Db, createPgliteDb, createPostgresDb} from './db';

// DATABASE_URL selects a Postgres server. Without it the data is in PGlite:
// in memory for tests, and in a directory for development.
export const openDb = async (config: Config): Promise<Db> => {
  if (config.DATABASE_URL) {
    return createPostgresDb(config.DATABASE_URL);
  }
  if (config.NODE_ENV === 'production') {
    throw new Error('DATABASE_URL is required in production');
  }
  if (config.NODE_ENV === 'test') {
    return createPgliteDb();
  }
  const dataDir = config.PGLITE_DATA_DIR ?? '.data/pglite';
  mkdirSync(dataDir, {recursive: true});
  return createPgliteDb(dataDir);
};
