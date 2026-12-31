import React from 'react';
import {StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Icon, IconName} from '@shared/ui/Icon';
import {Pressable} from '@shared/ui/Pressable';
import {Text} from '@shared/ui/Text';
import {
  useLibraryMembership,
  useRating,
  useSetMembership,
  useSetRating,
} from '../api/libraryApi';

type ToggleProps = {
  kind: 'favorites' | 'watchlist';
  label: string;
  icons: [off: IconName, on: IconName];
  accountId: string;
  movieId: number;
};

const Toggle = ({kind, label, icons, accountId, movieId}: ToggleProps) => {
  const {colors} = useTheme();
  const {data: isOn = false, isPending} = useLibraryMembership(
    kind,
    accountId,
    movieId,
  );
  const {mutate} = useSetMembership(kind, accountId);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{checked: isOn, busy: isPending}}
      disabled={isPending}
      onPress={() => mutate({movieId, value: !isOn})}
      style={[styles.toggle, {borderColor: colors.border.subtle}]}>
      <Icon name={icons[isOn ? 1 : 0]} color={colors.action.primary} />
      <Text variant="caption">{label}</Text>
    </Pressable>
  );
};

const STARS = [1, 2, 3, 4, 5];

// TMDB keeps a rating from 1 to 10. One star is 2 points.
const Rating = ({accountId, movieId}: LibraryActionsProps) => {
  const {colors} = useTheme();
  const {data: rating = null, isError} = useRating(movieId);
  const {mutate, isError: saveFailed} = useSetRating(accountId, movieId);
  const stars = rating === null ? 0 : Math.round(rating / 2);
  // Without the current rating, a press could replace a rating by mistake.
  if (isError) {
    return null;
  }
  return (
    <View style={styles.rating}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('library.rating')}
        style={styles.stars}>
        {STARS.map(star => (
          <Pressable
            key={star}
            accessibilityRole="radio"
            accessibilityLabel={`${star} / ${STARS.length}`}
            accessibilityState={{checked: star === stars}}
            onPress={() => mutate(star === stars ? null : star * 2)}
            style={styles.star}>
            <Icon
              name={star <= stars ? 'star' : 'star-outline'}
              color={colors.action.primary}
            />
          </Pressable>
        ))}
      </View>
      {saveFailed && (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{color: colors.status.danger}}>
          {t('error.generic.subtitle')}
        </Text>
      )}
    </View>
  );
};

type LibraryActionsProps = {accountId: string; movieId: number};

export const LibraryActions = (props: LibraryActionsProps) => (
  <>
    <Toggle
      kind="favorites"
      label={t('library.action.favorite')}
      icons={['favorite-outline', 'favorite']}
      {...props}
    />
    <Toggle
      kind="watchlist"
      label={t('library.action.watchlist')}
      icons={['bookmark-outline', 'bookmark']}
      {...props}
    />
    <Rating {...props} />
  </>
);

const styles = StyleSheet.create({
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  // The full width of the row, so the stars are on their own line.
  rating: {flexBasis: '100%', gap: spacing.xs},
  stars: {flexDirection: 'row'},
  star: {alignItems: 'center', justifyContent: 'center'},
});
