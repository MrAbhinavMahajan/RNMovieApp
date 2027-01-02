import React from 'react';
import {StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Icon, IconName} from '@shared/ui/Icon';
import {PillButton} from '@shared/ui/PillButton';
import {ScalePressable} from '@shared/ui/Pressable';
import {ErrorText} from '@shared/ui/Text';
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
  const {data: isOn = false, isPending} = useLibraryMembership(
    kind,
    accountId,
    movieId,
  );
  const {mutate} = useSetMembership(kind, accountId);
  return (
    <PillButton
      icon={icons[isOn ? 1 : 0]}
      label={label}
      accessibilityRole="switch"
      accessibilityState={{checked: isOn, busy: isPending}}
      disabled={isPending}
      onPress={() => mutate({movieId, value: !isOn})}
    />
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
          <ScalePressable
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
          </ScalePressable>
        ))}
      </View>
      {saveFailed && <ErrorText>{t('error.generic.subtitle')}</ErrorText>}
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
  // The full width of the row, so the stars are on their own line.
  rating: {flexBasis: '100%', gap: spacing.xs},
  stars: {flexDirection: 'row'},
  star: {alignItems: 'center', justifyContent: 'center'},
});
