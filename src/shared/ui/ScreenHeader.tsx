import React, {ReactNode} from 'react';
import {StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {IconButton} from './IconButton';
import {Heading} from './Text';

export type ScreenHeaderProps = {
  title: string;
  onBack: () => void;
  right?: ReactNode;
};

export const ScreenHeader = ({title, onBack, right}: ScreenHeaderProps) => {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.header,
        {
          paddingTop: insets.top,
          backgroundColor: colors.surface.elevated,
          borderBottomColor: colors.border.subtle,
        },
      ]}>
      <IconButton icon="arrow-back" label={t('common.back')} onPress={onBack} />
      <Heading numberOfLines={1} style={styles.title}>
        {title}
      </Heading>
      {right}
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {flex: 1},
});
