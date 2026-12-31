import React, {useCallback, useEffect, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {
  CommonActions,
  StackActions,
  useNavigation,
  usePreventRemove,
} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {
  PaymentResult,
  Showtime,
  Ticket,
  useBookingStore,
  useDraft,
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
import {spacing} from '@shared/theme/themes';
import {Button} from '@shared/ui/Button';
import {withErrorBoundary} from '../ErrorBoundary';
import {RootNavigation, RootParamList} from './types';

// The booking flow: city, showtimes, waiting room, seats, snacks, offers,
// payment, then the ticket or the pending-payment screen. The order is in the
// booking store, so each route reads it there and not from its params.

type RouteProps<Name extends keyof RootParamList> = NativeStackScreenProps<
  RootParamList,
  Name
>;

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
    useBookingStore.getState().updateDraft({lock: null});
    navigation.dispatch(StackActions.popTo('SeatMap', {seatsWereTaken: true}));
  }, [navigation]);
};

export const CitySelectRoute = withErrorBoundary(
  ({route, navigation}: RouteProps<'CitySelect'>) => (
    <CitySelectScreen
      onBack={() => navigation.goBack()}
      onSelected={() =>
        route.params
          ? navigation.replace('Showtimes', route.params)
          : navigation.goBack()
      }
    />
  ),
);

export const ShowtimesRoute = withErrorBoundary(
  ({route, navigation}: RouteProps<'Showtimes'>) => {
    const cityId = useBookingStore(state => state.cityId);
    const startDraft = useBookingStore(state => state.startDraft);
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
          startDraft(showtime, title);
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
    const draft = useDraft();
    const onAdmitted = useCallback(
      () => navigation.replace('SeatMap'),
      [navigation],
    );
    if (!draft) {
      return null;
    }
    return (
      <QueueRoomScreen
        showtimeId={draft.showtime.id}
        onAdmitted={onAdmitted}
        onLeave={() => navigation.goBack()}
      />
    );
  },
);

export const SeatMapRoute = withErrorBoundary(
  ({route, navigation}: RouteProps<'SeatMap'>) => {
    const draft = useDraft();
    if (!draft) {
      return null;
    }
    return (
      <SeatMapScreen
        // A new key shows the message again when the seats were taken twice.
        key={String(route.params?.seatsWereTaken)}
        showtime={draft.showtime}
        initialSeatIds={draft.seats.map(seat => seat.id)}
        seatsWereTaken={route.params?.seatsWereTaken === true}
        onLocked={() => navigation.navigate('Concessions')}
        onBack={() => navigation.goBack()}
      />
    );
  },
);

export const ConcessionsRoute = withErrorBoundary(
  ({navigation}: RouteProps<'Concessions'>) => {
    const draft = useDraft();
    const onSeatsTaken = useSeatsTaken();
    if (!draft) {
      return null;
    }
    return (
      <ConcessionsScreen
        draft={draft}
        onContinue={() => navigation.navigate('Offers')}
        onSeatsTaken={onSeatsTaken}
        onBack={() => navigation.goBack()}
      />
    );
  },
);

export const OffersRoute = withErrorBoundary(
  ({navigation}: RouteProps<'Offers'>) => {
    const draft = useDraft();
    const onSeatsTaken = useSeatsTaken();
    if (!draft) {
      return null;
    }
    return (
      <OffersScreen
        draft={draft}
        onContinue={() => navigation.navigate('Checkout')}
        onSeatsTaken={onSeatsTaken}
        onBack={() => navigation.goBack()}
      />
    );
  },
);

export const CheckoutRoute = withErrorBoundary(
  ({navigation}: RouteProps<'Checkout'>) => {
    const draft = useDraft();
    const onSeatsTaken = useSeatsTaken();
    const finishWith = useFinishWith();
    const isPaying = draft?.isPaying === true;

    // While the payment is in progress, the Back button, the Back gesture and
    // the Android Back key do nothing.
    usePreventRemove(isPaying, () => undefined);
    useEffect(() => {
      navigation.setOptions({gestureEnabled: !isPaying});
    }, [navigation, isPaying]);

    // The result waits for the end of the payment. Until then the guard
    // above also stops the navigation to the next screen.
    const [result, setResult] = useState<PaymentResult | null>(null);
    useEffect(() => {
      if (result === null || isPaying) {
        return;
      }
      const store = useBookingStore.getState();
      if (result.status === 'confirmed') {
        store.confirm(result.ticket);
        finishWith({name: 'Ticket', params: {ticketId: result.ticket.id}});
      } else if (result.status === 'pending') {
        store.setPending({
          orderId: result.orderId,
          reference: result.reference,
          total: result.total,
          movieTitle: store.draft?.movieTitle ?? '',
        });
        finishWith({name: 'DisputeRecovery'});
      }
      setResult(null);
    }, [result, isPaying, finishWith]);

    if (!draft) {
      return null;
    }
    return (
      <CheckoutScreen
        draft={draft}
        onResult={setResult}
        onSeatsTaken={onSeatsTaken}
        onBack={() => navigation.goBack()}
      />
    );
  },
);

export const TicketRoute = withErrorBoundary(
  ({route, navigation}: RouteProps<'Ticket'>) => {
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
    <View style={styles.links}>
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
    </View>
  );
};

const styles = StyleSheet.create({
  links: {gap: spacing.sm, paddingHorizontal: spacing.lg},
});
