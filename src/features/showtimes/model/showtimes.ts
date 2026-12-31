import {Showtime} from '@entities/booking';

export interface CinemaShowtimes {
  cinemaId: string;
  cinemaName: string;
  showtimes: Showtime[];
}

export const groupByCinema = (showtimes: Showtime[]): CinemaShowtimes[] => {
  const groups = new Map<string, CinemaShowtimes>();
  showtimes.forEach(showtime => {
    const group = groups.get(showtime.cinemaId) ?? {
      cinemaId: showtime.cinemaId,
      cinemaName: showtime.cinemaName,
      showtimes: [],
    };
    group.showtimes.push(showtime);
    groups.set(showtime.cinemaId, group);
  });
  return [...groups.values()];
};
