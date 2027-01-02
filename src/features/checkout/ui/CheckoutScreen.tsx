import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {
  LockBanner,
  LockExpiredError,
  Order,
  OrderSummary,
  PaymentMethod,
  PaymentResult,
  priceOrder,
  useIsHeld,
} from '@entities/booking';
import {t} from '@shared/lib/i18n';
import {formatMoney} from '@shared/lib/money';
import {spacing} from '@shared/theme/themes';
import {Button} from '@shared/ui/Button';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {RadioRow} from '@shared/ui/RadioRow';
import {ErrorText, Heading, Text} from '@shared/ui/Text';
import {usePay} from '../hooks/usePay';

const METHODS: PaymentMethod[] = ['upi', 'card', 'netbanking', 'wallet'];

type CheckoutScreenProps = {
  order: Order;
  onResult: (result: PaymentResult) => void;
  onSeatsTaken: () => void;
  onBack: () => void;
};

export const CheckoutScreen = ({
  order,
  onResult,
  onSeatsTaken,
  onBack,
}: CheckoutScreenProps) => {
  const isHeld = useIsHeld();
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const pay = usePay(onResult);
  const price = priceOrder(order.seats, order.cart, order.offer);
  const wasDeclined = pay.data?.status === 'declined';
  // The lock banner says that the lock ended, and how to hold the seats
  // again. The payment did not start, so it did not fail.
  const didFail = pay.isError && !(pay.error instanceof LockExpiredError);

  return (
    <FlowScreen
      title={t('booking.checkout.title')}
      onBack={onBack}
      footer={
        <>
          {(didFail || wasDeclined) && (
            <ErrorText>
              {t(
                wasDeclined
                  ? 'booking.checkout.declined'
                  : 'booking.checkout.failed',
              )}
            </ErrorText>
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
        <Heading>{order.movieTitle}</Heading>
        <Text color="secondary">
          {order.showtime.cinemaName} ·{' '}
          {order.seats.map(seat => seat.label).join(', ')}
        </Text>
      </View>
      <OrderSummary price={price} />
      <View accessibilityRole="radiogroup" style={styles.methods}>
        <Heading>{t('booking.checkout.method')}</Heading>
        {METHODS.map(option => (
          <RadioRow
            key={option}
            label={t(`booking.checkout.method.${option}`)}
            checked={option === method}
            disabled={pay.isPending}
            onPress={() => setMethod(option)}
          />
        ))}
        <Text variant="caption" color="secondary">
          {t('booking.checkout.note')}
        </Text>
      </View>
    </FlowScreen>
  );
};

const styles = StyleSheet.create({methods: {gap: spacing.xs}});
