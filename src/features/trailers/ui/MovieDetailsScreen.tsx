import React, {ReactNode} from 'react';
import {FlatList, StyleSheet, View} from 'react-native';
import {OpenMovie, PosterRail, useMovies} from '@entities/movie';
import {isLoadError, toFeed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useCardStyle} from '@shared/theme/useCardStyle';
import {useTheme} from '@shared/theme/useTheme';
import {ExpandableText} from '@shared/ui/ExpandableText';
import {IconButton} from '@shared/ui/IconButton';
import {ListFooter} from '@shared/ui/ListFooter';
import {QueryView} from '@shared/ui/QueryView';
import {Screen} from '@shared/ui/Screen';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView, StateView} from '@shared/ui/StateView';
import {Heading, Text} from '@shared/ui/Text';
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
  const {typography} = useTheme();
  const cardStyle = useCardStyle();
  const details = useMovieDetails(movieId);
  const similar = useMovies({kind: 'similar', movieId});
  const {items: reviews, ...reviewFeed} = toFeed(useReviews(movieId));
  const share = useShareMovie(movieId, title);

  const header = (
    <View style={styles.sections}>
      <TrailerPlayer movieId={movieId} />
      <View style={styles.section}>
        <QueryView
          query={details}
          // The same heights as the title, the genres and two lines of overview.
          skeleton={
            <>
              <Skeleton style={{height: typography.display.lineHeight}} />
              <Skeleton style={{height: typography.body.lineHeight}} />
              <Skeleton style={{height: typography.body.lineHeight * 2}} />
            </>
          }>
          {({title: name, genres, overview}) => (
            <>
              <Heading variant="display">{name}</Heading>
              <Text color="secondary">{genres.join(' | ')}</Text>
              {overview !== '' && <ExpandableText text={overview} lines={2} />}
            </>
          )}
        </QueryView>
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
        <Heading>{t('details.reviews')}</Heading>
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
    <Screen
      title={title}
      onBack={onBack}
      right={
        <IconButton icon="share" label={t('details.share')} onPress={share} />
      }>
      <FlatList
        data={reviews}
        keyExtractor={review => review.id}
        ListHeaderComponent={header}
        renderItem={({item}) => (
          <View style={[cardStyle, styles.review]}>
            <Text variant="title">{item.author}</Text>
            <ExpandableText text={item.content} lines={3} />
          </View>
        )}
        contentContainerStyle={styles.content}
        onEndReached={reviewFeed.onEndReached}
        ListFooterComponent={<ListFooter {...reviewFeed} />}
      />
    </Screen>
  );
};

const REVIEW_SKELETON_HEIGHT = 96;

const styles = StyleSheet.create({
  content: {gap: spacing.md, paddingBottom: spacing.xxl},
  sections: {gap: spacing.lg},
  section: {gap: spacing.sm, paddingHorizontal: spacing.lg},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm},
  reviewSkeleton: {height: REVIEW_SKELETON_HEIGHT},
  review: {marginHorizontal: spacing.lg},
});
