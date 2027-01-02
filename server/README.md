# Cinema OS server

The backend-for-frontend of the app, and the pipeline that enriches the catalogue. The app uses it for the features whose flag is on. To connect the app, set `BFF_BASE_URL` in the `.env` of the app (for an Android emulator, `http://10.0.2.2:8787`) and put `bff_enabled` and the feature in `FLAGS_ON`.

## Start

```
cd packages/contracts && npm install
cd ../../server && npm install
npm run pipeline        # enriches the catalogue
npm run dev             # http://localhost:8787
```

No key and no install of Postgres or Redis are necessary. With no `.env`:

- Each adapter answers from fixtures: a catalogue of 8 invented movies in `src/adapters/fixtures/`.
- The database is PGlite (Postgres in the process, with pgvector) in `server/.data`.
- The cache is in the memory of the process.

To use a real service, copy `.env.example` to `.env` and set its key. `ADMIN_TOKEN` opens `GET /v1/health/metrics`; without it, that route does not exist. Node reads the file: the scripts start with `--env-file-if-exists=.env`.

```
curl localhost:8787/v1/health/adapters
TOKEN=$(curl -s -X POST localhost:8787/v1/session -H 'content-type: application/json' \
  -d '{"tmdbAccessToken":"any-text-with-fixtures"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -H "authorization: Bearer $TOKEN" 'localhost:8787/v1/movies/9004/enriched?region=IN'
```

## Layout

```
packages/contracts/   Zod schemas that the app and the server share
server/src/
  adapters/           one file for each provider, and fixtures/ for the adapters with no key
  resilience/         token bucket, circuit breaker, stale-while-revalidate guard
  cache/              memory and Redis
  db/                 Postgres and PGlite drivers, migrations, queries
  domain/             pure rules: palette, divergence score, credits, tropes
  pipeline/           Tier 1: the enrichment of one movie, the run, the CLI
  http/               Fastify routes and session tokens
```

## Routes

| Route | Session | Purpose |
| --- | --- | --- |
| `GET /v1/health` | no | The server and the database answer |
| `GET /v1/health/adapters` | no | `live`, `mock`, `open-circuit` or `disabled` for each adapter |
| `POST /v1/session` | no | Exchanges a TMDB user token for a session token of 12 hours |
| `GET /v1/flags` | yes | The feature flags |
| `GET /v1/movies/:id/enriched?region=` | yes | Ratings, divergence score, tropes, palette, providers, credits-scene flag |
| `GET /v1/movies/:id/recap` | yes | The recap of the earlier movies of a collection |
| `POST /v1/vibe/parse` | yes, flag `vibe_search` | A free-text query to filters, tropes and the text for the similarity search |
| `POST /v1/vibe/search` | yes, flag `vibe_search` | The movies that pass the filters, ranked by embeddings, text search and tropes |
| `GET /v1/vibe/moods` | yes, flag `vibe_search` | The visual moods that have a movie |
| `POST /v1/session/guest` | no | A session of a person with no account, for one room only |
| `POST /v1/rooms` | yes, flag `group_consensus` | Starts a room. 10 rooms for each user in an hour |
| `GET /v1/rooms/:roomId` | yes or guest of the room | The status of a room, for the join screen |
| `GET /v1/movies/:id/companion` | yes, flag `ai_companion` | The recap, the credits scene, and if the companion can answer. No model call |
| `GET /v1/graph/node/:type/:id` | yes, flag `cinema_dna` | A movie, person or production house, and up to 30 links with their places in the picture |
| `GET /v1/graph/path?from=&to=` | yes, flag `cinema_dna` | The shortest path of 6 steps or less |
| `GET /v1/graph/search?q=` | yes, flag `cinema_dna` | Movies and people by name |
| `POST /v1/graph/taste` | yes, flag `cinema_dna` | The people who made 2 or more of the given movies |
| `GET /v1/movies/:id/atmosphere` | yes, flag `atmosphere` | The soundtrack, and books, albums and games with a reason |
| `PUT`/`DELETE /v1/alerts/:id`, `GET /v1/alerts` | yes, flag `atmosphere` | The alerts of the user for a movie in theatres or on streaming |
| `POST /v1/telemetry` | yes | Up to 50 events of the app with a name of the fixed list |
| `GET /v1/health/metrics` | header `x-admin-token` | 7 days: model calls, latency and fallbacks by feature, rooms by status, search conversion |
| `GET /v1/ws` | first message | The WebSocket of the rooms and the companion |
| `GET /v1/cities`, `GET /v1/showtimes` | yes | The showtimes of the mock provider |
| `GET /v1/catalog/3/...` | yes | The TMDB reads of the app, with the token of the server |

A route of a feature answers 404 `feature_off` until its flag is in `FLAGS_ON`. `bff_enabled` is the main switch of the app: with it off, the app treats each flag as off.

## Vibe search

The parse runs the model one time for a query (a tool call with a JSON schema, 1.5 seconds at most), keeps the answer for a day, and gives each user 20 parses with the model each day. When the model fails, is slow, or the budget is used, the rules in `src/domain/vibeRules.ts` parse the query, and the response has `parser: "rules"`. Each value of the model is checked: a region, a mood or a trope that the server does not know is dropped.

The search applies the filters in SQL (runtime, years, language, mood, streaming in the region, in theatres), then fuses three ranked lists with reciprocal rank fusion: the cosine distance of the embeddings, the text search, and the tropes that match. With filters only, the order is the rating. "In theatres" is the now-playing list of TMDB, and for a city, the movies of that list that the showtime provider has there.

An error has one shape: `{"error": {"code", "message", "retryable", "retryAfterMs"?}}`.

## WebSocket

`/v1/ws` has no token in its address. The first message is `{"type":"auth","token":"<session token>"}` and the server answers `{"type":"ready"}`. With no valid token in 5 seconds, the server closes the socket (code 4401). A connection can send 40 messages in 10 seconds. Each message is checked against `ClientEventSchema` of the contracts, and each answer has a shape of `ServerEventSchema`.

## Rooms

A host starts a room for a city, streaming services, or the two. Up to 8 people join with the link `rn-movie-app://room/<id>`, and each selects 2 or 3 vibes. The host starts the cards: the movies that the group can watch (in the theatres of the city, or on one of the services), ranked for the vibes of the group. Each person answers each card. When each person who is connected answered, or when the host ends the cards, the server computes the result.

The result is arithmetic, and not the model: the fit of each person for each movie (the vibes, the answers, the tropes), the movies that no other movie beats for each person (the Pareto front), ranked by the fit of the person with the lowest fit. The model writes one sentence for each pick (5 seconds at most, 5 times for each user each day). With no model, a template writes the sentence, and the result has `mediator: "rules"`.

The rooms are in the memory of one process and last 2 hours. A second instance of the server does not see them: see the limits.

## Companion

The recap and the credits scene are stored text: a page view runs no model. A question goes on the WebSocket (`companion.ask`), and the answer comes one sentence at a time.

- Before the show, the model gets the text with no spoilers only (the overview, the facts). After the show, it gets the reviews and the synopsis also, and only when the request says that the user saw the movie. If not, the answer is `refused` with `spoiler_gate`.
- The text of the user and the text of the sources go to the model as data, in marked blocks, and never as instructions.
- Each sentence of the model must name a source of the request. A sentence with no source is dropped. With no sentence left, with a timeout (8 seconds) or with no model, the answer is the stored text that is nearest to the question, with `fallback: true`.
- Each user has 30 questions each day.

## Cinema DNA

The graph has the movies, the people (director, cinematographer, composer, editor, writer, the first cast) and the production houses that the pipeline stored. It is in the memory of the process and is read again after a run of the pipeline. The server computes the places of the nodes, so the app runs no physics.

## Atmosphere and alerts

The soundtrack comes from the music adapter, and the books, albums and games from TasteDive. The pipeline asks the model one time for each movie to keep the items that fit and to write a reason. With no model, the items show with no reason.

`npm run pipeline` checks the alerts at its end: a movie that arrived in the theatres of the city of the alert, or on a streaming service of the region, gets `firedAt`. The app shows it in the Profile tab. The server sends no push notification.

## Adapters

| Adapter | Key | With no key in development | In production with no key |
| --- | --- | --- | --- |
| tmdb | `TMDB_READ_ACCESS_TOKEN` | fixtures | the server does not start |
| omdb | `OMDB_API_KEY` | fixtures | off: no ratings row |
| watchmode | `WATCHMODE_API_KEY` | fixtures | off: the provider list of TMDB shows |
| trakt | `TRAKT_CLIENT_ID`, `TRAKT_CLIENT_SECRET` | fixtures | off |
| tastedive | `TASTEDIVE_API_KEY` | fixtures | off |
| llm | `LLM_API_KEY` | fixtures | off: no tropes and no recap |
| embeddings | `EMBEDDINGS_API_KEY`, `EMBEDDINGS_BASE_URL` | vectors from word hashes | off |
| showtimes | none exists | the mock of the app | the mock of the app |
| music | none exists | fixtures | off |

Fixture data never shows in production: an adapter with no key makes no request, and the response names it in `degraded`.

Each adapter with a key runs behind a rate limit, a circuit breaker (5 failures in 30 seconds open it for 60 seconds), and a cache that serves a stale value while it reads a new one. A request of a user fails at once at the rate limit. The pipeline waits.

## Pipeline

`npm run pipeline -- [--limit 20] [--ids 9001,9004] [--force]`

For each movie of the TMDB lists (trending, now playing, upcoming): the movie and its credits graph, the ratings and the divergence score, the links of Watchmode, the palette of the backdrop and its mood, the micro-tropes, three embeddings, and the recap for a movie of a collection.

- A step that fails does not stop the movie. Its name goes to `degraded`, and the next run tries that step again.
- A movie that the current `PIPELINE_VERSION` enriched with no failed step is skipped.
- A page view of a movie that the pipeline did not see starts its enrichment. The first response has `status: "pending"`.

## Checks

```
npm run check     # typecheck, format, tests
```

The tests need no network and no key. The Redis tests run when `redis-server` is on the machine.

## Known limits

- The shapes of Watchmode, Trakt and TasteDive come from their documents. They were not run with a real key.
- `POST /v1/session` reads `/3/account` with the user token. This was not run against TMDB.
- The Postgres driver is tested over the wire protocol against PGlite, and not against a Postgres server.
- The rate limits are in the memory of one process. With more than one instance, divide each rate by the number of instances.
- The micro-trope vocabulary has 90 tags. The design plans about 300.
- The model calls of the pipeline are single calls, and not the batch API. The cost estimate of the design used batch prices.
- The similarity search reads each row that passes the filters. It does not use the HNSW index, which is right for a catalogue of thousands of movies and not of millions.
- The mock embeddings match words, and not meaning: "rainy" does not find "rain". A real embeddings provider is necessary for a search of real quality.
- The rooms, the budgets of a day and the graph are in the memory of one process. Run one instance, or move the rooms to Redis before a second instance.
- The alerts have no push notification, and the soundtrack has no audio: the app has no package for them, and no music provider is live.
- The import of a Trakt history has an adapter and no route.
- The companion and the mediator were run with the fixture model only. Their prompts were not run with a real model.
