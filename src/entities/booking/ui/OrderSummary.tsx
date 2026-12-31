import React from 'react';
import {StyleSheet, View} from 'react-native';
import {MessageKey, t} from '@shared/lib/i18n';
import {Paise, formatMoney} from '@shared/lib/money';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Text} from '@shared/ui/Text';
import {OrderPrice} from '../model/pricing';

const LINES: [keyof OrderPrice & string, MessageKey][] = [
  ['seats', 'booking.summary.seats'],
  ['food', 'booking.summary.food'],
  ['fee', 'booking.summary.fee'],
  ['tax', 'booking.summary.tax'],
];

const Line = ({label, amount}: {label: string; amount: Paise}) => (
  <View style={styles.line}>
    <Text color="secondary">{label}</Text>
    <Text>{formatMoney(amount)}</Text>
  </View>
);

// A screen reader hears the new total each time the order changes.
export const OrderSummary = ({price}: {price: OrderPrice}) => {
  const {colors} = useTheme();
  const total = `${t('booking.summary.total')}: ${formatMoney(price.total)}`;
  return (
    <View
      style={[
        styles.summary,
        {
          backgroundColor: colors.surface.elevated,
          borderColor: colors.border.subtle,
        },
      ]}>
      {LINES.filter(([key]) => price[key] !== 0).map(([key, label]) => (
        <Line key={key} label={t(label)} amount={price[key] as Paise} />
      ))}
      {price.discount > 0 && (
        <Line label={t('booking.summary.discount')} amount={-price.discount} />
      )}
      <Text
        variant="title"
        accessibilityLiveRegion="polite"
        accessibilityLabel={total}>
        {total}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  summary: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  line: {flexDirection: 'row', justifyContent: 'space-between'},
});
