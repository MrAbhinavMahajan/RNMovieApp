import {AlertsSchema, AtmosphereSchema} from '@contracts';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {bffRead} from '@shared/lib/bffRead';
import {FetchOptions} from '@shared/lib/http';
import {AlertKind} from '../model/atmosphere';

const ALERTS_KEY = ['atmosphere', 'alerts'] as const;

export const useAtmosphere = (movieId: number) =>
  useQuery({
    queryKey: ['atmosphere', movieId],
    queryFn: ({signal}) =>
      bffRead(AtmosphereSchema, `/v1/movies/${movieId}/atmosphere`, {signal}),
  });

// The data is stale at once, so each return to the app reads the alerts.
export const useAlerts = () =>
  useQuery({
    queryKey: ALERTS_KEY,
    queryFn: async ({signal}) =>
      (await bffRead(AlertsSchema, '/v1/alerts', {signal})).alerts,
    staleTime: 0,
  });

// An empty list of kinds removes the alerts of the movie.
export const useSetAlert = (movieId: number, cityId: string | null) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (kinds: AlertKind[]) => {
      const change: FetchOptions =
        kinds.length === 0
          ? {method: 'DELETE'}
          : {method: 'PUT', body: {kinds, ...(cityId !== null && {cityId})}};
      return (await bffRead(AlertsSchema, `/v1/alerts/${movieId}`, change))
        .alerts;
    },
    onSuccess: alerts => queryClient.setQueryData(ALERTS_KEY, alerts),
  });
};
