import {useEffect, useState} from 'react';
import {AccessibilityInfo} from 'react-native';

export const useScreenReader = (): boolean => {
  const [isEnabled, setEnabled] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setEnabled);
    const subscription = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      setEnabled,
    );
    return () => subscription.remove();
  }, []);

  return isEnabled;
};
