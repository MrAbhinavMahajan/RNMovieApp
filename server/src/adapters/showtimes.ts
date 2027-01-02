import type {Showtime} from '@cinema/contracts';

export interface City {
  id: string;
  name: string;
}

// The source of theatre data. No provider of real showtimes is selected
// (decision 3 of the design), so the one implementation is the mock.
export interface ShowtimeProvider {
  source: 'mock' | 'live';
  listCities: () => Promise<City[]>;
  // date is YYYY-MM-DD.
  listShowtimes: (movieId: number, cityId: string, date: string) => Promise<Showtime[]>;
  // The movies that have a showtime in the city on the date.
  nowPlaying: (cityId: string, date: string, candidates: number[]) => Promise<number[]>;
}

const CITIES: City[] = [
  {id: 'blr', name: 'Bengaluru'},
  {id: 'del', name: 'Delhi'},
  {id: 'hyd', name: 'Hyderabad'},
  {id: 'maa', name: 'Chennai'},
  {id: 'bom', name: 'Mumbai'},
  {id: 'pnq', name: 'Pune'},
];
const CINEMAS = ['Central', 'Riverside', 'Orion Mall'];
const TIMES = ['10:30', '14:15', '18:00', '21:45'];
const FORMATS: Showtime['format'][] = ['2D', '3D', 'IMAX'];

// The same data as createMockBookingClient in the app
// (src/entities/booking/mockClient.ts), so a showtime id of the server is a
// showtime id that the mock booking flow of the app accepts.
export const createMockShowtimeProvider = (): ShowtimeProvider => {
  const isCity = (cityId: string) => CITIES.some(city => city.id === cityId);
  const listShowtimes = async (
    movieId: number,
    cityId: string,
    date: string,
  ): Promise<Showtime[]> =>
    !isCity(cityId)
      ? []
      : CINEMAS.flatMap((cinema, cinemaIndex) =>
          TIMES.map((time, timeIndex): Showtime => {
            const isLast = cinemaIndex === CINEMAS.length - 1 && timeIndex === TIMES.length - 1;
            return {
              id: `${movieId}-${cityId}-${date}-${cinemaIndex}-${timeIndex}`,
              movieId,
              cinemaId: `${cityId}-${cinemaIndex}`,
              cinemaName: `${cinema} Cinemas`,
              startsAt: `${date}T${time}:00`,
              format: FORMATS[(cinemaIndex + timeIndex) % FORMATS.length]!,
              priceFrom: 18000 + timeIndex * 2000 + cinemaIndex * 3000,
              demand: cinemaIndex === 0 && timeIndex === 1 ? 'high' : 'normal',
              availability:
                cinemaIndex === 1 && timeIndex === 0
                  ? 'soldOut'
                  : timeIndex === 2
                  ? 'filling'
                  : 'available',
              seating: isLast ? 'open' : 'reserved',
            };
          }),
        );
  return {
    source: 'mock',
    listCities: async () => CITIES,
    listShowtimes,
    // The mock of the app shows each movie in each city. The server keeps
    // that, so the two give the same answer.
    nowPlaying: async (cityId, _date, candidates) => (isCity(cityId) ? candidates : []),
  };
};
