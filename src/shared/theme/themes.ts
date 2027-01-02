import {fpx} from './scale';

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

const variant = (fontFamily: string, size: number) => ({
  fontFamily,
  fontSize: fpx(size),
  lineHeight: fpx(size * 1.4),
});

export const typography = {
  display: variant('BebasNeue-Regular', 32),
  title: variant('Inter-SemiBold', 18),
  body: variant('Inter-Regular', 14),
  caption: variant('Inter-Medium', 12),
};

export type TypographyVariant = keyof typeof typography;
