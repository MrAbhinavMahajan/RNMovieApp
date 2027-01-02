import {useEffect, useRef} from 'react';
import {Animated} from 'react-native';
import {useReduceMotion} from './reduceMotion';
import {scale, spring} from './tokens';

// A control that gets smaller under the finger and springs back. With
// reduced motion it does not move.
export const usePressScale = (pressed: number = scale.pressed) => {
  const reduceMotion = useReduceMotion();
  const value = useRef(new Animated.Value(1)).current;
  useEffect(() => () => value.stopAnimation(), [value]);

  const springTo = (toValue: number) => () => {
    if (!reduceMotion) {
      Animated.spring(value, {
        toValue,
        ...spring.press,
        useNativeDriver: true,
      }).start();
    }
  };
  return {
    style: {transform: [{scale: value}]},
    onPressIn: springTo(pressed),
    onPressOut: springTo(1),
  };
};
