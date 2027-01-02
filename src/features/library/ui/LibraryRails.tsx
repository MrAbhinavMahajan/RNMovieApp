import React from 'react';
import {OpenMovie, PosterRail} from '@entities/movie';
import {isLoadError} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {StateCard} from '@shared/ui/StateCard';
import {useLibrary} from '../api/libraryApi';
import {
  LIBRARY_ICONS,
  LIBRARY_KINDS,
  LibraryKind,
  libraryEmptyKey,
  libraryEmptyTitleKey,
  libraryTitleKey,
} from '../model/library';

type LibraryRailsProps = {
  accountId: string;
  onOpenMovie: OpenMovie;
  onViewAll: (kind: LibraryKind) => void;
};

const LibraryRail = ({
  kind,
  accountId,
  onOpenMovie,
  onViewAll,
}: LibraryRailsProps & {kind: LibraryKind}) => {
  const query = useLibrary(kind, accountId);
  return (
    <PosterRail
      title={t(libraryTitleKey(kind))}
      movies={query.data}
      isError={isLoadError(query)}
      onRetry={query.refetch}
      isRefreshing={query.isRefetching}
      onOpenMovie={onOpenMovie}
      onViewAll={() => onViewAll(kind)}
      enterFrom="left"
      empty={
        <StateCard
          icon={LIBRARY_ICONS[kind]}
          title={t(libraryEmptyTitleKey(kind))}
          message={t(libraryEmptyKey(kind))}
        />
      }
    />
  );
};

export const LibraryRails = (props: LibraryRailsProps) => (
  <>
    {LIBRARY_KINDS.map(kind => (
      <LibraryRail key={kind} kind={kind} {...props} />
    ))}
  </>
);
