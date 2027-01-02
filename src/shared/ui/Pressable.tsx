import React from 'react';
import {
  Animated,
  Pressable as RNPressable,
  PressableProps as RNPressableProps,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import {usePressScale} from '@shared/motion/usePressScale';
import {touchTarget} from '@shared/theme/themes';

export type PressableProps = RNPressableProps & {accessibilityLabel: string};

export const Pressable = ({style, ...rest}: PressableProps) => (
  <RNPressable
    accessibilityRole="button"
    style={state => [
      styles.target,
      typeof style === 'function' ? style(state) : style,
    ]}
    {...rest}
  />
);

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

type ScalePressableProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
};

// A control that gets smaller under the finger and springs back: for an
// action whose result shows on the control, such as a favorite.
export const ScalePressable = ({
  style,
  onPressIn,
  onPressOut,
  ...rest
}: ScalePressableProps) => {
  const press = usePressScale();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      style={[styles.target, style, press.style]}
      onPressIn={event => {
        press.onPressIn();
        onPressIn?.(event);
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
