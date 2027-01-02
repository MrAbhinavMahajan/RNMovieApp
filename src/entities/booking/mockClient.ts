import type {BookingClient} from './client';
import {ticketSeatLabel} from './model/seats';
import {
  LockExpiredError,
  MenuItem,
  OfferError,
  OfferRule,
  PaymentResult,
  Seat,
  SeatKind,
  SeatLayout,
  SeatsTakenError,
  Showtime,
  Ticket,
} from './model/types';

// A booking service in memory, for development and tests. The data is the
// same on each run. These inputs give the paths that are not the usual one:
// - The second showtime of the first cinema has a waiting room.
// - The last showtime of the last cinema has open seating.
// - Seat E7 goes to "another user" at the first try to hold it.
// - 'netbanking' takes the money and confirms the ticket later.
// - 'wallet' is declined.
// - Promo codes FIRST50 and SNACK100. Card numbers that start with 411111.

export interface MockOptions {
  latencyMs?: number;
  lockMs?: number;
  queueStart?: number;
  // The number of status reads before a pending order is confirmed.
  pendingReads?: number;
  now?: () => number;
}

const CITIES = [
  {id: 'blr', name: 'Bengaluru'},
  {id: 'del', name: 'Delhi'},
  {id: 'hyd', name: 'Hyderabad'},
  {id: 'maa', name: 'Chennai'},
  {id: 'bom', name: 'Mumbai'},
  {id: 'pnq', name: 'Pune'},
];

const CINEMAS = ['Central', 'Riverside', 'Orion Mall'];
const TIMES = ['10:30', '14:15', '18:00', '21:45'];
const FORMATS: Showtime['format'][] = ['2D', '3D', 'IMAX'];
const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const BLOCK_SIZE = 5;
const CONTESTED_SEAT = 'E7';

const MENU: MenuItem[] = [
  {id: 'popcorn', name: 'Salted popcorn', price: 28000},
  {id: 'nachos', name: 'Nachos with salsa', price: 32000},
  {id: 'cola', name: 'Cola', price: 18000},
  {id: 'water', name: 'Water', price: 6000},
];

const PROMOS: Record<string, OfferRule> = {
  FIRST50: {
    code: 'FIRST50',
    label: '50% off the seats, to a maximum of ₹150',
    source: 'promo',
    kind: 'percent',
    value: 50,
    cap: 15000,
    appliesTo: 'seats',
    minimum: 30000,
  },
  SNACK100: {
    code: 'SNACK100',
    label: '₹100 off snacks of ₹400 or more',
    source: 'promo',
    kind: 'flat',
    value: 10000,
    cap: null,
    appliesTo: 'food',
    minimum: 40000,
  },
};

const BIN_OFFERS: Record<string, OfferRule> = {
  '411111': {
    code: 'BANK10',
    label: '10% bank offer, to a maximum of ₹200',
    source: 'bin',
    kind: 'percent',
    value: 10,
    cap: 20000,
    appliesTo: 'all',
    minimum: 0,
  },
};

// A stable number for a text, so the same seats are sold on each run.
const hash = (text: string): number =>
  Array.from(text).reduce(
    (value, character) => (value * 31 + character.charCodeAt(0)) % 1000003,
    7,
  );

const seatKind = (row: string, number: number): SeatKind => {
  if (row === 'A' && number <= 2) {
    return 'wheelchair';
  }
  return row >= 'G' ? 'premium' : 'standard';
};

const availabilityOf = (
  cinemaIndex: number,
  timeIndex: number,
): Showtime['availability'] => {
  if (cinemaIndex === 1 && timeIndex === 0) {
    return 'soldOut';
  }
  return timeIndex === 2 ? 'filling' : 'available';
};

export const createMockBookingClient = ({
  latencyMs = 400,
  lockMs = 7 * 60 * 1000,
  queueStart = 9,
  pendingReads = 3,
  now = Date.now,
}: MockOptions = {}): BookingClient => {
  const showtimes = new Map<string, Showtime>();
  const takenByOthers = new Set<string>();
  const locks = new Map<
    string,
    {showtimeId: string; seatIds: string[]; expiresAt: number}
  >();
  const queues = new Map<string, number>();
  const payments = new Map<string, PaymentResult>();
  const pending = new Map<string, {reads: number; ticket: Ticket}>();
  let sequence = 0;

  const respond = <T>(produce: () => T): Promise<T> =>
    new Promise((resolve, reject) =>
      setTimeout(() => {
        try {
          resolve(produce());
        } catch (error) {
          reject(error);
        }
      }, latencyMs),
    );

  // A ticket of open seating ('open-1') is not a seat of the map, so the
  // rule that sells one seat in six does not apply to it. With the rule, the
  // open seating failed on the dates whose showtime id gave that hash.
  const isSold = (showtimeId: string, seatId: string): boolean =>
    takenByOthers.has(`${showtimeId}/${seatId}`) ||
    (seatId !== CONTESTED_SEAT &&
      !seatId.startsWith('open-') &&
      hash(`${showtimeId}/${seatId}`) % 6 === 0);

  const layoutFor = (showtime: Showtime): SeatLayout => ({
    showtimeId: showtime.id,
    seating: showtime.seating,
    openAvailable: showtime.seating === 'open' ? 40 : 0,
    openPrice: showtime.priceFrom,
    rows:
      showtime.seating === 'open'
        ? []
        : ROWS.map(row => {
            const seats = Array.from(
              {length: BLOCK_SIZE * 2},
              (_, index): Seat => {
                const number = index + 1;
                const id = `${row}${number}`;
                const kind = seatKind(row, number);
                return {
                  id,
                  row,
                  number,
                  kind,
                  isSold: isSold(showtime.id, id),
                  isObstructed: row === 'C' && number === 10,
                  price: showtime.priceFrom + (kind === 'premium' ? 8000 : 0),
                };
              },
            );
            return {
              label: row,
              blocks: [seats.slice(0, BLOCK_SIZE), seats.slice(BLOCK_SIZE)],
            };
          }),
  });

  const showtime = (showtimeId: string): Showtime => {
    const found = showtimes.get(showtimeId);
    if (!found) {
      throw new Error(`No showtime ${showtimeId}`);
    }
    return found;
  };

  return {
    listCities: () => respond(() => CITIES),

    listShowtimes: (movieId, cityId, date) =>
      respond(() =>
        CINEMAS.flatMap((cinema, cinemaIndex) =>
          TIMES.map((time, timeIndex): Showtime => {
            const id = `${movieId}-${cityId}-${date}-${cinemaIndex}-${timeIndex}`;
            const isLast =
              cinemaIndex === CINEMAS.length - 1 &&
              timeIndex === TIMES.length - 1;
            const item: Showtime = {
              id,
              movieId,
              cinemaId: `${cityId}-${cinemaIndex}`,
              cinemaName: `${cinema} Cinemas`,
              startsAt: `${date}T${time}:00`,
              format: FORMATS[(cinemaIndex + timeIndex) % FORMATS.length],
              priceFrom: 18000 + timeIndex * 2000 + cinemaIndex * 3000,
              demand: cinemaIndex === 0 && timeIndex === 1 ? 'high' : 'normal',
              availability: availabilityOf(cinemaIndex, timeIndex),
              seating: isLast ? 'open' : 'reserved',
            };
            showtimes.set(id, item);
            return item;
          }),
        ),
      ),

    queuePosition: showtimeId =>
      respond(() => {
        const position = queues.has(showtimeId)
          ? Math.max(0, (queues.get(showtimeId) ?? 0) - 3)
          : queueStart;
        queues.set(showtimeId, position);
        return position;
      }),

    getSeatLayout: showtimeId => respond(() => layoutFor(showtime(showtimeId))),

    lockSeats: (showtimeId, seatIds) =>
      respond(() => {
        if (seatIds.includes(CONTESTED_SEAT)) {
          takenByOthers.add(`${showtimeId}/${CONTESTED_SEAT}`);
        }
        const taken = seatIds.filter(seatId => isSold(showtimeId, seatId));
        if (taken.length > 0) {
          throw new SeatsTakenError(taken);
        }
        const id = `lock-${++sequence}`;
        const expiresAt = now() + lockMs;
        locks.set(id, {showtimeId, seatIds, expiresAt});
        return {id, expiresAt, serverNow: now()};
      }),

    releaseLock: lockId =>
      respond(() => {
        locks.delete(lockId);
      }),

    listMenu: () => respond(() => MENU),

    findOffer: (query, orderAmount) =>
      respond(() => {
        const offer =
          'bin' in query
            ? BIN_OFFERS[query.bin]
            : PROMOS[query.promoCode.trim().toUpperCase()];
        if (!offer) {
          throw new OfferError('unknown');
        }
        if (orderAmount < offer.minimum) {
          throw new OfferError('minimum');
        }
        return offer;
      }),

    pay: payment =>
      respond(() => {
        const earlier = payments.get(payment.idempotencyKey);
        if (earlier) {
          return earlier;
        }
        const lock = locks.get(payment.lockId);
        if (!lock || lock.expiresAt <= now()) {
          throw new LockExpiredError();
        }
        const show = showtime(lock.showtimeId);
        const orderId = `order-${++sequence}`;
        const ticket: Ticket = {
          id: `ticket-${sequence}`,
          orderId,
          movieTitle: payment.movieTitle,
          cinemaName: show.cinemaName,
          startsAt: show.startsAt,
          format: show.format,
          seats: lock.seatIds.map(ticketSeatLabel),
          total: payment.total,
          secret: `${orderId}-${hash(payment.idempotencyKey)}`,
        };
        let result: PaymentResult;
        if (payment.method === 'wallet') {
          result = {status: 'declined'};
        } else if (payment.method === 'netbanking') {
          pending.set(orderId, {reads: 0, ticket});
          result = {
            status: 'pending',
            orderId,
            reference: `PAY${hash(orderId) % 1000000}`,
            total: payment.total,
          };
        } else {
          result = {status: 'confirmed', ticket};
        }
        payments.set(payment.idempotencyKey, result);
        return result;
      }),

    findPayment: idempotencyKey =>
      respond(() => payments.get(idempotencyKey) ?? null),

    getOrder: orderId =>
      respond(() => {
        const order = pending.get(orderId);
        if (!order) {
          throw new Error(`No order ${orderId}`);
        }
        order.reads += 1;
        return order.reads >= pendingReads
          ? {status: 'confirmed', ticket: order.ticket}
          : {status: 'pending'};
      }),
  };
};
