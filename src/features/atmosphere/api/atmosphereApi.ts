import {AlertsSchema, AtmosphereSchema} from '@contracts';
import type {Alerts} from '@contracts';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {bffRequest} from '@shared/lib/bff';
import {AlertKind} from '../model/atmosphere';

const ALERTS_KEY = ['atmosphere', 'alerts'] as const;

export const useAtmosphere = (movieId: number) =>
  useQuery({
    queryKey: ['atmosphere', movieId],
    queryFn: async ({signal}) =>
      AtmosphereSchema.parse(
        await bffRequest(`/v1/movies/${movieId}/atmosphere`, {signal}),
      ),
  });

// The data is stale at once, so each return to the app reads the alerts.
export const useAlerts = () =>
  useQuery({
    queryKey: ALERTS_KEY,
    queryFn: async ({signal}) =>
      AlertsSchema.parse(await bffRequest('/v1/alerts', {signal})).alerts,
    staleTime: 0,
  });

// An empty list of kinds removes the alerts of the movie.
export const useSetAlert = (movieId: number, cityId: string | null) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (kinds: AlertKind[]): Promise<Alerts['alerts']> =>
      AlertsSchema.parse(
        kinds.length === 0
          ? await bffRequest(`/v1/alerts/${movieId}`, {method: 'DELETE'})
          : await bffRequest(`/v1/alerts/${movieId}`, {
              method: 'PUT',
              body: {kinds, ...(cityId === null ? {} : {cityId})},
            }),
      ).alerts,
    onSuccess: alerts => queryClient.setQueryData(ALERTS_KEY, alerts),
  });
};
