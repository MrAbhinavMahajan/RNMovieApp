import React, {useCallback, useState} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {
  MAX_SEATS,
  OrderSummary,
  SeatsTakenError,
  SelectedSeat,
  Showtime,
  bestAvailable,
  openSeats,
  orphanSeats,
  priceOrder,
  toSelectedSeats,
  useBookingStore,
} from '@entities/booking';
import {isLoadError} from '@shared/lib/feed';
import {MessageKey, t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {Skeleton} from '@shared/ui/Skeleton';
import {Stepper} from '@shared/ui/Stepper';
import {ErrorView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {useLockSeats, useSeatLayout} from '../api/seatApi';
import {seatAccessibilityLabel, seatIcon, seatState} from '../model/seatView';
import {SeatButton} from './SeatButton';

const MAP_SKELETON_HEIGHT = 320;
const AISLE_WIDTH = spacing.xl;

type SeatMapScreenProps = {
  showtime: Showtime;
  // The seats that the order has now. A user who comes back keeps them.
  initialSeatIds: string[];
  // True when the seats went to a different user after the lock ended.
  seatsWereTaken: boolean;
  onLocked: () => void;
  onBack: () => void;
};

export const SeatMapScreen = ({
  showtime,
  initialSeatIds,
  seatsWereTaken,
  onLocked,
  onBack,
}: SeatMapScreenProps) => {
  const {colors} = useTheme();
  const layout = useSeatLayout(showtime.id);
  const lock = useLockSeats(showtime.id);
  const updateDraft = useBookingStore(state => state.updateDraft);
  const [selected, setSelected] = useState(initialSeatIds);
  const [count, setCount] = useState(Math.max(initialSeatIds.length, 2));
  const [message, setMessage] = useState<MessageKey | null>(
    seatsWereTaken ? 'booking.seats.taken' : null,
  );

  const toggle = useCallback((seatId: string) => {
    setMessage(null);
    setSelected(current =>
      current.includes(seatId)
        ? current.filter(id => id !== seatId)
        : current.length < MAX_SEATS
        ? [...current, seatId]
        : current,
    );
  }, []);

  if (isLoadError(layout)) {
    return (
      <FlowScreen title={t('booking.seats.title')} onBack={onBack}>
        <ErrorView onRetry={layout.refetch} />
      </FlowScreen>
    );
  }
  if (layout.data === undefined) {
    return (
      <FlowScreen title={t('booking.seats.title')} onBack={onBack}>
        <Skeleton style={styles.skeleton} />
      </FlowScreen>
    );
  }

  const data = layout.data;
  const isOpen = data.seating === 'open';
  const seats: SelectedSeat[] = isOpen
    ? openSeats(data, count)
    : toSelectedSeats(data, selected);

  const autoAssign = () => {
    const best = bestAvailable(data, count);
    setSelected(best ?? []);
    setMessage(best === null ? 'booking.seats.none' : null);
  };

  const hold = () => {
    if (!isOpen && orphanSeats(data, selected).length > 0) {
      setMessage('booking.seats.orphan');
      return;
    }
    lock.mutate(
      seats.map(seat => seat.id),
      {
        onSuccess: seatLock => {
          updateDraft({seats, lock: seatLock});
          onLocked();
        },
        onError: error => {
          if (error instanceof SeatsTakenError) {
            setSelected(current =>
              current.filter(id => !error.seatIds.includes(id)),
            );
            setMessage('booking.seats.taken');
            layout.refetch();
          } else {
            setMessage('error.generic.subtitle');
          }
        },
      },
    );
  };

  return (
    <FlowScreen
      title={t('booking.seats.title')}
      onBack={onBack}
      footer={
        <>
          {message !== null && (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={{color: colors.status.danger}}>
              {t(message)}
            </Text>
          )}
          {seats.length > 0 && (
            <OrderSummary price={priceOrder(seats, [], null)} />
          )}
          <Button
            label={t('booking.seats.hold')}
            onPress={hold}
            busy={lock.isPending}
          />
        </>
      }>
      <View style={styles.assign}>
        <Stepper
          label={t('booking.seats.count')}
          value={count}
          min={1}
          max={isOpen ? Math.min(MAX_SEATS, data.openAvailable) : MAX_SEATS}
          onChange={setCount}
        />
        <Text color="secondary" style={styles.grow}>
          {t(isOpen ? 'booking.seats.open' : 'booking.seats.count')}
        </Text>
      </View>
      {!isOpen && (
        <>
          <Button
            variant="secondary"
            label={t('booking.seats.auto')}
            onPress={autoAssign}
          />
          <Text variant="caption" color="secondary" style={styles.screenSide}>
            {t('booking.seats.screen')}
          </Text>
          <ScrollView horizontal contentContainerStyle={styles.map}>
            {data.rows.map(row => (
              <View key={row.label} style={styles.row}>
                <Text
                  variant="caption"
                  color="secondary"
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  style={styles.rowLabel}>
                  {row.label}
                </Text>
                {row.blocks.map((block, blockIndex) => (
                  <View
                    key={blockIndex}
                    style={[
                      styles.block,
                      blockIndex > 0 && {marginLeft: AISLE_WIDTH},
                    ]}>
                    {block.map(seat => {
                      const state = seatState(seat, selected.includes(seat.id));
                      return (
                        <SeatButton
                          key={seat.id}
                          id={seat.id}
                          number={seat.number}
                          state={state}
                          icon={seatIcon(seat, state)}
                          label={seatAccessibilityLabel(seat, state)}
                          onToggle={toggle}
                        />
                      );
                    })}
                  </View>
                ))}
              </View>
            ))}
          </ScrollView>
        </>
      )}
    </FlowScreen>
  );
};

const styles = StyleSheet.create({
  skeleton: {height: MAP_SKELETON_HEIGHT},
  assign: {flexDirection: 'row', alignItems: 'center', gap: spacing.md},
  grow: {flex: 1},
  screenSide: {textAlign: 'center'},
  map: {flexDirection: 'column', gap: spacing.xs},
  row: {flexDirection: 'row', alignItems: 'center', gap: spacing.xs},
  rowLabel: {width: spacing.lg},
  block: {flexDirection: 'row', gap: spacing.xs},
});
