import {HttpResponse, http} from 'msw';
import {afterEach, describe, expect, it} from 'vitest';
import {hashEmbedding} from '../src/adapters/embeddings';
import {toVector} from '../src/db/db';
import {getEnrichedMovie} from '../src/db/repo';
import {migrate} from '../src/db/migrate';
import {PIPELINE_VERSION, enrichMovie} from '../src/pipeline/enrich';
import {runPipeline} from '../src/pipeline/run';
import {TEST_DIM, TestWorld, createWorld} from './helpers';

let world: TestWorld;
afterEach(() => world?.close());

const deps = () => ({
  db: world.db,
  adapters: world.adapters,
  regions: world.config.regions,
  log: world.log,
});

const count = async (table: string, where = 'true', params: unknown[] = []) =>
  Number(
    (
      await world.db.query<{n: string}>(`SELECT count(*) AS n FROM ${table} WHERE ${where}`, params)
    )[0]!.n,
  );

describe('pipeline', () => {
  it('enriches the catalogue of the lists, with no step that failed', async () => {
    world = await createWorld();
    const summary = await runPipeline(deps());
    expect(summary).toEqual({discovered: 8, enriched: 8, skipped: 0, failed: [], degraded: {}});
    expect(await count('movies_enriched', 'enriched_at IS NOT NULL')).toBe(8);
    expect(await count('color_palettes')).toBe(8);
    // plot, vibe and reviews for each movie
    expect(await count('embeddings')).toBe(24);
    // The model ran for 8 tag lists and 2 recaps, and each call is in the ledger.
    expect(await count('llm_usage', "feature = 'tropes' AND outcome = 'ok'")).toBe(8);
    expect(await count('llm_usage', "feature = 'recap'")).toBe(2);
  });

  it('writes the read model of one movie', async () => {
    world = await createWorld();
    await enrichMovie(deps(), 9001);
    const movie = await getEnrichedMovie(world.db, 9001, 'IN');
    expect(movie).toMatchObject({
      tmdbId: 9001,
      status: 'ready',
      title: 'Meridian',
      runtimeMin: 112,
      ratings: {imdb: 7.6, tomatometer: 90, metascore: 81, tmdb: 7.4},
      // Critics (90 + 81) / 2 = 85.5. Audience (76 + 74) / 2 = 75.
      divergenceScore: 10.5,
      postCredits: 'end',
      hasRecap: false,
      degraded: [],
    });
    expect(movie?.palette?.mood).toBe('neon-noir');
    expect(movie?.microTropes).toEqual(['grounded-sci-fi', 'dreamlike']);
    // Netflix is in the two sources, and Apple TV also: the rows of Watchmode
    // show, with the links to the title.
    expect(movie?.providers).toEqual([
      {
        providerId: 8,
        name: 'Netflix',
        offer: 'flatrate',
        links: {
          web: 'https://watch.fixture.invalid/8/9001',
          ios: 'fixture-app-8://title/9001',
          android: 'fixture-app-8://title/9001',
        },
        source: 'watchmode',
      },
      {
        providerId: 2,
        name: 'Apple TV',
        offer: 'rent',
        links: {
          web: 'https://watch.fixture.invalid/2/9001',
          ios: 'fixture-app-2://title/9001',
          android: 'fixture-app-2://title/9001',
        },
        source: 'watchmode',
      },
    ]);
    expect(movie?.attribution).toHaveLength(2);
    expect(await getEnrichedMovie(world.db, 9001, 'US')).toMatchObject({providers: []});
  });

  it('keeps the graph of the credits', async () => {
    world = await createWorld();
    await runPipeline(deps());
    const films = await world.db.query<{tmdb_id: number}>(
      `SELECT c.tmdb_id FROM credits c JOIN people p USING (person_id)
       WHERE p.name = $1 AND c.role = 'dop' ORDER BY 1`,
      ['Mira Solberg'],
    );
    expect(films.map(row => row.tmdb_id)).toEqual([9001, 9002, 9003, 9006]);
    // The director of 9001 also has the screenplay credit: two roles, one person.
    expect(await count('credits', 'tmdb_id = 9001 AND person_id = 501')).toBe(2);
    expect(await count('movie_companies', 'company_id = 801')).toBe(4);
  });

  it('drops the tags that are not in the vocabulary', async () => {
    world = await createWorld();
    await enrichMovie(deps(), 9004);
    const [row] = await world.db.query<{micro_tropes: string[]}>(
      'SELECT micro_tropes FROM movies_enriched WHERE tmdb_id = 9004',
    );
    expect(row?.micro_tropes).toContain('rain-soaked');
    expect(row?.micro_tropes).not.toContain('not-a-trope');
  });

  it('writes a recap of the earlier movies only, for a movie of a collection', async () => {
    world = await createWorld();
    await runPipeline(deps());
    const recaps = await world.db.query<{before_tmdb_id: number; body: string; sources: string[]}>(
      'SELECT before_tmdb_id, body, sources FROM recaps ORDER BY 1',
    );
    // The first movie of the collection has no earlier movie.
    expect(recaps.map(recap => recap.before_tmdb_id)).toEqual([9002, 9003]);
    expect(recaps[0]?.body).toContain('Meridian (2019)');
    expect(recaps[0]?.body).not.toContain('Low Tide');
    expect(recaps[1]?.sources).toEqual([
      'https://www.themoviedb.org/movie/9001',
      'https://www.themoviedb.org/movie/9002',
    ]);
  });

  it('cuts a recap that is longer than the limit', async () => {
    world = await createWorld({
      handlers: [
        http.post('https://api.anthropic.com/v1/messages', () =>
          HttpResponse.json({
            content: [
              {type: 'text', text: JSON.stringify({recap: 'word '.repeat(500), tropes: []})},
            ],
            usage: {input_tokens: 1, output_tokens: 1},
          }),
        ),
      ],
    });
    await enrichMovie(deps(), 9002);
    const [recap] = await world.db.query<{body: string}>('SELECT body FROM recaps');
    expect(recap?.body.split(' ')).toHaveLength(120);
  });

  it('enriches the movie when OMDb fails, with no divergence score', async () => {
    world = await createWorld({
      handlers: [http.get('https://www.omdbapi.com/', () => new HttpResponse(null, {status: 500}))],
    });
    const result = await enrichMovie(deps(), 9004);
    expect(result).toEqual({tmdbId: 9004, outcome: 'enriched', degraded: ['omdb']});
    const movie = await getEnrichedMovie(world.db, 9004, 'IN');
    expect(movie).toMatchObject({
      status: 'ready',
      ratings: {imdb: null, tomatometer: null, metascore: null, tmdb: 7.2},
      divergenceScore: null,
      degraded: ['omdb'],
    });
    expect(movie?.palette).not.toBeNull();
    expect(movie?.microTropes.length).toBeGreaterThan(0);
  });

  it('enriches the movie when the model and the embeddings fail', async () => {
    world = await createWorld({
      handlers: [
        http.post(
          'https://api.anthropic.com/v1/messages',
          () => new HttpResponse(null, {status: 529}),
        ),
        http.post('https://embeddings.mock.invalid/v1/embeddings', () => HttpResponse.error()),
      ],
    });
    const result = await enrichMovie(deps(), 9002);
    expect(result.degraded).toEqual([
      'llm:tropes',
      'embeddings',
      'llm:recap',
      'companion',
      'llm:atmosphere',
    ]);
    expect(await getEnrichedMovie(world.db, 9002, 'IN')).toMatchObject({
      status: 'ready',
      microTropes: [],
      hasRecap: false,
      divergenceScore: 0.5,
    });
  });

  it('keeps the movie when the model gives text that is not JSON', async () => {
    world = await createWorld({
      handlers: [
        http.post('https://api.anthropic.com/v1/messages', () =>
          HttpResponse.json({
            content: [{type: 'text', text: 'I cannot do that.'}],
            usage: {input_tokens: 1, output_tokens: 1},
          }),
        ),
      ],
    });
    expect((await enrichMovie(deps(), 9004)).degraded).toEqual(['llm:tropes', 'llm:atmosphere']);
  });

  it('rejects for a movie that TMDB does not have, and the run goes on', async () => {
    world = await createWorld();
    await expect(enrichMovie(deps(), 1)).rejects.toMatchObject({status: 404});
    const summary = await runPipeline(deps(), {ids: [1, 9004]});
    expect(summary.enriched).toBe(1);
    expect(summary.failed).toEqual([{tmdbId: 1, error: 'ProviderError: tmdb: HTTP 404'}]);
    expect(await count('movies_enriched')).toBe(1);
  });

  it('skips a movie that this version enriched, and runs again with force', async () => {
    world = await createWorld();
    await enrichMovie(deps(), 9004);
    expect((await enrichMovie(deps(), 9004)).outcome).toBe('skipped');
    expect((await enrichMovie(deps(), 9004, {force: true})).outcome).toBe('enriched');
    expect(await count('llm_usage', "feature = 'tropes'")).toBe(2);
    expect(await count('credits', 'tmdb_id = 9004')).toBe(7);
  });

  it('runs again for an older version of the pipeline', async () => {
    world = await createWorld();
    await enrichMovie(deps(), 9004);
    await world.db.query('UPDATE movies_enriched SET pipeline_version = $1', [
      PIPELINE_VERSION - 1,
    ]);
    expect((await enrichMovie(deps(), 9004)).outcome).toBe('enriched');
  });

  it('runs the step that failed again, and does not pay for the tags a second time', async () => {
    let omdbDown = true;
    world = await createWorld({
      handlers: [
        http.get('https://www.omdbapi.com/', () =>
          omdbDown ? new HttpResponse(null, {status: 500}) : undefined,
        ),
      ],
    });
    expect((await enrichMovie(deps(), 9004)).degraded).toEqual(['omdb']);
    omdbDown = false;
    expect(await enrichMovie(deps(), 9004)).toEqual({
      tmdbId: 9004,
      outcome: 'enriched',
      degraded: [],
    });
    expect(await count('llm_usage', "feature = 'tropes'")).toBe(1);
    expect((await getEnrichedMovie(world.db, 9004, 'IN'))?.divergenceScore).toBe(16);
  });

  it('finds the nearest movie for a query vector', async () => {
    world = await createWorld();
    await runPipeline(deps());
    const nearest = await world.db.query<{tmdb_id: number}>(
      `SELECT tmdb_id FROM embeddings WHERE kind = 'plot'
       ORDER BY embedding <=> $1::vector LIMIT 1`,
      [
        toVector(
          hashEmbedding('a stranger and a night clerk in a locked hotel in the rain', TEST_DIM),
        ),
      ],
    );
    expect(nearest[0]?.tmdb_id).toBe(9004);
  });

  it('finds a movie with the text search, with the title before the overview', async () => {
    world = await createWorld();
    await runPipeline(deps());
    const rows = await world.db.query<{tmdb_id: number}>(
      `SELECT tmdb_id FROM movies_enriched, to_tsquery('simple', $1) q
       WHERE search_tsv @@ q ORDER BY ts_rank(search_tsv, q) DESC`,
      ['meridian'],
    );
    expect(rows.map(row => row.tmdb_id).sort()).toEqual([9001, 9002, 9003]);
  });
});

describe('migrations', () => {
  it('runs one time, and refuses a different size of the vectors', async () => {
    world = await createWorld();
    expect(await migrate(world.db, TEST_DIM)).toEqual([]);
    await expect(migrate(world.db, TEST_DIM * 2)).rejects.toThrow('EMBEDDINGS_DIM');
  });
});
