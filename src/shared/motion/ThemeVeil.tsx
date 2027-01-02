import React, {useLayoutEffect, useRef, useState} from 'react';
import {Animated, StyleSheet} from 'react-native';
import {useTheme} from '@shared/theme/useTheme';
import {hiddenFromScreenReader} from '@shared/lib/a11y';
import {useReduceMotion} from './reduceMotion';
import {duration, easing} from './tokens';

// The change of theme: a layer in the color of the old screen covers the
// app, then fades and shows the new theme. It goes on top of the app.
export const ThemeVeil = () => {
  const canvas = useTheme().colors.surface.canvas;
  const reduceMotion = useReduceMotion();
  const previous = useRef(canvas);
  const opacity = useRef(new Animated.Value(0)).current;
  const [color, setColor] = useState<string | null>(null);

  // A layout effect, so the veil is there before the new theme shows.
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = canvas;
    if (from === canvas || reduceMotion) {
      setColor(null);
      return;
    }
    setColor(from);
    opacity.setValue(1);
    const animation = Animated.timing(opacity, {
      toValue: 0,
      duration: duration.slow,
      easing: easing.exit,
      useNativeDriver: true,
    });
    animation.start(({finished}) => {
      if (finished) {
        setColor(null);
      }
    });
    return () => animation.stop();
  }, [canvas, reduceMotion, opacity]);

  return color === null ? null : (
    <Animated.View
      pointerEvents="none"
      {...hiddenFromScreenReader}
      style={[StyleSheet.absoluteFill, {backgroundColor: color, opacity}]}
    />
  );
};
