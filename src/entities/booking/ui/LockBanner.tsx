import React, {useEffect, useRef, useState} from 'react';
import {AccessibilityInfo, StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useCardStyle} from '@shared/theme/useCardStyle';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {Text} from '@shared/ui/Text';
import {useLockSeconds, useRelock} from '../hooks/useSeatLock';
import {formatCountdown, milestoneCrossed} from '../model/lock';
import {SeatsTakenError} from '../model/types';
import {useDraft} from '../store';

type LockBannerProps = {
  // The seats went to a different user while there was no lock.
  onSeatsTaken: () => void;
};

// Shows the time that stays. After the end, the order stays as it is, and
// the user can hold the same seats again.
export const LockBanner = ({onSeatsTaken}: LockBannerProps) => {
  const {colors} = useTheme();
  const cardStyle = useCardStyle();
  const draft = useDraft();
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

  const relock = useRelock(onSeatsTaken);

  if (!draft?.lock) {
    return null;
  }
  const isExpired = seconds === 0;
  return (
    <View style={[cardStyle, isExpired && {borderColor: colors.status.danger}]}>
      {isExpired ? (
        <View accessibilityRole="alert" style={styles.expired}>
          <Text>{t('booking.lock.expired')}</Text>
          {relock.isError && !(relock.error instanceof SeatsTakenError) && (
            <Text color="danger">{t('error.generic.subtitle')}</Text>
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
  expired: {gap: spacing.sm},
});
