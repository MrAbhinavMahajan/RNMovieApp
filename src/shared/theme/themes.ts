import {fontScale, scaled} from './scale';

export type ThemeMode = 'dark-cinema' | 'light-editorial' | 'high-contrast';

export interface ThemeColors {
  // 'sunken' is lower than the canvas: the well of an input or a seat map.
  surface: {
    canvas: string;
    elevated: string;
    sunken: string;
    placeholder: string;
  };
  // 'tertiary' is for words that help and are not needed. 'disabled' is for
  // a control that does nothing now.
  text: {
    primary: string;
    secondary: string;
    tertiary: string;
    disabled: string;
    onAction: string;
  };
  // 'subtle' is the light fill of a selected item that is not a button.
  action: {primary: string; pressed: string; disabled: string; subtle: string};
  border: {subtle: string; strong: string};
  status: {danger: string; success: string; warning: string};
  // The layer between a sheet and the screen under it. No text is on it.
  overlay: {scrim: string};
  // An image with text on it is dark, and its text is light, in each theme.
  media: {scrim: string; text: string; textMuted: string};
  // The large words at the end of a screen. They are not needed to use it.
  decor: {quote: string};
}

const MEDIA = {scrim: '#000000', text: '#ffffff', textMuted: '#d4d4d8'};

export const themeColors: Record<ThemeMode, ThemeColors> = {
  'dark-cinema': {
    surface: {
      canvas: '#0b0d17',
      elevated: '#151a30',
      sunken: '#070910',
      placeholder: '#2e3a59',
    },
    text: {
      primary: '#f7f9fc',
      secondary: '#c5cee0',
      tertiary: '#8f9bb3',
      disabled: '#5a6785',
      onAction: '#101426',
    },
    action: {
      primary: '#a6c1ff',
      pressed: '#8ba9eb',
      disabled: '#2e3a59',
      subtle: 'rgba(166, 193, 255, 0.16)',
    },
    border: {subtle: '#2e3a59', strong: '#8f9bb3'},
    status: {danger: '#ff708d', success: '#2ce69b', warning: '#ffc94d'},
    overlay: {scrim: 'rgba(0, 0, 0, 0.5)'},
    media: MEDIA,
    decor: {quote: '#8f9bb3'},
  },
  'light-editorial': {
    surface: {
      canvas: '#f3f4f6',
      elevated: '#ffffff',
      sunken: '#e5e7eb',
      placeholder: '#d4d4d8',
    },
    text: {
      primary: '#101426',
      secondary: '#404040',
      tertiary: '#5f6673',
      disabled: '#a3a3a3',
      onAction: '#ffffff',
    },
    action: {
      primary: '#4338ca',
      pressed: '#3730a3',
      disabled: '#d4d4d8',
      subtle: 'rgba(67, 56, 202, 0.1)',
    },
    border: {subtle: '#d4d4d8', strong: '#737373'},
    status: {danger: '#b81d5b', success: '#00997a', warning: '#8a5200'},
    overlay: {scrim: 'rgba(0, 0, 0, 0.5)'},
    media: MEDIA,
    decor: {quote: '#a3a3a3'},
  },
  'high-contrast': {
    surface: {
      canvas: '#000000',
      elevated: '#000000',
      sunken: '#000000',
      placeholder: '#333333',
    },
    text: {
      primary: '#ffffff',
      secondary: '#ffffff',
      tertiary: '#ffffff',
      disabled: '#b3b3b3',
      onAction: '#000000',
    },
    action: {
      primary: '#ffff00',
      pressed: '#cccc00',
      disabled: '#333333',
      subtle: 'rgba(255, 255, 0, 0.24)',
    },
    border: {subtle: '#ffffff', strong: '#ffffff'},
    status: {danger: '#ff8a8a', success: '#8cfac7', warning: '#ffd966'},
    overlay: {scrim: 'rgba(0, 0, 0, 0.8)'},
    media: MEDIA,
    decor: {quote: '#ffffff'},
  },
};

// The shadow of a raised surface. High contrast has a border, and no shadow.
const shadow = (opacity: number, lift = 1) => ({
  shadowColor: '#000000',
  shadowOpacity: opacity,
  shadowRadius: 8 * lift,
  shadowOffset: {width: 0, height: 2 * lift},
  elevation: opacity === 0 ? 0 : 3 * lift,
});

type Shadow = ReturnType<typeof shadow>;

// 'raised' is a card on the screen. 'overlay' is a layer on top of the
// screen: a sheet, a toast, a bar that stays while the content scrolls.
export const themeElevation: Record<
  ThemeMode,
  {raised: Shadow; overlay: Shadow}
> = {
  'dark-cinema': {raised: shadow(0.4), overlay: shadow(0.5, 3)},
  'light-editorial': {raised: shadow(0.08), overlay: shadow(0.16, 3)},
  'high-contrast': {raised: shadow(0), overlay: shadow(0)},
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export const radius = {none: 0, sm: 4, md: 8, lg: 16, pill: 999};

export const stroke = {thin: 1, thick: 2};

// The smallest side of a control that a finger presses.
export const touchTarget = 44;

export const iconSize = {sm: 14, base: 16, md: 20, lg: 24, xl: 40};

// The fixed sizes of the design: the height of a control, the width of a
// poster in each kind of list, an avatar, and the smallest seat of a map.
export const size = {
  control: {sm: 36, md: touchTarget, lg: 52},
  poster: {row: 80, card: 112, rail: 116},
  avatar: 96,
  seat: 32,
};

// The space between letters. 'code' is for digits that a person reads one
// by one, such as the entry code of a ticket.
export const tracking = {code: 6};

// Width to height.
export const ratio = {poster: 2 / 3, video: 16 / 9, trailer: 1.6, square: 1};

// The shadow of text on an image, in the color of the fade on the image.
export const mediaShadow = {
  textShadowColor: MEDIA.scrim,
  textShadowOffset: {width: 2, height: 1},
  textShadowRadius: 3,
};

// Large text has less space between its lines than small text.
const variant = (
  fontFamily: string,
  fontSize: number,
  scale: number,
  leading = 1.4,
) => ({
  fontFamily,
  fontSize: scaled(fontSize, scale),
  lineHeight: scaled(fontSize * leading, scale),
});

const typographyAt = (scale: number) => ({
  display: variant('BebasNeue-Regular', 32, scale),
  // The main line of a screen that is not a list of movies: a price, a time.
  headline: variant('Inter-SemiBold', 24, scale, 1.2),
  title: variant('Inter-SemiBold', 18, scale),
  // The word on a control.
  label: variant('Inter-SemiBold', 14, scale, 1.3),
  body: variant('Inter-Regular', 14, scale),
  caption: variant('Inter-Medium', 12, scale),
  // The text on an image: the title of a banner, and its small lines.
  banner: variant('BebasNeue-Regular', 24, scale),
  meta: variant('Inter-Regular', 12, scale),
  metaSemiBold: variant('Inter-SemiBold', 12, scale),
  metaBold: variant('Inter-Bold', 12, scale),
  // The words at the end of a screen.
  quote: variant('Inter-Bold', 46, scale),
  lead: variant('Inter-Regular', 16, scale),
});

export type Typography = ReturnType<typeof typographyAt>;
export type TypographyVariant = keyof Typography;

let last: {scale: number; typography: Typography} | undefined;

// The text styles for a window of this size. The last result is kept, so
// the components get the same objects until the size of the window changes.
export const typographyFor = (width: number, height: number): Typography => {
  const scale = fontScale(width, height);
  if (last?.scale !== scale) {
    last = {scale, typography: typographyAt(scale)};
  }
  return last.typography;
};
