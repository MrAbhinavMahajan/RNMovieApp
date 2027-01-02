import React, {useRef} from 'react';
import {FlatList, StyleSheet, View, useWindowDimensions} from 'react-native';
import {Feed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {ratio, spacing} from '@shared/theme/themes';
import {IconName} from '@shared/ui/Icon';
import {feedListProps} from '@shared/ui/ListFooter';
import {useScrollTop} from '@shared/ui/ScrollTopButton';
import {Skeletons} from '@shared/ui/Skeleton';
import {ErrorCard, StateCard} from '@shared/ui/StateCard';
import {Movie, OpenMovie} from '../model';
import {PosterCard} from './PosterCard';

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
  // True when a press takes the card out of the list.
  exitOnPress?: boolean;
  // The height of a bar of the OS that is on the bottom of the grid.
  bottomInset?: number;
};

export const PosterGrid = ({
  movies,
  onPressMovie,
  badge,
  cardLabel,
  emptyMessage,
  exitOnPress,
  bottomInset,
  ...feed
}: PosterGridProps) => {
  const {width} = useWindowDimensions();
  const cardWidth = Math.floor(
    (width - PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS,
  );
  const listRef = useRef<FlatList<Movie>>(null);
  const top = useScrollTop(
    animated => listRef.current?.scrollToOffset({offset: 0, animated}),
    bottomInset,
  );

  if (feed.isError) {
    return <ErrorCard onRetry={feed.onRefresh} />;
  }
  if (movies === undefined) {
    return (
      <View style={[styles.content, styles.row, styles.wrap]}>
        <Skeletons
          count={SKELETON_COUNT}
          style={{width: cardWidth, aspectRatio: ratio.poster}}
        />
      </View>
    );
  }
  return (
    <>
      <FlatList
        ref={listRef}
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
            exitOnPress={exitOnPress}
          />
        )}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          <StateCard title={t('empty.generic.title')} message={emptyMessage} />
        }
        {...feedListProps(feed)}
        {...top.listProps}
      />
      {top.button}
    </>
  );
};

const styles = StyleSheet.create({
  content: {gap: GAP, padding: PADDING},
  row: {flexDirection: 'row', gap: GAP},
  wrap: {flexWrap: 'wrap'},
});
