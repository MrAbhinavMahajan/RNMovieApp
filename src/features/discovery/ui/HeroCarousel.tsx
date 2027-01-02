import React, {useEffect, useRef} from 'react';
import {FlatList, StyleSheet, View, useWindowDimensions} from 'react-native';
import {
  Movie,
  MovieMeta,
  OpenMovie,
  genreNames,
  imageUrl,
  useGenres,
} from '@entities/movie';
import {Enter} from '@shared/motion/Enter';
import {Swap} from '@shared/motion/Swap';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Pressable} from '@shared/ui/Pressable';
import {RemoteImage} from '@shared/ui/RemoteImage';
import {Scrim} from '@shared/ui/Scrim';
import {Text} from '@shared/ui/Text';
import {useAutoAdvance} from '../hooks/useAutoAdvance';

type HeroCarouselProps = {
  movies: Movie[];
  isActive: boolean;
  onOpenMovie: OpenMovie;
};

// The trending movies, one square image for each. The text of the movie
// on screen is on the image: it goes out to the left and the next comes in
// from the right.
export const HeroCarousel = ({
  movies,
  isActive,
  onOpenMovie,
}: HeroCarouselProps) => {
  const {width} = useWindowDimensions();
  const {colors} = useTheme();
  const genres = useGenres();
  const listRef = useRef<FlatList<Movie>>(null);
  const [index, setIndex] = useAutoAdvance(movies.length, !isActive);
  const current = movies[index];
  const genreLine = genreNames(current.genreIds, genres);
  const frame = {width, height: width};

  useEffect(() => {
    listRef.current?.scrollToIndex({index, animated: true});
  }, [index]);

  return (
    <View style={[frame, {backgroundColor: colors.media.scrim}]}>
      <FlatList
        ref={listRef}
        horizontal
        pagingEnabled
        data={movies}
        keyExtractor={movie => String(movie.id)}
        renderItem={({item}) => (
          <Pressable
            accessibilityLabel={item.title}
            onPress={() => onOpenMovie(item)}>
            <RemoteImage
              uri={imageUrl(item.backdropPath, 'w780')}
              fallback={item.title.charAt(0)}
              style={frame}
            />
          </Pressable>
        )}
        getItemLayout={(_, itemIndex) => ({
          length: width,
          offset: width * itemIndex,
          index: itemIndex,
        })}
        onMomentumScrollEnd={event =>
          setIndex(Math.round(event.nativeEvent.contentOffset.x / width))
        }
        showsHorizontalScrollIndicator={false}
        initialNumToRender={2}
      />
      <Scrim shape="vignette" />
      {/* A press or a swipe on the text goes to the image under it. */}
      <View pointerEvents="none" style={styles.caption}>
        <Swap
          swapKey={`${current.id}-${index}`}
          enter="right"
          exit="left"
          style={styles.details}>
          <Text variant="banner" color="onMedia" shadow style={styles.title}>
            {current.title}
          </Text>
          {genreLine !== '' && (
            <Text variant="meta" color="onMediaMuted">
              {genreLine}
            </Text>
          )}
          <MovieMeta
            releaseDate={current.releaseDate}
            rating={current.rating}
            onMedia
          />
        </Swap>
        <View
          accessible
          accessibilityLabel={`${index + 1} / ${movies.length}`}
          style={styles.counter}>
          <Enter key={index} from="top">
            <Text variant="metaBold" color="onMedia" shadow>
              {index + 1}
            </Text>
          </Enter>
          <Text variant="meta" color="onMedia" shadow>
            {` ${movies.length}`}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  caption: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
  details: {alignItems: 'center'},
  title: {textAlign: 'center'},
  counter: {flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end'},
});
