import type {VibeResult} from '@contracts';
import React, {ReactNode, memo, useEffect, useState} from 'react';
import {
  AccessibilityInfo,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {MovieMeta, OpenMovie, imageUrl} from '@entities/movie';
import {trackEvent} from '@shared/lib/analytics';
import {fill, t} from '@shared/lib/i18n';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {AttributionFooter} from '@shared/ui/AttributionFooter';
import {Chip} from '@shared/ui/Chip';
import {ListFooter} from '@shared/ui/ListFooter';
import {Pressable} from '@shared/ui/Pressable';
import {RemoteImage} from '@shared/ui/RemoteImage';
import {Skeleton} from '@shared/ui/Skeleton';
import {StateView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {useVibeSearch} from '../hooks/useVibeSearch';
import {
  MIN_QUERY_LENGTH,
  moodLabel,
  resultCountLabel,
  resultDetails,
  whereToWatch,
} from '../model/vibe';
import {MoodSheet} from './MoodSheet';

type VibeSearchScreenProps = {
  // The text in the search field.
  typed: string;
  // The text that the user sent with the Search key. The search by
  // description runs for this text only: a parse for each letter would use
  // the budget of the model.
  submitted: string;
  cityId: string | null;
  topInset: number;
  onOpenMovie: OpenMovie;
  // The title search of the app. It shows while the user types, with no
  // query, and when the server does not answer.
  fallback: ReactNode;
};

const ROW_POSTER_WIDTH = 80;
const SKELETONS = [0, 1, 2, 3];

const ResultRow = memo(
  ({result, onPress}: {result: VibeResult; onPress: OpenMovie}) => {
    const details = resultDetails(result);
    const where = whereToWatch(result);
    return (
      <Pressable
        accessibilityLabel={[result.title, details, where]
          .filter(Boolean)
          .join(', ')}
        onPress={() => onPress({id: result.tmdbId, title: result.title})}
        style={styles.row}>
        <RemoteImage
          uri={imageUrl(result.posterPath, 'w185')}
          fallback={result.title.charAt(0)}
          style={styles.rowPoster}
        />
        <View style={styles.rowText}>
          <Text variant="title" numberOfLines={1}>
            {result.title}
          </Text>
          {details !== '' && (
            <Text variant="caption" numberOfLines={2}>
              {details}
            </Text>
          )}
          <Text color="secondary" numberOfLines={2}>
            {result.overview}
          </Text>
          <MovieMeta releaseDate={result.releaseDate} rating={result.rating} />
          {where !== null && (
            <Text variant="caption" color="secondary" numberOfLines={1}>
              {where}
            </Text>
          )}
        </View>
      </Pressable>
    );
  },
);

export const VibeSearchScreen = ({
  typed,
  submitted,
  cityId,
  topInset,
  onOpenMovie,
  fallback,
}: VibeSearchScreenProps) => {
  const {colors} = useTheme();
  const [moodSheetOpen, setMoodSheetOpen] = useState(false);
  // After an edit of the sent text, the results of the old text go, and
  // the title search shows for the new text.
  const isEditing = typed.trim() !== submitted.trim();
  const search = useVibeSearch(isEditing ? '' : submitted, cityId);
  const showResults = search.status === 'ready' || search.status === 'loading';
  const count = search.items.length;

  // One event for each text that the user sent. The text stays in the app.
  const sentText = submitted.trim();
  useEffect(() => {
    if (sentText.length >= MIN_QUERY_LENGTH) {
      trackEvent('vibe_search_submitted', {length: sentText.length});
    }
  }, [sentText]);

  // A screen reader hears the number of results when they arrive.
  useEffect(() => {
    if (search.status === 'ready') {
      AccessibilityInfo.announceForAccessibility(resultCountLabel(count));
    }
  }, [search.status, count]);

  const canSubmit =
    isEditing && typed.trim().length >= MIN_QUERY_LENGTH && !showResults;

  return (
    <View
      style={[
        styles.screen,
        {backgroundColor: colors.surface.canvas, paddingTop: topInset},
      ]}>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.chips}>
          <Chip
            label={
              search.mood === null
                ? t('vibe.mood.label')
                : moodLabel(search.mood)
            }
            accessibilityLabel={
              search.mood === null
                ? t('vibe.mood.label')
                : `${t('vibe.mood.label')}: ${moodLabel(search.mood)}`
            }
            selected={search.mood !== null}
            onPress={() => setMoodSheetOpen(true)}
          />
          {search.chips.map(chip => (
            <Chip
              key={chip.key}
              label={chip.label}
              accessibilityLabel={fill(t('vibe.chip.remove'), {
                label: chip.label,
              })}
              removable
              onPress={() => search.removeChip(chip.key)}
            />
          ))}
        </ScrollView>
        {canSubmit && (
          <Text color="secondary" style={styles.notice}>
            {t('vibe.hint.submit')}
          </Text>
        )}
        {search.status === 'unavailable' && (
          <Text
            color="secondary"
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={styles.notice}>
            {t('vibe.fallback')}
          </Text>
        )}
      </View>

      {!showResults ? (
        <View style={styles.screen}>{fallback}</View>
      ) : search.status === 'loading' ? (
        <View accessibilityLabel={t('common.loading')} style={styles.results}>
          {SKELETONS.map(key => (
            <Skeleton key={key} style={styles.rowPoster} />
          ))}
        </View>
      ) : (
        <FlatList
          accessibilityLabel={t('vibe.results')}
          data={search.items}
          keyExtractor={result => String(result.tmdbId)}
          renderItem={({item}) => (
            <ResultRow
              result={item}
              onPress={movie => {
                trackEvent('vibe_result_opened', {
                  position: search.items.indexOf(item),
                });
                onOpenMovie(movie);
              }}
            />
          )}
          contentContainerStyle={styles.results}
          keyboardDismissMode="on-drag"
          onEndReached={search.onEndReached}
          onEndReachedThreshold={2}
          refreshControl={
            <RefreshControl
              refreshing={search.isRefreshing}
              onRefresh={search.onRefresh}
            />
          }
          ListEmptyComponent={
            <StateView
              title={t('vibe.results.none')}
              message={t('vibe.empty.hint')}
            />
          }
          ListFooterComponent={
            <>
              <ListFooter
                isLoading={search.isFetchingNextPage}
                failed={search.nextPageFailed}
                onRetry={search.onEndReached}
              />
              <AttributionFooter lines={search.attribution} />
            </>
          }
        />
      )}

      {/* The sheet reads the moods of the server, so it exists when open only. */}
      {moodSheetOpen && (
        <MoodSheet
          visible
          selected={search.mood}
          onSelect={search.setMood}
          onClose={() => setMoodSheetOpen(false)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1},
  chips: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  notice: {paddingHorizontal: spacing.lg, paddingBottom: spacing.sm},
  results: {gap: spacing.md, padding: spacing.lg},
  row: {flexDirection: 'row', gap: spacing.md},
  rowPoster: {
    width: ROW_POSTER_WIDTH,
    aspectRatio: 2 / 3,
    borderRadius: radius.md,
  },
  rowText: {flex: 1, gap: spacing.xs},
});
