import {createHmac, timingSafeEqual} from 'node:crypto';

export interface TokenPayload {
  // The principal id.
  sub: string;
  // The end of the session, in seconds since the epoch.
  exp: number;
  // The token of a guest is for this room only.
  room?: string;
}

export const SESSION_TTL_SECONDS = 12 * 60 * 60;

const sign = (body: string, secret: string): string =>
  createHmac('sha256', secret).update(body).digest('base64url');

export const issueToken = (payload: TokenPayload, secret: string): string => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body, secret)}`;
};

// Null for a token that is not valid or that has ended.
export const verifyToken = (
  token: string,
  secret: string,
  nowSeconds: number,
): TokenPayload | null => {
  const [body, signature, ...rest] = token.split('.');
  if (!body || !signature || rest.length > 0) {
    return null;
  }
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number') {
      return null;
    }
    return payload.exp > nowSeconds ? payload : null;
  } catch {
    return null;
  }
};
