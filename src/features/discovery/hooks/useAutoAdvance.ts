import {useEffect, useState} from 'react';
import {useReduceMotion} from '@shared/lib/useReduceMotion';
import {useScreenReader} from '@shared/lib/useScreenReader';

const INTERVAL_MS = 4000;

// Moves to the next index on a timer. The timer starts again after each
// change, so a swipe by the user gets the full interval. It is off when the
// caller pauses it, when the OS reduces motion, and for a screen reader.
export const useAutoAdvance = (count: number, isPaused: boolean) => {
  const reduceMotion = useReduceMotion();
  const screenReader = useScreenReader();
  const [index, setIndex] = useState(0);
  const isOff = isPaused || reduceMotion || screenReader || count < 2;

  useEffect(() => {
    if (isOff) {
      return;
    }
    const timer = setTimeout(
      () => setIndex(current => (current + 1) % count),
      INTERVAL_MS,
    );
    return () => clearTimeout(timer);
  }, [isOff, count, index]);

  return [Math.min(index, Math.max(count - 1, 0)), setIndex] as const;
};
