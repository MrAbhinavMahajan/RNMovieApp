import React from 'react';
import {StyleSheet, View} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import {
  Draft,
  LockBanner,
  OrderSummary,
  bookingClient,
  priceOrder,
  useBookingStore,
  useLockSeconds,
} from '@entities/booking';
import {t} from '@shared/lib/i18n';
import {formatMoney} from '@shared/lib/money';
import {spacing} from '@shared/theme/themes';
import {Button} from '@shared/ui/Button';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {QueryView} from '@shared/ui/QueryView';
import {Skeletons} from '@shared/ui/Skeleton';
import {Stepper} from '@shared/ui/Stepper';
import {Text} from '@shared/ui/Text';

const MAX_OF_ONE_ITEM = 10;
const SKELETON_COUNT = 3;
const ROW_HEIGHT = 44;

type ConcessionsScreenProps = {
  draft: Draft;
  onContinue: () => void;
  onSeatsTaken: () => void;
  onBack: () => void;
};

export const ConcessionsScreen = ({
  draft,
  onContinue,
  onSeatsTaken,
  onBack,
}: ConcessionsScreenProps) => {
  const setQuantity = useBookingStore(state => state.setQuantity);
  const isHeld = useLockSeconds() > 0;
  const menu = useQuery({
    queryKey: ['booking', 'menu', draft.showtime.cinemaId],
    queryFn: () => bookingClient().listMenu(draft.showtime.cinemaId),
  });
  const quantityOf = (itemId: string) =>
    draft.cart.find(line => line.item.id === itemId)?.quantity ?? 0;

  return (
    <FlowScreen
      title={t('booking.food.title')}
      onBack={onBack}
      footer={
        <>
          <OrderSummary
            price={priceOrder(draft.seats, draft.cart, draft.offer)}
          />
          {isHeld && (
            <Button label={t('common.continue')} onPress={onContinue} />
          )}
        </>
      }>
      <LockBanner onSeatsTaken={onSeatsTaken} />
      <QueryView
        query={menu}
        skeleton={<Skeletons count={SKELETON_COUNT} style={styles.skeleton} />}>
        {items =>
          items.map(item => (
            <View key={item.id} style={styles.row}>
              <View style={styles.grow}>
                <Text variant="title">{item.name}</Text>
                <Text color="secondary">{formatMoney(item.price)}</Text>
              </View>
              <Stepper
                label={item.name}
                value={quantityOf(item.id)}
                max={MAX_OF_ONE_ITEM}
                onChange={quantity => setQuantity(item, quantity)}
              />
            </View>
          ))
        }
      </QueryView>
    </FlowScreen>
  );
};

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', gap: spacing.md},
  grow: {flex: 1},
  skeleton: {height: ROW_HEIGHT},
});
