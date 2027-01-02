import React from 'react';
import {ActivityIndicator, StyleSheet} from 'react-native';
import {radius, spacing, stroke} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {ScalePressable} from './Pressable';
import {Text} from './Text';

export type ButtonProps = {
  label: string;
  // What a screen reader says, when the label needs more words there.
  accessibilityLabel?: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  busy?: boolean;
  // The button shows, and does nothing: the user sees what comes next and
  // that a step is not complete.
  disabled?: boolean;
};

export const Button = ({
  label,
  accessibilityLabel,
  onPress,
  variant = 'primary',
  busy = false,
  disabled = false,
}: ButtonProps) => {
  const {colors} = useTheme();
  const isPrimary = variant === 'primary';
  const enabledText = isPrimary ? 'onAction' : 'primary';
  const textColor = disabled ? 'disabled' : enabledText;
  const fill = disabled ? colors.action.disabled : colors.action.primary;
  const outline = disabled ? colors.action.disabled : colors.text.primary;
  return (
    <ScalePressable
      feedback="soft"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{busy, disabled: busy || disabled}}
      disabled={busy || disabled}
      onPress={onPress}
      style={[
        styles.button,
        {
          backgroundColor: isPrimary ? fill : undefined,
          borderColor: isPrimary ? fill : outline,
        },
      ]}>
      {busy ? (
        <ActivityIndicator color={colors.text[textColor]} />
      ) : (
        <Text variant="title" color={textColor}>
          {label}
        </Text>
      )}
    </ScalePressable>
  );
};

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: stroke.thin,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
});
