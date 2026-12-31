import {useMutation, useQuery} from '@tanstack/react-query';
import {bookingClient} from '@entities/booking';

// Seats sell while the user looks, so the layout is always read again.
export const useSeatLayout = (showtimeId: string) =>
  useQuery({
    queryKey: ['booking', 'layout', showtimeId],
    queryFn: () => bookingClient().getSeatLayout(showtimeId),
    staleTime: 0,
  });

export const useLockSeats = (showtimeId: string) =>
  useMutation({
    networkMode: 'always',
    mutationFn: (seatIds: string[]) =>
      bookingClient().lockSeats(showtimeId, seatIds),
  });
