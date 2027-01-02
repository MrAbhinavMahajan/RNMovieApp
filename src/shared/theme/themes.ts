import {fontScale, scaled} from './scale';

export type ThemeMode = 'dark-cinema' | 'light-editorial' | 'high-contrast';

export interface ThemeColors {
  surface: {canvas: string; elevated: string; placeholder: string};
  text: {primary: string; secondary: string; onAction: string};
  action: {primary: string};
  border: {subtle: string};
  status: {danger: string; success: string};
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
    surface: {canvas: '#0b0d17', elevated: '#151a30', placeholder: '#2e3a59'},
    text: {primary: '#f7f9fc', secondary: '#c5cee0', onAction: '#101426'},
    action: {primary: '#a6c1ff'},
    border: {subtle: '#2e3a59'},
    status: {danger: '#ff708d', success: '#2ce69b'},
    overlay: {scrim: 'rgba(0, 0, 0, 0.5)'},
    media: MEDIA,
    decor: {quote: '#8f9bb3'},
  },
  'light-editorial': {
    surface: {canvas: '#f3f4f6', elevated: '#ffffff', placeholder: '#d4d4d8'},
    text: {primary: '#101426', secondary: '#404040', onAction: '#ffffff'},
    action: {primary: '#4338ca'},
    border: {subtle: '#d4d4d8'},
    status: {danger: '#b81d5b', success: '#00997a'},
    overlay: {scrim: 'rgba(0, 0, 0, 0.5)'},
    media: MEDIA,
    decor: {quote: '#a3a3a3'},
  },
  'high-contrast': {
    surface: {canvas: '#000000', elevated: '#000000', placeholder: '#333333'},
    text: {primary: '#ffffff', secondary: '#ffffff', onAction: '#000000'},
    action: {primary: '#ffff00'},
    border: {subtle: '#ffffff'},
    status: {danger: '#ff8a8a', success: '#8cfac7'},
    overlay: {scrim: 'rgba(0, 0, 0, 0.8)'},
    media: MEDIA,
    decor: {quote: '#ffffff'},
  },
};

// The shadow of a raised surface. High contrast has a border, and no shadow.
const shadow = (opacity: number) => ({
  shadowColor: '#000000',
  shadowOpacity: opacity,
  shadowRadius: 8,
  shadowOffset: {width: 0, height: 2},
  elevation: opacity === 0 ? 0 : 3,
});

export const themeElevation: Record<
  ThemeMode,
  {raised: ReturnType<typeof shadow>}
> = {
  'dark-cinema': {raised: shadow(0.4)},
  'light-editorial': {raised: shadow(0.08)},
  'high-contrast': {raised: shadow(0)},
};

export const spacing = {xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32};

export const radius = {none: 0, md: 8, lg: 16, pill: 999};

export const stroke = {thin: 1, thick: 2};

// The smallest side of a control that a finger presses.
export const touchTarget = 44;

export const iconSize = {sm: 14, base: 16, md: 20, lg: 24, xl: 40};

// Width to height.
export const ratio = {poster: 2 / 3, video: 16 / 9, trailer: 1.6, square: 1};

// The shadow of text on an image, in the color of the fade on the image.
export const mediaShadow = {
  textShadowColor: MEDIA.scrim,
  textShadowOffset: {width: 2, height: 1},
  textShadowRadius: 3,
};

const variant = (fontFamily: string, size: number, scale: number) => ({
  fontFamily,
  fontSize: scaled(size, scale),
  lineHeight: scaled(size * 1.4, scale),
});

const typographyAt = (scale: number) => ({
  display: variant('BebasNeue-Regular', 32, scale),
  title: variant('Inter-SemiBold', 18, scale),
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
