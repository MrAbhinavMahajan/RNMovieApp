import type {VibeFilters, VibeResult} from '@cinema/contracts';
import {fuseRanks} from '../domain/fusion';
import type {Swatch} from '../domain/palette';
import {Db, toVector} from './db';

const LIST_SIZE = 100;
// The offers that count as streaming: a rental and a purchase do not.
const STREAMING_OFFERS = "('flatrate', 'free', 'ads')";

export interface VibeQuery {
  filters: VibeFilters;
  semanticText: string;
  // Null: no vector of the text exists, so the similarity list is left out.
  vector: number[] | null;
  embeddingModel: string;
  tropes: string[];
  // The movies in theatres now. Null: not known.
  theatreIds: number[] | null;
}

const escapeLike = (text: string): string => text.replace(/[\\%_]/g, character => `\\${character}`);

// The words of the text as an OR query of the text search.
export const toTsQuery = (text: string): string | null => {
  const words = [...new Set(text.toLowerCase().match(/[a-z0-9]{2,}/g) ?? [])].slice(0, 12);
  return words.length > 0 ? words.join(' | ') : null;
};

// The hard filters, as conditions on `m` (movies_enriched) with parameters
// that start at $1.
const conditions = ({filters, theatreIds}: VibeQuery): {where: string; params: unknown[]} => {
  const params: unknown[] = [];
  const parts = ['m.enriched_at IS NOT NULL'];
  const add = (sql: string, ...values: unknown[]) => {
    let next = sql;
    values.forEach(value => {
      params.push(value);
      next = next.replace('?', `$${params.length}`);
    });
    parts.push(next);
  };
  if (filters.runtimeMinMin !== null) {
    add('m.runtime_min >= ?', filters.runtimeMinMin);
  }
  if (filters.runtimeMaxMin !== null) {
    add('m.runtime_min <= ?', filters.runtimeMaxMin);
  }
  if (filters.yearFrom !== null) {
    add('m.release_date >= make_date(?::int, 1, 1)', filters.yearFrom);
  }
  if (filters.yearTo !== null) {
    add('m.release_date <= make_date(?::int, 12, 31)', filters.yearTo);
  }
  if (filters.languages.length > 0) {
    add('m.original_language = ANY(?::text[])', filters.languages);
  }
  if (filters.mood !== null) {
    add(
      'EXISTS (SELECT 1 FROM color_palettes p WHERE p.tmdb_id = m.tmdb_id AND p.mood = ?)',
      filters.mood,
    );
  }
  // A provider in the query means streaming on that provider.
  if (filters.availability === 'streaming' || filters.providerNames.length > 0) {
    const base = `SELECT 1 FROM watch_availability w WHERE w.tmdb_id = m.tmdb_id
                  AND w.offer IN ${STREAMING_OFFERS} AND w.region = ?`;
    if (filters.providerNames.length > 0) {
      add(
        `EXISTS (${base} AND lower(w.provider_name) LIKE ANY(?::text[]))`,
        filters.region,
        filters.providerNames.map(name => `%${escapeLike(name.toLowerCase())}%`),
      );
    } else {
      add(`EXISTS (${base})`, filters.region);
    }
  }
  if (filters.availability === 'theatres') {
    add('m.tmdb_id = ANY(?::int[])', theatreIds ?? []);
  }
  return {where: parts.join(' AND '), params};
};

const ids = (rows: {tmdb_id: number}[]): number[] => rows.map(row => row.tmdb_id);

// The ids of the movies that pass the filters, the best first. With text or
// tropes, three lists are fused: the similarity of the embeddings, the text
// search, and the tropes that match. With filters only, the order is the
// rating.
export const rankVibe = async (db: Pick<Db, 'query'>, query: VibeQuery): Promise<number[]> => {
  const {where, params} = conditions(query);
  const next = (offset: number) => `$${params.length + offset}`;
  const lists: number[][] = [];

  if (query.vector !== null) {
    lists.push(
      ids(
        await db.query(
          `SELECT e.tmdb_id FROM embeddings e JOIN movies_enriched m ON m.tmdb_id = e.tmdb_id
           WHERE ${where} AND e.model = ${next(1)} AND e.kind IN ('vibe', 'plot')
           GROUP BY e.tmdb_id
           ORDER BY min(e.embedding <=> ${next(2)}::vector), e.tmdb_id
           LIMIT ${LIST_SIZE}`,
          [...params, query.embeddingModel, toVector(query.vector)],
        ),
      ),
    );
  }
  const tsQuery = toTsQuery(query.semanticText);
  if (tsQuery !== null) {
    lists.push(
      ids(
        await db.query(
          `SELECT m.tmdb_id FROM movies_enriched m, to_tsquery('simple', ${next(1)}) q
           WHERE ${where} AND m.search_tsv @@ q
           ORDER BY ts_rank(m.search_tsv, q) DESC, m.tmdb_id
           LIMIT ${LIST_SIZE}`,
          [...params, tsQuery],
        ),
      ),
    );
  }
  if (query.tropes.length > 0) {
    lists.push(
      ids(
        await db.query(
          `SELECT m.tmdb_id FROM movies_enriched m
           WHERE ${where} AND m.micro_tropes && ${next(1)}::text[]
           ORDER BY cardinality(ARRAY(
             SELECT unnest(m.micro_tropes) INTERSECT SELECT unnest(${next(1)}::text[])
           )) DESC, m.tmdb_id
           LIMIT ${LIST_SIZE}`,
          [...params, query.tropes],
        ),
      ),
    );
  }
  if (lists.length > 0) {
    return fuseRanks(lists);
  }
  return ids(
    await db.query(
      `SELECT m.tmdb_id FROM movies_enriched m WHERE ${where}
       ORDER BY m.vote_average DESC NULLS LAST, m.release_date DESC NULLS LAST, m.tmdb_id
       LIMIT ${LIST_SIZE * 2}`,
      params,
    ),
  );
};

// The rows of the ids, in the order of the ids.
export const loadVibeResults = async (
  db: Pick<Db, 'query'>,
  tmdbIds: number[],
  region: string,
  queryTropes: string[],
  theatreIds: number[] | null,
): Promise<VibeResult[]> => {
  if (tmdbIds.length === 0) {
    return [];
  }
  const rows = await db.query<{
    tmdb_id: number;
    title: string;
    overview: string;
    poster_path: string | null;
    backdrop_path: string | null;
    release_date: string | null;
    vote_average: number | null;
    genres: number[];
    runtime_min: number | null;
    micro_tropes: string[];
    mood: string | null;
    swatches: Swatch[] | null;
    streaming_on: string[] | null;
  }>(
    `SELECT m.tmdb_id, m.title, m.overview, m.poster_path, m.backdrop_path,
            m.release_date::text AS release_date, m.vote_average, m.genres, m.runtime_min,
            m.micro_tropes, p.mood, p.swatches,
            (SELECT array_agg(DISTINCT w.provider_name ORDER BY w.provider_name)
             FROM watch_availability w
             WHERE w.tmdb_id = m.tmdb_id AND w.region = $2 AND w.offer IN ${STREAMING_OFFERS}
               AND w.provider_name IS NOT NULL) AS streaming_on
     FROM movies_enriched m LEFT JOIN color_palettes p ON p.tmdb_id = m.tmdb_id
     WHERE m.tmdb_id = ANY($1::int[])`,
    [tmdbIds, region],
  );
  const byId = new Map(rows.map(row => [row.tmdb_id, row]));
  const inTheatres = new Set(theatreIds ?? []);
  const wanted = new Set(queryTropes);
  return tmdbIds.flatMap(id => {
    const row = byId.get(id);
    if (!row) {
      return [];
    }
    return [
      {
        tmdbId: row.tmdb_id,
        title: row.title,
        overview: row.overview,
        posterPath: row.poster_path,
        backdropPath: row.backdrop_path,
        releaseDate: row.release_date,
        rating: row.vote_average ?? 0,
        genreIds: row.genres,
        runtimeMin: row.runtime_min,
        mood: row.mood,
        swatches: (row.swatches ?? []).map(swatch => swatch.hex),
        matchedTropes: row.micro_tropes.filter(tag => wanted.has(tag)),
        microTropes: row.micro_tropes,
        inTheatres: inTheatres.has(row.tmdb_id),
        streamingOn: row.streaming_on ?? [],
      },
    ];
  });
};

// Each mood that has a movie, with the number of its movies and the
// swatches of its newest movie.
export const listMoods = async (
  db: Pick<Db, 'query'>,
): Promise<{mood: string; count: number; swatches: string[]}[]> => {
  const rows = await db.query<{mood: string; count: string | number; swatches: Swatch[]}>(
    `SELECT DISTINCT ON (p.mood) p.mood, p.swatches,
            count(*) OVER (PARTITION BY p.mood) AS count
     FROM color_palettes p JOIN movies_enriched m ON m.tmdb_id = p.tmdb_id
     WHERE m.enriched_at IS NOT NULL
     ORDER BY p.mood, m.release_date DESC NULLS LAST, m.tmdb_id`,
  );
  return rows
    .map(row => ({
      mood: row.mood,
      count: Number(row.count),
      swatches: row.swatches.map(swatch => swatch.hex),
    }))
    .sort((a, b) => b.count - a.count || a.mood.localeCompare(b.mood));
};
