import {MovieListId, MovieSource} from '@entities/movie';
import {MessageKey} from '@shared/lib/i18n';

export const HOME_RAILS: MovieListId[] = [
  'nowPlaying',
  'upcoming',
  'recommended',
  'topRated',
];

export const listTitleKey = (listId: MovieListId): MessageKey =>
  `movies.list.${listId}`;

// An empty search shows the popular movies.
export const searchSource = (query: string): MovieSource => {
  const trimmed = query.trim();
  return trimmed
    ? {kind: 'search', query: trimmed}
    : {kind: 'list', listId: 'popular'};
};
