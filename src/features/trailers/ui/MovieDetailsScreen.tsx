import React, {ReactNode} from 'react';
import {FlatList, StyleSheet, View} from 'react-native';
import {OpenMovie, PosterRail, useMovies} from '@entities/movie';
import {firstLoad, isLoadError, toFeed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {Enter} from '@shared/motion/Enter';
import {spacing} from '@shared/theme/themes';
import {useCardStyle} from '@shared/theme/useCardStyle';
import {useTheme} from '@shared/theme/useTheme';
import {ChipRow} from '@shared/ui/ChipRow';
import {ExpandableText} from '@shared/ui/ExpandableText';
import {ListFooter} from '@shared/ui/ListFooter';
import {PillButton} from '@shared/ui/PillButton';
import {QueryView} from '@shared/ui/QueryView';
import {Screen} from '@shared/ui/Screen';
import {Skeleton} from '@shared/ui/Skeleton';
import {StateCard} from '@shared/ui/StateCard';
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
  const {colors, typography} = useTheme();
  const card = [styles.section, {backgroundColor: colors.surface.elevated}];
  const cardStyle = useCardStyle();
  const details = useMovieDetails(movieId);
  const similar = useMovies({kind: 'similar', movieId});
  const {items: reviews, ...reviewFeed} = toFeed(useReviews(movieId));
  const share = useShareMovie(movieId, title);

  const header = (
    <View style={styles.sections}>
      <TrailerPlayer movieId={movieId} />
      <View style={card}>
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
            <Enter from="right" style={styles.details}>
              <Heading style={styles.centered}>{name}</Heading>
              <Text variant="meta" color="secondary" style={styles.centered}>
                {genres.join(' | ')}
              </Text>
              {overview !== '' && <ExpandableText text={overview} lines={2} />}
            </Enter>
          )}
        </QueryView>
        {primaryAction}
        <ChipRow>
          {actions}
          <PillButton icon="share" label={t('details.share')} onPress={share} />
        </ChipRow>
      </View>
      <PosterRail
        title={t('movies.list.similar')}
        movies={similar.data}
        isError={isLoadError(similar)}
        onRetry={similar.refetch}
        onOpenMovie={onOpenMovie}
        onViewAll={onViewAllSimilar}
      />
      <View style={card}>
        <Heading>{t('details.reviews')}</Heading>
        <QueryView
          query={firstLoad(reviews, reviewFeed)}
          skeleton={<Skeleton style={styles.reviewSkeleton} />}>
          {items =>
            items.length === 0 && (
              <StateCard
                icon="rate-review"
                title={t('details.reviews.empty')}
                message={t('details.reviews.empty.message')}
              />
            )
          }
        </QueryView>
      </View>
    </View>
  );

  return (
    <Screen title={title} onBack={onBack}>
      <FlatList
        data={reviews}
        keyExtractor={review => review.id}
        ListHeaderComponent={header}
        renderItem={({item}) => (
          <Enter style={[cardStyle, styles.review]}>
            <Text variant="title">{item.author}</Text>
            <ExpandableText text={item.content} lines={3} />
          </Enter>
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
  sections: {gap: spacing.sm, paddingTop: spacing.sm},
  section: {gap: spacing.sm, padding: spacing.lg},
  details: {gap: spacing.xs},
  centered: {textAlign: 'center'},
  reviewSkeleton: {height: REVIEW_SKELETON_HEIGHT},
  review: {marginHorizontal: spacing.lg},
});
