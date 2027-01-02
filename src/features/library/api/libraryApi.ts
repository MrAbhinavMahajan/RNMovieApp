import {
  InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {Movie, Page, nextPageParam, toMovie, toPage} from '@entities/movie';
import {isDto} from '@shared/lib/dto';
import {request} from '@shared/lib/http';
import {getLocale, t} from '@shared/lib/i18n';
import {showToast} from '@shared/ui/Toast';
import {LibraryKind} from '../model/library';

const listPath = (kind: LibraryKind, accountId: string): string =>
  ({
    favorites: `/3/account/${accountId}/favorite/movies`,
    watchlist: `/3/account/${accountId}/watchlist/movies`,
    rated: `/4/account/${accountId}/movie/rated`,
  }[kind]);

const fetchPage = async (
  kind: LibraryKind,
  accountId: string,
  page: number,
  signal: AbortSignal,
): Promise<Page<Movie>> =>
  toPage(
    await request(listPath(kind, accountId), {
      auth: 'user',
      query: {page, language: getLocale(), sort_by: 'created_at.desc'},
      signal,
    }),
    toMovie,
  );

export interface AccountStates {
  favorites: boolean;
  watchlist: boolean;
  // A rating from 1 to 10, or null for a movie with no rating.
  rating: number | null;
}

export const toAccountStates = (dto: unknown): AccountStates => {
  if (
    !isDto(dto) ||
    typeof dto.favorite !== 'boolean' ||
    typeof dto.watchlist !== 'boolean'
  ) {
    throw new Error('Invalid account states response');
  }
  return {
    favorites: dto.favorite,
    watchlist: dto.watchlist,
    rating:
      isDto(dto.rated) && typeof dto.rated.value === 'number'
        ? dto.rated.value
        : null,
  };
};

// One request for the three states of a movie. keepSession, because the
// callers have a fallback when this endpoint rejects the token.
export const fetchAccountStates = async (
  movieId: number,
  signal: AbortSignal,
): Promise<AccountStates> =>
  toAccountStates(
    await request(`/3/movie/${movieId}/account_states`, {
      auth: 'user',
      keepSession: true,
      signal,
    }),
  );

// The fallback for fetchAccountStates: reads the list page by page until it
// finds the movie.
export const fetchContains = async (
  kind: LibraryKind,
  accountId: string,
  movieId: number,
  signal: AbortSignal,
): Promise<boolean> => {
  for (let page = 1; ; page++) {
    const result = await fetchPage(kind, accountId, page, signal);
    if (result.items.some(movie => movie.id === movieId)) {
      return true;
    }
    if (nextPageParam(result) === undefined) {
      return false;
    }
  }
};

export const setMembership = (
  kind: LibraryKind,
  accountId: string,
  movieId: number,
  value: boolean,
): Promise<unknown> => {
  if (kind === 'rated') {
    if (value) {
      throw new Error('A rating needs a value');
    }
    return request(`/3/movie/${movieId}/rating`, {
      method: 'DELETE',
      auth: 'user',
    });
  }
  const field = kind === 'favorites' ? 'favorite' : 'watchlist';
  return request(`/3/account/${accountId}/${field}`, {
    method: 'POST',
    auth: 'user',
    body: {media_type: 'movie', media_id: movieId, [field]: value},
  });
};

export const setRating = (movieId: number, value: number): Promise<unknown> =>
  request(`/3/movie/${movieId}/rating`, {
    method: 'POST',
    auth: 'user',
    body: {value},
  });

// The toast after a change of a list, or after a change that failed.
const notifyChange = (kind: LibraryKind, added: boolean): void =>
  showToast({
    tone: added ? 'success' : 'danger',
    title: t(added ? 'toast.added' : 'toast.removed'),
    message: t(`toast.${kind}.${added ? 'added' : 'removed'}`),
  });

const notifyFailure = (): void =>
  showToast({
    tone: 'danger',
    title: t('error.generic.title'),
    message: t('error.generic.subtitle'),
  });

const keys = {
  states: (movieId: number) => ['library', 'states', movieId] as const,
  rating: (movieId: number) => ['library', 'rating', movieId] as const,
  lists: (kind: LibraryKind) => ['library', kind, 'list'] as const,
  contains: (kind: LibraryKind, movieId: number) =>
    ['library', kind, 'contains', movieId] as const,
};

type ListData = Page<Movie> | InfiniteData<Page<Movie>>;

const withoutMovieInPage = (page: Page<Movie>, movieId: number) => ({
  ...page,
  items: page.items.filter(movie => movie.id !== movieId),
});

// The cache has the first page for a rail and all pages for a list screen.
export const withoutMovie = (
  data: ListData | undefined,
  movieId: number,
): ListData | undefined => {
  if (data === undefined) {
    return undefined;
  }
  return 'pages' in data
    ? {
        ...data,
        pages: data.pages.map(page => withoutMovieInPage(page, movieId)),
      }
    : withoutMovieInPage(data, movieId);
};

export const useLibrary = (kind: LibraryKind, accountId: string) =>
  useQuery({
    queryKey: [...keys.lists(kind), accountId, 'first'],
    queryFn: ({signal}) => fetchPage(kind, accountId, 1, signal),
    select: page => page.items,
  });

export const useInfiniteLibrary = (kind: LibraryKind, accountId: string) =>
  useInfiniteQuery({
    queryKey: [...keys.lists(kind), accountId, 'infinite'],
    queryFn: ({pageParam, signal}) =>
      fetchPage(kind, accountId, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: nextPageParam,
    select: data => data.pages.flatMap(page => page.items),
  });

// The toggles and the rating of one movie share one request.
const useAccountStates = (movieId: number) => {
  const queryClient = useQueryClient();
  return (signal: AbortSignal) =>
    queryClient.fetchQuery({
      queryKey: keys.states(movieId),
      queryFn: () => fetchAccountStates(movieId, signal),
      retry: false,
      // Always a new read. Callers at the same time still share one request.
      staleTime: 0,
    });
};

export const useLibraryMembership = (
  kind: 'favorites' | 'watchlist',
  accountId: string,
  movieId: number,
) => {
  const readStates = useAccountStates(movieId);
  return useQuery({
    queryKey: keys.contains(kind, movieId),
    queryFn: async ({signal}) => {
      try {
        return (await readStates(signal))[kind];
      } catch (error) {
        if (signal.aborted) {
          throw error;
        }
        return fetchContains(kind, accountId, movieId, signal);
      }
    },
  });
};

// null is a movie with no rating.
export const useRating = (movieId: number) => {
  const readStates = useAccountStates(movieId);
  return useQuery({
    queryKey: keys.rating(movieId),
    queryFn: async ({signal}) => (await readStates(signal)).rating,
    // With no answer, the rating control does not show. A retry adds a wait.
    retry: false,
  });
};

// value null removes the rating. The new value shows immediately.
export const useSetRating = (accountId: string, movieId: number) => {
  const queryClient = useQueryClient();
  const key = keys.rating(movieId);
  return useMutation({
    mutationFn: (value: number | null) =>
      value === null
        ? setMembership('rated', accountId, movieId, false)
        : setRating(movieId, value),
    onMutate: async value => {
      await queryClient.cancelQueries({queryKey: key});
      const previous = queryClient.getQueryData<number | null>(key);
      queryClient.setQueryData(key, value);
      return {previous};
    },
    onError: (_error, _value, context) => {
      queryClient.setQueryData(key, context?.previous);
      notifyFailure();
    },
    onSuccess: (_data, value) => {
      notifyChange('rated', value !== null);
      return queryClient.invalidateQueries({queryKey: keys.lists('rated')});
    },
  });
};

// The new value shows immediately, in the toggle and in the lists. A failed
// request restores the old values.
export const useSetMembership = (kind: LibraryKind, accountId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({movieId, value}: {movieId: number; value: boolean}) =>
      setMembership(kind, accountId, movieId, value),
    onMutate: async ({movieId, value}) => {
      const containsKey = keys.contains(kind, movieId);
      const listsKey = keys.lists(kind);
      await Promise.all([
        queryClient.cancelQueries({queryKey: containsKey}),
        queryClient.cancelQueries({queryKey: listsKey}),
      ]);
      const previous = queryClient.getQueryData<boolean>(containsKey);
      const previousLists = queryClient.getQueriesData<ListData>({
        queryKey: listsKey,
      });
      queryClient.setQueryData(containsKey, value);
      if (!value) {
        queryClient.setQueriesData<ListData>({queryKey: listsKey}, data =>
          withoutMovie(data, movieId),
        );
      }
      return {previous, previousLists};
    },
    onError: (_error, {movieId}, context) => {
      queryClient.setQueryData(keys.contains(kind, movieId), context?.previous);
      context?.previousLists.forEach(([key, data]) =>
        queryClient.setQueryData(key, data),
      );
      notifyFailure();
    },
    onSuccess: (_data, {value}) => {
      notifyChange(kind, value);
      return queryClient.invalidateQueries({queryKey: keys.lists(kind)});
    },
  });
};
