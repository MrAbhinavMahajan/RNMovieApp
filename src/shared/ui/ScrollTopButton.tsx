import React, {useEffect, useRef, useState} from 'react';
import {
  Animated,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
} from 'react-native';
import {t} from '@shared/lib/i18n';
import {useReduceMotion} from '@shared/motion/reduceMotion';
import {distance, duration} from '@shared/motion/tokens';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {IconButton} from './IconButton';

// The distance that the user scrolls before the button shows.
const SHOW_AFTER = 600;

type ScrollTopButtonProps = {
  visible: boolean;
  // The height of a bar of the OS that is on the bottom of the list.
  bottomInset: number;
  onPress: () => void;
};

const ScrollTopButton = ({
  visible,
  bottomInset,
  onPress,
}: ScrollTopButtonProps) => {
  const {colors} = useTheme();
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const fade = Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: reduceMotion ? 0 : duration.base,
      useNativeDriver: true,
    });
    fade.start();
    return () => fade.stop();
  }, [opacity, reduceMotion, visible]);

  // While it shows, the button goes up and down. With reduced motion it
  // does not move.
  useEffect(() => {
    if (!visible || reduceMotion) {
      lift.setValue(0);
      return;
    }
    const step = (toValue: number) =>
      Animated.timing(lift, {
        toValue,
        duration: duration.base,
        useNativeDriver: true,
      });
    const bounce = Animated.loop(
      Animated.sequence([step(-distance.bounce), step(0)]),
    );
    bounce.start();
    return () => bounce.stop();
  }, [lift, reduceMotion, visible]);

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      style={[
        styles.button,
        {
          bottom: spacing.xl + bottomInset,
          backgroundColor: colors.action.primary,
          opacity,
          transform: [{translateY: lift}],
        },
      ]}>
      <IconButton
        icon="keyboard-arrow-up"
        label={t('common.scrollTop')}
        color={colors.text.onAction}
        onPress={onPress}
      />
    </Animated.View>
  );
};

// The props of a list that has the button, and the button. `scrollToTop`
// gets false with reduced motion: the list then goes to the top at once.
export const useScrollTop = (
  scrollToTop: (animated: boolean) => void,
  bottomInset = 0,
) => {
  const reduceMotion = useReduceMotion();
  const [visible, setVisible] = useState(false);
  return {
    listProps: {
      onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) =>
        setVisible(event.nativeEvent.contentOffset.y > SHOW_AFTER),
      scrollEventThrottle: 100,
    },
    button: (
      <ScrollTopButton
        visible={visible}
        bottomInset={bottomInset}
        onPress={() => scrollToTop(!reduceMotion)}
      />
    ),
  };
};

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    alignSelf: 'center',
    borderRadius: radius.pill,
  },
});
