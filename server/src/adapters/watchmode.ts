import {z} from '@cinema/contracts';
import type {ProviderGuard} from '../resilience/guard';
import {fetchJson, parseWith} from './http';

const PROVIDER = 'watchmode';
export const WATCHMODE_BASE = 'https://api.watchmode.com';
const DAY = 24 * 60 * 60 * 1000;

// The shape of /v1/title/{id}/sources/ as the Watchmode documents describe
// it. It was not run against Watchmode with a key: check it with the first
// live key. The free plan returns a text in place of each app link.
const SourceSchema = z.object({
  source_id: z.number().int(),
  name: z.string().default(''),
  type: z.string(),
  region: z.string(),
  web_url: z.string().nullish(),
  ios_url: z.string().nullish(),
  android_url: z.string().nullish(),
});

const OFFERS: Record<string, 'flatrate' | 'rent' | 'buy' | 'free'> = {
  sub: 'flatrate',
  rent: 'rent',
  buy: 'buy',
  free: 'free',
};

const linkOrNull = (value: string | null | undefined): string | null =>
  value && /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : null;

export interface WatchSource {
  sourceId: number;
  name: string;
  offer: 'flatrate' | 'rent' | 'buy' | 'free';
  region: string;
  webUrl: string | null;
  iosUrl: string | null;
  androidUrl: string | null;
}

export interface WatchmodeAdapter {
  sources: (tmdbId: number, regions: string[]) => Promise<WatchSource[]>;
}

export const createWatchmodeAdapter = (guard: ProviderGuard, apiKey: string): WatchmodeAdapter => ({
  sources: async (tmdbId, regions) => {
    const {value} = await guard.cached(
      {key: `sources:${tmdbId}:${regions.join(',')}`, freshMs: DAY, staleMs: 30 * DAY},
      async () => {
        const rows = parseWith(
          PROVIDER,
          z.array(SourceSchema),
          await fetchJson(
            `${WATCHMODE_BASE}/v1/title/movie-${tmdbId}/sources/?apiKey=${encodeURIComponent(
              apiKey,
            )}&regions=${encodeURIComponent(regions.join(','))}`,
            {provider: PROVIDER},
          ),
        );
        return rows
          .filter(row => OFFERS[row.type] !== undefined)
          .map(
            (row): WatchSource => ({
              sourceId: row.source_id,
              name: row.name,
              offer: OFFERS[row.type]!,
              region: row.region.toUpperCase(),
              webUrl: linkOrNull(row.web_url),
              iosUrl: linkOrNull(row.ios_url),
              androidUrl: linkOrNull(row.android_url),
            }),
          );
      },
    );
    return value;
  },
});
