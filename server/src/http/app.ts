import {
  AdapterHealthSchema,
  AlertRequestSchema,
  AlertsSchema,
  AtmosphereSchema,
  CompanionInfoSchema,
  CreateRoomRequestSchema,
  CreateRoomResponseSchema,
  GraphNeighbourhoodSchema,
  GraphNodeTypeSchema,
  GraphPathSchema,
  GraphSearchSchema,
  GuestSessionRequestSchema,
  ROOM_MAX_PARTICIPANTS,
  RoomSummarySchema,
  TasteRequestSchema,
  TasteSchema,
  TelemetryBatchSchema,
  EnrichedMovieSchema,
  FLAG_NAMES,
  FlagName,
  FlagsSchema,
  MoodsResponseSchema,
  RecapSchema,
  SessionRequestSchema,
  SessionSchema,
  ShowtimesResponseSchema,
  VibeParseRequestSchema,
  VibeParsedSchema,
  VibeSearchRequestSchema,
  VibeSearchResponseSchema,
  z,
} from '@cinema/contracts';
import type {ErrorBody} from '@cinema/contracts';
import websocket from '@fastify/websocket';
import Fastify, {FastifyInstance, FastifyReply, FastifyRequest} from 'fastify';
import {randomBytes, timingSafeEqual} from 'node:crypto';
import type {Adapters} from '../adapters/registry';
import type {CompanionService} from '../ai/companion';
import type {AtmosphereService} from '../atmosphere';
import type {Cache} from '../cache/cache';
import type {Db} from '../db/db';
import * as repo from '../db/repo';
import type {Logger} from '../log';
import {RECAP_LOCALE} from '../pipeline/enrich';
import {ProviderError} from '../resilience/errors';
import {GraphService, isNodeKey} from '../graph';
import {RoomError, RoomsService} from '../rooms';
import type {Services} from '../services';
import type {VibeService} from '../vibe';
import {SESSION_TTL_SECONDS, issueToken, verifyToken} from './auth';
import {registerSocket} from './ws';

export interface AppDeps {
  db: Db;
  cache: Cache;
  adapters: Adapters;
  services: Services;
  vibe: VibeService;
  rooms: RoomsService;
  companion: CompanionService;
  graph: GraphService;
  atmosphere: AtmosphereService;
  // The value of the header x-admin-token for /v1/health/metrics. Without
  // it, that route does not exist.
  adminToken?: string;
  log: Logger;
  sessionSecret: string;
  regions: string[];
  flagsOn: string[];
  now?: () => number;
}

const FLAGS_TTL_SECONDS = 15 * 60;
// The requests of one principal in one minute.
const PRINCIPAL_LIMIT = 120;
// The sign-ins from one address in one minute.
const SESSION_LIMIT = 10;

class HttpProblem extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly retryable = false,
    public readonly retryAfterMs?: number,
  ) {
    super(message);
  }
}

const errorBody = (problem: HttpProblem): ErrorBody => ({
  error: {
    code: problem.code,
    message: problem.message,
    retryable: problem.retryable,
    ...(problem.retryAfterMs === undefined ? {} : {retryAfterMs: problem.retryAfterMs}),
  },
});

const MovieParams = z.object({id: z.coerce.number().int().positive()});
const RegionQuery = z.object({
  region: z
    .string()
    .regex(/^[A-Za-z]{2}$/)
    .optional(),
});
const ShowtimesQuery = z.object({
  movieId: z.coerce.number().int().positive(),
  cityId: z.string().min(1).max(16),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

declare module 'fastify' {
  interface FastifyRequest {
    principalId?: string;
  }
}

export const buildApp = (deps: AppDeps): FastifyInstance => {
  const {db, cache, adapters, services, log} = deps;
  const now = deps.now ?? Date.now;
  const app = Fastify({logger: false, bodyLimit: 64 * 1024});
  app.register(websocket, {options: {maxPayload: 8 * 1024}});
  app.register(async sockets => {
    registerSocket(sockets, {
      rooms: deps.rooms,
      companion: deps.companion,
      log,
      sessionSecret: deps.sessionSecret,
      flagsOn: deps.flagsOn,
      now,
    });
  });

  const parse = <Schema extends z.ZodType>(schema: Schema, value: unknown): z.infer<Schema> => {
    const result = schema.safeParse(value);
    if (!result.success) {
      const issue = result.error.issues[0];
      throw new HttpProblem(
        400,
        'invalid_request',
        `${issue?.path.join('.') || 'request'}: ${issue?.message ?? 'not valid'}`,
      );
    }
    return result.data;
  };

  // A response that does not match its contract is a bug of the server, and
  // it must not reach the app.
  const send = <Schema extends z.ZodType>(
    reply: FastifyReply,
    schema: Schema,
    body: z.input<Schema>,
  ) => reply.send(schema.parse(body));

  const limit = async (key: string, max: number): Promise<void> => {
    const minute = Math.floor(now() / 60_000);
    let used: number;
    try {
      used = await cache.incr(`rl:${key}:${minute}`, 1, 120_000);
    } catch (error) {
      // A cache that fails must not stop each request.
      log.warn('rate limit not counted', {error: String(error)});
      return;
    }
    if (used > max) {
      throw new HttpProblem(
        429,
        'rate_limited',
        'Too many requests',
        true,
        (minute + 1) * 60_000 - now(),
      );
    }
  };

  const requireSession = async (request: FastifyRequest): Promise<void> => {
    const header = request.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const payload = verifyToken(token, deps.sessionSecret, Math.floor(now() / 1000));
    if (!payload) {
      throw new HttpProblem(401, 'unauthorized', 'A session token is required');
    }
    // The token of a guest opens its room, and no other route.
    if (payload.room !== undefined) {
      const roomId = (request.params as {roomId?: string}).roomId;
      if (request.routeOptions.url !== '/v1/rooms/:roomId' || roomId !== payload.room) {
        throw new HttpProblem(403, 'guest_not_allowed', 'Sign in to use this');
      }
    }
    request.principalId = payload.sub;
    await limit(`principal:${payload.sub}`, PRINCIPAL_LIMIT);
  };

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof HttpProblem) {
      if (error.retryAfterMs !== undefined) {
        reply.header('retry-after', Math.ceil(error.retryAfterMs / 1000));
      }
      return reply.status(error.status).send(errorBody(error));
    }
    if (error instanceof RoomError) {
      const status =
        error.code === 'room_not_found' ? 404 : error.code === 'rate_limited' ? 429 : 409;
      return reply
        .status(status)
        .send(errorBody(new HttpProblem(status, error.code, error.message)));
    }
    if (error instanceof ProviderError) {
      const problem = new HttpProblem(
        error.reason === 'rate-limited' || error.reason === 'quota' ? 429 : 502,
        `provider_${error.reason.replace('-', '_')}`,
        `The provider ${error.provider} is not available`,
        error.retryable,
      );
      return reply.status(problem.status).send(errorBody(problem));
    }
    const status = (error as {statusCode?: number}).statusCode;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return reply
        .status(status)
        .send(errorBody(new HttpProblem(status, 'invalid_request', 'The request is not valid')));
    }
    log.error('request failed', {error: String(error)});
    return reply
      .status(500)
      .send(errorBody(new HttpProblem(500, 'internal', 'The server failed', true)));
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.status(404).send(errorBody(new HttpProblem(404, 'not_found', 'No such route'))),
  );

  app.get('/v1/health', async () => {
    await db.query('SELECT 1');
    return {ok: true, db: db.driver};
  });

  app.get('/v1/health/adapters', async (_request, reply) =>
    send(reply, AdapterHealthSchema, adapters.health()),
  );

  // Exchanges a TMDB user token for a session of the server. The server asks
  // TMDB for the account of the token, and does not keep the token.
  app.post('/v1/session', async (request, reply) => {
    await limit(`session:${request.ip}`, SESSION_LIMIT);
    const {tmdbAccessToken} = parse(SessionRequestSchema, request.body);
    let accountId: number;
    try {
      accountId = (await adapters.tmdb.account(tmdbAccessToken)).id;
    } catch (error) {
      if (error instanceof ProviderError && error.status === 401) {
        throw new HttpProblem(401, 'unauthorized', 'TMDB did not accept the token');
      }
      throw error;
    }
    const principalId = await repo.upsertPrincipal(db, String(accountId));
    const exp = Math.floor(now() / 1000) + SESSION_TTL_SECONDS;
    return send(reply, SessionSchema, {
      token: issueToken({sub: principalId, exp}, deps.sessionSecret),
      principalId,
      expiresAt: new Date(exp * 1000).toISOString(),
    });
  });

  // A guest opens a room link with no account. The token is for that room
  // only, and it ends with the room.
  app.post('/v1/session/guest', async (request, reply) => {
    if (!deps.flagsOn.includes('group_consensus')) {
      throw new HttpProblem(404, 'feature_off', 'The feature group_consensus is off');
    }
    await limit(`guest:${request.ip}`, SESSION_LIMIT);
    const {roomId} = parse(GuestSessionRequestSchema, request.body);
    const room = deps.rooms.summary(roomId);
    if (!room || room.status === 'expired') {
      throw new HttpProblem(404, 'room_not_found', 'No such room');
    }
    const principalId = `guest:${randomBytes(9).toString('base64url')}`;
    const exp = Math.floor(room.expiresAt / 1000);
    return send(reply, SessionSchema, {
      token: issueToken({sub: principalId, exp, room: roomId}, deps.sessionSecret),
      principalId,
      expiresAt: new Date(exp * 1000).toISOString(),
    });
  });

  // The numbers of Phase 4: the cost and the failures of the model, the
  // rooms, and the events of the app.
  app.get('/v1/health/metrics', async (request, reply) => {
    const given = Buffer.from(String(request.headers['x-admin-token'] ?? ''));
    const wanted = Buffer.from(deps.adminToken ?? '');
    if (wanted.length === 0 || given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
      throw new HttpProblem(404, 'not_found', 'No such route');
    }
    const llm = await db.query<Record<string, unknown>>(
      `SELECT feature, count(*)::int AS calls,
              count(*) FILTER (WHERE outcome <> 'ok')::int AS fallbacks,
              sum(input_tokens)::int AS input_tokens, sum(output_tokens)::int AS output_tokens,
              percentile_cont(0.5) WITHIN GROUP (ORDER BY latency_ms)::int AS p50_ms,
              percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms)::int AS p95_ms
       FROM llm_usage WHERE at > now() - interval '7 days' GROUP BY feature ORDER BY feature`,
    );
    const roomRows = await db.query<{status: string; rooms: number}>(
      `SELECT status, count(*)::int AS rooms FROM consensus_rooms
       WHERE created_at > now() - interval '7 days' GROUP BY status ORDER BY status`,
    );
    const events = await db.query<{name: string; events: number}>(
      `SELECT name, count(*)::int AS events FROM app_events
       WHERE at > now() - interval '7 days' GROUP BY name ORDER BY name`,
    );
    const count = (name: string) => events.find(row => row.name === name)?.events ?? 0;
    const created = roomRows.reduce((sum, row) => sum + row.rooms, 0);
    const ratio = (part: number, whole: number) =>
      whole === 0 ? null : Math.round((part / whole) * 1000) / 1000;
    return reply.send({
      days: 7,
      llm,
      rooms: {
        byStatus: Object.fromEntries(roomRows.map(row => [row.status, row.rooms])),
        completion: ratio(roomRows.find(row => row.status === 'done')?.rooms ?? 0, created),
      },
      events: Object.fromEntries(events.map(row => [row.name, row.events])),
      // The share of the sent searches after which the user opened a result.
      vibeSearchConversion: ratio(count('vibe_result_opened'), count('vibe_search_submitted')),
      adapters: adapters.health().adapters,
    });
  });

  app.register(async secured => {
    secured.addHook('preHandler', requireSession);

    // A feature whose flag is off does not exist for the app. This is the
    // kill switch of the server: it works for an app that has an old flag.
    const requireFlag = (name: FlagName) => async (): Promise<void> => {
      if (!deps.flagsOn.includes(name)) {
        throw new HttpProblem(404, 'feature_off', `The feature ${name} is off`);
      }
    };

    secured.post(
      '/v1/vibe/parse',
      {preHandler: requireFlag('vibe_search')},
      async (request, reply) => {
        const {query, region} = parse(VibeParseRequestSchema, request.body);
        const wanted = region?.toUpperCase();
        return send(
          reply,
          VibeParsedSchema,
          await deps.vibe.parse(
            query,
            wanted && deps.regions.includes(wanted) ? wanted : deps.regions[0] ?? 'IN',
            request.principalId as string,
          ),
        );
      },
    );

    secured.post(
      '/v1/vibe/search',
      {preHandler: requireFlag('vibe_search')},
      async (request, reply) =>
        send(
          reply,
          VibeSearchResponseSchema,
          await deps.vibe.search(parse(VibeSearchRequestSchema, request.body)),
        ),
    );

    secured.get(
      '/v1/vibe/moods',
      {preHandler: requireFlag('vibe_search')},
      async (_request, reply) => send(reply, MoodsResponseSchema, await deps.vibe.moods()),
    );

    // ---- Rooms ----
    secured.post(
      '/v1/rooms',
      {preHandler: requireFlag('group_consensus')},
      async (request, reply) => {
        const body = parse(CreateRoomRequestSchema, request.body);
        const wanted = body.region?.toUpperCase();
        const room = await deps.rooms.create(request.principalId as string, {
          cityId: body.cityId,
          providerNames: body.providerNames,
          region: wanted && deps.regions.includes(wanted) ? wanted : deps.regions[0] ?? 'IN',
        });
        return send(reply, CreateRoomResponseSchema, {
          roomId: room.roomId,
          joinUrl: `rn-movie-app://room/${room.roomId}`,
          expiresAt: new Date(room.expiresAt).toISOString(),
        });
      },
    );

    secured.get(
      '/v1/rooms/:roomId',
      {preHandler: requireFlag('group_consensus')},
      async (request, reply) => {
        const {roomId} = request.params as {roomId: string};
        const room = deps.rooms.summary(roomId);
        if (!room) {
          throw new HttpProblem(404, 'room_not_found', 'No such room');
        }
        return send(reply, RoomSummarySchema, {
          roomId,
          status: room.status,
          participants: room.participants,
          isFull: room.participants >= ROOM_MAX_PARTICIPANTS,
          expiresAt: new Date(room.expiresAt).toISOString(),
        });
      },
    );

    // ---- Companion ----
    secured.get(
      '/v1/movies/:id/companion',
      {preHandler: requireFlag('ai_companion')},
      async (request, reply) => {
        const {id} = parse(MovieParams, request.params);
        const info = await deps.companion.info(id);
        if (info.degraded.includes('enrichment')) {
          // The read of the movie page starts the enrichment.
          await services.enrichedMovie(id, deps.regions[0] ?? 'IN');
        }
        return send(reply, CompanionInfoSchema, info);
      },
    );

    // ---- Cinema DNA ----
    secured.get(
      '/v1/graph/node/:type/:id',
      {preHandler: requireFlag('cinema_dna')},
      async (request, reply) => {
        const params = parse(MovieParams.extend({type: GraphNodeTypeSchema}), request.params);
        const node = await deps.graph.node(params.type, params.id);
        if (!node) {
          throw new HttpProblem(404, 'node_not_found', 'The graph does not have this node');
        }
        return send(reply, GraphNeighbourhoodSchema, node);
      },
    );

    secured.get(
      '/v1/graph/path',
      {preHandler: requireFlag('cinema_dna')},
      async (request, reply) => {
        const {from, to} = parse(
          z.object({from: z.string().refine(isNodeKey), to: z.string().refine(isNodeKey)}),
          request.query,
        );
        return send(reply, GraphPathSchema, await deps.graph.path(from, to));
      },
    );

    secured.get(
      '/v1/graph/search',
      {preHandler: requireFlag('cinema_dna')},
      async (request, reply) => {
        const {q} = parse(z.object({q: z.string().max(60)}), request.query);
        return send(reply, GraphSearchSchema, {results: await deps.graph.search(q)});
      },
    );

    secured.post(
      '/v1/graph/taste',
      {preHandler: requireFlag('cinema_dna')},
      async (request, reply) => {
        const {movieIds} = parse(TasteRequestSchema, request.body);
        return send(reply, TasteSchema, await deps.graph.taste(movieIds));
      },
    );

    // ---- Atmosphere ----
    secured.get(
      '/v1/movies/:id/atmosphere',
      {preHandler: requireFlag('atmosphere')},
      async (request, reply) => {
        const {id} = parse(MovieParams, request.params);
        const body = await deps.atmosphere.atmosphere(id);
        if (body === null) {
          await services.enrichedMovie(id, deps.regions[0] ?? 'IN');
          return send(reply, AtmosphereSchema, {
            tmdbId: id,
            tracks: [],
            crossMedia: [],
            degraded: ['enrichment'],
          });
        }
        return send(reply, AtmosphereSchema, body);
      },
    );

    secured.put(
      '/v1/alerts/:id',
      {preHandler: requireFlag('atmosphere')},
      async (request, reply) => {
        const {id} = parse(MovieParams, request.params);
        const region = deps.regions[0] ?? 'IN';
        await deps.atmosphere.setAlert(
          request.principalId as string,
          id,
          region,
          parse(AlertRequestSchema, request.body),
        );
        // The alert needs the title and the providers of the movie.
        await services.enrichedMovie(id, region);
        return send(
          reply,
          AlertsSchema,
          await deps.atmosphere.alerts(request.principalId as string),
        );
      },
    );

    secured.delete(
      '/v1/alerts/:id',
      {preHandler: requireFlag('atmosphere')},
      async (request, reply) => {
        const {id} = parse(MovieParams, request.params);
        await deps.atmosphere.removeAlert(request.principalId as string, id);
        return send(
          reply,
          AlertsSchema,
          await deps.atmosphere.alerts(request.principalId as string),
        );
      },
    );

    secured.get('/v1/alerts', {preHandler: requireFlag('atmosphere')}, async (request, reply) =>
      send(reply, AlertsSchema, await deps.atmosphere.alerts(request.principalId as string)),
    );

    // ---- Telemetry ----
    secured.post('/v1/telemetry', async (request, reply) => {
      const {events} = parse(TelemetryBatchSchema, request.body);
      for (const event of events) {
        await db.query(
          'INSERT INTO app_events (at, principal_id, name, properties) VALUES ($1, $2, $3, $4::jsonb)',
          [
            // A clock of a phone can be wrong, so the time is in limits.
            new Date(
              Math.min(now(), Math.max(event.at, now() - 7 * 24 * 60 * 60 * 1000)),
            ).toISOString(),
            request.principalId,
            event.name,
            JSON.stringify(event.properties),
          ],
        );
      }
      return reply.status(202).send({accepted: events.length});
    });

    secured.get('/v1/flags', async (_request, reply) => {
      const on = new Set(deps.flagsOn);
      const flags = Object.fromEntries(FLAG_NAMES.map(name => [name, on.has(name)])) as Record<
        FlagName,
        boolean
      >;
      return send(reply, FlagsSchema, {flags, ttlSeconds: FLAGS_TTL_SECONDS});
    });

    secured.get('/v1/movies/:id/enriched', async (request, reply) => {
      const {id} = parse(MovieParams, request.params);
      const region = (
        parse(RegionQuery, request.query).region ??
        deps.regions[0] ??
        'IN'
      ).toUpperCase();
      return send(reply, EnrichedMovieSchema, await services.enrichedMovie(id, region));
    });

    secured.get('/v1/movies/:id/recap', async (request, reply) => {
      const {id} = parse(MovieParams, request.params);
      const recap = await repo.getRecap(db, id, RECAP_LOCALE);
      if (!recap) {
        throw new HttpProblem(404, 'no_recap', 'This movie has no recap');
      }
      return send(reply, RecapSchema, recap);
    });

    secured.get('/v1/cities', async () => ({cities: await adapters.showtimes.listCities()}));

    secured.get('/v1/showtimes', async (request, reply) => {
      const {movieId, cityId, date} = parse(ShowtimesQuery, request.query);
      return send(reply, ShowtimesResponseSchema, {
        showtimes: await adapters.showtimes.listShowtimes(movieId, cityId, date),
        source: adapters.showtimes.source,
        degraded: [],
      });
    });

    // The reads of TMDB that the app makes today, with the token of the
    // server. The body is the body of TMDB, so the mappers of the app work
    // with no change.
    secured.get('/v1/catalog/*', async (request, reply) => {
      const path = `/${(request.params as {'*': string})['*']}`;
      const result = await adapters.tmdb.proxy(path, request.query as Record<string, unknown>);
      if (result === null) {
        throw new HttpProblem(404, 'not_found', 'This path of TMDB is not available');
      }
      reply.header('x-cache', result.from);
      return reply.send(result.body);
    });
  });

  return app;
};
