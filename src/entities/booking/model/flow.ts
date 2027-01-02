import {
  CartLine,
  MenuItem,
  OfferRule,
  SeatLock,
  SeatLockGrant,
  SelectedSeat,
  Showtime,
} from './types';

// What the user orders: a showtime, and the seats, the food and the offer
// that the user selected for it.
export interface Order {
  showtime: Showtime;
  movieTitle: string;
  seats: SelectedSeat[];
  cart: CartLine[];
  offer: OfferRule | null;
}

// The step of the order that the user makes now. Each step has only the
// data that it can have: an order with held seats always has a lock, and a
// payment is always a payment of held seats.
export type Flow =
  | {step: 'idle'}
  // The user selects seats. No seat is held.
  | {step: 'selecting'; order: Order}
  // The seats are held until the lock ends. `attempt` is the number of
  // declined payments, and it is part of the idempotency key.
  | {step: 'held'; order: Order; lock: SeatLock; attempt: number}
  // The payment is with the server. The order does not change until the
  // server answers.
  | {step: 'paying'; order: Order; lock: SeatLock; attempt: number};

export type PaymentOutcome =
  // The ticket is paid, or the bank has the money and the ticket is not
  // confirmed. The order is complete in the two cases.
  | 'complete'
  // The bank did not take the money. The next try is a new payment.
  | 'declined'
  // No answer, or an answer that is not about the money. The next try is
  // the same payment again.
  | 'failed';

export type FlowEvent =
  | {type: 'start'; showtime: Showtime; movieTitle: string}
  | {type: 'hold'; seats: SelectedSeat[]; lock: SeatLock}
  | {type: 'relock'; lock: SeatLock}
  // The lock ended, and a different user has one of the seats now.
  | {type: 'seatsTaken'}
  | {type: 'setQuantity'; item: MenuItem; quantity: number}
  | {type: 'setOffer'; offer: OfferRule | null}
  | {type: 'pay'; now: number}
  | {type: 'payEnded'; outcome: PaymentOutcome}
  | {type: 'leave'};

export const IDLE: Flow = {step: 'idle'};

const withQuantity = (
  cart: CartLine[],
  item: MenuItem,
  quantity: number,
): CartLine[] => {
  const others = cart.filter(line => line.item.id !== item.id);
  return quantity > 0 ? [...others, {item, quantity}] : others;
};

// The next step of the order. An event that the step cannot have gives the
// same step: a second press on Pay while the payment is in progress does
// nothing, and it is not an error.
export const transition = (flow: Flow, event: FlowEvent): Flow => {
  switch (event.type) {
    case 'start':
      return flow.step === 'paying'
        ? flow
        : {
            step: 'selecting',
            order: {
              showtime: event.showtime,
              movieTitle: event.movieTitle,
              seats: [],
              cart: [],
              offer: null,
            },
          };
    case 'hold':
      return (flow.step === 'selecting' || flow.step === 'held') &&
        event.seats.length > 0
        ? {
            step: 'held',
            order: {...flow.order, seats: event.seats},
            lock: event.lock,
            attempt: 0,
          }
        : flow;
    case 'relock':
      return flow.step === 'held' ? {...flow, lock: event.lock} : flow;
    case 'seatsTaken':
      return flow.step === 'held'
        ? {step: 'selecting', order: flow.order}
        : flow;
    case 'setQuantity':
      return flow.step === 'selecting' || flow.step === 'held'
        ? {
            ...flow,
            order: {
              ...flow.order,
              cart: withQuantity(flow.order.cart, event.item, event.quantity),
            },
          }
        : flow;
    case 'setOffer':
      return flow.step === 'selecting' || flow.step === 'held'
        ? {...flow, order: {...flow.order, offer: event.offer}}
        : flow;
    case 'pay':
      return flow.step === 'held' && flow.lock.expiresAt > event.now
        ? {...flow, step: 'paying'}
        : flow;
    case 'payEnded':
      if (flow.step !== 'paying') {
        return flow;
      }
      if (event.outcome === 'complete') {
        return IDLE;
      }
      return {
        ...flow,
        step: 'held',
        attempt: flow.attempt + (event.outcome === 'declined' ? 1 : 0),
      };
    case 'leave':
      return flow.step === 'selecting' || flow.step === 'held' ? IDLE : flow;
    default: {
      const unknown: never = event;
      return unknown;
    }
  }
};

export const orderOf = (flow: Flow): Order | null =>
  flow.step === 'idle' ? null : flow.order;

export const lockOf = (flow: Flow): SeatLock | null =>
  flow.step === 'held' || flow.step === 'paying' ? flow.lock : null;

// The lock that the server can give to other users after the event: the
// order had it before, and does not have it now. A complete payment uses
// its lock, so that lock is not released.
export const lockToRelease = (
  before: Flow,
  after: Flow,
  event: FlowEvent,
): SeatLock | null => {
  const lock = lockOf(before);
  const isUsed = event.type === 'payEnded' && event.outcome === 'complete';
  return lock !== null && lock.id !== lockOf(after)?.id && !isUsed
    ? lock
    : null;
};

// The end of the lock on the clock of the device. The clock of the device
// can be wrong, so a server gives its own time with the lock, and the time
// that stays is the same on the two clocks.
export const toDeviceLock = (
  grant: SeatLockGrant,
  deviceNow: number,
): SeatLock => ({
  id: grant.id,
  expiresAt:
    grant.serverNow === undefined
      ? grant.expiresAt
      : deviceNow + (grant.expiresAt - grant.serverNow),
});
