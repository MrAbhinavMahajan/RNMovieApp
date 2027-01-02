// This file uses the real setting of the OS. The other tests have reduced
// motion on.
jest.unmock('../src/shared/motion/reduceMotion');

import React from 'react';
import {AccessibilityInfo, Animated, Text} from 'react-native';
import ReactTestRenderer, {act} from 'react-test-renderer';
import {
  haptic,
  setHapticEngine,
  setHapticsOn,
} from '../src/shared/feedback/haptics';
import {useReduceMotion} from '../src/shared/motion/reduceMotion';
import {pulse, scale} from '../src/shared/motion/tokens';
import {Button} from '../src/shared/ui/Button';
import {Pressable, ScalePressable} from '../src/shared/ui/Pressable';
import {Skeleton} from '../src/shared/ui/Skeleton';

// The setting of the OS is read again when no component uses it, so each
// test unmounts what it rendered.
const rendered: ReactTestRenderer.ReactTestRenderer[] = [];

const render = async (element: React.ReactElement) => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = ReactTestRenderer.create(element);
  });
  rendered.push(renderer);
  return renderer;
};

const Probe = () => <Text>{String(useReduceMotion())}</Text>;

// Sets the setting of the OS, and keeps one user of the guard on screen,
// so the setting is known before the component of the test shows.
const withOsSetting = async (reducesMotion: boolean) => {
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(reducesMotion);
  await render(<Probe />);
};

// The start of a press on the control with the label. The last element
// with the label is the one that the OS sends the press to.
const pressIn = async (
  renderer: ReactTestRenderer.ReactTestRenderer,
  label: string,
) => {
  const target = renderer.root
    .findAll(
      node =>
        typeof node.props?.onPressIn === 'function' &&
        node.props.accessibilityLabel === label,
    )
    .at(-1);
  await act(async () => target?.props.onPressIn({}));
};

const springs = () =>
  jest.spyOn(Animated, 'spring').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
  } as unknown as Animated.CompositeAnimation);

const engine = jest.fn();

beforeEach(() => {
  engine.mockClear();
  setHapticEngine(engine);
  setHapticsOn(true);
});

afterEach(async () => {
  await act(async () => rendered.splice(0).forEach(each => each.unmount()));
  setHapticEngine(undefined);
  jest.restoreAllMocks();
});

describe('touch feedback', () => {
  test('a control gives its feedback when the finger goes down', async () => {
    const onPressIn = jest.fn();
    const renderer = await render(
      <>
        <Pressable accessibilityLabel="Seat" haptic="selection" />
        <ScalePressable
          accessibilityLabel="Pay"
          haptic="success"
          onPressIn={onPressIn}
        />
        <Pressable accessibilityLabel="Back" />
      </>,
    );

    await pressIn(renderer, 'Seat');
    await pressIn(renderer, 'Pay');
    await pressIn(renderer, 'Back');

    expect(engine.mock.calls).toEqual([['selection'], ['success']]);
    expect(onPressIn).toHaveBeenCalledTimes(1);
  });

  test('the user can turn the feedback off', () => {
    setHapticsOn(false);
    haptic('warning');
    expect(engine).not.toHaveBeenCalled();
  });

  test('with no engine, a feedback does nothing', () => {
    setHapticEngine(undefined);
    expect(() => haptic('error')).not.toThrow();
  });
});

describe('press scale', () => {
  test('a button moves less under the finger than an icon', async () => {
    await withOsSetting(false);
    const spring = springs();
    const renderer = await render(
      <>
        <Button label="Continue" onPress={() => {}} />
        <ScalePressable accessibilityLabel="Favorite" />
      </>,
    );

    await pressIn(renderer, 'Continue');
    await pressIn(renderer, 'Favorite');

    expect(spring.mock.calls.map(([, config]) => config.toValue)).toEqual([
      scale.pressedSoft,
      scale.pressed,
    ]);
  });

  test('with reduced motion a button does not move', async () => {
    await withOsSetting(true);
    const spring = springs();
    const renderer = await render(
      <Button label="Continue" onPress={() => {}} />,
    );

    await pressIn(renderer, 'Continue');

    expect(spring).not.toHaveBeenCalled();
  });
});

describe('skeleton', () => {
  const loops = () =>
    jest.spyOn(Animated, 'loop').mockReturnValue({
      start: jest.fn(),
      stop: jest.fn(),
    } as unknown as Animated.CompositeAnimation);

  test('goes lighter and darker while the content loads', async () => {
    await withOsSetting(false);
    const loop = loops();
    const timing = jest.spyOn(Animated, 'timing');

    const renderer = await render(<Skeleton />);

    expect(loop).toHaveBeenCalledTimes(1);
    expect(timing.mock.calls.map(([, config]) => config.toValue)).toEqual([
      pulse.low,
      1,
    ]);
    await act(async () => renderer.unmount());
    rendered.splice(rendered.indexOf(renderer), 1);
    expect(loop.mock.results[0].value.stop).toHaveBeenCalled();
  });

  test('does not change with reduced motion', async () => {
    await withOsSetting(true);
    const loop = loops();

    await render(<Skeleton />);

    expect(loop).not.toHaveBeenCalled();
  });
});
