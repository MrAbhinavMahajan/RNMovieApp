import React from 'react';
import {useBookingStore} from '@entities/booking';
import {formatDate, formatTime, t} from '@shared/lib/i18n';
import {useCardStyle} from '@shared/theme/useCardStyle';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {Pressable} from '@shared/ui/Pressable';
import {StateCard} from '@shared/ui/StateCard';
import {Text} from '@shared/ui/Text';

type TicketsScreenProps = {
  onOpen: (ticketId: string) => void;
  onBack: () => void;
};

// The tickets are on the device, so this list needs no network.
export const TicketsScreen = ({onOpen, onBack}: TicketsScreenProps) => {
  const cardStyle = useCardStyle();
  const tickets = useBookingStore(state => state.tickets);
  return (
    <FlowScreen title={t('booking.tickets.title')} onBack={onBack}>
      {tickets.length === 0 ? (
        <StateCard
          icon="confirmation-number"
          title={t('booking.tickets.empty')}
        />
      ) : (
        tickets.map(ticket => {
          const when = `${formatDate(
            ticket.startsAt.slice(0, 10),
          )} · ${formatTime(ticket.startsAt)}`;
          return (
            <Pressable
              key={ticket.id}
              accessibilityLabel={`${ticket.movieTitle}, ${ticket.cinemaName}, ${when}`}
              onPress={() => onOpen(ticket.id)}
              style={cardStyle}>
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
