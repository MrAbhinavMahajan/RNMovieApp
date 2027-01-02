import React, {ReactNode, useEffect, useRef, useState} from 'react';
import {Animated, StyleProp, StyleSheet, View, ViewStyle} from 'react-native';
import {hiddenFromScreenReader} from '@shared/lib/a11y';
import {Enter, Side} from './Enter';
import {useReduceMotion} from './reduceMotion';
import {distance, duration, easing} from './tokens';

type Exit = 'left' | 'down' | 'fade';

// The end of the move of the content that goes, on each axis.
const END: Record<Exit, {x: number; y: number}> = {
  left: {x: -distance.enter, y: 0},
  down: {x: 0, y: distance.enter},
  fade: {x: 0, y: 0},
};

type LeavingProps = {
  exit: Exit;
  style: StyleProp<ViewStyle>;
  onDone: () => void;
  children: ReactNode;
};

// The old content, on top of the place of the new content while it goes.
const Leaving = ({exit, style, onDone, children}: LeavingProps) => {
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 0,
      duration: duration.base,
      easing: easing.exit,
      useNativeDriver: true,
    });
    animation.start(({finished}) => {
      if (finished) {
        onDone();
      }
    });
    return () => animation.stop();
  }, [progress, onDone]);

  const move = (end: number) =>
    progress.interpolate({inputRange: [0, 1], outputRange: [end, 0]});
  return (
    <Animated.View
      pointerEvents="none"
      {...hiddenFromScreenReader}
      style={[
        StyleSheet.absoluteFill,
        style,
        {
          opacity: progress,
          transform: [
            {translateX: move(END[exit].x)},
            {translateY: move(END[exit].y)},
          ],
        },
      ]}>
      {children}
    </Animated.View>
  );
};

type SwapProps = {
  // The content changes when this value changes.
  swapKey: string;
  enter?: Side;
  exit?: Exit;
  // The style of the content, old and new.
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

// Content that changes with a move: the old content goes while the new
// content comes in at the same place. With reduced motion the new content
// replaces the old at once.
export const Swap = ({
  swapKey,
  enter = 'none',
  exit = 'fade',
  style,
  children,
}: SwapProps) => {
  const reduceMotion = useReduceMotion();
  const shown = useRef({key: swapKey, content: children});
  const [leaving, setLeaving] = useState<typeof shown.current | null>(null);
  const clear = useRef(() => setLeaving(null)).current;

  if (shown.current.key !== swapKey) {
    setLeaving(reduceMotion ? null : shown.current);
  }
  shown.current = {key: swapKey, content: children};

  return (
    <View>
      <Enter key={swapKey} from={enter} style={style}>
        {children}
      </Enter>
      {leaving !== null && (
        <Leaving key={leaving.key} exit={exit} style={style} onDone={clear}>
          {leaving.content}
        </Leaving>
      )}
    </View>
  );
};
