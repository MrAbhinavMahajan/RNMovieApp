import React from 'react';
import {
  Pressable as RNPressable,
  PressableProps as RNPressableProps,
  StyleSheet,
} from 'react-native';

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

const styles = StyleSheet.create({
  target: {minWidth: 44, minHeight: 44},
});
