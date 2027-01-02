import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
import {PGLiteSocketServer} from '@electric-sql/pglite-socket';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {hashEmbedding} from '../src/adapters/embeddings';
import {Db, createPostgresDb, toVector} from '../src/db/db';
import {getEnrichedMovie} from '../src/db/repo';
import {runPipeline} from '../src/pipeline/run';
import {TEST_DIM, TestWorld, createWorld} from './helpers';

// The `pg` driver, over the wire protocol of Postgres. The server behind the
// socket is PGlite, so this runs with no Postgres install. It checks the
// driver: the pool, the transactions, and the array, JSON and vector
// parameters. It is not a test against a Postgres server.
const PORT = 15432;

describe('postgres driver', () => {
  let lite: PGlite;
  let server: PGLiteSocketServer;
  let db: Db;
  let world: TestWorld;

  beforeAll(async () => {
    lite = await PGlite.create({extensions: {vector}});
    server = new PGLiteSocketServer({db: lite, port: PORT, host: '127.0.0.1'});
    await server.start();
    // The socket server takes one connection at a time.
    db = createPostgresDb(`postgres://postgres:postgres@127.0.0.1:${PORT}/postgres`, 1);
    world = await createWorld({db});
  });
  afterAll(async () => {
    await world.close();
    await server.stop();
    await lite.close();
  });

  it('reports its driver, and ran the migration', async () => {
    expect(db.driver).toBe('postgres');
    expect(await db.query('SELECT id FROM schema_migrations ORDER BY id')).toEqual([
      {id: '001_init'},
      {id: '002_list_fields'},
      {id: '003_features'},
    ]);
  });

  it('runs the pipeline and reads the same read model as PGlite', async () => {
    const summary = await runPipeline({
      db,
      adapters: world.adapters,
      regions: world.config.regions,
      log: world.log,
    });
    expect(summary).toMatchObject({enriched: 8, failed: [], degraded: {}});
    expect(await getEnrichedMovie(db, 9004, 'IN')).toMatchObject({
      title: 'Rainlight',
      divergenceScore: 16,
      microTropes: expect.arrayContaining(['rain-soaked']),
      ratings: {imdb: 7.3, tomatometer: 93, metascore: 84, tmdb: 7.2},
    });
    const nearest = await db.query<{tmdb_id: number}>(
      `SELECT tmdb_id FROM embeddings WHERE kind = 'plot' ORDER BY embedding <=> $1::vector LIMIT 1`,
      [toVector(hashEmbedding('a night clerk in a locked hotel in the rain', TEST_DIM))],
    );
    expect(nearest[0]?.tmdb_id).toBe(9004);
  });

  it('rolls a transaction back when it fails', async () => {
    await expect(
      db.transaction(async tx => {
        await tx.query("INSERT INTO companies (company_id, name) VALUES (1, 'kept?')");
        throw new Error('stop');
      }),
    ).rejects.toThrow('stop');
    expect(await db.query('SELECT 1 FROM companies WHERE company_id = 1')).toEqual([]);
  });
});
