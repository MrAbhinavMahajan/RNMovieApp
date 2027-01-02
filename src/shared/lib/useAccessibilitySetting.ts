import {useEffect, useState} from 'react';
import {AccessibilityInfo} from 'react-native';

// A setting of the OS, and its changes while the component is on screen.
const useAccessibilitySetting = (
  event: 'reduceMotionChanged' | 'screenReaderChanged',
  read: () => Promise<boolean>,
): boolean => {
  const [isOn, setOn] = useState(false);

  useEffect(() => {
    read().then(setOn);
    const subscription = AccessibilityInfo.addEventListener(event, setOn);
    return () => subscription.remove();
  }, [event, read]);

  return isOn;
};

const readReduceMotion = () => AccessibilityInfo.isReduceMotionEnabled();
const readScreenReader = () => AccessibilityInfo.isScreenReaderEnabled();

export const useReduceMotion = (): boolean =>
  useAccessibilitySetting('reduceMotionChanged', readReduceMotion);

export const useScreenReader = (): boolean =>
  useAccessibilitySetting('screenReaderChanged', readScreenReader);
