import React from 'react';
import {StyleSheet, View} from 'react-native';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Icon} from './Icon';
import {Pressable} from './Pressable';
import {Text} from './Text';

export type ChipProps = {
  label: string;
  // What a screen reader says. Without it, the label.
  accessibilityLabel?: string;
  onPress: () => void;
  selected?: boolean;
  // Shows a cross: a press takes the chip away.
  removable?: boolean;
  // Colors of data, such as the swatches of a movie. The label says the
  // same thing in words, so the colors are for the eye only.
  swatches?: string[];
};

export const Chip = ({
  label,
  accessibilityLabel,
  onPress,
  selected = false,
  removable = false,
  swatches,
}: ChipProps) => {
  const {colors} = useTheme();
  const textColor = selected ? 'onAction' : 'primary';
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{selected}}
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
        <View
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={styles.swatches}>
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
        <Icon name="close" size={14} color={colors.text[textColor]} />
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
  },
  swatches: {flexDirection: 'row'},
  swatch: {width: 12, height: 12, borderWidth: 1},
});
