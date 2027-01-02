import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
import pg from 'pg';

// The part of a Postgres client that the server needs. Two drivers have it:
// `pg` for a Postgres server, and PGlite, which is Postgres in the process,
// for development and tests with no install.
export interface Db {
  driver: 'postgres' | 'pglite';
  query: <Row = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<Row[]>;
  // Runs statements with no parameters, such as a migration.
  exec: (sql: string) => Promise<void>;
  transaction: <T>(run: (db: Pick<Db, 'query'>) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
}

export const createPostgresDb = (connectionString: string, poolSize = 10): Db => {
  const pool = new pg.Pool({connectionString, max: poolSize});
  return {
    driver: 'postgres',
    query: async <Row>(sql: string, params: unknown[] = []) =>
      (await pool.query(sql, params)).rows as Row[],
    exec: async sql => {
      await pool.query(sql);
    },
    transaction: async run => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await run({
          query: async <Row>(sql: string, params: unknown[] = []) =>
            (
              await client.query(sql, params)
            ).rows as Row[],
        });
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
};

// With no directory, the data is in memory and ends with the process.
export const createPgliteDb = async (dataDir?: string): Promise<Db> => {
  const lite = await PGlite.create({dataDir, extensions: {vector}});
  return {
    driver: 'pglite',
    query: async <Row>(sql: string, params: unknown[] = []) =>
      (await lite.query<Row>(sql, params)).rows,
    exec: async sql => {
      await lite.exec(sql);
    },
    transaction: run =>
      lite.transaction(tx =>
        run({
          query: async <Row>(sql: string, params: unknown[] = []) =>
            (await tx.query<Row>(sql, params)).rows,
        }),
      ),
    close: () => lite.close(),
  };
};

// A vector as the text that the `vector` type reads.
export const toVector = (values: number[]): string => `[${values.join(',')}]`;
