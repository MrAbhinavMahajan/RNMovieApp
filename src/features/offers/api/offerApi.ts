import {useMutation} from '@tanstack/react-query';
import {bookingClient, useBookingStore} from '@entities/booking';
import {Paise} from '@shared/lib/money';

export type OfferQuery = {promoCode: string} | {bin: string};

// Finds an offer for an order of this amount, and puts it in the order.
export const useFindOffer = (orderAmount: Paise) => {
  const setOffer = useBookingStore(state => state.setOffer);
  return useMutation({
    networkMode: 'always',
    mutationFn: (query: OfferQuery) =>
      bookingClient().findOffer(query, orderAmount),
    onSuccess: setOffer,
  });
};
