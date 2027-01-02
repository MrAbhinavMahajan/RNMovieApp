import {ErrorBodySchema, SessionSchema} from '@contracts';
import {HttpError, withTimeout} from './http';

// The client of the server in server/ (the BFF). It signs in with the TMDB
// token of the user, keeps the session token in memory, and gets a new one
// when the server refuses the old one.

export interface BffConfig {
  // Undefined: the app has no server, and each request fails with no fetch.
  baseUrl: string | undefined;
  getTmdbToken: () => Promise<string | undefined>;
}

export interface BffRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  signal?: AbortSignal;
}

// An error of the server, with the code of its error body.
export class BffError extends HttpError {
  constructor(
    status: number,
    public readonly code: string,
    retryAfterMs?: number,
  ) {
    super(status, retryAfterMs);
    this.name = 'BffError';
  }
}

// A session is not used in its last minute.
const SESSION_MARGIN_MS = 60 * 1000;

let config: BffConfig = {
  baseUrl: undefined,
  getTmdbToken: async () => undefined,
};
let session: {token: string; expiresAt: number} | null = null;
let signingIn: Promise<string> | null = null;
// A new number for each configuration and each sign-out.
let generation = 0;

export const configureBff = (value: BffConfig): void => {
  config = {...value, baseUrl: value.baseUrl?.replace(/\/+$/, '') || undefined};
  session = null;
  signingIn = null;
  generation += 1;
};

export const isBffEnabled = (): boolean => config.baseUrl !== undefined;

// Call it at the sign-out: the next user must not use this session.
export const resetBffSession = (): void => {
  session = null;
  signingIn = null;
  generation += 1;
};

const toQueryString = (query: BffRequestOptions['query'] = {}): string => {
  const pairs = Object.entries(query)
    .filter(([, value]) => value !== undefined)
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
    );
  return pairs.length ? `?${pairs.join('&')}` : '';
};

const send = async (
  path: string,
  {method = 'GET', query, body, signal}: BffRequestOptions,
  token?: string,
): Promise<unknown> => {
  if (config.baseUrl === undefined) {
    throw new BffError(503, 'bff_off');
  }
  const timeout = withTimeout(signal);
  try {
    const response = await fetch(config.baseUrl + path + toQueryString(query), {
      method,
      headers: {
        accept: 'application/json',
        ...(body === undefined ? {} : {'content-type': 'application/json'}),
        ...(token === undefined ? {} : {Authorization: `Bearer ${token}`}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: timeout.signal,
    });
    if (!response.ok) {
      const parsed = ErrorBodySchema.safeParse(
        await response.json().catch(() => undefined),
      );
      throw new BffError(
        response.status,
        parsed.success ? parsed.data.error.code : 'unknown',
        parsed.success ? parsed.data.error.retryAfterMs : undefined,
      );
    }
    return await response.json();
  } catch (error) {
    if (timeout.didTimeOut()) {
      throw new Error('The request timed out');
    }
    throw error;
  } finally {
    timeout.release();
  }
};

// One sign-in for the requests that start at the same time.
const sessionToken = (): Promise<string> => {
  if (session && session.expiresAt - SESSION_MARGIN_MS > Date.now()) {
    return Promise.resolve(session.token);
  }
  if (signingIn) {
    return signingIn;
  }
  const mine = generation;
  const started = (async () => {
    const tmdbAccessToken = await config.getTmdbToken();
    if (!tmdbAccessToken) {
      throw new BffError(401, 'unauthorized');
    }
    const created = SessionSchema.parse(
      await send('/v1/session', {method: 'POST', body: {tmdbAccessToken}}),
    );
    // A sign-out in this time must not leave the session of the old user.
    if (generation === mine) {
      session = {
        token: created.token,
        expiresAt: Date.parse(created.expiresAt),
      };
    }
    return created.token;
  })();
  signingIn = started;
  const clear = () => {
    if (signingIn === started) {
      signingIn = null;
    }
  };
  started.then(clear, clear);
  return started;
};

// A guest has no account: the room link gives a token for that room only.
// With this session, the client can read the room and open the socket.
export const bffGuestSignIn = async (roomId: string): Promise<void> => {
  const mine = ++generation;
  signingIn = null;
  session = null;
  const created = SessionSchema.parse(
    await send('/v1/session/guest', {method: 'POST', body: {roomId}}),
  );
  if (generation === mine) {
    session = {token: created.token, expiresAt: Date.parse(created.expiresAt)};
  }
};

// The token for the first message of the socket.
export const bffSessionToken = (): Promise<string> => sessionToken();

// The address of the socket of the server. Null: the app has no server.
export const bffSocketUrl = (): string | null =>
  config.baseUrl === undefined
    ? null
    : `${config.baseUrl.replace(/^http/, 'ws')}/v1/ws`;

// Returns unknown so that each slice must validate the response.
export async function bffRequest(
  path: string,
  options: BffRequestOptions = {},
): Promise<unknown> {
  const token = await sessionToken();
  try {
    return await send(path, options, token);
  } catch (error) {
    // The server can end a session before its time, at a restart for example.
    if (
      error instanceof BffError &&
      error.status === 401 &&
      session?.token === token
    ) {
      session = null;
      return send(path, options, await sessionToken());
    }
    throw error;
  }
}
