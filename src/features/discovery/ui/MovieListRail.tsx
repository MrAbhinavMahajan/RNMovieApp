import React from 'react';
import {
  MovieListId,
  OpenMovie,
  PosterRail,
  listSource,
  useMovies,
} from '@entities/movie';
import {isLoadError} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {listTitleKey} from '../model/lists';

type MovieListRailProps = {
  listId: MovieListId;
  accountId: string;
  onOpenMovie: OpenMovie;
  onViewAll: (listId: MovieListId) => void;
};

export const MovieListRail = ({
  listId,
  accountId,
  onOpenMovie,
  onViewAll,
}: MovieListRailProps) => {
  const query = useMovies(listSource(listId, accountId));
  return (
    <PosterRail
      title={t(listTitleKey(listId))}
      movies={query.data}
      isError={isLoadError(query)}
      onRetry={query.refetch}
      isRefreshing={query.isRefetching}
      onOpenMovie={onOpenMovie}
      onViewAll={() => onViewAll(listId)}
    />
  );
};
