import {z} from '@cinema/contracts';
import type {ProviderGuard} from '../resilience/guard';
import {fetchBytes, fetchJson, parseWith} from './http';

const PROVIDER = 'tmdb';
export const TMDB_BASE = 'https://api.themoviedb.org';
export const TMDB_IMAGE_BASE = 'https://image.tmdb.org';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const nullableText = z
  .string()
  .nullish()
  .transform(value => (value ? value : null));

const ListItemSchema = z.object({id: z.number().int(), title: z.string().default('')});
const PageSchema = z.object({
  page: z.number().int().default(1),
  total_pages: z.number().int().default(1),
  results: z.array(ListItemSchema),
});

const OfferListSchema = z
  .array(
    z.object({
      provider_id: z.number().int(),
      provider_name: z.string().nullish(),
    }),
  )
  .default([]);

const DetailsSchema = z.object({
  id: z.number().int(),
  title: z.string().default(''),
  overview: z.string().default(''),
  runtime: z.number().int().nullish(),
  release_date: nullableText,
  original_language: nullableText,
  backdrop_path: nullableText,
  poster_path: nullableText,
  vote_average: z.number().nullish(),
  vote_count: z.number().int().nullish(),
  imdb_id: nullableText,
  genres: z.array(z.object({id: z.number().int(), name: z.string()})).default([]),
  belongs_to_collection: z.object({id: z.number().int(), name: z.string().default('')}).nullish(),
  production_companies: z
    .array(z.object({id: z.number().int(), name: z.string().default('')}))
    .default([]),
  credits: z
    .object({
      cast: z
        .array(
          z.object({
            id: z.number().int(),
            name: z.string().default(''),
            order: z.number().int().default(999),
            profile_path: nullableText,
          }),
        )
        .default([]),
      crew: z
        .array(
          z.object({
            id: z.number().int(),
            name: z.string().default(''),
            job: z.string().default(''),
            profile_path: nullableText,
          }),
        )
        .default([]),
    })
    .default({cast: [], crew: []}),
  keywords: z
    .object({keywords: z.array(z.object({name: z.string()})).default([])})
    .default({keywords: []}),
  reviews: z
    .object({
      results: z
        .array(
          z.object({
            content: z.string().default(''),
            author: z.string().default(''),
            url: z.string().nullish(),
          }),
        )
        .default([]),
    })
    .default({results: []}),
  'watch/providers': z
    .object({
      results: z
        .record(
          z.string(),
          z.object({
            link: nullableText,
            flatrate: OfferListSchema,
            rent: OfferListSchema,
            buy: OfferListSchema,
            free: OfferListSchema,
            ads: OfferListSchema,
          }),
        )
        .default({}),
    })
    .default({results: {}}),
  external_ids: z.object({imdb_id: nullableText}).nullish(),
});
export type TmdbDetails = z.infer<typeof DetailsSchema>;

const CollectionSchema = z.object({
  id: z.number().int(),
  name: z.string().default(''),
  parts: z
    .array(
      z.object({
        id: z.number().int(),
        title: z.string().default(''),
        overview: z.string().default(''),
        release_date: nullableText,
      }),
    )
    .default([]),
});
export type TmdbCollection = z.infer<typeof CollectionSchema>;

const AccountSchema = z.object({id: z.number().int(), username: z.string().nullish()});

// The paths of TMDB that the app reads today. The proxy passes these only.
const PROXY_PATHS = [
  /^\/3\/trending\/movie\/day$/,
  /^\/3\/movie\/(now_playing|upcoming|top_rated|popular)$/,
  /^\/3\/movie\/\d+(\/(similar|videos|reviews))?$/,
  /^\/3\/search\/movie$/,
  /^\/3\/discover\/movie$/,
  /^\/3\/genre\/movie\/list$/,
];
const PROXY_QUERY = new Set([
  'page',
  'language',
  'query',
  'include_adult',
  'include_video',
  'sort_by',
  'region',
]);

export const isProxyPath = (path: string): boolean =>
  PROXY_PATHS.some(pattern => pattern.test(path));

export const proxyQuery = (query: Record<string, unknown>): string => {
  const pairs = Object.entries(query)
    .filter(([key, value]) => PROXY_QUERY.has(key) && typeof value === 'string')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return pairs.length ? `?${pairs.join('&')}` : '';
};

export interface TmdbAdapter {
  listIds: (list: 'trending' | 'now_playing' | 'upcoming', page?: number) => Promise<number[]>;
  details: (tmdbId: number) => Promise<TmdbDetails>;
  collection: (collectionId: number) => Promise<TmdbCollection>;
  backdrop: (path: string) => Promise<Uint8Array>;
  // Reads the account of a user token. Rejects when TMDB refuses the token.
  account: (userAccessToken: string) => Promise<{id: number}>;
  // A read of an allowed path, as TMDB gives it. Null: the path is not allowed.
  proxy: (
    path: string,
    query: Record<string, unknown>,
  ) => Promise<{body: unknown; from: 'network' | 'fresh' | 'stale'} | null>;
}

const LIST_PATHS = {
  trending: '/3/trending/movie/day',
  now_playing: '/3/movie/now_playing',
  upcoming: '/3/movie/upcoming',
};

export const createTmdbAdapter = (guard: ProviderGuard, readToken: string): TmdbAdapter => {
  const get = (path: string, token = readToken) =>
    fetchJson(`${TMDB_BASE}${path}`, {
      provider: PROVIDER,
      headers: {Authorization: `Bearer ${token}`},
    });
  return {
    listIds: async (list, page = 1) => {
      const {value} = await guard.cached(
        {key: `list:${list}:${page}`, freshMs: HOUR, staleMs: DAY},
        async () => parseWith(PROVIDER, PageSchema, await get(`${LIST_PATHS[list]}?page=${page}`)),
      );
      return value.results.map(item => item.id);
    },
    details: async tmdbId => {
      const {value} = await guard.cached(
        {key: `details:${tmdbId}`, freshMs: 6 * HOUR, staleMs: 7 * DAY},
        async () =>
          parseWith(
            PROVIDER,
            DetailsSchema,
            await get(
              `/3/movie/${tmdbId}?append_to_response=credits,keywords,reviews,watch/providers,external_ids`,
            ),
          ),
      );
      return value;
    },
    collection: async collectionId => {
      const {value} = await guard.cached(
        {key: `collection:${collectionId}`, freshMs: DAY, staleMs: 30 * DAY},
        async () =>
          parseWith(PROVIDER, CollectionSchema, await get(`/3/collection/${collectionId}`)),
      );
      return value;
    },
    backdrop: path =>
      guard.call(() => fetchBytes(`${TMDB_IMAGE_BASE}/t/p/w300${path}`, {provider: PROVIDER})),
    // Not cached: the answer belongs to one user.
    account: userAccessToken =>
      guard.call(async () =>
        parseWith(PROVIDER, AccountSchema, await get('/3/account', userAccessToken)),
      ),
    proxy: async (path, query) => {
      if (!isProxyPath(path)) {
        return null;
      }
      const search = proxyQuery(query);
      const {value, from} = await guard.cached(
        {key: `proxy:${path}${search}`, freshMs: 10 * 60 * 1000, staleMs: DAY},
        () => get(`${path}${search}`),
      );
      return {body: value, from};
    },
  };
};
