import React from 'react';
import {StyleSheet, View} from 'react-native';
import {useTheme} from '@shared/theme/useTheme';
import {hiddenFromScreenReader} from './a11y';

type ScrimProps = {
  // 'bottom': clear at the top, dark at the bottom, for text on the lower
  // part of an image. 'vignette': dark at the top and the bottom, and
  // clear in the middle.
  shape: 'bottom' | 'vignette';
};

// The dark fade on an image that has text on it. It fills its parent.
export const Scrim = ({shape}: ScrimProps) => {
  const color = useTheme().colors.media.scrim;
  // The same color with no opacity.
  const clear = `${color}00`;
  const stops = {
    bottom: `${clear}, ${color}`,
    vignette: `${color}, ${clear} 50%, ${color}`,
  }[shape];
  return (
    <View
      pointerEvents="none"
      {...hiddenFromScreenReader}
      style={[
        StyleSheet.absoluteFill,
        {experimental_backgroundImage: `linear-gradient(to bottom, ${stops})`},
      ]}
    />
  );
};
