import {Seat} from '@entities/booking';
import {t} from '@shared/lib/i18n';
import {formatMoney} from '@shared/lib/money';
import {IconName} from '@shared/ui/Icon';

export type SeatState = 'sold' | 'selected' | 'available';

export const seatState = (seat: Seat, isSelected: boolean): SeatState => {
  if (seat.isSold) {
    return 'sold';
  }
  return isSelected ? 'selected' : 'available';
};

// Each state and kind has its own icon, so color is not the only sign.
export const seatIcon = (seat: Seat, state: SeatState): IconName | null => {
  if (state === 'sold') {
    return 'close';
  }
  if (state === 'selected') {
    return 'check';
  }
  if (seat.kind === 'wheelchair') {
    return 'accessible';
  }
  if (seat.isObstructed) {
    return 'visibility-off';
  }
  return seat.kind === 'premium' ? 'star-outline' : null;
};

export const seatAccessibilityLabel = (seat: Seat, state: SeatState): string =>
  [
    `${t('booking.seats.row')} ${seat.row} ${t('booking.seats.seat')} ${
      seat.number
    }`,
    t(`booking.seats.kind.${seat.kind}`),
    seat.isObstructed && t('booking.seats.obstructed'),
    formatMoney(seat.price),
    t(`booking.seats.state.${state}`),
  ]
    .filter(Boolean)
    .join(', ');
