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
import {spacing} from '@shared/theme/themes';
import {Pressable} from '@shared/ui/Pressable';
import {RemoteImage} from '@shared/ui/RemoteImage';
import {Text} from '@shared/ui/Text';
import {useAutoAdvance} from '../hooks/useAutoAdvance';

type HeroCarouselProps = {
  movies: Movie[];
  isActive: boolean;
  onOpenMovie: OpenMovie;
};

export const HeroCarousel = ({
  movies,
  isActive,
  onOpenMovie,
}: HeroCarouselProps) => {
  const {width} = useWindowDimensions();
  const genres = useGenres();
  const listRef = useRef<FlatList<Movie>>(null);
  const [index, setIndex] = useAutoAdvance(movies.length, !isActive);
  const current = movies[index];

  useEffect(() => {
    listRef.current?.scrollToIndex({index, animated: true});
  }, [index]);

  return (
    <View>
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
              style={[styles.backdrop, {width}]}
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
      <View style={styles.caption}>
        <Text variant="title" numberOfLines={1}>
          {current.title}
        </Text>
        <Text color="secondary" numberOfLines={1}>
          {genreNames(current.genreIds, genres)}
        </Text>
        <View style={styles.meta}>
          <MovieMeta
            releaseDate={current.releaseDate}
            rating={current.rating}
          />
          <Text variant="caption" color="secondary">
            {index + 1} / {movies.length}
          </Text>
        </View>
      </View>
    </View>
  );
};

export const HERO_ASPECT_RATIO = 16 / 9;

const styles = StyleSheet.create({
  backdrop: {aspectRatio: HERO_ASPECT_RATIO},
  caption: {
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  meta: {flexDirection: 'row', justifyContent: 'space-between'},
});
