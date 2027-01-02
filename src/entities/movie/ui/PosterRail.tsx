import React, {ReactNode} from 'react';
import {ActivityIndicator, FlatList, StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {ratio, size, spacing, touchTarget} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {IconButton} from '@shared/ui/IconButton';
import {Skeletons} from '@shared/ui/Skeleton';
import {ErrorCard} from '@shared/ui/StateCard';
import {Heading} from '@shared/ui/Text';
import {Movie, OpenMovie} from '../model';
import {PosterCard} from './PosterCard';

const CARD_WIDTH = size.poster.rail;
const SKELETON_COUNT = 4;

type PosterRailProps = {
  title: string;
  movies: Movie[] | undefined;
  isError: boolean;
  onRetry: () => void;
  onOpenMovie: OpenMovie;
  onViewAll?: () => void;
  empty?: ReactNode;
  // The side that the cards come in from.
  enterFrom?: 'left' | 'right';
  // True while the list is read again: a spinner shows on the rail.
  isRefreshing?: boolean;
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
  enterFrom,
  isRefreshing = false,
}: PosterRailProps) => {
  const {colors} = useTheme();
  const isEmpty = movies?.length === 0;
  if (isEmpty && !isError && empty === undefined) {
    return null;
  }
  const body = () => {
    if (isError) {
      return <ErrorCard onRetry={onRetry} />;
    }
    if (movies === undefined) {
      return (
        <View style={styles.content}>
          <Skeletons count={SKELETON_COUNT} style={styles.skeleton} />
        </View>
      );
    }
    if (isEmpty) {
      return empty;
    }
    return (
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
            enterFrom={enterFrom}
          />
        )}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}
        initialNumToRender={4}
      />
    );
  };
  return (
    <View style={[styles.rail, {backgroundColor: colors.surface.elevated}]}>
      <View style={styles.header}>
        <Heading style={styles.title}>{title}</Heading>
        {onViewAll !== undefined && !isEmpty && !isError && (
          <IconButton
            icon="chevron-right"
            label={`${t('common.viewAll')}: ${title}`}
            onPress={onViewAll}
          />
        )}
      </View>
      {body()}
      {isRefreshing && (
        <ActivityIndicator
          color={colors.text.primary}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  rail: {gap: spacing.sm, paddingTop: spacing.lg, paddingBottom: spacing.xl},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget,
    paddingHorizontal: spacing.lg,
  },
  title: {flex: 1},
  content: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  skeleton: {width: CARD_WIDTH, aspectRatio: ratio.poster},
});
