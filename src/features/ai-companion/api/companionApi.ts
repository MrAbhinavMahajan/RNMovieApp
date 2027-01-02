import {CompanionInfoSchema} from '@contracts';
import {useQuery} from '@tanstack/react-query';
import {bffRead} from '@shared/lib/bffRead';

export const useCompanionInfo = (movieId: number, enabled: boolean) =>
  useQuery({
    queryKey: ['companion', movieId, 'info'],
    queryFn: ({signal}) =>
      bffRead(CompanionInfoSchema, `/v1/movies/${movieId}/companion`, {signal}),
    enabled,
  });
