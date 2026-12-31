import {useMutation} from '@tanstack/react-query';
import {isDto} from '@shared/lib/dto';
import {request} from '@shared/lib/http';
import {Session} from '../model/session';

const readString = (dto: unknown, key: string): string => {
  const value = isDto(dto) ? dto[key] : undefined;
  if (typeof value !== 'string' || value === '') {
    throw new Error(`Invalid auth response: ${key}`);
  }
  return value;
};

export const toRequestToken = (dto: unknown): string =>
  readString(dto, 'request_token');

export const toSession = (dto: unknown): Session => ({
  accountId: readString(dto, 'account_id'),
  accessToken: readString(dto, 'access_token'),
});

const createRequestToken = async (): Promise<string> =>
  toRequestToken(await request('/4/auth/request_token', {method: 'POST'}));

const createSession = async (requestToken: string): Promise<Session> =>
  toSession(
    await request('/4/auth/access_token', {
      method: 'POST',
      body: {request_token: requestToken},
    }),
  );

// 'always' makes an offline request fail with an error. The default pauses
// it, and the button then shows a spinner with no end.
const networkMode = 'always';

export const useCreateRequestToken = () =>
  useMutation({mutationFn: createRequestToken, networkMode});

export const useCreateSession = () =>
  useMutation({mutationFn: createSession, networkMode});

const revokeSession = (accessToken: string): Promise<unknown> =>
  request('/4/auth/access_token', {
    method: 'DELETE',
    body: {access_token: accessToken},
  });

export const useRevokeSession = () =>
  useMutation({mutationFn: revokeSession, networkMode});
