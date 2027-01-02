import React from 'react';
import {StyleSheet, View} from 'react-native';
import {iconSize, radius, spacing, stroke} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {hiddenFromScreenReader} from './a11y';
import {Icon} from './Icon';
import {Pressable} from './Pressable';
import {Text} from './Text';

export type ChipProps = {
  label: string;
  // What a screen reader says. Without it, the label.
  accessibilityLabel?: string;
  onPress: () => void;
  selected?: boolean;
  // What the chip is for a screen reader. A radio says 'checked', and a
  // button or a tab says 'selected'.
  role?: 'button' | 'radio' | 'tab';
  // Shows a cross: a press takes the chip away.
  removable?: boolean;
  // Colors of data, such as the swatches of a movie. The label says the
  // same thing in words, so the colors are for the eye only.
  swatches?: string[];
};

const SWATCH_SIZE = 12;

export const Chip = ({
  label,
  accessibilityLabel,
  onPress,
  selected = false,
  role = 'button',
  removable = false,
  swatches,
}: ChipProps) => {
  const {colors} = useTheme();
  const textColor = selected ? 'onAction' : 'primary';
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? {checked: selected} : {selected}}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected
            ? colors.action.primary
            : colors.surface.elevated,
          borderColor: selected ? colors.action.primary : colors.border.subtle,
        },
      ]}>
      {swatches !== undefined && swatches.length > 0 && (
        <View {...hiddenFromScreenReader} style={styles.swatches}>
          {swatches.slice(0, 4).map((hex, index) => (
            <View
              key={`${hex}-${index}`}
              style={[
                styles.swatch,
                {backgroundColor: hex, borderColor: colors.border.subtle},
              ]}
            />
          ))}
        </View>
      )}
      <Text variant="caption" color={textColor} numberOfLines={1}>
        {label}
      </Text>
      {removable && (
        <Icon name="close" size={iconSize.sm} color={colors.text[textColor]} />
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: stroke.thin,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
  },
  swatches: {flexDirection: 'row'},
  swatch: {width: SWATCH_SIZE, height: SWATCH_SIZE, borderWidth: stroke.thin},
});
