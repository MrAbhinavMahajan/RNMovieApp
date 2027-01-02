import React, {ComponentRef, useRef} from 'react';
import {RefreshControl, ScrollView, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {MovieListId, OpenMovie, useMovies} from '@entities/movie';
import {t} from '@shared/lib/i18n';
import {radius, ratio, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {QueryView} from '@shared/ui/QueryView';
import {Quotation} from '@shared/ui/Quotation';
import {useScrollTop} from '@shared/ui/ScrollTopButton';
import {Skeleton} from '@shared/ui/Skeleton';
import {useRefreshMovies} from '../hooks/useRefreshMovies';
import {HOME_RAILS} from '../model/lists';
import {HeroCarousel} from './HeroCarousel';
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

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const top = useScrollTop(animated =>
    scrollRef.current?.scrollTo({y: 0, animated}),
  );

  return (
    <View style={[styles.screen, {backgroundColor: colors.surface.canvas}]}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, {paddingTop: insets.top}]}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={refresh} />
        }
        {...top.listProps}>
        <QueryView
          query={trending}
          skeleton={<Skeleton style={styles.heroSkeleton} />}>
          {movies =>
            movies.length > 0 && (
              <HeroCarousel
                movies={movies}
                isActive={isFocused}
                onOpenMovie={onOpenMovie}
              />
            )
          }
        </QueryView>
        {HOME_RAILS.map(listId => (
          <MovieListRail
            key={listId}
            listId={listId}
            accountId={accountId}
            onOpenMovie={onOpenMovie}
            onViewAll={onViewAll}
          />
        ))}
        <Quotation title={t('quote.home')} />
      </ScrollView>
      {top.button}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {gap: spacing.sm, paddingBottom: spacing.lg},
  heroSkeleton: {aspectRatio: ratio.square, borderRadius: radius.none},
});
