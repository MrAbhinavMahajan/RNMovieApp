import React from 'react';
import {Text as RNText, TextProps as RNTextProps} from 'react-native';
import {ThemeColors, TypographyVariant} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';

type TextColor = keyof ThemeColors['text'] | 'danger' | 'link' | 'inverse';

export type TextProps = RNTextProps & {
  variant?: TypographyVariant;
  color?: TextColor;
};

const textColor = (colors: ThemeColors, color: TextColor): string =>
  ({
    ...colors.text,
    danger: colors.status.danger,
    link: colors.action.primary,
    inverse: colors.surface.canvas,
  }[color]);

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
      style={[typography[variant], {color: textColor(colors, color)}, style]}
      {...rest}
    />
  );
};

export const Heading = (props: TextProps) => (
  <Text variant="title" accessibilityRole="header" {...props} />
);

// An error that a screen reader reads when it shows.
export const ErrorText = (props: TextProps) => (
  <Text
    color="danger"
    accessibilityRole="alert"
    accessibilityLiveRegion="polite"
    {...props}
  />
);
