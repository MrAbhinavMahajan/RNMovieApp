import type {MoodsResponse, VibeParsed, VibeSearchResponse, z} from '@cinema/contracts';
import type {VibeSearchRequestSchema} from '@cinema/contracts';
import type {Adapters} from './adapters/registry';
import {VibeParser, createVibeParser} from './ai/vibeParser';
import type {Cache} from './cache/cache';
import type {Db} from './db/db';
import {ATTRIBUTION} from './db/repo';
import {listMoods, loadVibeResults, rankVibe} from './db/vibeRepo';
import {keepKnownTropes} from './domain/tropes';
import {createTextEmbedder} from './embedText';
import type {Logger} from './log';

type SearchRequest = z.output<typeof VibeSearchRequestSchema>;

const MOODS_TTL_MS = 10 * 60 * 1000;

export interface VibeService {
  parse: VibeParser['parse'];
  search: (request: SearchRequest) => Promise<VibeSearchResponse>;
  moods: () => Promise<MoodsResponse>;
}

export const createVibeService = (deps: {
  db: Db;
  cache: Cache;
  adapters: Adapters;
  regions: string[];
  log: Logger;
  now?: () => number;
}): VibeService => {
  const {db, cache, adapters, log} = deps;
  const now = deps.now ?? Date.now;
  const parser = createVibeParser(deps);

  const vectorOf = createTextEmbedder(deps);

  return {
    parse: parser.parse,

    search: async request => {
      const degraded: string[] = [];
      const tropes = keepKnownTropes(request.tropes);
      const semanticText = request.semanticText.trim();

      // The movies in theatres: the list of TMDB, and for a city, the movies
      // of that list that have a showtime there today.
      let theatreIds: number[] | null = null;
      try {
        theatreIds = await adapters.tmdb.listIds('now_playing');
        if (request.filters.availability === 'theatres' && request.cityId) {
          theatreIds = await adapters.showtimes.nowPlaying(
            request.cityId,
            new Date(now()).toISOString().slice(0, 10),
            theatreIds,
          );
        }
      } catch (error) {
        degraded.push('theatres');
        log.warn('theatre list not read', {error: String(error)});
      }

      let vector: number[] | null = null;
      const text = [semanticText, tropes.join(', ')].filter(Boolean).join('. ');
      if (text !== '') {
        try {
          vector = await vectorOf(text);
        } catch (error) {
          // The text search and the tropes rank the movies with no vector.
          degraded.push('embeddings');
          log.warn('query not embedded', {error: String(error)});
        }
      }

      const ranked = await rankVibe(db, {
        filters: request.filters,
        semanticText,
        vector,
        embeddingModel: adapters.embeddings.model,
        tropes,
        theatreIds,
      });
      const offset = request.cursor === undefined ? 0 : Number(request.cursor);
      const page = ranked.slice(offset, offset + request.limit);
      const items = await loadVibeResults(db, page, request.filters.region, tropes, theatreIds);
      return {
        items,
        nextCursor: offset + request.limit < ranked.length ? String(offset + request.limit) : null,
        attribution: items.some(item => item.streamingOn.length > 0)
          ? [ATTRIBUTION.tmdb, ATTRIBUTION.justwatch]
          : [ATTRIBUTION.tmdb],
        degraded,
      };
    },

    moods: async () => {
      const key = 'vibe:moods';
      try {
        const cached = await cache.get(key);
        if (cached !== null) {
          return JSON.parse(cached) as MoodsResponse;
        }
      } catch (error) {
        log.warn('cache read failed', {key, error: String(error)});
      }
      const body: MoodsResponse = {moods: await listMoods(db)};
      cache.set(key, JSON.stringify(body), MOODS_TTL_MS).catch(() => undefined);
      return body;
    },
  };
};
