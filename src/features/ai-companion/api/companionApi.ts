import {CompanionInfoSchema} from '@contracts';
import {useQuery} from '@tanstack/react-query';
import {bffRequest} from '@shared/lib/bff';

export const useCompanionInfo = (movieId: number, enabled: boolean) =>
  useQuery({
    queryKey: ['companion', movieId, 'info'],
    queryFn: async ({signal}) =>
      CompanionInfoSchema.parse(
        await bffRequest(`/v1/movies/${movieId}/companion`, {signal}),
      ),
    enabled,
  });
