import {UseInfiniteQueryResult} from '@tanstack/react-query';

// A query that has data keeps the data on screen when a later request fails.
export const isLoadError = (query: {isError: boolean; data: unknown}) =>
  query.isError && query.data === undefined;

// Maps an infinite query to the props that a paged list needs.
export const toFeed = <T>(query: UseInfiniteQueryResult<T>) => ({
  items: query.data,
  isError: isLoadError(query),
  isRefreshing: query.isRefetching && !query.isFetchingNextPage,
  isFetchingNextPage: query.isFetchingNextPage,
  nextPageFailed: query.isFetchNextPageError,
  onEndReached: () => {
    if (query.hasNextPage && !query.isFetching) {
      query.fetchNextPage();
    }
  },
  onRefresh: () => {
    query.refetch();
  },
});

export type Feed = Omit<ReturnType<typeof toFeed>, 'items'>;

// The first load of a feed, as the query that QueryView shows.
export const firstLoad = <T>(
  items: T | undefined,
  feed: Pick<Feed, 'isError' | 'onRefresh'>,
) => ({data: items, isError: feed.isError, refetch: feed.onRefresh});
