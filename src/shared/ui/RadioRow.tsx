import React from 'react';
import {StyleSheet} from 'react-native';
import {spacing, TypographyVariant} from '@shared/theme/themes';
import {Icon} from './Icon';
import {Pressable} from './Pressable';
import {Text} from './Text';

type RadioRowProps = {
  label: string;
  checked: boolean;
  onPress: () => void;
  disabled?: boolean;
  variant?: TypographyVariant;
};

export const RadioRow = ({
  label,
  checked,
  onPress,
  disabled,
  variant,
}: RadioRowProps) => (
  <Pressable
    accessibilityRole="radio"
    accessibilityLabel={label}
    accessibilityState={{checked, disabled}}
    disabled={disabled}
    onPress={onPress}
    style={styles.row}>
    <Icon name={checked ? 'radio-button-checked' : 'radio-button-unchecked'} />
    <Text variant={variant}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
});
