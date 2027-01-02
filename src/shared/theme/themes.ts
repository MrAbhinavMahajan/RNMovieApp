import {fontScale, scaled} from './scale';

export type ThemeMode = 'dark-cinema' | 'light-editorial' | 'high-contrast';

export interface ThemeColors {
  surface: {canvas: string; elevated: string; placeholder: string};
  text: {primary: string; secondary: string; onAction: string};
  action: {primary: string};
  border: {subtle: string};
  status: {danger: string};
  // The layer between a sheet and the screen under it. No text is on it.
  overlay: {scrim: string};
}

export const themeColors: Record<ThemeMode, ThemeColors> = {
  'dark-cinema': {
    surface: {canvas: '#0b0d17', elevated: '#151a30', placeholder: '#2e3a59'},
    text: {primary: '#f7f9fc', secondary: '#c5cee0', onAction: '#101426'},
    action: {primary: '#a6c1ff'},
    border: {subtle: '#2e3a59'},
    status: {danger: '#ff708d'},
    overlay: {scrim: 'rgba(0, 0, 0, 0.5)'},
  },
  'light-editorial': {
    surface: {canvas: '#f3f4f6', elevated: '#ffffff', placeholder: '#d4d4d8'},
    text: {primary: '#101426', secondary: '#404040', onAction: '#ffffff'},
    action: {primary: '#4338ca'},
    border: {subtle: '#d4d4d8'},
    status: {danger: '#b81d5b'},
    overlay: {scrim: 'rgba(0, 0, 0, 0.5)'},
  },
  'high-contrast': {
    surface: {canvas: '#000000', elevated: '#000000', placeholder: '#333333'},
    text: {primary: '#ffffff', secondary: '#ffffff', onAction: '#000000'},
    action: {primary: '#ffff00'},
    border: {subtle: '#ffffff'},
    status: {danger: '#ff8a8a'},
    overlay: {scrim: 'rgba(0, 0, 0, 0.8)'},
  },
};

export const spacing = {xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32};

export const radius = {none: 0, md: 8, lg: 16};

export const stroke = {thin: 1, thick: 2};

// The smallest side of a control that a finger presses.
export const touchTarget = 44;

export const iconSize = {sm: 14, md: 20, lg: 24};

// Width to height.
export const ratio = {poster: 2 / 3, video: 16 / 9};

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
