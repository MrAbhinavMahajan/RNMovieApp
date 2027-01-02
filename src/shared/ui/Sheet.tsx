import React, {ReactNode} from 'react';
import {Modal, Pressable as RNPressable, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useReduceMotion} from '@shared/lib/useReduceMotion';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {IconButton} from './IconButton';
import {Text} from './Text';

type SheetProps = {
  visible: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
};

// A sheet from the bottom of the screen. It closes with its button, with a
// press outside it, and with the Back key of Android. With reduced motion
// it shows with no slide.
export const Sheet = ({
  visible,
  title,
  closeLabel,
  onClose,
  children,
}: SheetProps) => {
  const {colors} = useTheme();
  const reduceMotion = useReduceMotion();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={onClose}>
      <View style={styles.fill}>
        {/* The area outside the sheet. A screen reader uses the Close button. */}
        <RNPressable
          accessible={false}
          importantForAccessibility="no"
          onPress={onClose}
          style={[styles.fill, {backgroundColor: colors.overlay.scrim}]}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface.elevated,
              borderColor: colors.border.subtle,
              paddingBottom: insets.bottom + spacing.lg,
            },
          ]}>
          <View style={styles.header}>
            <Text
              variant="title"
              accessibilityRole="header"
              style={styles.title}>
              {title}
            </Text>
            <IconButton icon="close" label={closeLabel} onPress={onClose} />
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  fill: {flex: 1},
  sheet: {
    maxHeight: '80%',
    borderTopWidth: 1,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  header: {flexDirection: 'row', alignItems: 'center'},
  title: {flex: 1},
});
