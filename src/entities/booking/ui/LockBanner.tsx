import React, {useEffect, useRef, useState} from 'react';
import {AccessibilityInfo, StyleSheet, View} from 'react-native';
import {useMutation} from '@tanstack/react-query';
import {t} from '@shared/lib/i18n';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {Text} from '@shared/ui/Text';
import {bookingClient} from '../client';
import {formatCountdown, milestoneCrossed, secondsLeft} from '../model/lock';
import {SeatsTakenError} from '../model/types';
import {useBookingStore, useDraft} from '../store';

// The seconds that stay of the seat lock. 0 when there is no lock.
export const useLockSeconds = (): number => {
  const expiresAt = useDraft()?.lock?.expiresAt;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (expiresAt === undefined) {
      return;
    }
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return expiresAt === undefined ? 0 : secondsLeft(expiresAt, now);
};

type LockBannerProps = {
  // The seats went to a different user while there was no lock.
  onSeatsTaken: () => void;
};

// Shows the time that stays. After the end, the order stays as it is, and
// the user can hold the same seats again.
export const LockBanner = ({onSeatsTaken}: LockBannerProps) => {
  const {colors} = useTheme();
  const draft = useDraft();
  const updateDraft = useBookingStore(state => state.updateDraft);
  const seconds = useLockSeconds();
  const previous = useRef(seconds);
  const [milestone, setMilestone] = useState('');

  useEffect(() => {
    const crossed = milestoneCrossed(previous.current, seconds);
    previous.current = seconds;
    if (crossed !== null) {
      const message = t(`booking.lock.milestone.${crossed}`);
      setMilestone(message);
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [seconds]);

  const relock = useMutation({
    networkMode: 'always',
    mutationFn: () => {
      if (!draft) {
        throw new Error('No order');
      }
      return bookingClient().lockSeats(
        draft.showtime.id,
        draft.seats.map(seat => seat.id),
      );
    },
    onSuccess: lock => updateDraft({lock}),
    onError: error => {
      if (error instanceof SeatsTakenError) {
        onSeatsTaken();
      }
    },
  });

  if (!draft?.lock) {
    return null;
  }
  const isExpired = seconds === 0;
  return (
    <View
      style={[
        styles.banner,
        {
          borderColor: isExpired ? colors.status.danger : colors.border.subtle,
          backgroundColor: colors.surface.elevated,
        },
      ]}>
      {isExpired ? (
        <View accessibilityRole="alert" style={styles.expired}>
          <Text>{t('booking.lock.expired')}</Text>
          {relock.isError && !(relock.error instanceof SeatsTakenError) && (
            <Text style={{color: colors.status.danger}}>
              {t('error.generic.subtitle')}
            </Text>
          )}
          <Button
            label={t('booking.lock.again')}
            onPress={() => relock.mutate()}
            busy={relock.isPending}
          />
        </View>
      ) : (
        <>
          <Text accessibilityRole="timer">
            {t('booking.lock.held')} {formatCountdown(seconds)}
          </Text>
          {/* Only the milestones are read aloud, not each second. */}
          <Text
            variant="caption"
            color="secondary"
            accessibilityLiveRegion="polite">
            {milestone}
          </Text>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  expired: {gap: spacing.sm},
});
