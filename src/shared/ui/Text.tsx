import React from 'react';
import {Text as RNText, TextProps as RNTextProps} from 'react-native';
import {ThemeColors, TypographyVariant} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';

export type TextProps = RNTextProps & {
  variant?: TypographyVariant;
  color?: keyof ThemeColors['text'];
};

export const Text = ({
  variant = 'body',
  color = 'primary',
  style,
  ...rest
}: TextProps) => {
  const {colors, typography} = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={2}
      style={[typography[variant], {color: colors.text[color]}, style]}
      {...rest}
    />
  );
};
