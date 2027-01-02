import React from 'react';
import {StyleSheet, View} from 'react-native';
import {ThemeColors, radius, spacing, stroke} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Text} from './Text';

type BadgeTone = 'neutral' | 'accent' | keyof ThemeColors['status'];

type BadgeProps = {
  label: string;
  tone?: BadgeTone;
};

const toneColor = (colors: ThemeColors, tone: BadgeTone): string =>
  ({
    ...colors.status,
    neutral: colors.border.strong,
    accent: colors.action.primary,
  }[tone]);

// A short word about an item: its format, how full it is. The border has
// the color of the tone, and the word says the same thing, so the color is
// for the eye only. The text has the color of all text, so it is clear on
// each surface.
export const Badge = ({label, tone = 'neutral'}: BadgeProps) => {
  const {colors} = useTheme();
  return (
    <View style={[styles.badge, {borderColor: toneColor(colors, tone)}]}>
      <Text variant="caption" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: stroke.thin,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs / 2,
  },
});
