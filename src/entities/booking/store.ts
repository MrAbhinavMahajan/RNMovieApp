import {create} from 'zustand';
import {createJSONStorage, persist} from 'zustand/middleware';
import {logDebug} from '@shared/lib/telemetry';
import {
  getVaultStateStorage,
  isVaultOpen,
  subscribeToVault,
} from '@shared/lib/storage';
import {bookingClient} from './client';
import {
  Flow,
  FlowEvent,
  IDLE,
  Order,
  lockOf,
  lockToRelease,
  orderOf,
  transition,
} from './model/flow';
import {idempotencyKey} from './model/lock';
import {priceOrder} from './model/pricing';
import {
  MenuItem,
  OfferRule,
  PaymentIntent,
  PaymentMethod,
  PaymentRequest,
  PaymentResult,
  PendingOrder,
  SeatLock,
  SelectedSeat,
  Showtime,
  Ticket,
} from './model/types';

interface BookingStore {
  cityId: string | null;
  // Saved in the vault of the account, so a ticket opens with no network
  // and is there again after a sign-out and a sign-in.
  tickets: Ticket[];
  pendingOrder: (PendingOrder & {movieTitle: string}) | null;
  // Saved, so a payment with no answer is found again after a restart.
  paymentIntent: PaymentIntent | null;
  // The order that the user makes now. It is not saved: a seat lock does
  // not survive a restart of the app.
  flow: Flow;
  setCity: (cityId: string) => void;
  start: (showtime: Showtime, movieTitle: string) => void;
  hold: (seats: SelectedSeat[], lock: SeatLock) => void;
  relock: (lock: SeatLock) => void;
  seatsTaken: () => void;
  setQuantity: (item: MenuItem, quantity: number) => void;
  setOffer: (offer: OfferRule | null) => void;
  // Starts the payment of the held seats, and gives the request for the
  // server. null when the seats are not held now.
  beginPayment: (method: PaymentMethod, now: number) => PaymentRequest | null;
  // 'failed': no answer, so the money is not known. 'rejected': the server
  // did not start the payment.
  endPayment: (result: PaymentResult | 'failed' | 'rejected') => void;
  // The answer for a payment that had no answer before a restart.
  resolvePaymentIntent: (result: PaymentResult | null) => void;
  confirm: (ticket: Ticket) => void;
  setPending: (order: BookingStore['pendingOrder']) => void;
  // The user goes out of the order before the payment.
  leave: () => void;
  reset: () => void;
}

// The server can give the seats to other users now. The lock ends on its
// own when the request fails, so a failure needs no action.
const release = (lock: SeatLock | null): void => {
  if (lock !== null) {
    bookingClient()
      .releaseLock(lock.id)
      .catch(error => logDebug(`Seat lock not released: ${error}`));
  }
};

export const useBookingStore = create<BookingStore>()(
  persist(
    (set, get) => {
      const send = (event: FlowEvent): Flow => {
        const before = get().flow;
        const after = transition(before, event);
        if (after !== before) {
          set({flow: after});
          release(lockToRelease(before, after, event));
        }
        return after;
      };
      // The ticket is saved, and the payment that gave it is complete.
      const withTicket = (ticket: Ticket, tickets: Ticket[]) => ({
        tickets: [ticket, ...tickets.filter(other => other.id !== ticket.id)],
        pendingOrder: null,
        paymentIntent: null,
      });
      const complete = (
        result: Exclude<PaymentResult, {status: 'declined'}>,
        movieTitle: string,
      ): void => {
        if (result.status === 'confirmed') {
          set(state => withTicket(result.ticket, state.tickets));
        } else {
          const {orderId, reference, total} = result;
          set({
            pendingOrder: {orderId, reference, total, movieTitle},
            paymentIntent: null,
          });
        }
      };
      return {
        cityId: null,
        tickets: [],
        pendingOrder: null,
        paymentIntent: null,
        flow: IDLE,
        setCity: cityId => set({cityId}),
        start: (showtime, movieTitle) =>
          send({type: 'start', showtime, movieTitle}),
        hold: (seats, lock) => send({type: 'hold', seats, lock}),
        relock: lock => send({type: 'relock', lock}),
        seatsTaken: () => send({type: 'seatsTaken'}),
        setQuantity: (item, quantity) =>
          send({type: 'setQuantity', item, quantity}),
        setOffer: offer => send({type: 'setOffer', offer}),
        beginPayment: (method, now) => {
          const flow = send({type: 'pay', now});
          if (flow.step !== 'paying') {
            return null;
          }
          const {order, lock, attempt} = flow;
          const request: PaymentRequest = {
            idempotencyKey: idempotencyKey(lock.id, attempt),
            lockId: lock.id,
            movieTitle: order.movieTitle,
            cart: order.cart.map(({item, quantity}) => ({
              itemId: item.id,
              quantity,
            })),
            offerCode: order.offer?.code ?? null,
            total: priceOrder(order.seats, order.cart, order.offer).total,
            method,
          };
          const {idempotencyKey: key, movieTitle, total} = request;
          set({paymentIntent: {idempotencyKey: key, movieTitle, total}});
          return request;
        },
        endPayment: result => {
          const {flow} = get();
          if (flow.step !== 'paying') {
            return;
          }
          if (result === 'failed') {
            send({type: 'payEnded', outcome: 'failed'});
          } else if (result === 'rejected' || result.status === 'declined') {
            set({paymentIntent: null});
            send({
              type: 'payEnded',
              outcome: result === 'rejected' ? 'failed' : 'declined',
            });
          } else {
            complete(result, flow.order.movieTitle);
            send({type: 'payEnded', outcome: 'complete'});
          }
        },
        resolvePaymentIntent: result => {
          const {paymentIntent} = get();
          if (paymentIntent === null) {
            return;
          }
          if (result === null || result.status === 'declined') {
            set({paymentIntent: null});
          } else {
            complete(result, paymentIntent.movieTitle);
          }
        },
        confirm: ticket => set(state => withTicket(ticket, state.tickets)),
        setPending: pendingOrder => set({pendingOrder}),
        leave: () => send({type: 'leave'}),
        reset: () => {
          release(lockOf(get().flow));
          set({
            cityId: null,
            tickets: [],
            pendingOrder: null,
            paymentIntent: null,
            flow: IDLE,
          });
        },
      };
    },
    {
      name: 'booking-store',
      storage: createJSONStorage(() => getVaultStateStorage()),
      partialize: ({cityId, tickets, pendingOrder, paymentIntent}) => ({
        cityId,
        tickets,
        pendingOrder,
        paymentIntent,
      }),
    },
  ),
);

// The store shows the account that is signed in. At a sign-in it reads the
// vault of the account. At a sign-out the vault is closed, so the store
// empties on screen only, and the saved tickets stay.
subscribeToVault(() => {
  if (isVaultOpen()) {
    useBookingStore.persist.rehydrate();
  } else {
    useBookingStore.getState().reset();
  }
});

export const useFlowStep = (): Flow['step'] =>
  useBookingStore(state => state.flow.step);

export const useOrder = (): Order | null =>
  useBookingStore(state => orderOf(state.flow));

export const useLock = (): SeatLock | null =>
  useBookingStore(state => lockOf(state.flow));

// Reads the result of a payment that had no answer: the app ended, or the
// network did, before the server answered. A failure stays for the next
// start of the app.
export const recoverPayment = async (): Promise<void> => {
  const {paymentIntent, flow} = useBookingStore.getState();
  if (paymentIntent === null || flow.step === 'paying') {
    return;
  }
  try {
    const result = await bookingClient().findPayment(
      paymentIntent.idempotencyKey,
    );
    const current = useBookingStore.getState().paymentIntent;
    if (current?.idempotencyKey === paymentIntent.idempotencyKey) {
      useBookingStore.getState().resolvePaymentIntent(result);
    }
  } catch (error) {
    logDebug(`Payment not read again: ${error}`);
  }
};
