import {useQueryClient} from '@tanstack/react-query';
import {movieKeys} from '@entities/movie';

// Reads all movie lists again. Each list shows its own spinner.
export const useRefreshMovies = () => {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({queryKey: movieKeys.all});
  };
};
