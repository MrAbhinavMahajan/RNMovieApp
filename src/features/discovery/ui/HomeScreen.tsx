import React from 'react';
import {RefreshControl, ScrollView, StyleSheet} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {MovieListId, OpenMovie, useMovies} from '@entities/movie';
import {isLoadError} from '@shared/lib/feed';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView} from '@shared/ui/StateView';
import {useRefreshMovies} from '../hooks/useRefreshMovies';
import {HOME_RAILS} from '../model/lists';
import {HERO_ASPECT_RATIO, HeroCarousel} from './HeroCarousel';
import {MovieListRail} from './MovieListRail';

type HomeScreenProps = {
  accountId: string;
  // False when a different screen covers this one.
  isFocused?: boolean;
  onOpenMovie: OpenMovie;
  onViewAll: (listId: MovieListId) => void;
};

export const HomeScreen = ({
  accountId,
  isFocused = true,
  onOpenMovie,
  onViewAll,
}: HomeScreenProps) => {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  const {refresh, isRefreshing} = useRefreshMovies();
  const trending = useMovies({kind: 'list', listId: 'trending'});

  return (
    <ScrollView
      style={{backgroundColor: colors.surface.canvas}}
      contentContainerStyle={[styles.content, {paddingTop: insets.top}]}
      refreshControl={
        <RefreshControl refreshing={isRefreshing} onRefresh={refresh} />
      }>
      {isLoadError(trending) ? (
        <ErrorView onRetry={trending.refetch} />
      ) : trending.data === undefined ? (
        <Skeleton style={styles.heroSkeleton} />
      ) : (
        trending.data.length > 0 && (
          <HeroCarousel
            movies={trending.data}
            isActive={isFocused}
            onOpenMovie={onOpenMovie}
          />
        )
      )}
      {HOME_RAILS.map(listId => (
        <MovieListRail
          key={listId}
          listId={listId}
          accountId={accountId}
          onOpenMovie={onOpenMovie}
          onViewAll={onViewAll}
        />
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {gap: spacing.lg, paddingBottom: spacing.lg},
  heroSkeleton: {aspectRatio: HERO_ASPECT_RATIO, borderRadius: radius.none},
});
