import {
  MoodsResponseSchema,
  VibeParsedSchema,
  VibeSearchResponseSchema,
} from '@contracts';
import type {VibeParsed} from '@contracts';
import {useInfiniteQuery, useQuery} from '@tanstack/react-query';
import {bffRequest} from '@shared/lib/bff';

export const vibeKeys = {
  parse: (query: string) => ['vibe', 'parse', query] as const,
  search: (parsed: VibeParsed, cityId: string | null) =>
    ['vibe', 'search', parsed, cityId] as const,
  moods: ['vibe', 'moods'] as const,
};

const DAY_MS = 24 * 60 * 60 * 1000;

// Null query: no request. The server keeps a parse for a day, and the app
// does the same, so a query that the user sends again costs nothing.
export const useVibeParse = (query: string | null) =>
  useQuery({
    queryKey: vibeKeys.parse(query ?? ''),
    queryFn: async ({signal}) =>
      VibeParsedSchema.parse(
        await bffRequest('/v1/vibe/parse', {
          method: 'POST',
          body: {query},
          signal,
        }),
      ),
    enabled: query !== null,
    staleTime: DAY_MS,
  });

// Null parse: no request.
export const useVibeResults = (
  parsed: VibeParsed | null,
  cityId: string | null,
) =>
  useInfiniteQuery({
    queryKey: vibeKeys.search(parsed as VibeParsed, cityId),
    queryFn: async ({pageParam, signal}) =>
      VibeSearchResponseSchema.parse(
        await bffRequest('/v1/vibe/search', {
          method: 'POST',
          body: {
            filters: parsed?.filters,
            semanticText: parsed?.semanticText,
            tropes: parsed?.tropes,
            ...(cityId === null ? {} : {cityId}),
            ...(pageParam === null ? {} : {cursor: pageParam}),
          },
          signal,
        }),
      ),
    initialPageParam: null as string | null,
    getNextPageParam: lastPage => lastPage.nextCursor,
    enabled: parsed !== null,
  });

export const useMoods = () =>
  useQuery({
    queryKey: vibeKeys.moods,
    queryFn: async ({signal}) =>
      MoodsResponseSchema.parse(await bffRequest('/v1/vibe/moods', {signal}))
        .moods,
    staleTime: 10 * 60 * 1000,
  });
