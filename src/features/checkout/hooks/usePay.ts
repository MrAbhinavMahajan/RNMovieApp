import {useMutation} from '@tanstack/react-query';
import {
  Draft,
  PaymentMethod,
  PaymentResult,
  bookingClient,
  idempotencyKey,
  priceOrder,
  useBookingStore,
} from '@entities/booking';

// Sends the payment. A retry after an error with no answer uses the same
// key, so the user pays once. The app sends a method and an amount only: the
// payment provider collects the card or UPI details on its own page.
export const usePay = (
  draft: Draft,
  onResult: (result: PaymentResult) => void,
) => {
  const updateDraft = useBookingStore(state => state.updateDraft);
  return useMutation({
    networkMode: 'always',
    mutationFn: (method: PaymentMethod) => {
      if (!draft.lock) {
        throw new Error('No seat lock');
      }
      updateDraft({isPaying: true});
      return bookingClient().pay({
        idempotencyKey: idempotencyKey(draft.lock.id, draft.attempt),
        lockId: draft.lock.id,
        movieTitle: draft.movieTitle,
        total: priceOrder(draft.seats, draft.cart, draft.offer).total,
        method,
      });
    },
    onSettled: () => updateDraft({isPaying: false}),
    onSuccess: result => {
      if (result.status === 'declined') {
        updateDraft({attempt: draft.attempt + 1});
      }
      onResult(result);
    },
  });
};
