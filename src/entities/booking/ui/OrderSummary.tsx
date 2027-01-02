import React from 'react';
import {StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {Paise, formatMoney} from '@shared/lib/money';
import {useCardStyle} from '@shared/theme/useCardStyle';
import {Text} from '@shared/ui/Text';
import {OrderPrice} from '../model/pricing';

const LINES = ['seats', 'food', 'fee', 'tax'] as const;

const Line = ({label, amount}: {label: string; amount: Paise}) => (
  <View style={styles.line}>
    <Text color="secondary">{label}</Text>
    <Text>{formatMoney(amount)}</Text>
  </View>
);

// A screen reader hears the new total each time the order changes.
export const OrderSummary = ({price}: {price: OrderPrice}) => {
  const total = `${t('booking.summary.total')}: ${formatMoney(price.total)}`;
  return (
    <View style={useCardStyle()}>
      {LINES.filter(key => price[key] !== 0).map(key => (
        <Line
          key={key}
          label={t(`booking.summary.${key}`)}
          amount={price[key]}
        />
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
  line: {flexDirection: 'row', justifyContent: 'space-between'},
});
