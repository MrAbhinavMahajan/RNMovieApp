import {useQuery} from '@tanstack/react-query';
import {bookingClient} from '@entities/booking';

export const QUEUE_POLL_MS = 2000;

// Reads the position until it is 0. Nothing of an earlier visit is kept.
export const useQueuePosition = (showtimeId: string) =>
  useQuery({
    queryKey: ['booking', 'queue', showtimeId],
    queryFn: () => bookingClient().queuePosition(showtimeId),
    refetchInterval: query => (query.state.data === 0 ? false : QUEUE_POLL_MS),
    staleTime: 0,
    gcTime: 0,
  });
