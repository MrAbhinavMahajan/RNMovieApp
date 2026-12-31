import React, {ReactNode} from 'react';
import {FlatList, StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {IconButton} from '@shared/ui/IconButton';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {Movie, OpenMovie} from '../model';
import {POSTER_ASPECT_RATIO, PosterCard} from './PosterCard';

const CARD_WIDTH = 116;
const SKELETONS = [0, 1, 2, 3];

type PosterRailProps = {
  title: string;
  movies: Movie[] | undefined;
  isError: boolean;
  onRetry: () => void;
  onOpenMovie: OpenMovie;
  onViewAll?: () => void;
  empty?: ReactNode;
};

// Without the empty prop, a rail with no movies is not shown.
export const PosterRail = ({
  title,
  movies,
  isError,
  onRetry,
  onOpenMovie,
  onViewAll,
  empty,
}: PosterRailProps) => {
  const isEmpty = movies?.length === 0;
  if (isEmpty && !isError && empty === undefined) {
    return null;
  }
  return (
    <View style={styles.rail}>
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {onViewAll !== undefined && !isEmpty && !isError && (
          <IconButton
            icon="chevron-right"
            label={`${t('common.viewAll')}: ${title}`}
            onPress={onViewAll}
          />
        )}
      </View>
      {isError ? (
        <ErrorView onRetry={onRetry} />
      ) : movies === undefined ? (
        <View style={styles.content}>
          {SKELETONS.map(key => (
            <Skeleton key={key} style={styles.skeleton} />
          ))}
        </View>
      ) : isEmpty ? (
        empty
      ) : (
        <FlatList
          horizontal
          data={movies}
          keyExtractor={movie => String(movie.id)}
          renderItem={({item}) => (
            <PosterCard
              id={item.id}
              title={item.title}
              posterPath={item.posterPath}
              width={CARD_WIDTH}
              onPress={onOpenMovie}
            />
          )}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.content}
          initialNumToRender={4}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  rail: {gap: spacing.sm},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: spacing.lg,
  },
  title: {flex: 1},
  content: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  skeleton: {width: CARD_WIDTH, aspectRatio: POSTER_ASPECT_RATIO},
});
