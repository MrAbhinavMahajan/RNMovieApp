import {fill, t} from './i18n';

// Where a movie can be watched, in words. Empty: no source is known.
export const whereLabel = (movie: {
  inTheatres: boolean;
  streamingOn: string[];
}): string =>
  [
    movie.inTheatres && t('vibe.result.inTheatres'),
    movie.streamingOn.length > 0 &&
      fill(t('vibe.result.streamingOn'), {names: movie.streamingOn.join(', ')}),
  ]
    .filter(Boolean)
    .join(' · ');
