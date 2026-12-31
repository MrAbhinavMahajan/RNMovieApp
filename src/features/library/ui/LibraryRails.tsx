import React from 'react';
import {OpenMovie, PosterRail} from '@entities/movie';
import {isLoadError} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {StateView} from '@shared/ui/StateView';
import {useLibrary} from '../api/libraryApi';
import {
  LIBRARY_KINDS,
  LibraryKind,
  libraryEmptyKey,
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
      onOpenMovie={onOpenMovie}
      onViewAll={() => onViewAll(kind)}
      empty={<StateView title={t(libraryEmptyKey(kind))} />}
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
