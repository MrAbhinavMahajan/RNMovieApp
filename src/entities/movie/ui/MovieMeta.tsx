import React from 'react';
import {StyleSheet, View} from 'react-native';
import {formatDate, t} from '@shared/lib/i18n';
import {iconSize, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Icon} from '@shared/ui/Icon';
import {Text} from '@shared/ui/Text';

type MovieMetaProps = {
  releaseDate: string | null;
  rating: number;
  // True when the line is on an image: a row with a star icon.
  onMedia?: boolean;
};

export const MovieMeta = ({
  releaseDate,
  rating,
  onMedia = false,
}: MovieMetaProps) => {
  const {colors} = useTheme();
  const date = releaseDate ? formatDate(releaseDate) : undefined;
  const score = rating > 0 ? rating.toFixed(1) : undefined;
  if (!date && !score) {
    return null;
  }
  const label = [date, score && `${t('movies.rating')} ${score}`]
    .filter(Boolean)
    .join(', ');
  if (!onMedia) {
    return (
      <Text color="secondary" accessibilityLabel={label}>
        {[date, score && `★ ${score}`].filter(Boolean).join(' · ')}
      </Text>
    );
  }
  return (
    <View accessible accessibilityLabel={label} style={styles.row}>
      {date !== undefined && (
        <Text variant="meta" color="onMediaMuted">
          {date}
        </Text>
      )}
      {score !== undefined && (
        <View style={styles.score}>
          <Icon
            name="star"
            size={iconSize.base}
            color={colors.media.textMuted}
          />
          <Text variant="meta" color="onMediaMuted">
            {` ${score}`}
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: spacing.md,
    marginTop: spacing.sm,
  },
  score: {flexDirection: 'row', alignItems: 'center'},
});
