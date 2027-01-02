import React from 'react';
import {
  MovieSource,
  OpenMovie,
  PosterGrid,
  useInfiniteMovies,
} from '@entities/movie';
import {toFeed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {IconButton} from '@shared/ui/IconButton';
import {Screen} from '@shared/ui/Screen';

type MovieListScreenProps = {
  title: string;
  source: MovieSource;
  onOpenMovie: OpenMovie;
  onBack: () => void;
  onSearch: () => void;
};

export const MovieListScreen = ({
  title,
  source,
  onOpenMovie,
  onBack,
  onSearch,
}: MovieListScreenProps) => {
  const {items, ...feed} = toFeed(useInfiniteMovies(source));
  return (
    <Screen
      title={title}
      onBack={onBack}
      right={
        <IconButton
          icon="search"
          label={t('common.search')}
          onPress={onSearch}
        />
      }>
      <PosterGrid movies={items} onPressMovie={onOpenMovie} {...feed} />
    </Screen>
  );
};
