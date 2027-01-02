// The look of Home and Explore, and the values of the motion layer, as they
// were before the design-system work. A change to a primitive or a token
// must leave these as they are, or be approved and recorded here.
import React from 'react';
import {StyleSheet} from 'react-native';
import {ReactTestRendererJSON, act} from 'react-test-renderer';
import {ExploreScreen, HomeScreen} from '../src/features/discovery';
import {request} from '../src/shared/lib/http';
import {setLocale} from '../src/shared/lib/i18n';
import {distance, duration, scale, spring} from '../src/shared/motion/tokens';
import {
  ThemeMode,
  radius,
  spacing,
  themeColors,
  typographyFor,
} from '../src/shared/theme/themes';
import {useThemeStore} from '../src/shared/theme/useTheme';
import {movieDto, pageDto, renderScreen} from '../test-support/render';

jest.mock('../src/shared/lib/http', () => ({request: jest.fn()}));

const requestMock = request as jest.Mock;
const noop = () => {};
const MODES = Object.keys(themeColors) as ThemeMode[];

const movies = () => pageDto([movieDto(1, 'One'), movieDto(2, 'Two')]);
const ROUTES: Record<string, () => unknown> = {
  '/3/genre/movie/list': () => ({genres: [{id: 1, name: 'Drama'}]}),
  '/3/trending/movie/day': movies,
  '/3/movie/now_playing': movies,
  '/3/movie/upcoming': movies,
  '/3/movie/top_rated': movies,
  '/4/account/acc/movie/recommendations': movies,
  '/3/discover/movie': movies,
};

let screen: Awaited<ReturnType<typeof renderScreen>>;

type Tree = ReactTestRendererJSON | ReactTestRendererJSON[] | string | null;

// The value of an animated style, and not the object that holds it.
const plain = (_key: string, value: unknown) =>
  typeof (value as {__getValue?: unknown})?.__getValue === 'function'
    ? (value as {__getValue: () => unknown}).__getValue()
    : value;

// One line for each element: its type, its words for a screen reader, and
// its style. The full props of an element have objects that a snapshot
// cannot print.
const outline = (tree: Tree, depth = 0): string[] => {
  if (tree === null) {
    return [];
  }
  if (Array.isArray(tree)) {
    return tree.flatMap(node => outline(node, depth));
  }
  const indent = '  '.repeat(depth);
  if (typeof tree === 'string') {
    return [`${indent}"${tree}"`];
  }
  const {accessibilityRole, accessibilityLabel, numberOfLines, style} =
    tree.props;
  const props = JSON.stringify(
    {accessibilityRole, accessibilityLabel, numberOfLines},
    plain,
  );
  const flat = JSON.stringify(StyleSheet.flatten(style) ?? {}, plain);
  return [
    `${indent}${tree.type} ${props} ${flat}`,
    ...outline(tree.children as Tree, depth + 1),
  ];
};

const look = () => outline(screen.renderer.toJSON()).join('\n');

beforeEach(() => {
  // The dates of a snapshot must not follow the locale of the machine.
  setLocale('en-US');
  requestMock.mockImplementation(async (path: string) => {
    const route = ROUTES[path];
    if (!route) {
      throw new Error(`No mock for ${path}`);
    }
    return route();
  });
});
afterEach(() => screen.unmount());

describe.each(MODES)('the %s theme', mode => {
  beforeEach(() => act(() => useThemeStore.getState().setMode(mode)));

  test('Home looks as it did', async () => {
    screen = await renderScreen(
      <HomeScreen accountId="acc" onOpenMovie={noop} onViewAll={noop} />,
    );

    expect(look()).toMatchSnapshot();
  });

  test('Explore looks as it did', async () => {
    screen = await renderScreen(<ExploreScreen onOpenMovie={noop} />);
    const [root] = screen.renderer.root.findAll(
      node => typeof node.props.onLayout === 'function',
    );
    await act(async () =>
      root.props.onLayout({nativeEvent: {layout: {height: 600}}}),
    );
    await screen.settle();

    expect(look()).toMatchSnapshot();
  });
});

test('the motion values of the existing animations do not change', () => {
  expect(duration).toMatchObject({fast: 120, base: 300, slow: 320});
  expect(spring.press).toEqual({stiffness: 300, damping: 20, mass: 1});
  expect(distance).toEqual({enter: 25, bounce: 15});
  expect(scale).toMatchObject({pressed: 0.9, gone: 0.8});
});

test('the sizes of the existing tokens and text styles do not change', () => {
  expect(spacing).toMatchObject({xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32});
  expect(radius).toMatchObject({none: 0, md: 8, lg: 16, pill: 999});
  const text = typographyFor(375, 835);
  const sizes = Object.fromEntries(
    Object.entries(text).map(([name, style]) => [
      name,
      [style.fontFamily, style.fontSize, style.lineHeight],
    ]),
  );
  expect(sizes).toMatchObject({
    display: ['BebasNeue-Regular', 32, 45],
    title: ['Inter-SemiBold', 18, 25],
    body: ['Inter-Regular', 14, 19.5],
    caption: ['Inter-Medium', 12, 17],
    banner: ['BebasNeue-Regular', 24, 33.5],
    meta: ['Inter-Regular', 12, 17],
    metaSemiBold: ['Inter-SemiBold', 12, 17],
    metaBold: ['Inter-Bold', 12, 17],
    quote: ['Inter-Bold', 46, 64.5],
    lead: ['Inter-Regular', 16, 22.5],
  });
});
