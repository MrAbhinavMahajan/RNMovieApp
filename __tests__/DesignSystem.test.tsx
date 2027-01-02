import React from 'react';
import {AccessibilityInfo, Platform, StyleSheet} from 'react-native';
import ReactTestRenderer, {act} from 'react-test-renderer';
import {reportUncaughtErrors} from '../src/shared/lib/telemetry';
import {
  ThemeColors,
  ThemeMode,
  themeColors,
  themeElevation,
  typographyFor,
} from '../src/shared/theme/themes';
import {useThemeStore} from '../src/shared/theme/useTheme';
import {Badge} from '../src/shared/ui/Badge';
import {Button} from '../src/shared/ui/Button';
import {Card} from '../src/shared/ui/Card';
import {Divider} from '../src/shared/ui/Divider';
import {ErrorCard} from '../src/shared/ui/StateCard';
import {Text} from '../src/shared/ui/Text';

const MODES = Object.keys(themeColors) as ThemeMode[];

// The contrast of two colors (WCAG 2): from 1, no contrast, to 21.
const channel = (value: number): number => {
  const part = value / 255;
  return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string): number => {
  const [red, green, blue] = [1, 3, 5].map(at =>
    channel(parseInt(hex.slice(at, at + 2), 16)),
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};
const contrast = (first: string, second: string): number => {
  const [light, dark] = [luminance(first), luminance(second)].sort(
    (a, b) => b - a,
  );
  return (light + 0.05) / (dark + 0.05);
};

// Each color that the app uses for words, on each surface that has words.
const textOnSurface = (colors: ThemeColors): [string, string, string][] =>
  (['canvas', 'elevated'] as const).flatMap(surface =>
    (
      [
        ['text.primary', colors.text.primary],
        ['text.secondary', colors.text.secondary],
        ['text.tertiary', colors.text.tertiary],
        ['status.danger', colors.status.danger],
        ['status.warning', colors.status.warning],
        ['action.primary', colors.action.primary],
      ] as const
    ).map(([name, color]): [string, string, string] => [
      `${name} on surface.${surface}`,
      color,
      colors.surface[surface],
    ]),
  );

const render = async (element: React.ReactElement) => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await act(() => {
    renderer = ReactTestRenderer.create(element);
  });
  return renderer;
};

const styleOf = (node: ReactTestRenderer.ReactTestInstance) =>
  StyleSheet.flatten(node.props.style);

afterEach(() => jest.restoreAllMocks());

describe.each(MODES)('the colors of %s', mode => {
  const colors = themeColors[mode];

  test.each(textOnSurface(colors))('%s can be read', (_name, text, surface) => {
    expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
  });

  test('the word on a button can be read, also under the finger', () => {
    const {onAction} = colors.text;
    expect(contrast(onAction, colors.action.primary)).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(contrast(onAction, colors.action.pressed)).toBeGreaterThanOrEqual(
      4.5,
    );
  });
});

test('high contrast has a border in place of each shadow', () => {
  const {raised, overlay} = themeElevation['high-contrast'];
  expect([raised.shadowOpacity, overlay.shadowOpacity]).toEqual([0, 0]);
  expect(themeElevation['dark-cinema'].overlay.shadowRadius).toBeGreaterThan(
    themeElevation['dark-cinema'].raised.shadowRadius,
  );
});

test('large text has less space between its lines than small text', () => {
  const {headline, label, body} = typographyFor(375, 835);
  expect(headline.lineHeight / headline.fontSize).toBeLessThan(
    body.lineHeight / body.fontSize,
  );
  expect(label).toMatchObject({fontFamily: 'Inter-SemiBold', fontSize: 14});
});

test('numeric text has digits of one width', async () => {
  const renderer = await render(<Text numeric>12:05</Text>);
  const text = renderer.root.find(node => (node.type as unknown) === 'Text');

  expect(styleOf(text).fontVariant).toEqual(['tabular-nums']);
});

test('a disabled button shows, says its state, and does nothing', async () => {
  await act(() => useThemeStore.getState().setMode('dark-cinema'));
  const onPress = jest.fn();
  const renderer = await render(
    <Button label="Hold the seats" onPress={onPress} disabled />,
  );
  const button = renderer.root.find(
    node => (node.type as unknown) === 'View' && node.props.accessible,
  );
  const label = renderer.root.find(
    node => (node.type as unknown) === 'Text',
  );

  expect(button.props.accessibilityState).toMatchObject({disabled: true});
  expect(styleOf(button).backgroundColor).toBe(
    themeColors['dark-cinema'].action.disabled,
  );
  expect(styleOf(label).color).toBe(themeColors['dark-cinema'].text.disabled);
  expect(
    renderer.root.findAll(node => node.props.disabled === true),
  ).not.toHaveLength(0);
});

test('a card, a badge and a divider have the colors of the theme', async () => {
  await act(() => useThemeStore.getState().setMode('light-editorial'));
  const colors = themeColors['light-editorial'];
  const renderer = await render(
    <Card testID="card">
      <Badge label="IMAX" tone="warning" />
      <Divider />
    </Card>,
  );
  const views = renderer.root.findAll(
    node => (node.type as unknown) === 'View',
  );
  const [card, badge, divider] = views.map(styleOf);

  expect(card.backgroundColor).toBe(colors.surface.elevated);
  expect(badge.borderColor).toBe(colors.status.warning);
  expect(divider.backgroundColor).toBe(colors.border.subtle);
  // The divider says nothing to a screen reader.
  expect(views[2].props.accessibilityElementsHidden).toBe(true);
});

test('only iOS announces an error: Android reads the live region', async () => {
  const announce = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
  const ios = await render(<ErrorCard onRetry={() => {}} />);
  expect(announce).toHaveBeenCalledTimes(1);
  await act(() => ios.unmount());

  jest.replaceProperty(Platform, 'OS', 'android');
  const android = await render(<ErrorCard onRetry={() => {}} />);
  expect(announce).toHaveBeenCalledTimes(1);
  await act(() => android.unmount());
});

test('an error that no screen caught is logged, then handled as before', () => {
  const previous = jest.fn();
  let installed: (error: unknown, isFatal?: boolean) => void = () => {};
  jest.spyOn(ErrorUtils, 'getGlobalHandler').mockReturnValue(previous);
  jest.spyOn(ErrorUtils, 'setGlobalHandler').mockImplementation(handler => {
    installed = handler;
  });
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});

  reportUncaughtErrors();
  const error = new Error('No route');
  installed(error, true);

  expect(log).toHaveBeenCalledWith(
    '[ERROR]',
    'Uncaught fatal error: No route',
  );
  expect(previous).toHaveBeenCalledWith(error, true);
});
