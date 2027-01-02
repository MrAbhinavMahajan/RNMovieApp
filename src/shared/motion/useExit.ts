import {useEffect, useRef} from 'react';
import {Animated} from 'react-native';
import {useReduceMotion} from './reduceMotion';
import {duration, easing, scale} from './tokens';

// An element that fades and shrinks before it goes. `exit` runs the
// animation, then calls `onDone`. With reduced motion it calls `onDone` at
// once.
export const useExit = () => {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => () => progress.stopAnimation(), [progress]);

  const exit = (onDone: () => void): void => {
    if (reduceMotion) {
      onDone();
      return;
    }
    Animated.timing(progress, {
      toValue: 0,
      duration: duration.fast,
      easing: easing.exit,
      useNativeDriver: true,
    }).start(({finished}) => {
      if (finished) {
        onDone();
      }
    });
  };
  const shrink = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [scale.gone, 1],
  });
  return {exit, style: {opacity: progress, transform: [{scale: shrink}]}};
};
