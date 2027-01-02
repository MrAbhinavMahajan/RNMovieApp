import React from 'react';
import {StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {Text} from './Text';

// The notices that the data providers require, as the server gives them.
export const AttributionFooter = ({lines}: {lines: string[]}) =>
  lines.length === 0 ? null : (
    <View accessibilityLabel={t('attribution.label')} style={styles.footer}>
      {lines.map(line => (
        <Text key={line} variant="caption" color="secondary">
          {line}
        </Text>
      ))}
    </View>
  );

const styles = StyleSheet.create({
  footer: {gap: spacing.xs, padding: spacing.lg},
});
