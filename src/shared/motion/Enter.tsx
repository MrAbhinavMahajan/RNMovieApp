import React, {useEffect, useRef} from 'react';
import {Animated, ViewProps} from 'react-native';
import {useReduceMotion} from './reduceMotion';
import {distance, duration, easing} from './tokens';

export type Side = 'left' | 'right' | 'top' | 'bottom' | 'none';

// The start of the move, as a part of the distance on each axis.
const START: Record<Side, {x: number; y: number}> = {
  left: {x: -1, y: 0},
  right: {x: 1, y: 0},
  top: {x: 0, y: -1},
  bottom: {x: 0, y: 1},
  none: {x: 0, y: 0},
};

type EnterProps = ViewProps & {
  // The side that the content comes from. 'none' is a fade with no move.
  from?: Side;
  // The content comes in again each time this value changes.
  watch?: unknown;
};

// Content that fades in when it shows. With reduced motion it shows at once.
export const Enter = ({from = 'none', watch, style, ...rest}: EnterProps) => {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: duration.base,
      easing: easing.enter,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduceMotion, watch]);

  const move = (part: number) =>
    progress.interpolate({
      inputRange: [0, 1],
      outputRange: [part * distance.enter, 0],
    });
  const {x, y} = START[from];
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [{translateX: move(x)}, {translateY: move(y)}],
        },
      ]}
      {...rest}
    />
  );
};
