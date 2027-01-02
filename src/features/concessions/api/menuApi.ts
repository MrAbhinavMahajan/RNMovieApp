import {useQuery} from '@tanstack/react-query';
import {bookingClient} from '@entities/booking';

export const useMenu = (cinemaId: string) =>
  useQuery({
    queryKey: ['booking', 'menu', cinemaId],
    queryFn: () => bookingClient().listMenu(cinemaId),
  });
