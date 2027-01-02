// This file uses the real setting of the OS. The other tests have reduced
// motion on.
jest.unmock('../src/shared/motion/reduceMotion');

import React from 'react';
import {AccessibilityInfo, Animated, StyleSheet, Text} from 'react-native';
import ReactTestRenderer, {act} from 'react-test-renderer';
import {Enter} from '../src/shared/motion/Enter';
import {ThemeVeil} from '../src/shared/motion/ThemeVeil';
import {useReduceMotion} from '../src/shared/motion/reduceMotion';
import {useExit} from '../src/shared/motion/useExit';
import {themeColors} from '../src/shared/theme/themes';
import {useThemeStore} from '../src/shared/theme/useTheme';

let onChange: (isOn: boolean) => void;
const remove = jest.fn();

const render = async (element: React.ReactElement) => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = ReactTestRenderer.create(element);
  });
  return renderer;
};

const Probe = () => <Text>{String(useReduceMotion())}</Text>;

// Sets the setting of the OS, and keeps one user of the guard on screen,
// so the setting is known before the component of the test shows.
const withOsSetting = async (reducesMotion: boolean) => {
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(reducesMotion);
  return render(<Probe />);
};

// An animation that does not end, so a test can see the state before its end.
const holdAnimations = () =>
  jest.spyOn(Animated, 'timing').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
  } as unknown as Animated.CompositeAnimation);

const styleOf = (renderer: ReactTestRenderer.ReactTestRenderer) =>
  StyleSheet.flatten(
    renderer.root.find(node => (node.type as unknown) === 'View').props.style,
  );

beforeEach(() => {
  remove.mockClear();
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockImplementation((_event, listener) => {
      onChange = listener as (isOn: boolean) => void;
      return {remove} as unknown as ReturnType<
        typeof AccessibilityInfo.addEventListener
      >;
    });
  act(() => useThemeStore.getState().setMode('dark-cinema'));
});

afterEach(() => jest.restoreAllMocks());

test('the guard follows the setting of the OS, and removes its listener', async () => {
  const renderer = await withOsSetting(true);
  const text = () => renderer.root.findByType(Text).props.children;
  expect(text()).toBe('true');

  act(() => onChange(false));
  expect(text()).toBe('false');

  await act(() => renderer.unmount());
  expect(remove).toHaveBeenCalledTimes(1);
});

test('content comes in from clear, and shows at once with reduced motion', async () => {
  const motion = await withOsSetting(false);
  const moving = await render(<Enter from="right" />);
  expect(styleOf(moving).opacity).toBe(0);
  expect(styleOf(moving).transform).toEqual([
    {translateX: 25},
    {translateY: 0},
  ]);
  await act(() => moving.unmount());
  await act(() => motion.unmount());

  const noMotion = await withOsSetting(true);
  const still = await render(<Enter from="right" />);
  // With reduced motion the content has its own style only.
  expect(styleOf(still).opacity).toBeUndefined();
  expect(styleOf(still).transform).toBeUndefined();
  await act(() => still.unmount());
  await act(() => noMotion.unmount());
});

test('an exit waits for its animation, and does not wait with reduced motion', async () => {
  const timing = holdAnimations();
  const onDone = jest.fn();
  let exit!: ReturnType<typeof useExit>['exit'];
  const Leaver = () => {
    exit = useExit().exit;
    return null;
  };

  const motion = await withOsSetting(false);
  const moving = await render(<Leaver />);
  act(() => exit(onDone));
  expect(onDone).not.toHaveBeenCalled();
  expect(timing).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({toValue: 0, useNativeDriver: true}),
  );
  await act(() => moving.unmount());
  await act(() => motion.unmount());

  timing.mockClear();
  const noMotion = await withOsSetting(true);
  const still = await render(<Leaver />);
  act(() => exit(onDone));
  expect(onDone).toHaveBeenCalledTimes(1);
  expect(timing).not.toHaveBeenCalled();
  await act(() => still.unmount());
  await act(() => noMotion.unmount());
});

test('a change of theme shows the old screen color, and nothing with reduced motion', async () => {
  holdAnimations();
  const motion = await withOsSetting(false);
  const moving = await render(<ThemeVeil />);
  expect(moving.toJSON()).toBeNull();
  act(() => useThemeStore.getState().setMode('light-editorial'));
  expect(styleOf(moving).backgroundColor).toBe(
    themeColors['dark-cinema'].surface.canvas,
  );
  await act(() => moving.unmount());
  await act(() => motion.unmount());

  const noMotion = await withOsSetting(true);
  const still = await render(<ThemeVeil />);
  act(() => useThemeStore.getState().setMode('dark-cinema'));
  expect(still.toJSON()).toBeNull();
  await act(() => still.unmount());
  await act(() => noMotion.unmount());
});
