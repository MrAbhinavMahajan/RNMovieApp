import type {EnrichedMovie, Ratings, Recap} from '@cinema/contracts';
import type {CreditRole, PostCredits} from '../domain/credits';
import type {Swatch} from '../domain/palette';
import {Db, toVector} from './db';

type Queryable = Pick<Db, 'query'>;

export interface MovieBase {
  tmdbId: number;
  imdbId: string | null;
  title: string;
  overview: string;
  originalLanguage: string | null;
  releaseDate: string | null;
  runtimeMin: number | null;
  backdropPath: string | null;
  posterPath: string | null;
  voteAverage: number | null;
  genres: number[];
  keywords: string[];
  collectionId: number | null;
  postCredits: PostCredits;
}

export interface PersonRow {
  personId: number;
  name: string;
  profilePath: string | null;
}
export interface CreditRow {
  personId: number;
  role: CreditRole;
  billing: number | null;
}
export interface AvailabilityRow {
  region: string;
  providerId: number;
  providerName: string | null;
  offer: 'flatrate' | 'rent' | 'buy' | 'free' | 'ads';
  webLink: string | null;
  iosLink: string | null;
  androidLink: string | null;
  source: 'tmdb-justwatch' | 'watchmode';
}

// The fields of the pipeline (tropes, ratings, palette) stay as they are:
// each step writes its own fields.
export const upsertMovieBase = async (db: Queryable, movie: MovieBase): Promise<void> => {
  await db.query(
    `INSERT INTO movies_enriched
       (tmdb_id, imdb_id, title, overview, original_language, release_date, runtime_min,
        backdrop_path, genres, keywords, collection_id, post_credits, poster_path, vote_average,
        search_tsv)
     VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8, $9::smallint[], $10::text[], $11, $12, $13, $14,
        setweight(to_tsvector('simple', $3), 'A') ||
        setweight(to_tsvector('simple', array_to_string($10::text[], ' ')), 'B') ||
        setweight(to_tsvector('simple', $4), 'C'))
     ON CONFLICT (tmdb_id) DO UPDATE SET
       imdb_id = EXCLUDED.imdb_id, title = EXCLUDED.title, overview = EXCLUDED.overview,
       original_language = EXCLUDED.original_language, release_date = EXCLUDED.release_date,
       runtime_min = EXCLUDED.runtime_min, backdrop_path = EXCLUDED.backdrop_path,
       genres = EXCLUDED.genres, keywords = EXCLUDED.keywords,
       collection_id = EXCLUDED.collection_id, post_credits = EXCLUDED.post_credits,
       poster_path = EXCLUDED.poster_path, vote_average = EXCLUDED.vote_average,
       search_tsv = EXCLUDED.search_tsv`,
    [
      movie.tmdbId,
      movie.imdbId,
      movie.title,
      movie.overview,
      movie.originalLanguage,
      movie.releaseDate,
      movie.runtimeMin,
      movie.backdropPath,
      movie.genres,
      movie.keywords,
      movie.collectionId,
      movie.postCredits,
      movie.posterPath,
      movie.voteAverage,
    ],
  );
};

export const replaceCredits = async (
  db: Queryable,
  tmdbId: number,
  people: PersonRow[],
  credits: CreditRow[],
): Promise<void> => {
  for (const person of people) {
    await db.query(
      `INSERT INTO people (person_id, name, profile_path) VALUES ($1, $2, $3)
       ON CONFLICT (person_id) DO UPDATE SET name = EXCLUDED.name, profile_path = EXCLUDED.profile_path`,
      [person.personId, person.name, person.profilePath],
    );
  }
  await db.query('DELETE FROM credits WHERE tmdb_id = $1', [tmdbId]);
  for (const credit of credits) {
    await db.query(
      `INSERT INTO credits (tmdb_id, person_id, role, billing) VALUES ($1, $2, $3, $4)
       ON CONFLICT DO NOTHING`,
      [tmdbId, credit.personId, credit.role, credit.billing],
    );
  }
};

export const replaceCompanies = async (
  db: Queryable,
  tmdbId: number,
  companies: {companyId: number; name: string}[],
): Promise<void> => {
  await db.query('DELETE FROM movie_companies WHERE tmdb_id = $1', [tmdbId]);
  for (const company of companies) {
    await db.query(
      `INSERT INTO companies (company_id, name) VALUES ($1, $2)
       ON CONFLICT (company_id) DO UPDATE SET name = EXCLUDED.name`,
      [company.companyId, company.name],
    );
    await db.query(
      'INSERT INTO movie_companies (tmdb_id, company_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [tmdbId, company.companyId],
    );
  }
};

// Replaces the rows of one source, so the rows of the other source stay.
export const replaceAvailability = async (
  db: Queryable,
  tmdbId: number,
  source: AvailabilityRow['source'],
  rows: AvailabilityRow[],
  fetchedAt: Date,
): Promise<void> => {
  await db.query('DELETE FROM watch_availability WHERE tmdb_id = $1 AND source = $2', [
    tmdbId,
    source,
  ]);
  for (const row of rows) {
    await db.query(
      `INSERT INTO watch_availability
         (tmdb_id, region, provider_id, provider_name, offer, web_link, ios_link, android_link, source, fetched_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT DO NOTHING`,
      [
        tmdbId,
        row.region,
        row.providerId,
        row.providerName,
        row.offer,
        row.webLink,
        row.iosLink,
        row.androidLink,
        source,
        fetchedAt.toISOString(),
      ],
    );
  }
};

export const setRatings = (
  db: Queryable,
  tmdbId: number,
  ratings: Ratings,
  divergence: number | null,
) =>
  db.query(
    'UPDATE movies_enriched SET ratings = $2::jsonb, divergence_score = $3 WHERE tmdb_id = $1',
    [tmdbId, JSON.stringify(ratings), divergence],
  );

export const setTropes = (db: Queryable, tmdbId: number, tropes: string[]) =>
  db.query('UPDATE movies_enriched SET micro_tropes = $2::text[] WHERE tmdb_id = $1', [
    tmdbId,
    tropes,
  ]);

export const setPalette = (
  db: Queryable,
  tmdbId: number,
  backdropPath: string,
  swatches: Swatch[],
  mood: string,
  vector: number[],
) =>
  db.query(
    `INSERT INTO color_palettes (tmdb_id, backdrop_path, swatches, mood, mood_vector)
     VALUES ($1, $2, $3::jsonb, $4, $5::vector)
     ON CONFLICT (tmdb_id) DO UPDATE SET backdrop_path = EXCLUDED.backdrop_path,
       swatches = EXCLUDED.swatches, mood = EXCLUDED.mood, mood_vector = EXCLUDED.mood_vector`,
    [tmdbId, backdropPath, JSON.stringify(swatches), mood, toVector(vector)],
  );

export const upsertEmbedding = (
  db: Queryable,
  tmdbId: number,
  kind: 'plot' | 'vibe' | 'reviews',
  model: string,
  embedding: number[],
) =>
  db.query(
    `INSERT INTO embeddings (tmdb_id, kind, model, embedding) VALUES ($1, $2, $3, $4::vector)
     ON CONFLICT (tmdb_id, kind, model) DO UPDATE SET embedding = EXCLUDED.embedding`,
    [tmdbId, kind, model, toVector(embedding)],
  );

export const upsertRecap = (
  db: Queryable,
  recap: {
    collectionId: number;
    beforeTmdbId: number;
    locale: string;
    body: string;
    sources: string[];
  },
) =>
  db.query(
    `INSERT INTO recaps (collection_id, before_tmdb_id, locale, body, sources)
     VALUES ($1, $2, $3, $4, $5::jsonb)
     ON CONFLICT (collection_id, before_tmdb_id, locale) DO UPDATE SET
       body = EXCLUDED.body, sources = EXCLUDED.sources`,
    [
      recap.collectionId,
      recap.beforeTmdbId,
      recap.locale,
      recap.body,
      JSON.stringify(recap.sources),
    ],
  );

export const markEnriched = (
  db: Queryable,
  tmdbId: number,
  degraded: string[],
  pipelineVersion: number,
  at: Date,
) =>
  db.query(
    `UPDATE movies_enriched SET enriched_at = $2, degraded = $3::text[], pipeline_version = $4
     WHERE tmdb_id = $1`,
    [tmdbId, at.toISOString(), degraded, pipelineVersion],
  );

export interface PipelineState {
  pipelineVersion: number;
  enriched: boolean;
  degraded: string[];
  tropes: string[];
}

export const getPipelineState = async (
  db: Queryable,
  tmdbId: number,
): Promise<PipelineState | null> => {
  const [row] = await db.query<{
    pipeline_version: number;
    enriched_at: string | null;
    degraded: string[];
    micro_tropes: string[];
  }>(
    `SELECT pipeline_version, enriched_at, degraded, micro_tropes
     FROM movies_enriched WHERE tmdb_id = $1`,
    [tmdbId],
  );
  return row
    ? {
        pipelineVersion: row.pipeline_version,
        enriched: row.enriched_at !== null,
        degraded: row.degraded,
        tropes: row.micro_tropes,
      }
    : null;
};

export const hasRecap = async (db: Queryable, tmdbId: number, locale: string): Promise<boolean> =>
  (
    await db.query('SELECT 1 FROM recaps WHERE before_tmdb_id = $1 AND locale = $2', [
      tmdbId,
      locale,
    ])
  ).length > 0;

export const getRecap = async (
  db: Queryable,
  tmdbId: number,
  locale: string,
): Promise<Recap | null> => {
  const [row] = await db.query<{collection_id: number; body: string; sources: string[]}>(
    'SELECT collection_id, body, sources FROM recaps WHERE before_tmdb_id = $1 AND locale = $2',
    [tmdbId, locale],
  );
  return row
    ? {tmdbId, collectionId: row.collection_id, locale, body: row.body, sources: row.sources}
    : null;
};

export const recordLlmUsage = (
  db: Queryable,
  usage: {
    feature: string;
    principalId: string | null;
    model: string;
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
    outcome: string;
  },
) =>
  db.query(
    `INSERT INTO llm_usage (feature, principal_id, model, input_tokens, output_tokens, latency_ms, outcome)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      usage.feature,
      usage.principalId,
      usage.model,
      usage.inputTokens,
      usage.outputTokens,
      usage.latencyMs,
      usage.outcome,
    ],
  );

// The model did not answer, and the feature used its fallback. A ledger that
// fails must not fail the fallback.
export const recordLlmFallback = (
  db: Queryable,
  usage: {feature: string; principalId: string | null; model: string; latencyMs: number},
) =>
  recordLlmUsage(db, {...usage, inputTokens: 0, outputTokens: 0, outcome: 'fallback'}).catch(
    () => undefined,
  );

export const upsertPrincipal = async (db: Queryable, tmdbAccountId: string): Promise<string> => {
  const principalId = `tmdb:${tmdbAccountId}`;
  await db.query(
    `INSERT INTO principals (principal_id, tmdb_account_id) VALUES ($1, $2)
     ON CONFLICT (principal_id) DO NOTHING`,
    [principalId, tmdbAccountId],
  );
  return principalId;
};

export const ATTRIBUTION = {
  tmdb: 'This product uses the TMDB API but is not endorsed or certified by TMDB.',
  justwatch: 'Streaming availability data by JustWatch.',
};

// The read model of the movie page. Null: the pipeline did not run for this
// movie.
export const getEnrichedMovie = async (
  db: Queryable,
  tmdbId: number,
  region: string,
): Promise<EnrichedMovie | null> => {
  const [movie] = await db.query<{
    title: string;
    runtime_min: number | null;
    micro_tropes: string[];
    ratings: Ratings | null;
    divergence_score: number | null;
    post_credits: PostCredits;
    degraded: string[];
    enriched_at: string | null;
    swatches: Swatch[] | null;
    mood: string | null;
    has_recap: boolean;
  }>(
    `SELECT m.title, m.runtime_min, m.micro_tropes, m.ratings, m.divergence_score, m.post_credits,
            m.degraded, m.enriched_at, p.swatches, p.mood,
            EXISTS (SELECT 1 FROM recaps r WHERE r.before_tmdb_id = m.tmdb_id) AS has_recap
     FROM movies_enriched m LEFT JOIN color_palettes p ON p.tmdb_id = m.tmdb_id
     WHERE m.tmdb_id = $1`,
    [tmdbId],
  );
  if (!movie || movie.enriched_at === null) {
    return null;
  }
  const providers = await db.query<{
    provider_id: number;
    provider_name: string | null;
    offer: AvailabilityRow['offer'];
    web_link: string | null;
    ios_link: string | null;
    android_link: string | null;
    source: AvailabilityRow['source'];
  }>(
    `SELECT provider_id, provider_name, offer, web_link, ios_link, android_link, source
     FROM watch_availability WHERE tmdb_id = $1 AND region = $2
     ORDER BY offer, provider_id, source`,
    [tmdbId, region],
  );
  // The two sources can name the same provider. Watchmode has the links to
  // the title, so its row shows and the row of TMDB for that provider goes.
  const nameKey = (row: {provider_name: string | null; offer: string}) =>
    `${(row.provider_name ?? '').trim().toLowerCase()}/${row.offer}`;
  const fromWatchmode = new Set(
    providers.filter(row => row.source === 'watchmode' && row.provider_name).map(nameKey),
  );
  const shown = providers.filter(
    row => row.source === 'watchmode' || !fromWatchmode.has(nameKey(row)),
  );
  return {
    tmdbId,
    status: 'ready',
    title: movie.title,
    runtimeMin: movie.runtime_min,
    microTropes: movie.micro_tropes,
    ratings: movie.ratings,
    divergenceScore: movie.divergence_score,
    postCredits: movie.post_credits,
    palette:
      movie.swatches && movie.mood
        ? {
            mood: movie.mood,
            swatches: movie.swatches.map(swatch => ({hex: swatch.hex, weight: swatch.weight})),
          }
        : null,
    providers: shown.map(row => ({
      providerId: row.provider_id,
      name: row.provider_name,
      offer: row.offer,
      links: {web: row.web_link, ios: row.ios_link, android: row.android_link},
      source: row.source,
    })),
    hasRecap: movie.has_recap,
    attribution:
      providers.length > 0 ? [ATTRIBUTION.tmdb, ATTRIBUTION.justwatch] : [ATTRIBUTION.tmdb],
    degraded: movie.degraded,
  };
};

export interface CompanionChunk {
  spoiler: boolean;
  sourceUrl: string;
  label: string;
  body: string;
}

export const replaceCompanionChunks = async (
  db: Db,
  tmdbId: number,
  chunks: (CompanionChunk & {embedding: number[]})[],
): Promise<void> =>
  db.transaction(async tx => {
    await tx.query('DELETE FROM companion_chunks WHERE tmdb_id = $1', [tmdbId]);
    for (const chunk of chunks) {
      await tx.query(
        `INSERT INTO companion_chunks (tmdb_id, spoiler, source_url, label, body, embedding)
         VALUES ($1, $2, $3, $4, $5, $6::vector)`,
        [
          tmdbId,
          chunk.spoiler,
          chunk.sourceUrl,
          chunk.label,
          chunk.body,
          toVector(chunk.embedding),
        ],
      );
    }
  });

export interface CrossMedia {
  kind: 'book' | 'music' | 'game';
  name: string;
  reason: string | null;
}

export const setCrossMedia = (db: Queryable, tmdbId: number, items: CrossMedia[]) =>
  db.query('UPDATE movies_enriched SET cross_media = $2::jsonb WHERE tmdb_id = $1', [
    tmdbId,
    JSON.stringify(items),
  ]);
