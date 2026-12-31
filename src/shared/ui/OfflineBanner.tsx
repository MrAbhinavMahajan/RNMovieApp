import React from 'react';
import {StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {t} from '@shared/lib/i18n';
import {useOnline} from '@shared/lib/useOnline';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Text} from './Text';

export const OfflineBanner = () => {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  if (useOnline()) {
    return null;
  }
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.banner,
        {
          paddingTop: insets.top + spacing.sm,
          backgroundColor: colors.text.primary,
        },
      ]}>
      <Text variant="caption" style={{color: colors.surface.canvas}}>
        {t('common.offline')}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
});
