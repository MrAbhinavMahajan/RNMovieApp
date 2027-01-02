import React from 'react';
import {
  Animated,
  GestureResponderEvent,
  Pressable as RNPressable,
  PressableProps as RNPressableProps,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import {Haptic, haptic as fire} from '@shared/feedback/haptics';
import {scale} from '@shared/motion/tokens';
import {usePressScale} from '@shared/motion/usePressScale';
import {touchTarget} from '@shared/theme/themes';

export type PressableProps = RNPressableProps & {
  accessibilityLabel: string;
  // The touch feedback when the finger goes down.
  haptic?: Haptic;
};

type PressIn = RNPressableProps['onPressIn'];

// Adds the touch feedback to the start of a press.
const withHaptic =
  (haptic: Haptic | undefined, onPressIn: PressIn) =>
  (event: GestureResponderEvent): void => {
    if (haptic !== undefined) {
      fire(haptic);
    }
    onPressIn?.(event);
  };

export const Pressable = ({
  style,
  haptic,
  onPressIn,
  ...rest
}: PressableProps) => (
  <RNPressable
    accessibilityRole="button"
    style={state => [
      styles.target,
      typeof style === 'function' ? style(state) : style,
    ]}
    onPressIn={withHaptic(haptic, onPressIn)}
    {...rest}
  />
);

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

type ScalePressableProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  // 'scale' is for a small control whose result shows on it, such as a
  // favorite. 'soft' is for a wide control, such as a button.
  feedback?: 'scale' | 'soft';
};

// A control that gets smaller under the finger and springs back.
export const ScalePressable = ({
  style,
  feedback = 'scale',
  haptic,
  onPressIn,
  onPressOut,
  ...rest
}: ScalePressableProps) => {
  const press = usePressScale(
    feedback === 'soft' ? scale.pressedSoft : scale.pressed,
  );
  const start = withHaptic(haptic, onPressIn);
  return (
    <AnimatedPressable
      accessibilityRole="button"
      style={[styles.target, style, press.style]}
      onPressIn={event => {
        press.onPressIn();
        start(event);
      }}
      onPressOut={event => {
        press.onPressOut();
        onPressOut?.(event);
      }}
      {...rest}
    />
  );
};

const styles = StyleSheet.create({
  target: {minWidth: touchTarget, minHeight: touchTarget},
});
