import React from 'react';
import {StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {Text} from './Text';

// The large words at the end of a screen, and the line of the maker.
export const Quotation = ({title}: {title: string}) => (
  <View style={styles.quotation}>
    <Text variant="quote" color="decorative">
      {title}
    </Text>
    <Text variant="lead" color="decorative">
      {t('quote.credit')}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  quotation: {
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
});
