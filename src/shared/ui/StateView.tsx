import React, {useEffect} from 'react';
import {AccessibilityInfo, StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {Button} from './Button';
import {Text} from './Text';

type StateViewProps = {
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export const StateView = ({
  title,
  message,
  actionLabel,
  onAction,
}: StateViewProps) => (
  <View style={styles.container}>
    <Text variant="title">{title}</Text>
    {message !== undefined && <Text color="secondary">{message}</Text>}
    {actionLabel !== undefined && onAction !== undefined && (
      <Button variant="secondary" label={actionLabel} onPress={onAction} />
    )}
  </View>
);

export const ErrorView = ({onRetry}: {onRetry: () => void}) => {
  // Android reads a live region. iOS needs the announcement.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(t('error.generic.subtitle'));
  }, []);
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite">
      <StateView
        title={t('error.generic.title')}
        message={t('error.generic.subtitle')}
        actionLabel={t('common.retry')}
        onAction={onRetry}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {alignItems: 'center', gap: spacing.sm, padding: spacing.lg},
});
