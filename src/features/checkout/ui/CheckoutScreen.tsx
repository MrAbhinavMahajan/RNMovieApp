import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {
  Draft,
  LockBanner,
  OrderSummary,
  PaymentMethod,
  PaymentResult,
  priceOrder,
  useLockSeconds,
} from '@entities/booking';
import {t} from '@shared/lib/i18n';
import {formatMoney} from '@shared/lib/money';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {Icon} from '@shared/ui/Icon';
import {Pressable} from '@shared/ui/Pressable';
import {Text} from '@shared/ui/Text';
import {usePay} from '../hooks/usePay';

const METHODS: PaymentMethod[] = ['upi', 'card', 'netbanking', 'wallet'];

type CheckoutScreenProps = {
  draft: Draft;
  onResult: (result: PaymentResult) => void;
  onSeatsTaken: () => void;
  onBack: () => void;
};

export const CheckoutScreen = ({
  draft,
  onResult,
  onSeatsTaken,
  onBack,
}: CheckoutScreenProps) => {
  const {colors} = useTheme();
  const isHeld = useLockSeconds() > 0;
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const pay = usePay(draft, onResult);
  const price = priceOrder(draft.seats, draft.cart, draft.offer);
  const wasDeclined = pay.data?.status === 'declined';

  return (
    <FlowScreen
      title={t('booking.checkout.title')}
      onBack={onBack}
      footer={
        <>
          {(pay.isError || wasDeclined) && (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={{color: colors.status.danger}}>
              {t(
                wasDeclined
                  ? 'booking.checkout.declined'
                  : 'booking.checkout.failed',
              )}
            </Text>
          )}
          {pay.isPending && (
            <Text color="secondary" accessibilityLiveRegion="polite">
              {t('booking.checkout.wait')}
            </Text>
          )}
          {isHeld && (
            <Button
              label={`${t('booking.checkout.pay')} ${formatMoney(price.total)}`}
              onPress={() => pay.mutate(method)}
              busy={pay.isPending}
            />
          )}
        </>
      }>
      <LockBanner onSeatsTaken={onSeatsTaken} />
      <View>
        <Text variant="title" accessibilityRole="header">
          {draft.movieTitle}
        </Text>
        <Text color="secondary">
          {draft.showtime.cinemaName} ·{' '}
          {draft.seats.map(seat => seat.label).join(', ')}
        </Text>
      </View>
      <OrderSummary price={price} />
      <View accessibilityRole="radiogroup" style={styles.methods}>
        <Text variant="title" accessibilityRole="header">
          {t('booking.checkout.method')}
        </Text>
        {METHODS.map(option => (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={t(`booking.checkout.method.${option}`)}
            accessibilityState={{
              checked: option === method,
              disabled: pay.isPending,
            }}
            disabled={pay.isPending}
            onPress={() => setMethod(option)}
            style={styles.method}>
            <Icon
              name={
                option === method
                  ? 'radio-button-checked'
                  : 'radio-button-unchecked'
              }
            />
            <Text>{t(`booking.checkout.method.${option}`)}</Text>
          </Pressable>
        ))}
        <Text variant="caption" color="secondary">
          {t('booking.checkout.note')}
        </Text>
      </View>
    </FlowScreen>
  );
};

const styles = StyleSheet.create({
  methods: {gap: spacing.xs},
  method: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
});
