import type {Ratings} from '@cinema/contracts';

const mean = (values: number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;

const present = (values: (number | null)[]): number[] =>
  values.filter((value): value is number => value !== null && Number.isFinite(value));

// Critics minus audience, on a scale of 100. Critics are the Tomatometer and
// the Metascore. The audience is the IMDb rating and the TMDB rating: OMDb
// has no audience score of Rotten Tomatoes. A positive value means that
// critics like the movie more than the audience.
export const divergenceScore = (ratings: Ratings): number | null => {
  const critics = mean(present([ratings.tomatometer, ratings.metascore]));
  const audience = mean(
    present([
      ratings.imdb === null ? null : ratings.imdb * 10,
      ratings.tmdb === null ? null : ratings.tmdb * 10,
    ]),
  );
  if (critics === null || audience === null) {
    return null;
  }
  return Math.round((critics - audience) * 10) / 10;
};

// OMDb gives text: "7.8", "74", "87%", or "N/A".
export const parseScore = (text: string | undefined): number | null => {
  if (text === undefined) {
    return null;
  }
  const value = Number.parseFloat(text.replace('%', '').split('/')[0] ?? '');
  return Number.isFinite(value) ? value : null;
};
