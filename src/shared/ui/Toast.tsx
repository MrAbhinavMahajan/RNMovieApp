import React, {useEffect, useState} from 'react';
import {AccessibilityInfo, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Enter} from '@shared/motion/Enter';
import {spacing} from '@shared/theme/themes';
import {useCardStyle} from '@shared/theme/useCardStyle';
import {useTheme} from '@shared/theme/useTheme';
import {Text} from './Text';

type Toast = {tone: 'success' | 'danger'; title: string; message: string};

const SHOW_MS = 3000;

// The host on screen. With no host, a toast is not shown.
let host: ((toast: Toast) => void) | undefined;

// Shows a short message on the bottom of the app: the result of an action.
export const showToast = (toast: Toast): void => host?.(toast);

// The place of the toast. The app has one, on top of its screens.
export const ToastHost = () => {
  const {colors} = useTheme();
  const cardStyle = useCardStyle();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    host = setToast;
    return () => {
      host = undefined;
    };
  }, []);

  // A screen reader says the message. The toast goes after a short time.
  useEffect(() => {
    if (toast === null) {
      return;
    }
    AccessibilityInfo.announceForAccessibility(
      `${toast.title}. ${toast.message}`,
    );
    const timer = setTimeout(() => setToast(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return toast === null ? null : (
    <Enter
      from="bottom"
      watch={toast}
      pointerEvents="none"
      style={[styles.host, {bottom: insets.bottom + spacing.xxl * 2}]}>
      <View
        style={[
          cardStyle,
          styles.toast,
          {borderLeftColor: colors.status[toast.tone]},
        ]}>
        <Text variant="title">{toast.title}</Text>
        <Text color="secondary">{toast.message}</Text>
      </View>
    </Enter>
  );
};

const styles = StyleSheet.create({
  host: {position: 'absolute', left: spacing.lg, right: spacing.lg},
  toast: {borderLeftWidth: spacing.xs},
});
