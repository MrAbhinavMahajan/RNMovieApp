import {z} from '@cinema/contracts';
import type {ProviderGuard} from '../resilience/guard';
import {fetchJson, parseWith} from './http';

const PROVIDER = 'tastedive';
export const TASTEDIVE_BASE = 'https://tastedive.com';
const DAY = 24 * 60 * 60 * 1000;

// TasteDive was not verified in Phase 1: if the API takes new keys, and its
// limits, are open questions. Its documents show the keys in lower case,
// and older answers have them with a capital, so both are read.
const ItemSchema = z
  .object({
    name: z.string().optional(),
    Name: z.string().optional(),
    type: z.string().optional(),
    Type: z.string().optional(),
  })
  .transform(item => ({name: item.name ?? item.Name ?? '', type: item.type ?? item.Type ?? ''}));
const ResponseSchema = z
  .object({
    similar: z.object({results: z.array(ItemSchema).default([])}).optional(),
    Similar: z.object({Results: z.array(ItemSchema).default([])}).optional(),
  })
  .transform(body => body.similar?.results ?? body.Similar?.Results ?? []);

export type CrossMediaKind = 'book' | 'music' | 'game';

export interface CrossMediaItem {
  name: string;
  kind: CrossMediaKind;
}

export interface TasteDiveAdapter {
  similar: (movieTitle: string, kind: CrossMediaKind, limit?: number) => Promise<CrossMediaItem[]>;
}

export const createTasteDiveAdapter = (guard: ProviderGuard, apiKey: string): TasteDiveAdapter => ({
  similar: async (movieTitle, kind, limit = 5) => {
    const {value} = await guard.cached(
      {
        key: `similar:${kind}:${limit}:${movieTitle.toLowerCase()}`,
        freshMs: 30 * DAY,
        staleMs: 90 * DAY,
      },
      async () => {
        const items = parseWith(
          PROVIDER,
          ResponseSchema,
          await fetchJson(
            `${TASTEDIVE_BASE}/api/similar?q=${encodeURIComponent(
              `movie:${movieTitle}`,
            )}&type=${kind}&limit=${limit}&k=${encodeURIComponent(apiKey)}`,
            {provider: PROVIDER},
          ),
        );
        return items
          .filter(item => item.name !== '')
          .map((item): CrossMediaItem => ({name: item.name, kind}));
      },
    );
    return value;
  },
});
