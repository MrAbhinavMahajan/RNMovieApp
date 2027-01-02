import {useEffect, useState} from 'react';
import {AccessibilityInfo} from 'react-native';

// True while a screen reader is on.
export const useScreenReader = (): boolean => {
  const [isOn, setOn] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setOn);
    const subscription = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      setOn,
    );
    return () => subscription.remove();
  }, []);

  return isOn;
};
