import {z} from '@cinema/contracts';
import type {Ratings} from '@cinema/contracts';
import {parseScore} from '../domain/ratings';
import {ProviderError} from '../resilience/errors';
import type {ProviderGuard} from '../resilience/guard';
import {fetchJson, parseWith} from './http';

const PROVIDER = 'omdb';
export const OMDB_BASE = 'https://www.omdbapi.com';
const DAY = 24 * 60 * 60 * 1000;

const TitleSchema = z.object({
  Response: z.string(),
  Error: z.string().optional(),
  imdbRating: z.string().optional(),
  Metascore: z.string().optional(),
  Ratings: z.array(z.object({Source: z.string(), Value: z.string()})).default([]),
});

export type OmdbRatings = Pick<Ratings, 'imdb' | 'tomatometer' | 'metascore'>;

export interface OmdbAdapter {
  // Null when OMDb does not know the title.
  ratings: (imdbId: string) => Promise<OmdbRatings | null>;
}

export const createOmdbAdapter = (guard: ProviderGuard, apiKey: string): OmdbAdapter => ({
  ratings: async imdbId => {
    const {value} = await guard.cached(
      {key: `ratings:${imdbId}`, freshMs: 7 * DAY, staleMs: 30 * DAY},
      async () => {
        const title = parseWith(
          PROVIDER,
          TitleSchema,
          await fetchJson(
            `${OMDB_BASE}/?i=${encodeURIComponent(imdbId)}&apikey=${encodeURIComponent(apiKey)}`,
            {provider: PROVIDER},
          ),
        );
        if (title.Response !== 'True') {
          // OMDb answers 200 for a key that is wrong and for a limit that is reached.
          if (/key|limit/i.test(title.Error ?? '')) {
            throw new ProviderError(PROVIDER, 'http', title.Error ?? 'refused', 429);
          }
          return null;
        }
        const tomato = title.Ratings.find(rating => rating.Source === 'Rotten Tomatoes');
        return {
          imdb: parseScore(title.imdbRating),
          tomatometer: parseScore(tomato?.Value),
          metascore: parseScore(title.Metascore),
        };
      },
    );
    return value;
  },
});
