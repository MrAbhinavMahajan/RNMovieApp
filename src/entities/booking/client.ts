import {createMockBookingClient} from './mockClient';
import {
  City,
  MenuItem,
  OfferRule,
  OrderStatus,
  PaymentRequest,
  PaymentResult,
  SeatLayout,
  SeatLockGrant,
  Showtime,
} from './model/types';
import {Paise} from '@shared/lib/money';

// The booking service. TMDB has no booking API, so the default client is a
// mock in memory. A real server needs one implementation of this interface.
export interface BookingClient {
  listCities: () => Promise<City[]>;
  // date is YYYY-MM-DD.
  listShowtimes: (
    movieId: number,
    cityId: string,
    date: string,
  ) => Promise<Showtime[]>;
  // Position 0 means that the user can select seats.
  queuePosition: (showtimeId: string) => Promise<number>;
  getSeatLayout: (showtimeId: string) => Promise<SeatLayout>;
  // Rejects with SeatsTakenError when another user has one of the seats.
  lockSeats: (showtimeId: string, seatIds: string[]) => Promise<SeatLockGrant>;
  // Gives the seats back before the lock ends. A lock that is not there is
  // not an error.
  releaseLock: (lockId: string) => Promise<void>;
  listMenu: (cinemaId: string) => Promise<MenuItem[]>;
  // Rejects with OfferError when no offer matches.
  findOffer: (
    query: {promoCode: string} | {bin: string},
    orderAmount: Paise,
  ) => Promise<OfferRule>;
  // The same idempotency key always gives the same result and one charge.
  pay: (payment: PaymentRequest) => Promise<PaymentResult>;
  // The result of a payment that the app sent and got no answer for. null
  // when the server did not get the payment.
  findPayment: (idempotencyKey: string) => Promise<PaymentResult | null>;
  getOrder: (orderId: string) => Promise<OrderStatus>;
}

let client: BookingClient = createMockBookingClient();

export const bookingClient = (): BookingClient => client;

export const setBookingClient = (value: BookingClient): void => {
  client = value;
};
