import React from 'react';
import {ActivityIndicator, StyleSheet} from 'react-native';
import {radius, spacing, stroke} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Pressable} from './Pressable';
import {Text} from './Text';

export type ButtonProps = {
  label: string;
  // What a screen reader says, when the label needs more words there.
  accessibilityLabel?: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  busy?: boolean;
};

export const Button = ({
  label,
  accessibilityLabel,
  onPress,
  variant = 'primary',
  busy = false,
}: ButtonProps) => {
  const {colors} = useTheme();
  const isPrimary = variant === 'primary';
  const textColor = isPrimary ? 'onAction' : 'primary';
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{busy, disabled: busy}}
      disabled={busy}
      onPress={onPress}
      style={[
        styles.button,
        {
          backgroundColor: isPrimary ? colors.action.primary : undefined,
          borderColor: isPrimary ? colors.action.primary : colors.text.primary,
        },
      ]}>
      {busy ? (
        <ActivityIndicator color={colors.text[textColor]} />
      ) : (
        <Text variant="title" color={textColor}>
          {label}
        </Text>
      )}
    </Pressable>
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
