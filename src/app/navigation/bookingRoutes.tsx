import React, {useCallback, useEffect, useState} from 'react';
import {
  CommonActions,
  StackActions,
  useNavigation,
  usePreventRemove,
} from '@react-navigation/native';
import {
  PaymentResult,
  Showtime,
  Ticket,
  useBookingStore,
  useFlowStep,
  useOrder,
} from '@entities/booking';
import {CheckoutScreen} from '@features/checkout';
import {ConcessionsScreen} from '@features/concessions';
import {DisputeRecoveryScreen} from '@features/dispute-recovery';
import {OffersScreen} from '@features/offers';
import {QueueRoomScreen} from '@features/queue-room';
import {SeatMapScreen} from '@features/seat-map';
import {CitySelectScreen, ShowtimesScreen} from '@features/showtimes';
import {TicketScreen, TicketsScreen} from '@features/tickets';
import {t} from '@shared/lib/i18n';
import {Button} from '@shared/ui/Button';
import {withErrorBoundary} from '../ErrorBoundary';
import {ProfileLinks, usePageTelemetry} from './common';
import {RootNavigation, RouteProps} from './types';

// The booking flow: city, showtimes, waiting room, seats, snacks, offers,
// payment, then the ticket or the pending-payment screen. The order and its
// step are in the booking store, so each route reads them there and not
// from its params.

// Opens the showtimes of a movie. The first time, the city comes first.
export const useOpenBooking = () => {
  const navigation = useNavigation<RootNavigation>();
  return useCallback(
    (movieId: number, title: string) => {
      const params = {movieId, title};
      navigation.navigate(
        useBookingStore.getState().cityId === null ? 'CitySelect' : 'Showtimes',
        params,
      );
    },
    [navigation],
  );
};

// After the payment, Back must not return to a step of the order.
const useFinishWith = () => {
  const navigation = useNavigation<RootNavigation>();
  return useCallback(
    (
      route:
        | {name: 'Ticket'; params: {ticketId: string}}
        | {name: 'DisputeRecovery'},
    ) =>
      navigation.dispatch(
        CommonActions.reset({index: 1, routes: [{name: 'MainTabs'}, route]}),
      ),
    [navigation],
  );
};

// When the lock ended and the seats went to a different user, the order goes
// back to the seat map with the rest of the order as it was.
const useSeatsTaken = () => {
  const navigation = useNavigation<RootNavigation>();
  return useCallback(() => {
    useBookingStore.getState().seatsTaken();
    navigation.dispatch(StackActions.popTo('SeatMap', {seatsWereTaken: true}));
  }, [navigation]);
};

export const CitySelectRoute = withErrorBoundary(
  ({route, navigation}: RouteProps<'CitySelect'>) => {
    usePageTelemetry('BOOKING_CITY_SCREEN');
    return (
      <CitySelectScreen
        onBack={() => navigation.goBack()}
        onSelected={() =>
          route.params
            ? navigation.replace('Showtimes', route.params)
            : navigation.goBack()
        }
      />
    );
  },
);

export const ShowtimesRoute = withErrorBoundary(
  ({route, navigation}: RouteProps<'Showtimes'>) => {
    usePageTelemetry('BOOKING_SHOWTIMES_SCREEN');
    const cityId = useBookingStore(state => state.cityId);
    const start = useBookingStore(state => state.start);
    const {movieId, title} = route.params;
    if (cityId === null) {
      return null;
    }
    return (
      <ShowtimesScreen
        movieId={movieId}
        title={title}
        cityId={cityId}
        onBack={() => navigation.goBack()}
        onChangeCity={() => navigation.navigate('CitySelect')}
        onSelect={(showtime: Showtime) => {
          start(showtime, title);
          navigation.navigate(
            showtime.demand === 'high' ? 'QueueRoom' : 'SeatMap',
          );
        }}
      />
    );
  },
);

export const QueueRoomRoute = withErrorBoundary(
  ({navigation}: RouteProps<'QueueRoom'>) => {
    usePageTelemetry('BOOKING_QUEUE_SCREEN');
    const order = useOrder();
    const onAdmitted = useCallback(
      () => navigation.replace('SeatMap'),
      [navigation],
    );
    if (!order) {
      return null;
    }
    return (
      <QueueRoomScreen
        showtimeId={order.showtime.id}
        onAdmitted={onAdmitted}
        onLeave={() => navigation.goBack()}
      />
    );
  },
);

export const SeatMapRoute = withErrorBoundary(
  ({route, navigation}: RouteProps<'SeatMap'>) => {
    usePageTelemetry('BOOKING_SEATS_SCREEN');
    const order = useOrder();
    // The seat map is the first screen of an order. When it goes, the user
    // went out of the order: the seats go back to the other users. After a
    // payment there is no order, and this does nothing.
    useEffect(() => () => useBookingStore.getState().leave(), []);
    if (!order) {
      return null;
    }
    return (
      <SeatMapScreen
        // A new key shows the message again when the seats were taken twice.
        key={String(route.params?.seatsWereTaken)}
        showtime={order.showtime}
        initialSeatIds={order.seats.map(seat => seat.id)}
        seatsWereTaken={route.params?.seatsWereTaken === true}
        onLocked={() => navigation.navigate('Concessions')}
        onBack={() => navigation.goBack()}
      />
    );
  },
);

export const ConcessionsRoute = withErrorBoundary(
  ({navigation}: RouteProps<'Concessions'>) => {
    usePageTelemetry('BOOKING_FOOD_SCREEN');
    const order = useOrder();
    const onSeatsTaken = useSeatsTaken();
    if (!order) {
      return null;
    }
    return (
      <ConcessionsScreen
        order={order}
        onContinue={() => navigation.navigate('Offers')}
        onSeatsTaken={onSeatsTaken}
        onBack={() => navigation.goBack()}
      />
    );
  },
);

export const OffersRoute = withErrorBoundary(
  ({navigation}: RouteProps<'Offers'>) => {
    usePageTelemetry('BOOKING_OFFERS_SCREEN');
    const order = useOrder();
    const onSeatsTaken = useSeatsTaken();
    if (!order) {
      return null;
    }
    return (
      <OffersScreen
        order={order}
        onContinue={() => navigation.navigate('Checkout')}
        onSeatsTaken={onSeatsTaken}
        onBack={() => navigation.goBack()}
      />
    );
  },
);

export const CheckoutRoute = withErrorBoundary(
  ({navigation}: RouteProps<'Checkout'>) => {
    usePageTelemetry('BOOKING_PAYMENT_SCREEN');
    const order = useOrder();
    const onSeatsTaken = useSeatsTaken();
    const finishWith = useFinishWith();
    const isPaying = useFlowStep() === 'paying';

    // While the payment is in progress, the Back button, the Back gesture and
    // the Android Back key do nothing.
    usePreventRemove(isPaying, () => undefined);
    useEffect(() => {
      navigation.setOptions({gestureEnabled: !isPaying});
    }, [navigation, isPaying]);

    // The store has the ticket or the pending order when the result comes.
    // The next screen waits for the end of the payment: until then the
    // guard above also stops the navigation.
    const [result, setResult] = useState<PaymentResult | null>(null);
    useEffect(() => {
      if (result === null || isPaying) {
        return;
      }
      if (result.status === 'confirmed') {
        finishWith({name: 'Ticket', params: {ticketId: result.ticket.id}});
      } else if (result.status === 'pending') {
        finishWith({name: 'DisputeRecovery'});
      }
      setResult(null);
    }, [result, isPaying, finishWith]);

    if (!order) {
      return null;
    }
    return (
      <CheckoutScreen
        order={order}
        onResult={setResult}
        onSeatsTaken={onSeatsTaken}
        onBack={() => navigation.goBack()}
      />
    );
  },
);

export const TicketRoute = withErrorBoundary(
  ({route, navigation}: RouteProps<'Ticket'>) => {
    usePageTelemetry('BOOKING_TICKET_SCREEN');
    const ticket = useBookingStore(state =>
      state.tickets.find(item => item.id === route.params.ticketId),
    );
    if (!ticket) {
      return null;
    }
    return <TicketScreen ticket={ticket} onDone={() => navigation.goBack()} />;
  },
);

export const TicketsRoute = withErrorBoundary(
  ({navigation}: RouteProps<'Tickets'>) => (
    <TicketsScreen
      onOpen={ticketId => navigation.navigate('Ticket', {ticketId})}
      onBack={() => navigation.goBack()}
    />
  ),
);

export const DisputeRecoveryRoute = withErrorBoundary(
  ({navigation}: RouteProps<'DisputeRecovery'>) => {
    usePageTelemetry('BOOKING_PENDING_SCREEN');
    const order = useBookingStore(state => state.pendingOrder);
    const finishWith = useFinishWith();
    const onConfirmed = useCallback(
      (ticket: Ticket) => {
        useBookingStore.getState().confirm(ticket);
        finishWith({name: 'Ticket', params: {ticketId: ticket.id}});
      },
      [finishWith],
    );
    if (!order) {
      return null;
    }
    return (
      <DisputeRecoveryScreen
        order={order}
        onConfirmed={onConfirmed}
        onRefundSeen={() => {
          useBookingStore.getState().setPending(null);
          navigation.goBack();
        }}
        onBack={() => navigation.goBack()}
      />
    );
  },
);

// The entries of the Profile tab: the tickets, and a payment that is pending.
export const BookingLinks = () => {
  const navigation = useNavigation<RootNavigation>();
  const hasPendingOrder = useBookingStore(state => state.pendingOrder !== null);
  return (
    <ProfileLinks>
      {hasPendingOrder && (
        <Button
          label={t('booking.pending.link')}
          onPress={() => navigation.navigate('DisputeRecovery')}
        />
      )}
      <Button
        variant="secondary"
        label={t('booking.tickets.title')}
        onPress={() => navigation.navigate('Tickets')}
      />
    </ProfileLinks>
  );
};
