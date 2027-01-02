import React from 'react';
import {FlatList, StyleSheet, View, useWindowDimensions} from 'react-native';
import {Feed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {IconName} from '@shared/ui/Icon';
import {feedListProps} from '@shared/ui/ListFooter';
import {Skeletons} from '@shared/ui/Skeleton';
import {ErrorView, StateView} from '@shared/ui/StateView';
import {Movie, OpenMovie} from '../model';
import {POSTER_ASPECT_RATIO, PosterCard} from './PosterCard';

const COLUMNS = 3;
const GAP = spacing.sm;
const PADDING = spacing.lg;
const SKELETON_COUNT = 6;

type PosterGridProps = Feed & {
  movies: Movie[] | undefined;
  onPressMovie: OpenMovie;
  badge?: IconName;
  cardLabel?: (title: string) => string;
  emptyMessage?: string;
};

export const PosterGrid = ({
  movies,
  onPressMovie,
  badge,
  cardLabel,
  emptyMessage,
  ...feed
}: PosterGridProps) => {
  const {width} = useWindowDimensions();
  const cardWidth = Math.floor(
    (width - PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS,
  );

  if (feed.isError) {
    return <ErrorView onRetry={feed.onRefresh} />;
  }
  if (movies === undefined) {
    return (
      <View style={[styles.content, styles.row, styles.wrap]}>
        <Skeletons
          count={SKELETON_COUNT}
          style={{width: cardWidth, aspectRatio: POSTER_ASPECT_RATIO}}
        />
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
      keyboardDismissMode="on-drag"
      ListEmptyComponent={
        <StateView title={t('empty.generic.title')} message={emptyMessage} />
      }
      {...feedListProps(feed)}
    />
  );
};

const styles = StyleSheet.create({
  content: {gap: GAP, padding: PADDING},
  row: {flexDirection: 'row', gap: GAP},
  wrap: {flexWrap: 'wrap'},
});
