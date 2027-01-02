import {
  AlertsSchema,
  AtmosphereSchema,
  CompanionInfoSchema,
  GraphNeighbourhoodSchema,
  GraphPathSchema,
  GraphSearchSchema,
  TasteSchema,
} from '@cinema/contracts';
import {HttpResponse, http} from 'msw';
import {afterEach, describe, expect, it} from 'vitest';
import {keepGrounded} from '../src/ai/companion';
import {Adjacency, link, radialLayout, shortestPath} from '../src/domain/graph';
import {keepCurated} from '../src/pipeline/enrich';
import {runPipeline} from '../src/pipeline/run';
import {TestWorld, createWorld} from './helpers';
import {TestSocket, openSocket} from './socket';

const LLM_URL = 'https://api.anthropic.com/v1/messages';
const ALL_FLAGS = ['ai_companion', 'cinema_dna', 'atmosphere'];

let world: TestWorld | undefined;
let token: string;
let sockets: TestSocket[] = [];
afterEach(async () => {
  sockets.forEach(socket => socket.close());
  sockets = [];
  await world?.close();
  world = undefined;
});

const open = async (options: Parameters<typeof createWorld>[0] = {}) => {
  const created = await createWorld({flagsOn: ALL_FLAGS, ...options});
  world = created;
  await runPipeline({
    db: created.db,
    adapters: created.adapters,
    regions: created.config.regions,
    log: created.log,
  });
  token = await created.signIn();
};
const here = (): TestWorld => world as TestWorld;
const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
  here().app.inject({method, url, payload, headers: {authorization: `Bearer ${token}`}});
const socket = async () => {
  const opened = await openSocket(here(), token);
  sockets.push(opened);
  return opened;
};
// Sends a question, and returns the text of the answer and its end event.
const ask = async (
  ws: TestSocket,
  askId: string,
  body: {tmdbId: number; mode: 'pre' | 'post'; question: string; seen: boolean},
) => {
  ws.send({type: 'companion.ask', askId, ...body});
  const deadline = Date.now() + 12_000;
  for (;;) {
    const event = ws.events.find(
      item =>
        (item.type === 'companion.done' || item.type === 'companion.refused') &&
        item.askId === askId,
    );
    if (event) {
      return {
        event,
        text: ws.events
          .filter(item => item.type === 'companion.delta' && item.askId === askId)
          .map(item => (item as {text: string}).text)
          .join(' '),
      };
    }
    if (Date.now() > deadline) {
      throw new Error(`No answer came for ${askId}`);
    }
    await new Promise(resolve => setTimeout(resolve, 10));
  }
};

describe('graph rules', () => {
  const graph = (): Adjacency => {
    const adjacency: Adjacency = new Map();
    // a - m1 - b - m2 - c, and d alone with m3.
    link(adjacency, 'movie:1', 'person:1');
    link(adjacency, 'movie:1', 'person:2');
    link(adjacency, 'movie:2', 'person:2');
    link(adjacency, 'movie:2', 'person:3');
    link(adjacency, 'movie:3', 'person:4');
    return adjacency;
  };

  it('finds the shortest path, from the two ends', () => {
    expect(shortestPath(graph(), 'person:1', 'person:3')).toEqual([
      'person:1',
      'movie:1',
      'person:2',
      'movie:2',
      'person:3',
    ]);
    expect(shortestPath(graph(), 'person:3', 'movie:1')).toEqual([
      'person:3',
      'movie:2',
      'person:2',
      'movie:1',
    ]);
    expect(shortestPath(graph(), 'person:1', 'person:1')).toEqual(['person:1']);
  });

  it('gives null with no path, for a node that it does not have, and over the limit', () => {
    expect(shortestPath(graph(), 'person:1', 'person:4')).toBeNull();
    expect(shortestPath(graph(), 'person:1', 'person:99')).toBeNull();
    expect(shortestPath(graph(), 'person:1', 'person:3', 3)).toBeNull();
    expect(shortestPath(graph(), 'person:1', 'person:3', 4)).toHaveLength(5);
  });

  it('takes the shorter of two paths', () => {
    const adjacency = graph();
    link(adjacency, 'movie:9', 'person:1');
    link(adjacency, 'movie:9', 'person:3');
    expect(shortestPath(adjacency, 'person:1', 'person:3')).toEqual([
      'person:1',
      'movie:9',
      'person:3',
    ]);
  });

  it('puts each neighbour in the square, at a different place', () => {
    const places = radialLayout(25);
    expect(places).toHaveLength(25);
    expect(
      places.every(place => place.x >= 0 && place.x <= 1 && place.y >= 0 && place.y <= 1),
    ).toBe(true);
    expect(new Set(places.map(place => `${place.x},${place.y}`)).size).toBe(25);
    expect(radialLayout(0)).toEqual([]);
  });
});

describe('cinema dna routes', () => {
  it('gives a movie with its crew before its cast, each with a place', async () => {
    await open();
    const node = GraphNeighbourhoodSchema.parse(
      (await call('GET', '/v1/graph/node/movie/9004')).json(),
    );
    expect(node.center).toEqual({key: 'movie:9004', type: 'movie', id: 9004, label: 'Rainlight'});
    expect(node.neighbours.map(item => [item.label, item.roles.join('+')])).toEqual([
      ['Lin Baptiste', 'director+writer'],
      ['Dev Kaplan', 'dop'],
      ['Kofi Lindqvist', 'composer'],
      ['Sana Whitlock', 'editor'],
      ['Marcus Oyelaran', 'cast'],
      ['Priya Castellan', 'cast'],
      ['Northlight Films', 'company'],
    ]);
    expect(node.truncated).toBe(false);
    const person = GraphNeighbourhoodSchema.parse(
      (await call('GET', '/v1/graph/node/person/511')).json(),
    );
    expect(person.neighbours.map(item => item.id).sort()).toEqual([9001, 9002, 9003, 9006]);
    expect((await call('GET', '/v1/graph/node/movie/1')).statusCode).toBe(404);
    expect((await call('GET', '/v1/graph/node/planet/1')).statusCode).toBe(400);
  });

  it('finds the path between two people, with the role of each link', async () => {
    await open();
    // Elif Varga (545) and Kofi Lindqvist (522) worked on two movies. The
    // path of the same length with the first key is the answer, each time.
    const direct = GraphPathSchema.parse(
      (await call('GET', '/v1/graph/path?from=person:545&to=person:522')).json(),
    );
    expect(direct.path?.map(node => node.label)).toEqual([
      'Elif Varga',
      'The Quiet Orchard',
      'Kofi Lindqvist',
    ]);
    expect(direct.path?.map(node => node.linkToNext)).toEqual(['cast', 'composer', null]);
    const far = GraphPathSchema.parse(
      (await call('GET', '/v1/graph/path?from=movie:9004&to=movie:9001')).json(),
    );
    expect(far.path).toHaveLength(3);
    expect(far.path?.[1]?.type).not.toBe('movie');
    expect(
      GraphPathSchema.parse(
        (await call('GET', '/v1/graph/path?from=movie:9004&to=movie:77')).json(),
      ),
    ).toEqual({path: null});
    expect((await call('GET', '/v1/graph/path?from=movie:9004&to=DROP')).statusCode).toBe(400);
  });

  it('searches people, movies and companies by a part of the name', async () => {
    await open();
    const {results} = GraphSearchSchema.parse(
      (await call('GET', '/v1/graph/search?q=meri')).json(),
    );
    expect(results.map(node => node.label)).toEqual([
      'Meridian',
      'Meridian: Low Tide',
      'Meridian: The Last Map',
    ]);
    expect(
      GraphSearchSchema.parse((await call('GET', '/v1/graph/search?q=sol')).json()).results[0],
    ).toMatchObject({
      key: 'person:511',
      label: 'Mira Solberg',
    });
    expect(
      GraphSearchSchema.parse((await call('GET', '/v1/graph/search?q=x')).json()).results,
    ).toEqual([]);
  });

  it('finds the people behind two or more movies of the user, the crew first', async () => {
    await open();
    const taste = TasteSchema.parse(
      (await call('POST', '/v1/graph/taste', {movieIds: [9001, 9002, 9006, 123456]})).json(),
    );
    expect(taste.known).toBe(3);
    // The cinematographer and the composer made the three movies.
    expect(
      taste.clusters
        .slice(0, 2)
        .map(cluster => [cluster.person.label, cluster.roles, cluster.movies.length]),
    ).toEqual([
      ['Mira Solberg', ['dop'], 3],
      ['Ines Morrow', ['composer'], 3],
    ]);
    expect(taste.clusters.every(cluster => cluster.movies.length >= 2)).toBe(true);
    expect(
      TasteSchema.parse((await call('POST', '/v1/graph/taste', {movieIds: []})).json()),
    ).toEqual({clusters: [], known: 0});
  });
});

describe('companion', () => {
  it('gives the recap, the credits scene, and no scene times', async () => {
    await open();
    const sequel = CompanionInfoSchema.parse(
      (await call('GET', '/v1/movies/9002/companion')).json(),
    );
    expect(sequel).toMatchObject({
      postCredits: 'both',
      peeBreaks: null,
      canAnswer: true,
      degraded: [],
    });
    expect(sequel.recap?.body).toContain('Meridian (2019)');
    const single = CompanionInfoSchema.parse(
      (await call('GET', '/v1/movies/9004/companion')).json(),
    );
    expect(single).toMatchObject({recap: null, postCredits: 'unknown'});
    const unknown = CompanionInfoSchema.parse((await call('GET', '/v1/movies/5/companion')).json());
    expect(unknown).toMatchObject({canAnswer: false, degraded: ['enrichment']});
  });

  it('answers before the show from the texts with no spoiler only', async () => {
    await open();
    const ws = await socket();
    const {event, text} = await ask(ws, 'a1', {
      tmdbId: 9004,
      mode: 'pre',
      question: 'Who is the guest at the end?',
      seen: false,
    });
    expect(event).toMatchObject({
      type: 'companion.done',
      fallback: false,
      citations: ['https://www.themoviedb.org/movie/9004'],
    });
    expect(text).toContain('a night clerk and a stranger search a locked hotel');
    expect(text).not.toContain('is the night clerk');
  });

  it('keeps the end of the movie behind the confirmation of the user', async () => {
    await open();
    const ws = await socket();
    const gated = await ask(ws, 'a1', {
      tmdbId: 9004,
      mode: 'post',
      question: 'Who is the guest at the end?',
      seen: false,
    });
    expect(gated.event).toMatchObject({type: 'companion.refused', reason: 'spoiler_gate'});
    expect(gated.text).toBe('');
    const seen = await ask(ws, 'a2', {
      tmdbId: 9004,
      mode: 'post',
      question: 'Who is the guest who is not on the list in the end?',
      seen: true,
    });
    expect(seen.event.type).toBe('companion.done');
    expect(seen.text).toContain('the guest who is not on the list is the night clerk');
    expect((seen.event as {citations: string[]}).citations).toContain(
      'https://www.themoviedb.org/review/r9004',
    );
  });

  it('refuses an answer of the model that cites nothing that the server gave', async () => {
    expect(
      keepGrounded(
        {
          sentences: [
            {text: 'Yes.', cites: [7]},
            {text: 'No.', cites: [99]},
            {text: 'Maybe.'},
            {text: '', cites: [7]},
          ],
        },
        new Set([7]),
      ),
    ).toEqual([{text: 'Yes.', cites: [7]}]);
    expect(keepGrounded('text', new Set([7]))).toEqual([]);
    await open({
      handlers: [
        http.post(LLM_URL, async ({request}) => {
          const body = (await request.clone().json()) as {messages: {content: string}[]};
          return body.messages[0]?.content.includes('companion_answer')
            ? HttpResponse.json({
                content: [
                  {
                    type: 'text',
                    text: JSON.stringify({
                      sentences: [{text: 'The butler did it.', cites: [424242]}],
                    }),
                  },
                ],
                usage: {input_tokens: 1, output_tokens: 1},
              })
            : undefined;
        }),
      ],
    });
    const {event, text} = await ask(await socket(), 'a1', {
      tmdbId: 9004,
      mode: 'pre',
      question: 'Who did it?',
      seen: false,
    });
    expect(event).toMatchObject({type: 'companion.refused', reason: 'no_grounding'});
    expect(text).toBe('');
  });

  it('gives the stored text when the model fails', async () => {
    let fail = false;
    await open({
      handlers: [
        http.post(LLM_URL, () => (fail ? new HttpResponse(null, {status: 500}) : undefined)),
      ],
    });
    fail = true;
    const {event, text} = await ask(await socket(), 'a1', {
      tmdbId: 9005,
      mode: 'pre',
      question: 'What is it about?',
      seen: false,
    });
    expect(event).toMatchObject({
      type: 'companion.done',
      fallback: true,
      citations: ['https://www.themoviedb.org/movie/9005'],
    });
    expect(text).toContain('Two sisters go back to the family orchard');
  });

  it('refuses a question that is empty or too long, and a movie with no text', async () => {
    await open();
    const ws = await socket();
    expect(
      (await ask(ws, 'a1', {tmdbId: 9004, mode: 'pre', question: ' ', seen: false})).event,
    ).toMatchObject({reason: 'unsafe_input'});
    expect(
      (await ask(ws, 'a2', {tmdbId: 9004, mode: 'pre', question: 'x'.repeat(301), seen: false}))
        .event,
    ).toMatchObject({reason: 'unsafe_input'});
    expect(
      (await ask(ws, 'a3', {tmdbId: 5, mode: 'pre', question: 'What is it about?', seen: false}))
        .event,
    ).toMatchObject({reason: 'no_grounding'});
  });

  it('stops at 30 questions in one day, and writes the cost of each answer', async () => {
    await open();
    const ws = await socket();
    for (let index = 0; index < 30; index++) {
      // More than the message limit of a socket in 10 seconds.
      const sender = index % 15 === 0 && index > 0 ? await socket() : ws;
      const {event} = await ask(sender, `q${index}`, {
        tmdbId: 9004,
        mode: 'pre',
        question: 'What is it about?',
        seen: false,
      });
      expect(event.type).toBe('companion.done');
    }
    const last = await ask(await socket(), 'over', {
      tmdbId: 9004,
      mode: 'pre',
      question: 'What is it about?',
      seen: false,
    });
    expect(last.event).toMatchObject({reason: 'budget'});
    expect(
      await here().db.query(
        "SELECT count(*)::int AS n FROM llm_usage WHERE feature = 'companion' AND principal_id = 'tmdb:42'",
      ),
    ).toEqual([{n: 30}]);
  });
});

describe('atmosphere', () => {
  it('gives the soundtrack and the books, albums and games that TasteDive named', async () => {
    await open();
    const body = AtmosphereSchema.parse((await call('GET', '/v1/movies/9004/atmosphere')).json());
    expect(body.tracks).toHaveLength(3);
    expect(body.tracks[0]).toMatchObject({previewUrl: null});
    // Two of each kind, and not the name that the model invented.
    expect(body.crossMedia.map(item => item.kind)).toEqual([
      'book',
      'book',
      'music',
      'music',
      'game',
      'game',
    ]);
    expect(body.crossMedia.map(item => item.name)).not.toContain('An Invented Book');
    expect(body.crossMedia[0]).toEqual({
      kind: 'book',
      name: 'Fixture book 1 for Rainlight',
      reason: 'Shares the mood of the movie.',
    });
    expect(body.degraded).toEqual([]);
    expect(
      AtmosphereSchema.parse((await call('GET', '/v1/movies/5/atmosphere')).json()),
    ).toMatchObject({
      tracks: [],
      degraded: ['enrichment'],
    });
  });

  it('keeps the names of the candidates only, two for each kind', () => {
    const candidates = [1, 2, 3].map(n => ({kind: 'book' as const, name: `B${n}`}));
    expect(
      keepCurated(
        [
          {kind: 'book', name: 'B2', reason: 'Fits.'},
          {kind: 'book', name: 'B2', reason: 'Again.'},
          {kind: 'game', name: 'B1', reason: 'Wrong kind.'},
          {kind: 'book', name: 'Other', reason: 'Invented.'},
          {kind: 'book', name: 'B1', reason: 'x'.repeat(200)},
          {kind: 'book', name: 'B3', reason: 'Third.'},
        ],
        candidates,
      ),
    ).toEqual([
      {kind: 'book', name: 'B2', reason: 'Fits.'},
      {kind: 'book', name: 'B1', reason: null},
    ]);
    expect(keepCurated('no', candidates)).toEqual([]);
  });

  it('shows the names with no reason when the model fails, and no rail when TasteDive fails', async () => {
    await open({
      handlers: [
        http.post(LLM_URL, async ({request}) => {
          const body = (await request.clone().json()) as {messages: {content: string}[]};
          return body.messages[0]?.content.includes('atmosphere_curate')
            ? new HttpResponse(null, {status: 500})
            : undefined;
        }),
        http.get('https://tastedive.com/api/similar', ({request}) =>
          new URL(request.url).searchParams.get('q')?.includes('Rainlight')
            ? new HttpResponse(null, {status: 503})
            : undefined,
        ),
      ],
    });
    const noModel = AtmosphereSchema.parse(
      (await call('GET', '/v1/movies/9005/atmosphere')).json(),
    );
    expect(noModel.crossMedia).toHaveLength(6);
    expect(noModel.crossMedia.every(item => item.reason === null)).toBe(true);
    expect(noModel.degraded).toEqual(['llm:atmosphere']);
    const noNames = AtmosphereSchema.parse(
      (await call('GET', '/v1/movies/9004/atmosphere')).json(),
    );
    expect(noNames).toMatchObject({crossMedia: [], degraded: ['tastedive']});
    expect(noNames.tracks).toHaveLength(3);
  });

  it('fires an alert when the movie is in theatres or on a service, one time', async () => {
    await open();
    // 9007 is in theatres. 9005 is on Prime Video. 9006 is for rent only.
    await call('PUT', '/v1/alerts/9007', {kinds: ['theatre'], cityId: 'blr'});
    await call('PUT', '/v1/alerts/9005', {kinds: ['ott'], providerNames: ['prime']});
    await call('PUT', '/v1/alerts/9006', {kinds: ['theatre', 'ott']});
    const before = AlertsSchema.parse((await call('GET', '/v1/alerts')).json());
    expect(before.alerts).toHaveLength(4);
    expect(before.alerts.every(alert => alert.firedAt === null)).toBe(true);

    const fired = await here().atmosphere.runAlerts();
    expect(fired.map(alert => [alert.tmdbId, alert.kind]).sort()).toEqual([
      [9005, 'ott'],
      [9007, 'theatre'],
    ]);
    expect(await here().atmosphere.runAlerts()).toEqual([]);
    const after = AlertsSchema.parse((await call('GET', '/v1/alerts')).json());
    expect(
      after.alerts
        .filter(alert => alert.firedAt !== null)
        .map(alert => alert.title)
        .sort(),
    ).toEqual(['Second Monsoon', 'The Quiet Orchard']);

    const left = AlertsSchema.parse((await call('DELETE', '/v1/alerts/9006')).json());
    expect(left.alerts.map(alert => alert.tmdbId).sort()).toEqual([9005, 9007]);
    expect((await call('PUT', '/v1/alerts/9006', {kinds: []})).statusCode).toBe(400);
  });

  it('does not fire a streaming alert for a service that does not have the movie', async () => {
    await open();
    await call('PUT', '/v1/alerts/9005', {kinds: ['ott'], providerNames: ['netflix']});
    expect(await here().atmosphere.runAlerts()).toEqual([]);
  });
});

describe('telemetry and metrics', () => {
  it('saves the events of the app, and gives the numbers to an admin only', async () => {
    await open({flagsOn: [...ALL_FLAGS, 'vibe_search']});
    const now = Date.now();
    const sent = await call('POST', '/v1/telemetry', {
      events: [
        {name: 'vibe_search_submitted', at: now, properties: {parser: 'llm'}},
        {name: 'vibe_search_submitted', at: now},
        {name: 'vibe_result_opened', at: now, properties: {position: 0}},
      ],
    });
    expect(sent.statusCode).toBe(202);
    expect(
      (await call('POST', '/v1/telemetry', {events: [{name: 'made_up_event', at: now}]}))
        .statusCode,
    ).toBe(400);
    await call('POST', '/v1/vibe/parse', {query: 'rain'});

    expect((await here().app.inject({method: 'GET', url: '/v1/health/metrics'})).statusCode).toBe(
      404,
    );
    expect(
      (
        await here().app.inject({
          method: 'GET',
          url: '/v1/health/metrics',
          headers: {'x-admin-token': 'wrong-secret'},
        })
      ).statusCode,
    ).toBe(404);
    const metrics = (
      await here().app.inject({
        method: 'GET',
        url: '/v1/health/metrics',
        headers: {'x-admin-token': 'admin-secret'},
      })
    ).json();
    expect(metrics.events).toEqual({vibe_result_opened: 1, vibe_search_submitted: 2});
    expect(metrics.vibeSearchConversion).toBe(0.5);
    expect(metrics.llm.map((row: {feature: string}) => row.feature)).toEqual([
      'atmosphere',
      'recap',
      'tropes',
      'vibe_parse',
    ]);
    expect(metrics.llm.find((row: {feature: string}) => row.feature === 'tropes')).toMatchObject({
      calls: 8,
      fallbacks: 0,
    });
    expect(metrics.adapters).toHaveLength(9);
  });
});

describe('flags', () => {
  it('each feature answers 404 when its flag is off', async () => {
    world = await createWorld();
    token = await here().signIn();
    for (const [method, url] of [
      ['GET', '/v1/movies/9004/companion'],
      ['GET', '/v1/graph/node/movie/9004'],
      ['GET', '/v1/graph/path?from=movie:1&to=movie:2'],
      ['GET', '/v1/graph/search?q=me'],
      ['POST', '/v1/graph/taste'],
      ['GET', '/v1/movies/9004/atmosphere'],
      ['GET', '/v1/alerts'],
      ['PUT', '/v1/alerts/9004'],
    ] as const) {
      const response = await call(method, url, method === 'GET' ? undefined : {});
      expect([url, response.statusCode, response.json().error.code]).toEqual([
        url,
        404,
        'feature_off',
      ]);
    }
    const ws = await socket();
    ws.send({
      type: 'companion.ask',
      askId: 'a',
      tmdbId: 9004,
      mode: 'pre',
      question: 'What is it?',
      seen: false,
    });
    expect((await ws.next('error')).code).toBe('feature_off');
  });
});
