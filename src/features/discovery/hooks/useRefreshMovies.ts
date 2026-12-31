import {useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {movieKeys} from '@entities/movie';

// Reads all movie lists again. isRefreshing is true until they finish.
export const useRefreshMovies = () => {
  const queryClient = useQueryClient();
  const [isRefreshing, setRefreshing] = useState(false);
  const refresh = () => {
    setRefreshing(true);
    queryClient
      .invalidateQueries({queryKey: movieKeys.all})
      .finally(() => setRefreshing(false));
  };
  return {refresh, isRefreshing};
};
