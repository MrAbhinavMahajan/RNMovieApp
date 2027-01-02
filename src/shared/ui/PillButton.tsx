import React from 'react';
import {StyleSheet} from 'react-native';
import {iconSize, radius, spacing, stroke} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Icon, IconName} from './Icon';
import {PressableProps, ScalePressable} from './Pressable';
import {Text} from './Text';

type PillButtonProps = {
  icon: IconName;
  label: string;
  onPress: () => void;
} & Pick<
  PressableProps,
  'accessibilityRole' | 'accessibilityState' | 'disabled'
>;

// A small action with an icon and a word, such as a favorite or a share.
export const PillButton = ({icon, label, ...rest}: PillButtonProps) => {
  const {colors} = useTheme();
  return (
    <ScalePressable
      accessibilityLabel={label}
      style={[styles.pill, {borderColor: colors.border.subtle}]}
      {...rest}>
      <Icon name={icon} size={iconSize.md} color={colors.action.primary} />
      <Text variant="metaSemiBold">{label}</Text>
    </ScalePressable>
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: stroke.thin,
    borderRadius: radius.pill,
  },
});
