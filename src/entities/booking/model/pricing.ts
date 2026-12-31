import {Paise} from '@shared/lib/money';
import {CartLine, OfferRule, SelectedSeat} from './types';

export const FEE_PER_SEAT: Paise = 3000;
// The tax on the booking fee and on food. The seat price includes its tax.
export const FEE_TAX_PERCENT = 18;
export const FOOD_TAX_PERCENT = 5;

export interface OrderPrice {
  seats: Paise;
  food: Paise;
  fee: Paise;
  tax: Paise;
  discount: Paise;
  total: Paise;
  // False when the order has an offer that it does not qualify for.
  offerApplies: boolean;
}

const percent = (amount: Paise, rate: number): Paise =>
  Math.round((amount * rate) / 100);

const offerBase = (offer: OfferRule, seats: Paise, food: Paise): Paise =>
  ({seats, food, all: seats + food}[offer.appliesTo]);

export const discountFor = (
  offer: OfferRule,
  seats: Paise,
  food: Paise,
): Paise | null => {
  const base = offerBase(offer, seats, food);
  if (base < offer.minimum || base === 0) {
    return null;
  }
  const amount =
    offer.kind === 'percent' ? percent(base, offer.value) : offer.value;
  return Math.min(amount, offer.cap ?? amount, base);
};

// All amounts come from this function, so each screen shows the same total.
export const priceOrder = (
  seats: SelectedSeat[],
  cart: CartLine[],
  offer: OfferRule | null,
): OrderPrice => {
  const seatTotal = seats.reduce((sum, seat) => sum + seat.price, 0);
  const food = cart.reduce(
    (sum, line) => sum + line.item.price * line.quantity,
    0,
  );
  const fee = FEE_PER_SEAT * seats.length;
  const tax = percent(fee, FEE_TAX_PERCENT) + percent(food, FOOD_TAX_PERCENT);
  const discount = offer ? discountFor(offer, seatTotal, food) : 0;
  return {
    seats: seatTotal,
    food,
    fee,
    tax,
    discount: discount ?? 0,
    total: seatTotal + food + fee + tax - (discount ?? 0),
    offerApplies: discount !== null,
  };
};
