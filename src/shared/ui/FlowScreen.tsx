import React, {ReactNode} from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Screen} from './Screen';

type FlowScreenProps = {
  title: string;
  onBack: () => void;
  children: ReactNode;
  // Stays at the bottom, above the home indicator.
  footer?: ReactNode;
};

// A step of a flow: a header, content that scrolls, and a fixed footer.
// The footer and the field with the cursor stay above the keyboard. Android
// makes the window smaller for the keyboard, so only iOS needs the padding.
export const FlowScreen = ({children, footer, ...header}: FlowScreenProps) => {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Screen {...header}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.fill}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {footer !== undefined && (
          <View
            style={[
              styles.footer,
              {
                paddingBottom: insets.bottom + spacing.md,
                backgroundColor: colors.surface.elevated,
                borderTopColor: colors.border.subtle,
              },
            ]}>
            {footer}
          </View>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  fill: {flex: 1},
  content: {gap: spacing.lg, padding: spacing.lg},
  footer: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
