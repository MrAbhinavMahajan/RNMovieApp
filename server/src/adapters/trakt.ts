import {z} from '@cinema/contracts';
import type {ProviderGuard} from '../resilience/guard';
import {fetchJson, parseWith} from './http';

const PROVIDER = 'trakt';
export const TRAKT_BASE = 'https://api.trakt.tv';

// Trakt changed its watched endpoints in 2026 (pages, and smaller default
// objects). These shapes follow the public API documents and were not run
// against Trakt: check them with the first live client id.
const TokenSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number().int(),
});
const MovieRefSchema = z.object({
  movie: z.object({ids: z.object({tmdb: z.number().int().nullish()})}),
});
const WatchedSchema = z.array(MovieRefSchema.extend({plays: z.number().int().default(1)}));
const RatedSchema = z.array(MovieRefSchema.extend({rating: z.number().int()}));

export interface TraktHistory {
  watched: {tmdbId: number; plays: number}[];
  rated: {tmdbId: number; rating: number}[];
}

export interface TraktAdapter {
  authorizeUrl: (redirectUri: string, state: string) => string;
  exchangeCode: (
    code: string,
    redirectUri: string,
  ) => Promise<{accessToken: string; refreshToken: string; expiresInSeconds: number}>;
  history: (accessToken: string) => Promise<TraktHistory>;
}

export const createTraktAdapter = (
  guard: ProviderGuard,
  clientId: string,
  clientSecret: string,
): TraktAdapter => {
  const headers = (accessToken: string) => ({
    'trakt-api-version': '2',
    'trakt-api-key': clientId,
    Authorization: `Bearer ${accessToken}`,
  });
  return {
    authorizeUrl: (redirectUri, state) =>
      `https://trakt.tv/oauth/authorize?response_type=code&client_id=${encodeURIComponent(
        clientId,
      )}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(state)}`,
    exchangeCode: (code, redirectUri) =>
      guard.call(async () => {
        const token = parseWith(
          PROVIDER,
          TokenSchema,
          await fetchJson(`${TRAKT_BASE}/oauth/token`, {
            provider: PROVIDER,
            method: 'POST',
            body: {
              code,
              client_id: clientId,
              client_secret: clientSecret,
              redirect_uri: redirectUri,
              grant_type: 'authorization_code',
            },
          }),
        );
        return {
          accessToken: token.access_token,
          refreshToken: token.refresh_token,
          expiresInSeconds: token.expires_in,
        };
      }),
    // Not cached: the answer belongs to one user.
    history: accessToken =>
      guard.call(async () => {
        const [watched, rated] = await Promise.all([
          fetchJson(`${TRAKT_BASE}/sync/watched/movies`, {
            provider: PROVIDER,
            headers: headers(accessToken),
          }),
          fetchJson(`${TRAKT_BASE}/sync/ratings/movies`, {
            provider: PROVIDER,
            headers: headers(accessToken),
          }),
        ]);
        const withId = <T extends {movie: {ids: {tmdb?: number | null}}}>(rows: T[]) =>
          rows.filter(row => typeof row.movie.ids.tmdb === 'number');
        return {
          watched: withId(parseWith(PROVIDER, WatchedSchema, watched)).map(row => ({
            tmdbId: row.movie.ids.tmdb as number,
            plays: row.plays,
          })),
          rated: withId(parseWith(PROVIDER, RatedSchema, rated)).map(row => ({
            tmdbId: row.movie.ids.tmdb as number,
            rating: row.rating,
          })),
        };
      }),
  };
};
