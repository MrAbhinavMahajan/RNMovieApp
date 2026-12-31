import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {isDto, text, textOrNull} from '@shared/lib/dto';
import {request} from '@shared/lib/http';
import {getLocale} from '@shared/lib/i18n';
import {logError} from '@shared/lib/telemetry';
import {Movie, MovieListId, MovieSource, Page, nextPageParam} from './model';

export const toMovie = (dto: unknown): Movie => {
  if (!isDto(dto) || typeof dto.id !== 'number') {
    throw new Error('Invalid movie response');
  }
  return {
    id: dto.id,
    title: text(dto.title),
    overview: text(dto.overview),
    posterPath: textOrNull(dto.poster_path),
    backdropPath: textOrNull(dto.backdrop_path),
    releaseDate: textOrNull(dto.release_date),
    rating: typeof dto.vote_average === 'number' ? dto.vote_average : 0,
    genreIds: Array.isArray(dto.genre_ids)
      ? dto.genre_ids.filter(id => typeof id === 'number')
      : [],
  };
};

// One item that is not valid must not fail the page, so it is left out.
export const toPage = <T>(
  dto: unknown,
  toItem: (item: unknown) => T,
): Page<T> => {
  if (!isDto(dto) || !Array.isArray(dto.results)) {
    throw new Error('Invalid page response');
  }
  const items: T[] = [];
  dto.results.forEach(result => {
    try {
      items.push(toItem(result));
    } catch (error) {
      logError(`Item left out of the page: ${error}`);
    }
  });
  return {
    page: typeof dto.page === 'number' ? dto.page : 1,
    totalPages: typeof dto.total_pages === 'number' ? dto.total_pages : 1,
    items,
  };
};

export const toGenres = (dto: unknown): Record<number, string> => {
  if (!isDto(dto) || !Array.isArray(dto.genres)) {
    throw new Error('Invalid genres response');
  }
  const genres: Record<number, string> = {};
  dto.genres.forEach(genre => {
    if (isDto(genre) && typeof genre.id === 'number') {
      genres[genre.id] = text(genre.name);
    }
  });
  return genres;
};

const LIST_PATHS: Record<Exclude<MovieListId, 'recommended'>, string> = {
  trending: '/3/trending/movie/day',
  nowPlaying: '/3/movie/now_playing',
  upcoming: '/3/movie/upcoming',
  topRated: '/3/movie/top_rated',
  popular: '/3/movie/popular',
};

const fetchMovies = async (
  source: MovieSource,
  page: number,
  signal: AbortSignal,
): Promise<Page<Movie>> => {
  const query = {page, language: getLocale()};
  const get = (path: string, extra: object = {}, auth?: 'user') =>
    request(path, {query: {...query, ...extra}, signal, auth});
  switch (source.kind) {
    case 'list':
      return toPage(
        source.listId === 'recommended'
          ? await get(
              `/4/account/${source.accountId}/movie/recommendations`,
              {},
              'user',
            )
          : await get(LIST_PATHS[source.listId]),
        toMovie,
      );
    case 'similar':
      return toPage(await get(`/3/movie/${source.movieId}/similar`), toMovie);
    case 'search':
      return toPage(
        await get('/3/search/movie', {query: source.query}),
        toMovie,
      );
    case 'discover':
      return toPage(
        await get('/3/discover/movie', {
          include_adult: false,
          include_video: false,
          sort_by: 'popularity.desc',
        }),
        toMovie,
      );
  }
};

export const movieKeys = {
  all: ['movies'] as const,
  source: (source: MovieSource) => ['movies', source] as const,
};

const firstPageKey = (source: MovieSource) =>
  [...movieKeys.source(source), 'first'] as const;

export const useMovies = (source: MovieSource) =>
  useQuery({
    queryKey: firstPageKey(source),
    queryFn: ({signal}) => fetchMovies(source, 1, signal),
    select: page => page.items,
  });

// A list that opens from a rail starts with the page that the rail has, so
// the first page is not read a second time while it is fresh.
export const useInfiniteMovies = (source: MovieSource) => {
  const queryClient = useQueryClient();
  const key = firstPageKey(source);
  return useInfiniteQuery({
    queryKey: [...movieKeys.source(source), 'infinite'],
    queryFn: ({pageParam, signal}) => fetchMovies(source, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: nextPageParam,
    select: data => data.pages.flatMap(page => page.items),
    initialData: () => {
      const firstPage = queryClient.getQueryData<Page<Movie>>(key);
      return firstPage ? {pages: [firstPage], pageParams: [1]} : undefined;
    },
    initialDataUpdatedAt: () => queryClient.getQueryState(key)?.dataUpdatedAt,
  });
};

export const useGenres = (): Record<number, string> =>
  useQuery({
    queryKey: ['genres', getLocale()],
    queryFn: async ({signal}) =>
      toGenres(
        await request('/3/genre/movie/list', {
          query: {language: getLocale()},
          signal,
        }),
      ),
    staleTime: Infinity,
  }).data ?? {};
