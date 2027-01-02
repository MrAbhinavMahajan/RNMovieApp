import React, {memo, useState} from 'react';
import {ActivityIndicator, FlatList, StyleSheet, View} from 'react-native';
import {
  Movie,
  MovieMeta,
  OpenMovie,
  genreNames,
  imageUrl,
  useGenres,
  useInfiniteMovies,
} from '@entities/movie';
import {firstLoad, toFeed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {Enter} from '@shared/motion/Enter';
import {Swap} from '@shared/motion/Swap';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {ExpandableText} from '@shared/ui/ExpandableText';
import {feedListProps} from '@shared/ui/ListFooter';
import {Pressable} from '@shared/ui/Pressable';
import {QueryView} from '@shared/ui/QueryView';
import {RemoteImage} from '@shared/ui/RemoteImage';
import {Scrim} from '@shared/ui/Scrim';
import {Skeleton} from '@shared/ui/Skeleton';
import {Text} from '@shared/ui/Text';

type ExploreScreenProps = {onOpenMovie: OpenMovie};

type ExplorePageProps = {
  movie: Movie;
  height: number;
  onOpenMovie: OpenMovie;
};

// The poster fills the page, and a press opens the movie. Memoized, so a
// new page of results does not render the pages before it.
const ExplorePage = memo(({movie, height, onOpenMovie}: ExplorePageProps) => (
  <Pressable
    accessibilityLabel={`${t('discovery.explore.details')}: ${movie.title}`}
    onPress={() => onOpenMovie(movie)}
    style={{height}}>
    <RemoteImage
      uri={imageUrl(movie.posterPath, 'w780')}
      fallback={movie.title.charAt(0)}
      style={styles.screen}
    />
  </Pressable>
));

// The text of the movie on screen, on a dark fade over the posters. It
// stays in place while the posters move, and changes with the page.
const ExploreOverlay = ({movie, index}: {movie: Movie; index: number}) => {
  const genreLine = genreNames(movie.genreIds, useGenres());
  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      <Scrim shape="bottom" />
      <Swap swapKey={`${movie.id}-${index}`} exit="down" style={styles.details}>
        {genreLine !== '' && (
          <Text variant="meta" color="onMediaMuted">
            {genreLine}
          </Text>
        )}
        <Enter from="left">
          <Text variant="title" color="onMedia" style={styles.title}>
            {movie.title}
          </Text>
        </Enter>
        <MovieMeta
          releaseDate={movie.releaseDate}
          rating={movie.rating}
          onMedia
        />
        {movie.overview !== '' && (
          <View style={styles.overview}>
            <ExpandableText text={movie.overview} lines={2} onMedia />
          </View>
        )}
      </Swap>
    </View>
  );
};

// One movie for each page. The list snaps to the page height.
export const ExploreScreen = ({onOpenMovie}: ExploreScreenProps) => {
  const {colors} = useTheme();
  const [pageHeight, setPageHeight] = useState(0);
  const [index, setIndex] = useState(0);
  const {items, ...feed} = toFeed(useInfiniteMovies({kind: 'discover'}));
  // A page has the height of the screen, so the list waits for the layout.
  const movies = pageHeight === 0 ? undefined : items;

  return (
    <View
      style={[styles.screen, {backgroundColor: colors.media.scrim}]}
      onLayout={event => setPageHeight(event.nativeEvent.layout.height)}>
      <QueryView
        query={firstLoad(movies, feed)}
        skeleton={<Skeleton style={styles.screen} />}>
        {data => (
          <>
            <FlatList
              pagingEnabled
              data={data}
              keyExtractor={movie => String(movie.id)}
              renderItem={({item}) => (
                <ExplorePage
                  movie={item}
                  height={pageHeight}
                  onOpenMovie={onOpenMovie}
                />
              )}
              getItemLayout={(_, itemIndex) => ({
                length: pageHeight,
                offset: pageHeight * itemIndex,
                index: itemIndex,
              })}
              onMomentumScrollEnd={event =>
                setIndex(
                  Math.round(event.nativeEvent.contentOffset.y / pageHeight),
                )
              }
              // Each page has a large image, so few pages stay in memory.
              windowSize={3}
              initialNumToRender={1}
              maxToRenderPerBatch={2}
              showsVerticalScrollIndicator={false}
              {...feedListProps(feed)}
            />
            {data.length > 0 && (
              <ExploreOverlay
                movie={data[Math.min(index, data.length - 1)]}
                index={index}
              />
            )}
          </>
        )}
      </QueryView>
      {feed.isRefreshing && (
        <ActivityIndicator
          size="large"
          color={colors.media.text}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1},
  overlay: {position: 'absolute', left: 0, right: 0, bottom: 0},
  details: {paddingHorizontal: spacing.sm, paddingVertical: spacing.lg},
  title: {marginTop: spacing.sm},
  overview: {marginTop: spacing.sm},
});
