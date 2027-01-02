import {useQuery} from '@tanstack/react-query';
import {bookingClient} from '@entities/booking';
import {statusDelay} from '../model/backoff';

// Reads the status until the order is confirmed or refunded, with a longer
// wait after each read.
export const useOrderStatus = (orderId: string) =>
  useQuery({
    queryKey: ['booking', 'order', orderId],
    queryFn: () => bookingClient().getOrder(orderId),
    refetchInterval: query =>
      query.state.data === undefined || query.state.data.status === 'pending'
        ? statusDelay(query.state.dataUpdateCount)
        : false,
    staleTime: 0,
  });
