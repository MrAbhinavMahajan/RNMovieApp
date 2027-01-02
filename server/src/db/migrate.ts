import {pathToFileURL} from 'node:url';
import {loadConfig} from '../config';
import type {Db} from './db';
import {openDb} from './open';
import {migration001} from './migrations/001_init';
import {migration002} from './migrations/002_list_fields';
import {migration003} from './migrations/003_features';

interface Migration {
  id: string;
  sql: (embeddingDim: number) => string;
}

const MIGRATIONS: Migration[] = [
  {id: '001_init', sql: migration001},
  {id: '002_list_fields', sql: migration002},
  {id: '003_features', sql: migration003},
];

// Runs each migration that the database does not have, in order. Returns
// the ids that ran.
export const migrate = async (db: Db, embeddingDim: number): Promise<string[]> => {
  await db.exec(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       id text PRIMARY KEY,
       embedding_dim integer NOT NULL,
       applied_at timestamptz NOT NULL DEFAULT now()
     )`,
  );
  const applied = await db.query<{id: string; embedding_dim: number}>(
    'SELECT id, embedding_dim FROM schema_migrations',
  );
  const other = applied.find(row => row.embedding_dim !== embeddingDim);
  if (other) {
    // The vector columns have the size of the first run.
    throw new Error(
      `The database has vectors of ${other.embedding_dim} numbers, and EMBEDDINGS_DIM is ${embeddingDim}. ` +
        'Use the first value, or make a new database.',
    );
  }
  const done = new Set(applied.map(row => row.id));
  const ran: string[] = [];
  for (const migration of MIGRATIONS) {
    if (done.has(migration.id)) {
      continue;
    }
    await db.exec(`BEGIN;\n${migration.sql(embeddingDim)}\nCOMMIT;`);
    await db.query('INSERT INTO schema_migrations (id, embedding_dim) VALUES ($1, $2)', [
      migration.id,
      embeddingDim,
    ]);
    ran.push(migration.id);
  }
  return ran;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = loadConfig();
  const db = await openDb(config);
  const ran = await migrate(db, config.EMBEDDINGS_DIM);
  process.stdout.write(`${ran.length ? `Applied: ${ran.join(', ')}` : 'Nothing to apply'}\n`);
  await db.close();
}
