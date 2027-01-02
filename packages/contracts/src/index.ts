// Schemas that the app and the server share. Both sides validate with the
// same schema, so a change here is a change of the contract.
// The server imports `z` from here, so the two packages use one zod instance.
import {z} from 'zod';

export {z};

export const FLAG_NAMES = [
  'bff_enabled',
  'vibe_search',
  'group_consensus',
  'ai_companion',
  'cinema_dna',
  'cinema_dna_trakt',
  'atmosphere',
  'atmosphere_audio',
  'bff_catalog',
] as const;
export type FlagName = (typeof FLAG_NAMES)[number];

export const FlagsSchema = z.object({
  flags: z.record(z.enum(FLAG_NAMES), z.boolean()),
  // The app reads the flags again after this time.
  ttlSeconds: z.number().int().positive(),
});
export type Flags = z.infer<typeof FlagsSchema>;

export const ErrorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    retryable: z.boolean(),
    retryAfterMs: z.number().int().nonnegative().optional(),
  }),
});
export type ErrorBody = z.infer<typeof ErrorBodySchema>;

export const SessionRequestSchema = z.object({
  tmdbAccessToken: z.string().min(1),
});
export const SessionSchema = z.object({
  token: z.string(),
  principalId: z.string(),
  expiresAt: z.string(),
});
export type Session = z.infer<typeof SessionSchema>;

export const AdapterStateSchema = z.enum([
  'live',
  // Fixture data, in development and tests only.
  'mock',
  'open-circuit',
  // No key in production: the sections of this provider do not show.
  'disabled',
]);
export const AdapterHealthSchema = z.object({
  adapters: z.array(
    z.object({
      name: z.string(),
      state: AdapterStateSchema,
      // The keys of .env that make this adapter live.
      requires: z.array(z.string()),
    }),
  ),
});
export type AdapterHealth = z.infer<typeof AdapterHealthSchema>;

export const OfferSchema = z.enum(['flatrate', 'rent', 'buy', 'free', 'ads']);
export const PostCreditsSchema = z.enum(['none', 'mid', 'end', 'both', 'unknown']);

export const RatingsSchema = z.object({
  // Each value is on its source's own scale.
  imdb: z.number().nullable(), // 0-10
  tomatometer: z.number().nullable(), // 0-100
  metascore: z.number().nullable(), // 0-100
  tmdb: z.number().nullable(), // 0-10
});
export type Ratings = z.infer<typeof RatingsSchema>;

export const SwatchSchema = z.object({
  hex: z.string().regex(/^#[0-9a-f]{6}$/),
  weight: z.number().min(0).max(1),
});

export const EnrichedMovieSchema = z.object({
  tmdbId: z.number().int(),
  // 'pending' means that the enrichment of this movie has started. The app
  // shows the page without the optional sections and reads again later.
  status: z.enum(['ready', 'pending']),
  title: z.string().nullable(),
  runtimeMin: z.number().int().nullable(),
  microTropes: z.array(z.string()),
  ratings: RatingsSchema.nullable(),
  // Critics minus audience, -100 to 100. Null when either side has no score.
  divergenceScore: z.number().nullable(),
  postCredits: PostCreditsSchema,
  palette: z.object({mood: z.string(), swatches: z.array(SwatchSchema)}).nullable(),
  providers: z.array(
    z.object({
      providerId: z.number().int(),
      name: z.string().nullable(),
      offer: OfferSchema,
      // Null when the source has no link of that kind.
      links: z.object({
        web: z.string().nullable(),
        ios: z.string().nullable(),
        android: z.string().nullable(),
      }),
      source: z.enum(['tmdb-justwatch', 'watchmode']),
    }),
  ),
  hasRecap: z.boolean(),
  attribution: z.array(z.string()),
  // The names of the providers whose data is not in this response.
  degraded: z.array(z.string()),
});
export type EnrichedMovie = z.infer<typeof EnrichedMovieSchema>;

export const RecapSchema = z.object({
  tmdbId: z.number().int(),
  collectionId: z.number().int(),
  locale: z.string(),
  body: z.string(),
  sources: z.array(z.string()),
});
export type Recap = z.infer<typeof RecapSchema>;

export const CitySchema = z.object({id: z.string(), name: z.string()});
// The same fields as Showtime in src/entities/booking/model/types.ts.
export const ShowtimeSchema = z.object({
  id: z.string(),
  movieId: z.number().int(),
  cinemaId: z.string(),
  cinemaName: z.string(),
  startsAt: z.string(),
  format: z.enum(['2D', '3D', 'IMAX']),
  priceFrom: z.number().int(),
  demand: z.enum(['normal', 'high']),
  availability: z.enum(['available', 'filling', 'soldOut']),
  seating: z.enum(['reserved', 'open']),
});
export type Showtime = z.infer<typeof ShowtimeSchema>;
export const ShowtimesResponseSchema = z.object({
  showtimes: z.array(ShowtimeSchema),
  source: z.enum(['mock', 'live']),
  degraded: z.array(z.string()),
});

// ---- Vibe search ----

export const MOOD_NAMES = [
  'neon-noir',
  'warm-pastel',
  'desaturated-mono',
  'teal-orange',
  'golden-hour',
  'cold-steel',
  'earthy',
  'high-key',
  'low-key',
  'vivid',
] as const;
export const MoodSchema = z.enum(MOOD_NAMES);
export type MoodName = z.infer<typeof MoodSchema>;

export const VIBE_QUERY_MAX = 300;

// The filters that a movie must pass. Null and an empty list mean no filter.
export const VibeFiltersSchema = z.object({
  runtimeMinMin: z.number().int().min(1).max(600).nullable(),
  runtimeMaxMin: z.number().int().min(1).max(600).nullable(),
  yearFrom: z.number().int().min(1880).max(2100).nullable(),
  yearTo: z.number().int().min(1880).max(2100).nullable(),
  // ISO 639-1 codes of the original language.
  languages: z.array(z.string().regex(/^[a-z]{2}$/)).max(8),
  // 'streaming': on a subscription or free service in the region.
  // 'theatres': in theatres now.
  availability: z.enum(['any', 'streaming', 'theatres']),
  // Parts of provider names, in lower case: 'netflix', 'prime'.
  providerNames: z.array(z.string().min(2).max(40)).max(5),
  region: z.string().regex(/^[A-Z]{2}$/),
  mood: MoodSchema.nullable(),
});
export type VibeFilters = z.infer<typeof VibeFiltersSchema>;

export const VibeParseRequestSchema = z.object({
  query: z.string().trim().min(1).max(VIBE_QUERY_MAX),
  region: z.string().regex(/^[A-Za-z]{2}$/).optional(),
});

export const VibeParsedSchema = z.object({
  filters: VibeFiltersSchema,
  // The part of the query that is not a filter, for the similarity search.
  semanticText: z.string().max(VIBE_QUERY_MAX),
  // Micro-tropes of the vocabulary that the query names.
  tropes: z.array(z.string()).max(8),
  // 'rules': the model did not answer in time, or the budget of the day is used.
  parser: z.enum(['llm', 'rules']),
});
export type VibeParsed = z.infer<typeof VibeParsedSchema>;

export const VibeSearchRequestSchema = z.object({
  filters: VibeFiltersSchema,
  semanticText: z.string().max(VIBE_QUERY_MAX).default(''),
  tropes: z.array(z.string().max(40)).max(8).default([]),
  // For 'theatres': the city of the user.
  cityId: z.string().min(1).max(16).optional(),
  cursor: z.string().regex(/^\d{1,5}$/).optional(),
  limit: z.number().int().min(1).max(50).default(20),
});
export type VibeSearchRequest = z.input<typeof VibeSearchRequestSchema>;

export const VibeResultSchema = z.object({
  // The fields of a TMDB list item, so the poster components of the app work.
  tmdbId: z.number().int(),
  title: z.string(),
  overview: z.string(),
  posterPath: z.string().nullable(),
  backdropPath: z.string().nullable(),
  releaseDate: z.string().nullable(),
  rating: z.number(),
  genreIds: z.array(z.number().int()),
  runtimeMin: z.number().int().nullable(),
  mood: z.string().nullable(),
  swatches: z.array(z.string()),
  // The tropes of the query that this movie has.
  matchedTropes: z.array(z.string()),
  microTropes: z.array(z.string()),
  inTheatres: z.boolean(),
  // The names of the services that stream the movie in the region.
  streamingOn: z.array(z.string()),
});
export type VibeResult = z.infer<typeof VibeResultSchema>;

export const VibeSearchResponseSchema = z.object({
  items: z.array(VibeResultSchema),
  nextCursor: z.string().nullable(),
  attribution: z.array(z.string()),
  degraded: z.array(z.string()),
});
export type VibeSearchResponse = z.infer<typeof VibeSearchResponseSchema>;

export const MoodsResponseSchema = z.object({
  moods: z.array(
    z.object({mood: z.string(), count: z.number().int(), swatches: z.array(z.string())}),
  ),
});
export type MoodsResponse = z.infer<typeof MoodsResponseSchema>;

// ---- Group consensus ----

// The vibes that a participant can select in a room.
export const VIBE_CHIPS = [
  'cozy', 'feel-good', 'funny', 'romantic', 'tense', 'scary', 'dark', 'mind-bending',
  'slow-burn', 'fast-paced', 'epic', 'intimate', 'mystery', 'heist', 'coming-of-age',
  'family', 'music-driven', 'rainy-night', 'neon-lit', 'period-piece', 'true-to-life',
  'twisty', 'bittersweet', 'action-packed',
] as const;
export const VibeChipSchema = z.enum(VIBE_CHIPS);
export type VibeChip = z.infer<typeof VibeChipSchema>;

export const ROOM_MAX_PARTICIPANTS = 8;
export const ROOM_MAX_CHIPS = 3;
export const DISPLAY_NAME_MAX = 24;

const DisplayNameSchema = z.string().trim().min(1).max(DISPLAY_NAME_MAX);

export const CreateRoomRequestSchema = z
  .object({
    // The city of the theatres. The room needs a city, a provider, or the two.
    cityId: z.string().min(1).max(16).optional(),
    // Parts of the names of the streaming services of the group: 'netflix'.
    providerNames: z.array(z.string().trim().toLowerCase().min(2).max(40)).max(8).default([]),
    region: z.string().regex(/^[A-Za-z]{2}$/).optional(),
  })
  .refine(room => room.cityId !== undefined || room.providerNames.length > 0, {
    message: 'A room needs a city or a streaming service',
  });
export const CreateRoomResponseSchema = z.object({
  roomId: z.string(),
  joinUrl: z.string(),
  expiresAt: z.string(),
});
export type CreateRoomResponse = z.infer<typeof CreateRoomResponseSchema>;

export const GuestSessionRequestSchema = z.object({roomId: z.string().min(4).max(32)});

export const RoomStatusSchema = z.enum(['lobby', 'voting', 'mediating', 'done', 'expired']);
export const RoomSummarySchema = z.object({
  roomId: z.string(),
  status: RoomStatusSchema,
  participants: z.number().int(),
  isFull: z.boolean(),
  expiresAt: z.string(),
});

export const RoomCardSchema = z.object({
  tmdbId: z.number().int(),
  title: z.string(),
  overview: z.string(),
  posterPath: z.string().nullable(),
  runtimeMin: z.number().int().nullable(),
});
export type RoomCard = z.infer<typeof RoomCardSchema>;

export const RoomPickSchema = RoomCardSchema.extend({
  // Where the group can watch it.
  inTheatres: z.boolean(),
  streamingOn: z.array(z.string()),
  // The fit of the participant with the lowest fit, and the mean, 0 to 1.
  minFit: z.number(),
  meanFit: z.number(),
  rationale: z.string(),
});
export type RoomPick = z.infer<typeof RoomPickSchema>;

export const RoomStateSchema = z.object({
  roomId: z.string(),
  status: RoomStatusSchema,
  // The participant id of the receiver.
  you: z.string(),
  hostId: z.string(),
  participants: z.array(
    z.object({
      id: z.string(),
      displayName: z.string(),
      isGuest: z.boolean(),
      connected: z.boolean(),
      chips: z.array(VibeChipSchema),
      // The cards of the deck that the participant answered.
      swiped: z.number().int(),
    }),
  ),
  deck: z.array(RoomCardSchema),
  // The cards that the receiver answered.
  yourVotes: z.record(z.string(), z.union([z.literal(1), z.literal(-1)])),
  result: z
    .object({
      picks: z.array(RoomPickSchema),
      // 'rules': the model did not write the sentences.
      mediator: z.enum(['llm', 'rules']),
    })
    .nullable(),
  expiresAt: z.string(),
});
export type RoomState = z.infer<typeof RoomStateSchema>;

// ---- Companion ----

export const COMPANION_QUESTION_MAX = 300;

export const CompanionInfoSchema = z.object({
  tmdbId: z.number().int(),
  recap: z.object({body: z.string(), sources: z.array(z.string())}).nullable(),
  postCredits: PostCreditsSchema,
  // Null: no source of scene times exists.
  peeBreaks: z.array(z.object({atMin: z.number().int(), note: z.string()})).nullable(),
  // False: the server has no text to answer questions about this movie.
  canAnswer: z.boolean(),
  degraded: z.array(z.string()),
});
export type CompanionInfo = z.infer<typeof CompanionInfoSchema>;

export const CompanionRefusalSchema = z.enum([
  'spoiler_gate',
  'budget',
  'no_grounding',
  'unsafe_input',
]);
export type CompanionRefusal = z.infer<typeof CompanionRefusalSchema>;

// ---- The socket ----

const id = z.string().min(1).max(64);
export const ClientEventSchema = z.discriminatedUnion('type', [
  // The first message of a socket: the session token. A token in the
  // address of the socket would show in the logs of a proxy.
  z.object({type: z.literal('auth'), token: z.string().min(1).max(2000)}),
  z.object({type: z.literal('room.join'), roomId: id, displayName: DisplayNameSchema}),
  z.object({type: z.literal('room.prefs'), chips: z.array(VibeChipSchema).max(ROOM_MAX_CHIPS)}),
  z.object({
    type: z.literal('room.swipe'),
    tmdbId: z.number().int(),
    verdict: z.union([z.literal(1), z.literal(-1)]),
  }),
  // The host starts the cards, and can end the cards before each one answered.
  z.object({type: z.literal('room.start')}),
  z.object({type: z.literal('room.finish')}),
  z.object({type: z.literal('room.leave')}),
  z.object({
    type: z.literal('companion.ask'),
    askId: id,
    tmdbId: z.number().int().positive(),
    mode: z.enum(['pre', 'post']),
    question: z.string().max(2000),
    // The user says that the movie is seen. Post-show answers need it.
    seen: z.boolean(),
  }),
  z.object({type: z.literal('companion.cancel'), askId: id}),
  z.object({type: z.literal('ping')}),
]);
export type ClientEvent = z.infer<typeof ClientEventSchema>;

export const ServerEventSchema = z.discriminatedUnion('type', [
  // The answer to 'auth'.
  z.object({type: z.literal('ready')}),
  z.object({type: z.literal('room.state'), room: RoomStateSchema}),
  // One sentence of an answer.
  z.object({type: z.literal('companion.delta'), askId: id, text: z.string()}),
  z.object({
    type: z.literal('companion.done'),
    askId: id,
    citations: z.array(z.string()),
    // True: the model did not answer, and the text is the stored synopsis.
    fallback: z.boolean(),
  }),
  z.object({type: z.literal('companion.refused'), askId: id, reason: CompanionRefusalSchema}),
  z.object({type: z.literal('error'), code: z.string(), message: z.string()}),
  z.object({type: z.literal('pong')}),
]);
export type ServerEvent = z.infer<typeof ServerEventSchema>;

// ---- Cinema DNA ----

export const GraphNodeTypeSchema = z.enum(['movie', 'person', 'company']);
export type GraphNodeType = z.infer<typeof GraphNodeTypeSchema>;
export const GraphNodeSchema = z.object({
  // 'movie:9001', 'person:501', 'company:801'
  key: z.string(),
  type: GraphNodeTypeSchema,
  id: z.number().int(),
  label: z.string(),
});
export type GraphNode = z.infer<typeof GraphNodeSchema>;

export const GraphNeighbourhoodSchema = z.object({
  center: GraphNodeSchema,
  neighbours: z.array(
    GraphNodeSchema.extend({
      // 'director', 'dop', ..., or 'company'.
      roles: z.array(z.string()),
      // The place in a square from 0 to 1, with the center at 0.5, 0.5.
      x: z.number(),
      y: z.number(),
    }),
  ),
  truncated: z.boolean(),
});
export type GraphNeighbourhood = z.infer<typeof GraphNeighbourhoodSchema>;

export const GraphPathSchema = z.object({
  // Null: no path of 6 steps or less in the catalogue of the server.
  path: z
    .array(GraphNodeSchema.extend({linkToNext: z.string().nullable()}))
    .nullable(),
});
export type GraphPath = z.infer<typeof GraphPathSchema>;

export const GraphSearchSchema = z.object({results: z.array(GraphNodeSchema)});

export const TasteRequestSchema = z.object({
  movieIds: z.array(z.number().int().positive()).max(200),
});
export const TasteSchema = z.object({
  clusters: z.array(
    z.object({
      person: GraphNodeSchema,
      roles: z.array(z.string()),
      movies: z.array(z.object({tmdbId: z.number().int(), title: z.string()})),
    }),
  ),
  // The movies of the request that the server knows.
  known: z.number().int(),
});
export type Taste = z.infer<typeof TasteSchema>;

// ---- Atmosphere ----

export const AtmosphereSchema = z.object({
  tmdbId: z.number().int(),
  tracks: z.array(
    z.object({
      title: z.string(),
      artist: z.string(),
      previewUrl: z.string().nullable(),
      externalUrl: z.string().nullable(),
    }),
  ),
  crossMedia: z.array(
    z.object({
      kind: z.enum(['book', 'music', 'game']),
      name: z.string(),
      // Why it fits the movie. Null: the model did not write it.
      reason: z.string().nullable(),
    }),
  ),
  degraded: z.array(z.string()),
});
export type Atmosphere = z.infer<typeof AtmosphereSchema>;

export const AlertKindSchema = z.enum(['theatre', 'ott']);
export const AlertRequestSchema = z.object({
  kinds: z.array(AlertKindSchema).min(1).max(2),
  cityId: z.string().min(1).max(16).optional(),
  providerNames: z.array(z.string().trim().toLowerCase().min(2).max(40)).max(8).default([]),
});
export const AlertsSchema = z.object({
  alerts: z.array(
    z.object({
      tmdbId: z.number().int(),
      title: z.string().nullable(),
      kind: AlertKindSchema,
      // Null: the movie is not there yet.
      firedAt: z.string().nullable(),
    }),
  ),
});
export type Alerts = z.infer<typeof AlertsSchema>;

// ---- Telemetry ----

export const TELEMETRY_EVENTS = [
  'vibe_search_submitted',
  'vibe_result_opened',
  'room_created',
  'room_joined',
  'room_result_seen',
  'companion_opened',
  'companion_asked',
  'dna_opened',
  'dna_path_found',
  'atmosphere_link_opened',
  'alert_set',
] as const;
export const TelemetryBatchSchema = z.object({
  events: z
    .array(
      z.object({
        name: z.enum(TELEMETRY_EVENTS),
        at: z.number().int(),
        properties: z.record(z.string(), z.union([z.string().max(80), z.number(), z.boolean()])).default({}),
      }),
    )
    .min(1)
    .max(50),
});
