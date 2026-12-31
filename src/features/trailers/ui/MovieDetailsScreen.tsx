import React, {ReactNode} from 'react';
import {FlatList, StyleSheet, View} from 'react-native';
import {OpenMovie, PosterRail, useMovies} from '@entities/movie';
import {isLoadError, toFeed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {ExpandableText} from '@shared/ui/ExpandableText';
import {IconButton} from '@shared/ui/IconButton';
import {ListFooter} from '@shared/ui/ListFooter';
import {ScreenHeader} from '@shared/ui/ScreenHeader';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView, StateView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {useMovieDetails, useReviews} from '../api/detailsApi';
import {useShareMovie} from '../hooks/useShareMovie';
import {TrailerPlayer} from './TrailerPlayer';

type MovieDetailsScreenProps = {
  movieId: number;
  title: string;
  actions?: ReactNode;
  // The main action of the screen, above the other actions.
  primaryAction?: ReactNode;
  onBack: () => void;
  onOpenMovie: OpenMovie;
  onViewAllSimilar: () => void;
};

export const MovieDetailsScreen = ({
  movieId,
  title,
  actions,
  primaryAction,
  onBack,
  onOpenMovie,
  onViewAllSimilar,
}: MovieDetailsScreenProps) => {
  const {colors, typography} = useTheme();
  const details = useMovieDetails(movieId);
  const similar = useMovies({kind: 'similar', movieId});
  const {items: reviews, ...reviewFeed} = toFeed(useReviews(movieId));
  const share = useShareMovie(movieId, title);

  const header = (
    <View style={styles.sections}>
      <TrailerPlayer movieId={movieId} />
      <View style={styles.section}>
        {isLoadError(details) ? (
          <ErrorView onRetry={details.refetch} />
        ) : details.data === undefined ? (
          // The same heights as the title, the genres and two lines of overview.
          <>
            <Skeleton style={{height: typography.display.lineHeight}} />
            <Skeleton style={{height: typography.body.lineHeight}} />
            <Skeleton style={{height: typography.body.lineHeight * 2}} />
          </>
        ) : (
          <>
            <Text variant="display" accessibilityRole="header">
              {details.data.title}
            </Text>
            <Text color="secondary">{details.data.genres.join(' | ')}</Text>
            {details.data.overview !== '' && (
              <ExpandableText text={details.data.overview} lines={2} />
            )}
          </>
        )}
        {primaryAction}
        <View style={styles.actions}>{actions}</View>
      </View>
      <PosterRail
        title={t('movies.list.similar')}
        movies={similar.data}
        isError={isLoadError(similar)}
        onRetry={similar.refetch}
        onOpenMovie={onOpenMovie}
        onViewAll={onViewAllSimilar}
      />
      <View style={styles.section}>
        <Text variant="title" accessibilityRole="header">
          {t('details.reviews')}
        </Text>
        {reviewFeed.isError ? (
          <ErrorView onRetry={reviewFeed.onRefresh} />
        ) : reviews === undefined ? (
          <Skeleton style={styles.reviewSkeleton} />
        ) : (
          reviews.length === 0 && (
            <StateView title={t('details.reviews.empty')} />
          )
        )}
      </View>
    </View>
  );

  return (
    <View style={[styles.screen, {backgroundColor: colors.surface.canvas}]}>
      <ScreenHeader
        title={title}
        onBack={onBack}
        right={
          <IconButton icon="share" label={t('details.share')} onPress={share} />
        }
      />
      <FlatList
        data={reviews}
        keyExtractor={review => review.id}
        ListHeaderComponent={header}
        renderItem={({item}) => (
          <View
            style={[
              styles.review,
              {
                backgroundColor: colors.surface.elevated,
                borderColor: colors.border.subtle,
              },
            ]}>
            <Text variant="title">{item.author}</Text>
            <ExpandableText text={item.content} lines={3} />
          </View>
        )}
        contentContainerStyle={styles.content}
        onEndReached={reviewFeed.onEndReached}
        ListFooterComponent={
          <ListFooter
            isLoading={reviewFeed.isFetchingNextPage}
            failed={reviewFeed.nextPageFailed}
            onRetry={reviewFeed.onEndReached}
          />
        }
      />
    </View>
  );
};

const REVIEW_SKELETON_HEIGHT = 96;

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {gap: spacing.md, paddingBottom: spacing.xxl},
  sections: {gap: spacing.lg},
  section: {gap: spacing.sm, paddingHorizontal: spacing.lg},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm},
  reviewSkeleton: {height: REVIEW_SKELETON_HEIGHT},
  review: {
    gap: spacing.xs,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
  },
});
