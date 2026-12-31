import {useQuery} from '@tanstack/react-query';
import {bookingClient} from '@entities/booking';

export const useCities = () =>
  useQuery({
    queryKey: ['booking', 'cities'],
    queryFn: () => bookingClient().listCities(),
    staleTime: Infinity,
  });

// Availability changes fast, so the data is always read again.
export const useShowtimes = (movieId: number, cityId: string, date: string) =>
  useQuery({
    queryKey: ['booking', 'showtimes', movieId, cityId, date],
    queryFn: () => bookingClient().listShowtimes(movieId, cityId, date),
    staleTime: 0,
  });
