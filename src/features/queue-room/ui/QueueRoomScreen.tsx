import React, {useEffect} from 'react';
import {ActivityIndicator, StyleSheet, View} from 'react-native';
import {isLoadError} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {ErrorView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {useQueuePosition} from '../api/queueApi';

type QueueRoomScreenProps = {
  showtimeId: string;
  onAdmitted: () => void;
  onLeave: () => void;
};

export const QueueRoomScreen = ({
  showtimeId,
  onAdmitted,
  onLeave,
}: QueueRoomScreenProps) => {
  const {colors} = useTheme();
  const queue = useQueuePosition(showtimeId);
  const position = queue.data;

  useEffect(() => {
    if (position === 0) {
      onAdmitted();
    }
  }, [position, onAdmitted]);

  return (
    <FlowScreen
      title={t('booking.queue.title')}
      onBack={onLeave}
      footer={
        <Button
          variant="secondary"
          label={t('booking.queue.leave')}
          onPress={onLeave}
        />
      }>
      {isLoadError(queue) ? (
        <ErrorView onRetry={queue.refetch} />
      ) : (
        <View style={styles.room}>
          <Text>{t('booking.queue.intro')}</Text>
          <ActivityIndicator color={colors.text.primary} />
          {position !== undefined && (
            <View accessibilityLiveRegion="polite" style={styles.position}>
              <Text color="secondary">{t('booking.queue.position')}</Text>
              <Text variant="display">{position}</Text>
            </View>
          )}
        </View>
      )}
    </FlowScreen>
  );
};

const styles = StyleSheet.create({
  room: {alignItems: 'center', gap: spacing.xl, paddingTop: spacing.xxl},
  position: {alignItems: 'center', gap: spacing.xs},
});
