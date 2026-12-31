import React, {memo, useState} from 'react';
import {FlatList, RefreshControl, StyleSheet, View} from 'react-native';
import {
  Movie,
  MovieMeta,
  OpenMovie,
  genreNames,
  imageUrl,
  useGenres,
  useInfiniteMovies,
} from '@entities/movie';
import {toFeed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {ListFooter} from '@shared/ui/ListFooter';
import {RemoteImage} from '@shared/ui/RemoteImage';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';

type ExploreScreenProps = {onOpenMovie: OpenMovie};

type ExplorePageProps = {
  movie: Movie;
  genres: string;
  height: number;
  onOpenMovie: OpenMovie;
};

// Memoized, so a new page of results does not render the pages before it.
const ExplorePage = memo(
  ({movie, genres, height, onOpenMovie}: ExplorePageProps) => {
    const {colors} = useTheme();
    return (
      <View style={{height}}>
        <RemoteImage
          uri={imageUrl(movie.posterPath, 'w780')}
          fallback={movie.title.charAt(0)}
          style={styles.screen}
          accessibilityLabel={movie.title}
        />
        <View
          style={[styles.panel, {backgroundColor: colors.surface.elevated}]}>
          <Text variant="title">{movie.title}</Text>
          <Text color="secondary" numberOfLines={1}>
            {genres}
          </Text>
          <MovieMeta releaseDate={movie.releaseDate} rating={movie.rating} />
          <Text numberOfLines={3}>{movie.overview}</Text>
          <Button
            label={t('discovery.explore.details')}
            onPress={() => onOpenMovie(movie)}
          />
        </View>
      </View>
    );
  },
);

// One movie for each page. The list snaps to the page height.
export const ExploreScreen = ({onOpenMovie}: ExploreScreenProps) => {
  const {colors} = useTheme();
  const genres = useGenres();
  const [pageHeight, setPageHeight] = useState(0);
  const {items, ...feed} = toFeed(useInfiniteMovies({kind: 'discover'}));

  return (
    <View
      style={[styles.screen, {backgroundColor: colors.surface.canvas}]}
      onLayout={event => setPageHeight(event.nativeEvent.layout.height)}>
      {feed.isError ? (
        <ErrorView onRetry={feed.onRefresh} />
      ) : items === undefined || pageHeight === 0 ? (
        <Skeleton style={styles.screen} />
      ) : (
        <FlatList
          pagingEnabled
          data={items}
          keyExtractor={movie => String(movie.id)}
          renderItem={({item}) => (
            <ExplorePage
              movie={item}
              genres={genreNames(item.genreIds, genres)}
              height={pageHeight}
              onOpenMovie={onOpenMovie}
            />
          )}
          getItemLayout={(_, index) => ({
            length: pageHeight,
            offset: pageHeight * index,
            index,
          })}
          // Each page has a large image, so few pages stay in memory.
          windowSize={3}
          initialNumToRender={1}
          maxToRenderPerBatch={2}
          onEndReached={feed.onEndReached}
          onEndReachedThreshold={2}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={feed.isRefreshing}
              onRefresh={feed.onRefresh}
            />
          }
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
  panel: {gap: spacing.xs, padding: spacing.lg},
});
