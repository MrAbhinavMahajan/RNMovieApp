import {useMutation} from '@tanstack/react-query';
import {
  LockExpiredError,
  PaymentMethod,
  PaymentResult,
  bookingClient,
  useBookingStore,
} from '@entities/booking';

// Sends the payment of the held seats. A retry after an error with no
// answer uses the same key, so the user pays once. The app sends a method
// and the order only: the payment provider collects the card or UPI details
// on its own page.
export const usePay = (onResult: (result: PaymentResult) => void) => {
  const beginPayment = useBookingStore(state => state.beginPayment);
  const endPayment = useBookingStore(state => state.endPayment);
  return useMutation({
    networkMode: 'always',
    mutationFn: (method: PaymentMethod) => {
      const payment = beginPayment(method, Date.now());
      if (payment === null) {
        throw new LockExpiredError();
      }
      return bookingClient().pay(payment);
    },
    onSuccess: result => {
      endPayment(result);
      onResult(result);
    },
    // A lock that ended is an answer: the server took no money.
    onError: error =>
      endPayment(error instanceof LockExpiredError ? 'rejected' : 'failed'),
  });
};
