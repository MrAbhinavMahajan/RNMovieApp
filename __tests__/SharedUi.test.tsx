import React from 'react';
import {StyleSheet} from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import {onlineManager} from '@tanstack/react-query';
import {withErrorBoundary} from '../src/app/ErrorBoundary';
import {themeColors} from '../src/shared/theme/themes';
import {useThemeStore} from '../src/shared/theme/useTheme';
import {Chip} from '../src/shared/ui/Chip';
import {ExpandableText} from '../src/shared/ui/ExpandableText';
import {OfflineBanner} from '../src/shared/ui/OfflineBanner';
import {Pressable} from '../src/shared/ui/Pressable';
import {useScrollTop} from '../src/shared/ui/ScrollTopButton';
import {StateCard} from '../src/shared/ui/StateCard';
import {ToastHost, showToast} from '../src/shared/ui/Toast';
import {Text} from '../src/shared/ui/Text';

const render = async (element: React.ReactElement) => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(element);
  });
  return renderer;
};

test('Text follows the theme and scales with the font setting', async () => {
  const renderer = await render(<Text color="secondary">Title</Text>);
  const text = () =>
    renderer.root.find(node => (node.type as unknown) === 'Text');
  const color = () => StyleSheet.flatten(text().props.style).color;

  await ReactTestRenderer.act(() => {
    useThemeStore.getState().setMode('light-editorial');
  });

  expect(color()).toBe(themeColors['light-editorial'].text.secondary);
  expect(text().props.allowFontScaling).not.toBe(false);

  await ReactTestRenderer.act(() => {
    useThemeStore.getState().setMode('dark-cinema');
  });

  expect(color()).toBe(themeColors['dark-cinema'].text.secondary);
});

test('Pressable is a labelled button with a 44 point target', async () => {
  const renderer = await render(
    <Pressable accessibilityLabel="Retry" style={{padding: 4}} />,
  );
  const button = renderer.root.findAll(
    node => node.props.accessibilityRole === 'button',
  )[0];
  const style = StyleSheet.flatten(
    typeof button.props.style === 'function'
      ? button.props.style({pressed: false})
      : button.props.style,
  );

  expect(button.props.accessibilityLabel).toBe('Retry');
  expect(style).toMatchObject({minWidth: 44, minHeight: 44, padding: 4});
});

const pressable = (
  renderer: ReactTestRenderer.ReactTestRenderer,
  label: string,
) =>
  renderer.root.findAll(
    node =>
      typeof node.props.onPress === 'function' &&
      node.props.accessibilityLabel === label,
  )[0];

test('ExpandableText shows its toggle only for text that is cut', async () => {
  const renderer = await render(<ExpandableText text="Long text" lines={2} />);
  const layout = (lineCount: number) =>
    ReactTestRenderer.act(() => {
      renderer.root
        .findAll(node => typeof node.props.onTextLayout === 'function')[0]
        .props.onTextLayout({nativeEvent: {lines: Array(lineCount).fill({})}});
    });

  await layout(2);
  expect(pressable(renderer, 'see more')).toBeUndefined();

  await layout(5);
  await ReactTestRenderer.act(() =>
    pressable(renderer, 'see more').props.onPress(),
  );

  expect(pressable(renderer, 'hide').props.accessibilityState.expanded).toBe(
    true,
  );
});

test('an error in one screen shows a retry in the colors of the theme', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  let fail = true;
  const Screen = withErrorBoundary(() => {
    if (fail) {
      throw new Error('broken');
    }
    return <Text>Recovered</Text>;
  });
  await ReactTestRenderer.act(() => {
    useThemeStore.getState().setMode('dark-cinema');
  });

  const renderer = await render(<Screen />);
  const [fallback] = renderer.root.findAll(
    node =>
      (node.type as unknown) === 'View' &&
      StyleSheet.flatten(node.props.style)?.backgroundColor !== undefined,
  );

  expect(StyleSheet.flatten(fallback.props.style).backgroundColor).toBe(
    themeColors['dark-cinema'].surface.canvas,
  );

  fail = false;
  await ReactTestRenderer.act(() =>
    pressable(renderer, 'Retry').props.onPress(),
  );

  expect(JSON.stringify(renderer.toJSON())).toContain('Recovered');
});

test('the offline banner shows only without a connection', async () => {
  const renderer = await render(<OfflineBanner />);
  expect(renderer.toJSON()).toBeNull();

  await ReactTestRenderer.act(() => onlineManager.setOnline(false));
  expect(JSON.stringify(renderer.toJSON())).toContain('You are offline');

  await ReactTestRenderer.act(() => onlineManager.setOnline(true));
  expect(renderer.toJSON()).toBeNull();
});

test('Text has the colors of an error, a link and the offline banner', async () => {
  const dark = themeColors['dark-cinema'];
  const colorOf = async (color: 'danger' | 'link' | 'inverse') => {
    const renderer = await render(<Text color={color}>Words</Text>);
    const text = renderer.root.find(node => (node.type as unknown) === 'Text');
    return StyleSheet.flatten(text.props.style).color;
  };
  expect(await colorOf('danger')).toBe(dark.status.danger);
  expect(await colorOf('link')).toBe(dark.action.primary);
  expect(await colorOf('inverse')).toBe(dark.surface.canvas);
});

test('a chip is a button, a radio or a tab for a screen reader', async () => {
  const chip = async (role?: 'radio' | 'tab') => {
    const renderer = await render(
      <Chip label="Chip" role={role} selected onPress={jest.fn()} />,
    );
    const {accessibilityRole, accessibilityState} = renderer.root.find(
      node => node.props.accessibilityLabel === 'Chip',
    ).props;
    return {accessibilityRole, accessibilityState};
  };
  expect(await chip()).toEqual({
    accessibilityRole: 'button',
    accessibilityState: {selected: true},
  });
  expect(await chip('radio')).toEqual({
    accessibilityRole: 'radio',
    accessibilityState: {checked: true},
  });
  expect(await chip('tab')).toEqual({
    accessibilityRole: 'tab',
    accessibilityState: {selected: true},
  });
});

test('a state card with an action is one button, and says its state', async () => {
  const onPress = jest.fn();
  const renderer = await render(
    <StateCard
      title="No Ratings Yet"
      message="Rate a movie."
      action={{label: 'Retry', onPress}}
    />,
  );
  const button = pressable(renderer, 'Retry');
  expect(button.props.accessibilityHint).toBe('No Ratings Yet. Rate a movie.');
  button.props.onPress();
  expect(onPress).toHaveBeenCalledTimes(1);

  const plain = await render(<StateCard title="No Ratings Yet" />);
  expect(
    plain.root.findAll(node => typeof node.props.onPress === 'function'),
  ).toHaveLength(0);
});

test('the button to the top shows after a long scroll', async () => {
  const scrollToTop = jest.fn();
  let top!: ReturnType<typeof useScrollTop>;
  const List = () => {
    top = useScrollTop(scrollToTop);
    return top.button;
  };
  const renderer = await render(<List />);
  const isShown = () =>
    renderer.root.find(node => node.props.pointerEvents !== undefined).props
      .pointerEvents === 'auto';
  const scrollTo = (y: number) =>
    ReactTestRenderer.act(() =>
      top.listProps.onScroll({
        nativeEvent: {contentOffset: {y}},
      } as Parameters<typeof top.listProps.onScroll>[0]),
    );
  expect(isShown()).toBe(false);

  await scrollTo(700);
  expect(isShown()).toBe(true);
  // The tests have reduced motion on, so the list does not animate.
  pressable(renderer, 'Back to top').props.onPress();
  expect(scrollToTop).toHaveBeenCalledWith(false);

  await scrollTo(100);
  expect(isShown()).toBe(false);
});

test('a toast shows the result of an action, then goes', async () => {
  jest.useFakeTimers();
  const renderer = await render(<ToastHost />);
  expect(renderer.toJSON()).toBeNull();

  await ReactTestRenderer.act(() =>
    showToast({
      tone: 'success',
      title: 'Added',
      message: 'Added to favorites.',
    }),
  );
  expect(JSON.stringify(renderer.toJSON())).toContain('Added to favorites.');

  await ReactTestRenderer.act(() => jest.runOnlyPendingTimers());
  expect(renderer.toJSON()).toBeNull();
  jest.useRealTimers();
});
