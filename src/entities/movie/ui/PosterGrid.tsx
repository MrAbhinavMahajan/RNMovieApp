import React from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {IconName} from '@shared/ui/Icon';
import {ListFooter} from '@shared/ui/ListFooter';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView, StateView} from '@shared/ui/StateView';
import {Movie, OpenMovie} from '../model';
import {POSTER_ASPECT_RATIO, PosterCard} from './PosterCard';

const COLUMNS = 3;
const GAP = spacing.sm;
const PADDING = spacing.lg;
const SKELETONS = [0, 1, 2, 3, 4, 5];

type PosterGridProps = {
  movies: Movie[] | undefined;
  isError: boolean;
  isRefreshing: boolean;
  isFetchingNextPage: boolean;
  nextPageFailed: boolean;
  onEndReached: () => void;
  onRefresh: () => void;
  onPressMovie: OpenMovie;
  badge?: IconName;
  cardLabel?: (title: string) => string;
  emptyMessage?: string;
};

export const PosterGrid = ({
  movies,
  isError,
  isRefreshing,
  isFetchingNextPage,
  nextPageFailed,
  onEndReached,
  onRefresh,
  onPressMovie,
  badge,
  cardLabel,
  emptyMessage,
}: PosterGridProps) => {
  const {width} = useWindowDimensions();
  const cardWidth = Math.floor(
    (width - PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS,
  );

  if (isError) {
    return <ErrorView onRetry={onRefresh} />;
  }
  if (movies === undefined) {
    return (
      <View style={[styles.content, styles.row, styles.wrap]}>
        {SKELETONS.map(key => (
          <Skeleton
            key={key}
            style={{width: cardWidth, aspectRatio: POSTER_ASPECT_RATIO}}
          />
        ))}
      </View>
    );
  }
  return (
    <FlatList
      data={movies}
      keyExtractor={movie => String(movie.id)}
      numColumns={COLUMNS}
      renderItem={({item}) => (
        <PosterCard
          id={item.id}
          title={item.title}
          posterPath={item.posterPath}
          width={cardWidth}
          onPress={onPressMovie}
          badge={badge}
          label={cardLabel?.(item.title)}
        />
      )}
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.content}
      onEndReached={onEndReached}
      onEndReachedThreshold={2}
      keyboardDismissMode="on-drag"
      refreshControl={
        <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
      }
      ListEmptyComponent={
        <StateView title={t('empty.generic.title')} message={emptyMessage} />
      }
      ListFooterComponent={
        <ListFooter
          isLoading={isFetchingNextPage}
          failed={nextPageFailed}
          onRetry={onEndReached}
        />
      }
    />
  );
};

const styles = StyleSheet.create({
  content: {gap: GAP, padding: PADDING},
  row: {flexDirection: 'row', gap: GAP},
  wrap: {flexWrap: 'wrap'},
});
