import React from 'react';
import {StyleSheet} from 'react-native';
import {useBookingStore} from '@entities/booking';
import {formatDate, t} from '@shared/lib/i18n';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {Pressable} from '@shared/ui/Pressable';
import {StateView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';

type TicketsScreenProps = {
  onOpen: (ticketId: string) => void;
  onBack: () => void;
};

// The tickets are on the device, so this list needs no network.
export const TicketsScreen = ({onOpen, onBack}: TicketsScreenProps) => {
  const {colors} = useTheme();
  const tickets = useBookingStore(state => state.tickets);
  return (
    <FlowScreen title={t('booking.tickets.title')} onBack={onBack}>
      {tickets.length === 0 ? (
        <StateView title={t('booking.tickets.empty')} />
      ) : (
        tickets.map(ticket => {
          const when = `${formatDate(
            ticket.startsAt.slice(0, 10),
          )} · ${ticket.startsAt.slice(11, 16)}`;
          return (
            <Pressable
              key={ticket.id}
              accessibilityLabel={`${ticket.movieTitle}, ${ticket.cinemaName}, ${when}`}
              onPress={() => onOpen(ticket.id)}
              style={[
                styles.ticket,
                {
                  backgroundColor: colors.surface.elevated,
                  borderColor: colors.border.subtle,
                },
              ]}>
              <Text variant="title">{ticket.movieTitle}</Text>
              <Text color="secondary">
                {ticket.cinemaName} · {when}
              </Text>
            </Pressable>
          );
        })
      )}
    </FlowScreen>
  );
};

const styles = StyleSheet.create({
  ticket: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
  },
});
