import {Paise} from '@shared/lib/money';

export interface City {
  id: string;
  name: string;
}

export interface Showtime {
  id: string;
  movieId: number;
  cinemaId: string;
  cinemaName: string;
  // ISO date and time.
  startsAt: string;
  format: '2D' | '3D' | 'IMAX';
  priceFrom: Paise;
  // A showtime with high demand has a waiting room before the seats.
  demand: 'normal' | 'high';
  availability: 'available' | 'filling' | 'soldOut';
  // 'open' has no seat numbers: the user selects a number of tickets.
  seating: 'reserved' | 'open';
}

export type SeatKind = 'standard' | 'premium' | 'wheelchair';

export interface Seat {
  id: string;
  row: string;
  number: number;
  kind: SeatKind;
  isSold: boolean;
  // Part of the screen is not visible from this seat.
  isObstructed: boolean;
  price: Paise;
}

// An aisle divides a row into blocks.
export interface SeatRow {
  label: string;
  blocks: Seat[][];
}

export interface SeatLayout {
  showtimeId: string;
  seating: Showtime['seating'];
  rows: SeatRow[];
  // For open seating only.
  openAvailable: number;
  openPrice: Paise;
}

// What the order keeps of a seat. Open seating has a label such as "Open 1".
export interface SelectedSeat {
  id: string;
  label: string;
  price: Paise;
}

export interface MenuItem {
  id: string;
  name: string;
  price: Paise;
}

export interface CartLine {
  item: MenuItem;
  quantity: number;
}

export interface OfferRule {
  code: string;
  label: string;
  source: 'promo' | 'bin';
  kind: 'percent' | 'flat';
  // A percentage for 'percent', or paise for 'flat'.
  value: number;
  cap: Paise | null;
  appliesTo: 'seats' | 'food' | 'all';
  minimum: Paise;
}

export interface SeatLock {
  id: string;
  // Milliseconds since the epoch.
  expiresAt: number;
}

export type PaymentMethod = 'upi' | 'card' | 'netbanking' | 'wallet';

export interface Ticket {
  id: string;
  orderId: string;
  movieTitle: string;
  cinemaName: string;
  startsAt: string;
  format: Showtime['format'];
  seats: string[];
  total: Paise;
  // The key for the entry code that changes with the time.
  secret: string;
}

export interface PendingOrder {
  orderId: string;
  reference: string;
  total: Paise;
}

export type PaymentResult =
  | {status: 'confirmed'; ticket: Ticket}
  | {status: 'declined'}
  | ({status: 'pending'} & PendingOrder);

export type OrderStatus =
  | {status: 'pending'}
  | {status: 'confirmed'; ticket: Ticket}
  | {status: 'refunded'};

export interface PaymentRequest {
  idempotencyKey: string;
  lockId: string;
  movieTitle: string;
  total: Paise;
  method: PaymentMethod;
}

export class SeatsTakenError extends Error {
  constructor(public readonly seatIds: string[]) {
    super('Seats taken');
    this.name = 'SeatsTakenError';
  }
}

export class OfferError extends Error {
  constructor(public readonly reason: 'unknown' | 'minimum') {
    super(`Offer not valid: ${reason}`);
    this.name = 'OfferError';
  }
}

export class LockExpiredError extends Error {
  constructor() {
    super('Lock expired');
    this.name = 'LockExpiredError';
  }
}
