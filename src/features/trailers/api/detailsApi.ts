import {useInfiniteQuery, useQuery} from '@tanstack/react-query';
import {nextPageParam, toPage} from '@entities/movie';
import {isDto, text} from '@shared/lib/dto';
import {request} from '@shared/lib/http';
import {getLocale} from '@shared/lib/i18n';
import {MovieDetails, Review} from '../model/details';
import {Video, pickTrailerKey} from '../model/trailer';

export const toMovieDetails = (dto: unknown): MovieDetails => {
  if (!isDto(dto)) {
    throw new Error('Invalid movie details response');
  }
  return {
    title: text(dto.title),
    overview: text(dto.overview),
    genres: Array.isArray(dto.genres)
      ? dto.genres.filter(isDto).map(genre => text(genre.name))
      : [],
  };
};

export const toVideos = (dto: unknown): Video[] => {
  if (!isDto(dto) || !Array.isArray(dto.results)) {
    throw new Error('Invalid videos response');
  }
  return dto.results.filter(isDto).map(video => ({
    key: text(video.key),
    site: text(video.site),
    type: text(video.type),
    official: video.official === true,
  }));
};

export const toReview = (dto: unknown): Review => {
  if (!isDto(dto) || typeof dto.id !== 'string') {
    throw new Error('Invalid review response');
  }
  return {id: dto.id, author: text(dto.author), content: text(dto.content)};
};

export const useMovieDetails = (movieId: number) =>
  useQuery({
    queryKey: ['movie', movieId, 'details', getLocale()],
    queryFn: async ({signal}) =>
      toMovieDetails(
        await request(`/3/movie/${movieId}`, {
          query: {language: getLocale()},
          signal,
        }),
      ),
  });

export const useTrailerKey = (movieId: number) =>
  useQuery({
    queryKey: ['movie', movieId, 'videos', getLocale()],
    queryFn: async ({signal}) =>
      toVideos(
        await request(`/3/movie/${movieId}/videos`, {
          query: {language: getLocale()},
          signal,
        }),
      ),
    select: pickTrailerKey,
  });

export const useReviews = (movieId: number) =>
  useInfiniteQuery({
    queryKey: ['movie', movieId, 'reviews', getLocale()],
    queryFn: async ({pageParam, signal}) =>
      toPage(
        await request(`/3/movie/${movieId}/reviews`, {
          query: {page: pageParam, language: getLocale()},
          signal,
        }),
        toReview,
      ),
    initialPageParam: 1,
    getNextPageParam: nextPageParam,
    select: data => data.pages.flatMap(page => page.items),
  });
