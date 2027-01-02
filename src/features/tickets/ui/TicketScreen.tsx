import React from 'react';
import {StyleSheet, View} from 'react-native';
import {Ticket} from '@entities/booking';
import {formatDate, formatTime, t} from '@shared/lib/i18n';
import {formatMoney} from '@shared/lib/money';
import {radius, spacing, stroke} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {Text} from '@shared/ui/Text';
import {useEntryCode} from '../hooks/useEntryCode';

type TicketScreenProps = {ticket: Ticket; onDone: () => void};

export const TicketScreen = ({ticket, onDone}: TicketScreenProps) => {
  const {colors} = useTheme();
  const {code, secondsLeft} = useEntryCode(ticket.secret);
  return (
    <FlowScreen
      title={t('booking.ticket.title')}
      onBack={onDone}
      footer={<Button label={t('common.done')} onPress={onDone} />}>
      <View>
        <Text variant="display" accessibilityRole="header">
          {ticket.movieTitle}
        </Text>
        <Text color="secondary">
          {ticket.cinemaName} · {ticket.format}
        </Text>
        <Text color="secondary">
          {formatDate(ticket.startsAt.slice(0, 10))} ·{' '}
          {formatTime(ticket.startsAt)}
        </Text>
      </View>
      <View
        style={[
          styles.code,
          {
            backgroundColor: colors.surface.elevated,
            borderColor: colors.text.primary,
          },
        ]}>
        <Text color="secondary">{t('booking.ticket.code')}</Text>
        {/* Read digit by digit, and not as one large number. */}
        <Text
          variant="display"
          accessibilityLabel={code.split('').join(' ')}
          style={styles.digits}>
          {code}
        </Text>
        <Text variant="caption" color="secondary">
          {t('booking.ticket.newCode')} {secondsLeft}
        </Text>
      </View>
      <Text color="secondary">{t('booking.ticket.codeHelp')}</Text>
      <View>
        <Text variant="title">{t('booking.ticket.seats')}</Text>
        <Text>{ticket.seats.join(', ')}</Text>
        <Text color="secondary">
          {t('booking.summary.total')}: {formatMoney(ticket.total)}
        </Text>
      </View>
    </FlowScreen>
  );
};

const CODE_LETTER_SPACING = 6;

const styles = StyleSheet.create({
  code: {
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.lg,
    borderWidth: stroke.thick,
    borderRadius: radius.lg,
  },
  digits: {letterSpacing: CODE_LETTER_SPACING},
});
