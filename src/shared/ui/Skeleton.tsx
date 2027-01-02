import React, {useEffect, useRef} from 'react';
import {Animated, StyleProp, StyleSheet, ViewStyle} from 'react-native';
import {hiddenFromScreenReader} from '@shared/lib/a11y';
import {useReduceMotion} from '@shared/motion/reduceMotion';
import {pulse} from '@shared/motion/tokens';
import {radius} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';

type SkeletonProps = {style?: StyleProp<ViewStyle>};

// The place of content that loads. It goes lighter and darker, so the user
// sees that the app works. With reduced motion it does not change.
export const Skeleton = ({style}: SkeletonProps) => {
  const {colors} = useTheme();
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      return;
    }
    const step = (toValue: number) =>
      Animated.timing(opacity, {
        toValue,
        duration: pulse.duration,
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([step(pulse.low), step(1)]));
    loop.start();
    return () => loop.stop();
  }, [opacity, reduceMotion]);

  return (
    <Animated.View
      {...hiddenFromScreenReader}
      style={[
        styles.block,
        {backgroundColor: colors.surface.placeholder},
        style,
        !reduceMotion && {opacity},
      ]}
    />
  );
};

export const Skeletons = ({count, style}: SkeletonProps & {count: number}) => (
  <>
    {Array.from({length: count}, (_, index) => (
      <Skeleton key={index} style={style} />
    ))}
  </>
);

const styles = StyleSheet.create({block: {borderRadius: radius.md}});
