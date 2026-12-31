export interface Movie {
  id: number;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string | null;
  rating: number;
  genreIds: number[];
}

export interface Page<T> {
  page: number;
  totalPages: number;
  items: T[];
}

export type MovieListId =
  | 'trending'
  | 'nowPlaying'
  | 'upcoming'
  | 'topRated'
  | 'popular'
  | 'recommended';

export type MovieSource =
  | {kind: 'list'; listId: MovieListId; accountId?: string}
  | {kind: 'similar'; movieId: number}
  | {kind: 'search'; query: string}
  | {kind: 'discover'};

// Only the recommended list is different for each account.
export const listSource = (
  listId: MovieListId,
  accountId: string,
): MovieSource =>
  listId === 'recommended'
    ? {kind: 'list', listId, accountId}
    : {kind: 'list', listId};

export type OpenMovie = (movie: {id: number; title: string}) => void;

type ImageSize = 'w185' | 'w342' | 'w780';

export const imageUrl = (path: string | null, size: ImageSize): string | null =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

export const nextPageParam = (lastPage: Page<unknown>): number | undefined =>
  lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined;

export const genreNames = (
  genreIds: number[],
  genres: Record<number, string>,
): string =>
  genreIds
    .map(id => genres[id])
    .filter(Boolean)
    .join(' | ');
