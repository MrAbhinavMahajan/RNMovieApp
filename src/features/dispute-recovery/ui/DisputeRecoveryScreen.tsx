import React, {useEffect} from 'react';
import {ActivityIndicator, StyleSheet, View} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import {PendingOrder, Ticket, bookingClient} from '@entities/booking';
import {t} from '@shared/lib/i18n';
import {formatMoney} from '@shared/lib/money';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {Text} from '@shared/ui/Text';
import {statusDelay} from '../model/backoff';

type DisputeRecoveryScreenProps = {
  order: PendingOrder;
  onConfirmed: (ticket: Ticket) => void;
  // The user read that the money comes back.
  onRefundSeen: () => void;
  onBack: () => void;
};

// The bank took the money, and the ticket is not confirmed. The screen reads
// the status until the order is confirmed or refunded. It never pays again.
export const DisputeRecoveryScreen = ({
  order,
  onConfirmed,
  onRefundSeen,
  onBack,
}: DisputeRecoveryScreenProps) => {
  const {colors} = useTheme();
  const status = useQuery({
    queryKey: ['booking', 'order', order.orderId],
    queryFn: () => bookingClient().getOrder(order.orderId),
    refetchInterval: query =>
      query.state.data === undefined || query.state.data.status === 'pending'
        ? statusDelay(query.state.dataUpdateCount)
        : false,
    staleTime: 0,
  });
  const result = status.data;

  useEffect(() => {
    if (result?.status === 'confirmed') {
      onConfirmed(result.ticket);
    }
  }, [result, onConfirmed]);

  const isRefunded = result?.status === 'refunded';
  return (
    <FlowScreen
      title={t(
        isRefunded ? 'booking.pending.refunded.title' : 'booking.pending.title',
      )}
      onBack={onBack}
      footer={
        isRefunded ? (
          <Button label={t('common.done')} onPress={onRefundSeen} />
        ) : (
          <Button
            variant="secondary"
            label={t('booking.pending.check')}
            onPress={() => status.refetch()}
            busy={status.isFetching}
          />
        )
      }>
      <View accessibilityRole="alert" style={styles.body}>
        <Text>
          {t(
            isRefunded
              ? 'booking.pending.refunded.body'
              : 'booking.pending.body',
          )}
        </Text>
        {!isRefunded && <ActivityIndicator color={colors.text.primary} />}
      </View>
      <View>
        <Text color="secondary">{t('booking.pending.reference')}</Text>
        <Text variant="title" selectable>
          {order.reference}
        </Text>
        <Text color="secondary">
          {t('booking.summary.total')}: {formatMoney(order.total)}
        </Text>
      </View>
      {status.isError && (
        <Text style={{color: colors.status.danger}}>
          {t('error.generic.subtitle')}
        </Text>
      )}
    </FlowScreen>
  );
};

const styles = StyleSheet.create({body: {gap: spacing.lg}});
