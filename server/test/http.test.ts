import {
  AdapterHealthSchema,
  EnrichedMovieSchema,
  ErrorBodySchema,
  FlagsSchema,
  RecapSchema,
  SessionSchema,
  ShowtimesResponseSchema,
} from '@cinema/contracts';
import {HttpResponse, http} from 'msw';
import {afterEach, describe, expect, it} from 'vitest';
import {issueToken} from '../src/http/auth';
import {TestWorld, createWorld} from './helpers';

let world: TestWorld;
afterEach(() => world?.close());

const get = async (url: string, token?: string) =>
  world.app.inject({
    method: 'GET',
    url,
    headers: token ? {authorization: `Bearer ${token}`} : {},
  });

describe('health', () => {
  it('answers with no session, and names the state of each adapter', async () => {
    world = await createWorld({env: {OMDB_API_KEY: 'k'}});
    expect((await get('/v1/health')).json()).toEqual({ok: true, db: 'pglite'});
    const health = AdapterHealthSchema.parse((await get('/v1/health/adapters')).json());
    expect(health.adapters.find(adapter => adapter.name === 'omdb')).toEqual({
      name: 'omdb',
      state: 'live',
      requires: ['OMDB_API_KEY'],
    });
    expect(health.adapters.map(adapter => adapter.name)).toEqual([
      'tmdb',
      'omdb',
      'watchmode',
      'trakt',
      'tastedive',
      'llm',
      'embeddings',
      'showtimes',
      'music',
    ]);
  });
});

describe('session', () => {
  it('gives a token for a TMDB token that TMDB accepts, and keeps the principal', async () => {
    world = await createWorld();
    const response = await world.app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: {tmdbAccessToken: 'user-token'},
    });
    expect(response.statusCode).toBe(200);
    const session = SessionSchema.parse(response.json());
    expect(session.principalId).toBe('tmdb:42');
    expect((await get('/v1/flags', session.token)).statusCode).toBe(200);
    expect(await world.db.query('SELECT principal_id, tmdb_account_id FROM principals')).toEqual([
      {principal_id: 'tmdb:42', tmdb_account_id: '42'},
    ]);
  });

  it('refuses a token that TMDB refuses, and a request with no token', async () => {
    world = await createWorld();
    const refused = await world.app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: {tmdbAccessToken: 'invalid'},
    });
    expect(refused.statusCode).toBe(401);
    expect(ErrorBodySchema.parse(refused.json()).error.code).toBe('unauthorized');
    const empty = await world.app.inject({method: 'POST', url: '/v1/session', payload: {}});
    expect(empty.statusCode).toBe(400);
    expect(await world.db.query('SELECT 1 FROM principals')).toEqual([]);
  });

  it('answers 502, and not 401, when TMDB is down', async () => {
    world = await createWorld({
      handlers: [
        http.get(
          'https://api.themoviedb.org/3/account',
          () => new HttpResponse(null, {status: 503}),
        ),
      ],
    });
    const response = await world.app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: {tmdbAccessToken: 'user-token'},
    });
    expect(response.statusCode).toBe(502);
    expect(ErrorBodySchema.parse(response.json()).error).toMatchObject({
      code: 'provider_http',
      retryable: true,
    });
  });

  it('limits the sign-ins of one address', async () => {
    world = await createWorld();
    const codes: number[] = [];
    for (let index = 0; index < 11; index++) {
      codes.push(
        (
          await world.app.inject({
            method: 'POST',
            url: '/v1/session',
            payload: {tmdbAccessToken: 'user-token'},
          })
        ).statusCode,
      );
    }
    expect(codes.slice(0, 10).every(code => code === 200)).toBe(true);
    expect(codes[10]).toBe(429);
  });
});

describe('routes with a session', () => {
  it('refuses each one with no token, an ended token, and a forged token', async () => {
    world = await createWorld();
    const ended = issueToken({sub: 'tmdb:42', exp: 1}, world.config.SESSION_SECRET);
    const forged = issueToken({sub: 'tmdb:42', exp: 9_999_999_999}, 'other-secret');
    for (const url of [
      '/v1/flags',
      '/v1/movies/9004/enriched',
      '/v1/movies/9004/recap',
      '/v1/cities',
      '/v1/showtimes?movieId=1&cityId=blr&date=2027-01-02',
      '/v1/catalog/3/movie/popular',
    ]) {
      for (const token of [undefined, ended, forged]) {
        const response = await get(url, token);
        expect([url, response.statusCode]).toEqual([url, 401]);
        expect(ErrorBodySchema.safeParse(response.json()).success).toBe(true);
      }
    }
  });

  it('gives each flag as off, but the flags that the server turns on', async () => {
    world = await createWorld({flagsOn: ['bff_enabled', 'vibe_search', 'not_a_flag']});
    const {flags, ttlSeconds} = FlagsSchema.parse(
      (await get('/v1/flags', await world.signIn())).json(),
    );
    expect(flags).toMatchObject({bff_enabled: true, vibe_search: true, group_consensus: false});
    expect(Object.keys(flags)).not.toContain('not_a_flag');
    expect(ttlSeconds).toBe(900);
  });

  it('answers pending for a new movie, then ready after the enrichment', async () => {
    world = await createWorld();
    const token = await world.signIn();
    const first = EnrichedMovieSchema.parse((await get('/v1/movies/9004/enriched', token)).json());
    expect(first).toMatchObject({status: 'pending', degraded: ['enrichment'], providers: []});
    await world.services.idle();
    const second = EnrichedMovieSchema.parse(
      (await get('/v1/movies/9004/enriched?region=in', token)).json(),
    );
    expect(second).toMatchObject({
      status: 'ready',
      title: 'Rainlight',
      divergenceScore: 16,
      degraded: [],
    });
    expect(second.palette?.mood).toBe('neon-noir');
  });

  it('serves the read model from the cache at the second read', async () => {
    world = await createWorld();
    const token = await world.signIn();
    await get('/v1/movies/9004/enriched', token);
    await world.services.idle();
    await get('/v1/movies/9004/enriched', token);
    await world.db.query("UPDATE movies_enriched SET title = 'Changed'");
    expect((await get('/v1/movies/9004/enriched', token)).json()).toMatchObject({
      title: 'Rainlight',
    });
  });

  it('shows the page without the ratings when OMDb is down, and tries again later only', async () => {
    let omdbCalls = 0;
    world = await createWorld({
      handlers: [
        http.get('https://www.omdbapi.com/', () => {
          omdbCalls += 1;
          return new HttpResponse(null, {status: 500});
        }),
      ],
    });
    const token = await world.signIn();
    await get('/v1/movies/9004/enriched', token);
    await world.services.idle();
    for (let index = 0; index < 3; index++) {
      const response = await get('/v1/movies/9004/enriched', token);
      expect(response.statusCode).toBe(200);
      expect(EnrichedMovieSchema.parse(response.json())).toMatchObject({
        status: 'ready',
        divergenceScore: null,
        degraded: ['omdb'],
      });
      await world.services.idle();
    }
    expect(omdbCalls).toBe(1);
  });

  it('stays pending, with no error, for a movie that TMDB does not have', async () => {
    world = await createWorld();
    const token = await world.signIn();
    for (let index = 0; index < 2; index++) {
      const response = await get('/v1/movies/1/enriched', token);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({status: 'pending'});
      await world.services.idle();
    }
  });

  it('refuses a movie id and a region that are not valid', async () => {
    world = await createWorld();
    const token = await world.signIn();
    for (const url of [
      '/v1/movies/abc/enriched',
      '/v1/movies/0/enriched',
      '/v1/movies/9004/enriched?region=INDIA',
    ]) {
      const response = await get(url, token);
      expect(response.statusCode).toBe(400);
      expect(ErrorBodySchema.parse(response.json()).error.code).toBe('invalid_request');
    }
  });

  it('gives the recap of a sequel, and 404 for a movie with none', async () => {
    world = await createWorld();
    const token = await world.signIn();
    await get('/v1/movies/9003/enriched', token);
    await world.services.idle();
    const recap = RecapSchema.parse((await get('/v1/movies/9003/recap', token)).json());
    expect(recap.collectionId).toBe(7001);
    expect(recap.body).toContain('Meridian: Low Tide (2022)');
    const none = await get('/v1/movies/9004/recap', token);
    expect(none.statusCode).toBe(404);
    expect(none.json()).toMatchObject({error: {code: 'no_recap'}});
  });

  it('gives the showtimes of the mock, with the ids that the app uses', async () => {
    world = await createWorld();
    const token = await world.signIn();
    const body = ShowtimesResponseSchema.parse(
      (await get('/v1/showtimes?movieId=9004&cityId=blr&date=2027-01-02', token)).json(),
    );
    expect(body.source).toBe('mock');
    expect(body.showtimes).toHaveLength(12);
    expect(body.showtimes[1]).toMatchObject({
      id: '9004-blr-2027-01-02-0-1',
      cinemaName: 'Central Cinemas',
      demand: 'high',
      priceFrom: 20000,
    });
    expect(body.showtimes[11]).toMatchObject({seating: 'open'});
    expect(
      (await get('/v1/showtimes?movieId=9004&cityId=nowhere&date=2027-01-02', token)).json(),
    ).toMatchObject({showtimes: []});
    expect(
      (await get('/v1/showtimes?movieId=9004&cityId=blr&date=tomorrow', token)).statusCode,
    ).toBe(400);
    expect((await get('/v1/cities', token)).json().cities).toHaveLength(6);
  });

  it('passes an allowed read of TMDB, and no other path', async () => {
    let seenUrl = '';
    world = await createWorld({
      handlers: [
        http.get('https://api.themoviedb.org/3/search/movie', ({request}) => {
          seenUrl = request.url;
          return undefined;
        }),
      ],
    });
    const token = await world.signIn();
    const response = await get('/v1/catalog/3/search/movie?query=rain&api_key=stolen', token);
    expect(response.statusCode).toBe(200);
    expect(response.headers['x-cache']).toBe('network');
    expect(response.json().results[0].title).toBe('Rainlight');
    expect(seenUrl).toBe('https://api.themoviedb.org/3/search/movie?query=rain');
    expect((await get('/v1/catalog/3/search/movie?query=rain', token)).headers['x-cache']).toBe(
      'fresh',
    );
    for (const path of ['/v1/catalog/3/account', '/v1/catalog/4/list/1', '/v1/catalog/']) {
      expect((await get(path, token)).statusCode).toBe(404);
    }
  });

  it('limits the requests of one principal in one minute', async () => {
    let time = 1_800_000_000_000;
    world = await createWorld({now: () => time});
    const token = await world.signIn();
    for (let index = 0; index < 120; index++) {
      expect((await get('/v1/cities', token)).statusCode).toBe(200);
    }
    const limited = await get('/v1/cities', token);
    expect(limited.statusCode).toBe(429);
    expect(ErrorBodySchema.parse(limited.json()).error).toMatchObject({
      code: 'rate_limited',
      retryable: true,
    });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    time += 60_000;
    expect((await get('/v1/cities', token)).statusCode).toBe(200);
  });

  it('answers an unknown route and a body that is not JSON in the error shape', async () => {
    world = await createWorld();
    const missing = await get('/v1/nothing');
    expect(missing.statusCode).toBe(404);
    expect(ErrorBodySchema.safeParse(missing.json()).success).toBe(true);
    const broken = await world.app.inject({
      method: 'POST',
      url: '/v1/session',
      headers: {'content-type': 'application/json'},
      payload: '{not json',
    });
    expect(broken.statusCode).toBe(400);
    expect(ErrorBodySchema.safeParse(broken.json()).success).toBe(true);
  });
});
