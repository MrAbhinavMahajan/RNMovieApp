import {fontScale} from '../src/shared/theme/scale';
import {
  ThemeColors,
  ThemeMode,
  themeColors,
  typographyFor,
} from '../src/shared/theme/themes';
import {resolveMode} from '../src/shared/theme/useTheme';

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map(start => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

const pairs = (colors: ThemeColors): [string, string, string][] => {
  const foregrounds = {
    'text.primary': colors.text.primary,
    'text.secondary': colors.text.secondary,
    'action.primary': colors.action.primary,
    'status.danger': colors.status.danger,
  };
  const {placeholder, ...surfaces} = colors.surface;
  const onSurfaces = Object.entries(surfaces).flatMap(
    ([surfaceName, surface]) =>
      Object.entries(foregrounds).map(
        ([name, foreground]): [string, string, string] => [
          `${name} on surface.${surfaceName}`,
          foreground,
          surface,
        ],
      ),
  );
  return [
    ...onSurfaces,
    // Only the letter that replaces a missing image is on this surface.
    [
      'text.secondary on surface.placeholder',
      colors.text.secondary,
      placeholder,
    ],
    [
      'text.onAction on action.primary',
      colors.text.onAction,
      colors.action.primary,
    ],
  ];
};

describe.each(Object.keys(themeColors) as ThemeMode[])('%s theme', mode => {
  test.each(pairs(themeColors[mode]))(
    '%s has a contrast of 4.5:1 or more',
    (_, foreground, background) => {
      expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe('theme preference', () => {
  test('system follows the light or dark setting of the device', () => {
    expect(resolveMode('system', 'dark')).toBe('dark-cinema');
    expect(resolveMode('system', 'light')).toBe('light-editorial');
    expect(resolveMode('system', null)).toBe('light-editorial');
  });

  test('a theme that the user selected does not follow the device', () => {
    expect(resolveMode('high-contrast', 'light')).toBe('high-contrast');
  });
});

test('text on a tablet is not larger than 1.3 times the design size', () => {
  expect(fontScale(375, 835)).toBe(1);
  expect(fontScale(1024, 1366)).toBe(1.3);
});

test('the text styles follow the size of the window', () => {
  const phone = typographyFor(375, 835);
  expect(phone.body.fontSize).toBe(14);
  expect(typographyFor(1024, 1366).body.fontSize).toBeCloseTo(14 * 1.3, 0);
  // The same size gives the same objects, so a style does not change.
  expect(typographyFor(375, 835)).toBe(typographyFor(375, 835));
  expect(typographyFor(375, 835).body).toEqual(phone.body);
});
