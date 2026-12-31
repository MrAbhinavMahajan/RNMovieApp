import React, {memo} from 'react';
import {FlatList, RefreshControl, StyleSheet, View} from 'react-native';
import {
  Movie,
  MovieMeta,
  OpenMovie,
  PosterGrid,
  imageUrl,
  useInfiniteMovies,
} from '@entities/movie';
import {toFeed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {ListFooter} from '@shared/ui/ListFooter';
import {Pressable} from '@shared/ui/Pressable';
import {RemoteImage} from '@shared/ui/RemoteImage';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView, StateView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {searchSource} from '../model/lists';

type SearchScreenProps = {
  query: string;
  topInset: number;
  onOpenMovie: OpenMovie;
};

const ROW_POSTER_WIDTH = 80;
const SKELETONS = [0, 1, 2, 3];

type MovieRowProps = Pick<
  Movie,
  'id' | 'title' | 'overview' | 'posterPath' | 'releaseDate' | 'rating'
> & {onPress: OpenMovie};

const MovieRow = memo(({onPress, ...movie}: MovieRowProps) => (
  <Pressable
    accessibilityLabel={movie.title}
    onPress={() => onPress(movie)}
    style={styles.row}>
    <RemoteImage
      uri={imageUrl(movie.posterPath, 'w185')}
      fallback={movie.title.charAt(0)}
      style={styles.rowPoster}
    />
    <View style={styles.rowText}>
      <Text variant="title" numberOfLines={1}>
        {movie.title}
      </Text>
      <Text color="secondary" numberOfLines={3}>
        {movie.overview}
      </Text>
      <MovieMeta releaseDate={movie.releaseDate} rating={movie.rating} />
    </View>
  </Pressable>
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

  if (source.kind !== 'search') {
    return (
      <View style={screenStyle}>
        <PosterGrid movies={items} onPressMovie={onOpenMovie} {...feed} />
      </View>
    );
  }
  return (
    <View style={screenStyle}>
      {feed.isError ? (
        <ErrorView onRetry={feed.onRefresh} />
      ) : items === undefined ? (
        <View style={styles.results}>
          {SKELETONS.map(key => (
            <Skeleton key={key} style={styles.rowPoster} />
          ))}
        </View>
      ) : (
        <FlatList
          accessibilityLabel={t('discovery.search.results')}
          data={items}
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
          onEndReached={feed.onEndReached}
          onEndReachedThreshold={2}
          refreshControl={
            <RefreshControl
              refreshing={feed.isRefreshing}
              onRefresh={feed.onRefresh}
            />
          }
          ListEmptyComponent={<StateView title={t('empty.generic.title')} />}
          ListFooterComponent={
            <ListFooter
              isLoading={feed.isFetchingNextPage}
              failed={feed.nextPageFailed}
              onRetry={feed.onEndReached}
            />
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1},
  results: {gap: spacing.md, padding: spacing.lg},
  row: {flexDirection: 'row', gap: spacing.md},
  rowPoster: {
    width: ROW_POSTER_WIDTH,
    aspectRatio: 2 / 3,
    borderRadius: radius.md,
  },
  rowText: {flex: 1, gap: spacing.xs},
});
