import {
  MoodsResponseSchema,
  VibeParsedSchema,
  VibeSearchResponseSchema,
} from '@contracts';
import type {VibeParsed} from '@contracts';
import {useInfiniteQuery, useQuery} from '@tanstack/react-query';
import {bffRead} from '@shared/lib/bffRead';

const DAY_MS = 24 * 60 * 60 * 1000;

// Null query: no request. The server keeps a parse for a day, and the app
// does the same, so a query that the user sends again costs nothing.
export const useVibeParse = (query: string | null) =>
  useQuery({
    queryKey: ['vibe', 'parse', query ?? ''],
    queryFn: ({signal}) =>
      bffRead(VibeParsedSchema, '/v1/vibe/parse', {
        method: 'POST',
        body: {query},
        signal,
      }),
    enabled: query !== null,
    staleTime: DAY_MS,
  });

// Null parse: no request.
export const useVibeResults = (
  parsed: VibeParsed | null,
  cityId: string | null,
) =>
  useInfiniteQuery({
    queryKey: ['vibe', 'search', parsed, cityId],
    queryFn: ({pageParam, signal}) =>
      bffRead(VibeSearchResponseSchema, '/v1/vibe/search', {
        method: 'POST',
        body: {
          filters: parsed?.filters,
          semanticText: parsed?.semanticText,
          tropes: parsed?.tropes,
          ...(cityId !== null && {cityId}),
          ...(pageParam !== null && {cursor: pageParam}),
        },
        signal,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: lastPage => lastPage.nextCursor,
    enabled: parsed !== null,
  });

export const useMoods = () =>
  useQuery({
    queryKey: ['vibe', 'moods'],
    queryFn: async ({signal}) =>
      (await bffRead(MoodsResponseSchema, '/v1/vibe/moods', {signal})).moods,
    staleTime: 10 * 60 * 1000,
  });
