import {useQuery} from '@tanstack/react-query';
import {isDto, textOrNull, text} from '@shared/lib/dto';
import {request} from '@shared/lib/http';
import {Account} from '../model/account';

export const toAccount = (dto: unknown): Account => {
  if (!isDto(dto) || typeof dto.username !== 'string') {
    throw new Error('Invalid account response');
  }
  const tmdbAvatar =
    isDto(dto.avatar) && isDto(dto.avatar.tmdb) ? dto.avatar.tmdb : {};
  return {
    name: text(dto.name),
    username: dto.username,
    avatarPath: textOrNull(tmdbAvatar.avatar_path),
  };
};

export const useAccount = (accountId: string) =>
  useQuery({
    queryKey: ['account', accountId],
    queryFn: async ({signal}) =>
      toAccount(
        await request(`/3/account/${accountId}`, {auth: 'user', signal}),
      ),
  });
