import React, {memo, useRef} from 'react';
import {FlatList, Platform, StyleSheet, View} from 'react-native';
import {
  Movie,
  MovieMeta,
  OpenMovie,
  PosterGrid,
  PosterRow,
  PosterRowSkeletons,
  useInfiniteMovies,
} from '@entities/movie';
import {firstLoad, toFeed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {feedListProps} from '@shared/ui/ListFooter';
import {QueryView} from '@shared/ui/QueryView';
import {useScrollTop} from '@shared/ui/ScrollTopButton';
import {StateCard} from '@shared/ui/StateCard';
import {Text} from '@shared/ui/Text';
import {searchSource} from '../model/lists';

type SearchScreenProps = {
  query: string;
  topInset: number;
  onOpenMovie: OpenMovie;
};

const SKELETON_COUNT = 4;
// iOS shows the search field of this tab above the tab bar.
const SEARCH_BAR_HEIGHT = Platform.OS === 'ios' ? 64 : 0;

type MovieRowProps = Pick<
  Movie,
  'id' | 'title' | 'overview' | 'posterPath' | 'releaseDate' | 'rating'
> & {onPress: OpenMovie};

const MovieRow = memo(({onPress, ...movie}: MovieRowProps) => (
  <PosterRow
    title={movie.title}
    posterPath={movie.posterPath}
    onPress={() => onPress(movie)}>
    <Text color="secondary" numberOfLines={3}>
      {movie.overview}
    </Text>
    <MovieMeta releaseDate={movie.releaseDate} rating={movie.rating} />
  </PosterRow>
));

export const SearchScreen = ({
  query,
  topInset,
  onOpenMovie,
}: SearchScreenProps) => {
  const {colors} = useTheme();
  const source = searchSource(query);
  const {items, ...feed} = toFeed(useInfiniteMovies(source));
  const screenStyle = [
    styles.screen,
    {backgroundColor: colors.surface.canvas, paddingTop: topInset},
  ];
  const listRef = useRef<FlatList<Movie>>(null);
  const top = useScrollTop(
    animated => listRef.current?.scrollToOffset({offset: 0, animated}),
    SEARCH_BAR_HEIGHT,
  );

  if (source.kind !== 'search') {
    return (
      <View style={screenStyle}>
        <PosterGrid
          movies={items}
          onPressMovie={onOpenMovie}
          bottomInset={SEARCH_BAR_HEIGHT}
          {...feed}
        />
      </View>
    );
  }
  return (
    <View style={screenStyle}>
      <QueryView
        query={firstLoad(items, feed)}
        skeleton={
          <View style={styles.results}>
            <PosterRowSkeletons count={SKELETON_COUNT} />
          </View>
        }>
        {movies => (
          <FlatList
            ref={listRef}
            accessibilityLabel={t('discovery.search.results')}
            data={movies}
            keyExtractor={movie => String(movie.id)}
            renderItem={({item}) => (
              <MovieRow
                id={item.id}
                title={item.title}
                overview={item.overview}
                posterPath={item.posterPath}
                releaseDate={item.releaseDate}
                rating={item.rating}
                onPress={onOpenMovie}
              />
            )}
            contentContainerStyle={styles.results}
            keyboardDismissMode="on-drag"
            ListEmptyComponent={
              <StateCard icon="search-off" title={t('empty.generic.title')} />
            }
            {...feedListProps(feed)}
            {...top.listProps}
          />
        )}
      </QueryView>
      {top.button}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1},
  results: {gap: spacing.md, padding: spacing.lg},
});
