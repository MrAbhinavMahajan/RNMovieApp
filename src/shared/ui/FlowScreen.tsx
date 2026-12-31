import React, {ReactNode} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {ScreenHeader} from './ScreenHeader';

type FlowScreenProps = {
  title: string;
  onBack: () => void;
  children: ReactNode;
  // Stays at the bottom, above the home indicator.
  footer?: ReactNode;
};

// A step of a flow: a header, content that scrolls, and a fixed footer.
export const FlowScreen = ({
  title,
  onBack,
  children,
  footer,
}: FlowScreenProps) => {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, {backgroundColor: colors.surface.canvas}]}>
      <ScreenHeader title={title} onBack={onBack} />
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
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {gap: spacing.lg, padding: spacing.lg},
  footer: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
