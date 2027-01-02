import {useSyncExternalStore} from 'react';
import {AccessibilityInfo} from 'react-native';

// The "reduce motion" setting of the OS, for each animation of the app.
// The app has one listener, while a component uses the setting.

let isOn = false;
let subscription: {remove: () => void} | undefined;
const listeners = new Set<() => void>();

const set = (value: boolean): void => {
  if (value !== isOn) {
    isOn = value;
    listeners.forEach(listener => listener());
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  if (listeners.size === 1) {
    AccessibilityInfo.isReduceMotionEnabled().then(set);
    subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      set,
    );
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      subscription?.remove();
      subscription = undefined;
    }
  };
};

const isReduceMotionOn = (): boolean => isOn;

export const useReduceMotion = (): boolean =>
  useSyncExternalStore(subscribe, isReduceMotionOn);
