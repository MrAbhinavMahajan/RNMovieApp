import React from 'react';
import {ActivityIndicator, StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from './Button';

type ListFooterProps = {
  isLoading: boolean;
  failed: boolean;
  onRetry: () => void;
};

// The end of a paged list: a spinner for the next page, or a retry when it failed.
export const ListFooter = ({isLoading, failed, onRetry}: ListFooterProps) => {
  const {colors} = useTheme();
  if (isLoading) {
    return (
      <ActivityIndicator
        accessibilityLabel={t('common.loading')}
        color={colors.text.primary}
        style={styles.footer}
      />
    );
  }
  if (failed) {
    return (
      <View style={styles.footer}>
        <Button
          variant="secondary"
          label={t('common.retry')}
          onPress={onRetry}
        />
      </View>
    );
  }
  return null;
};

const styles = StyleSheet.create({
  footer: {alignItems: 'center', padding: spacing.lg},
});
