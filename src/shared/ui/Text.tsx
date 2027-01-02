import React from 'react';
import {Text as RNText, TextProps as RNTextProps} from 'react-native';
import {
  ThemeColors,
  TypographyVariant,
  mediaShadow,
} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';

type TextColor =
  | keyof ThemeColors['text']
  | 'danger'
  | 'warning'
  | 'link'
  | 'inverse'
  | 'onMedia'
  | 'onMediaMuted'
  | 'decorative';

export type TextProps = RNTextProps & {
  variant?: TypographyVariant;
  color?: TextColor;
  // The shadow of text that is on an image.
  shadow?: boolean;
  // Digits of one width, so a price or a countdown does not move when it
  // changes.
  numeric?: boolean;
};

const tabular = {fontVariant: ['tabular-nums' as const]};

const textColor = (colors: ThemeColors, color: TextColor): string =>
  ({
    ...colors.text,
    danger: colors.status.danger,
    warning: colors.status.warning,
    link: colors.action.primary,
    inverse: colors.surface.canvas,
    onMedia: colors.media.text,
    onMediaMuted: colors.media.textMuted,
    decorative: colors.decor.quote,
  }[color]);

export const Text = ({
  variant = 'body',
  color = 'primary',
  shadow = false,
  numeric = false,
  style,
  ...rest
}: TextProps) => {
  const {colors, typography} = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={2}
      style={[
        typography[variant],
        {color: textColor(colors, color)},
        shadow && mediaShadow,
        numeric && tabular,
        style,
      ]}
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
