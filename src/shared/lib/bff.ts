import {ErrorBodySchema, SessionSchema} from '@contracts';
import {FetchOptions, HttpError, fetchJson} from './http';

// The client of the server in server/ (the BFF). It signs in with the TMDB
// token of the user, keeps the session token in memory, and gets a new one
// when the server refuses the old one.

export interface BffConfig {
  // Undefined: the app has no server, and each request fails with no fetch.
  baseUrl: string | undefined;
  getTmdbToken: () => Promise<string | undefined>;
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
  resetBffSession();
};

export const isBffEnabled = (): boolean => config.baseUrl !== undefined;

// Call it at the sign-out: the next user must not use this session.
export const resetBffSession = (): void => {
  session = null;
  signingIn = null;
  generation += 1;
};

const send = async (
  path: string,
  options: FetchOptions,
  token?: string,
): Promise<unknown> => {
  if (config.baseUrl === undefined) {
    throw new BffError(503, 'bff_off');
  }
  const headers = {
    ...(options.body !== undefined && {'content-type': 'application/json'}),
    ...(token !== undefined && {Authorization: `Bearer ${token}`}),
  };
  return fetchJson(config.baseUrl + path, options, headers, async response => {
    const body = await response.json().catch(() => undefined);
    const error = ErrorBodySchema.safeParse(body).data?.error;
    return new BffError(
      response.status,
      error?.code ?? 'unknown',
      error?.retryAfterMs,
    );
  });
};

// Keeps the new session, if no sign-out came after the start of the sign-in:
// the session of the old user must not stay.
const openSession = async (
  path: string,
  body: unknown,
  startedIn: number,
): Promise<string> => {
  const {token, expiresAt} = SessionSchema.parse(
    await send(path, {method: 'POST', body}),
  );
  if (generation === startedIn) {
    session = {token, expiresAt: Date.parse(expiresAt)};
  }
  return token;
};

const signIn = async (): Promise<string> => {
  const startedIn = generation;
  const tmdbAccessToken = await config.getTmdbToken();
  if (!tmdbAccessToken) {
    throw new BffError(401, 'unauthorized');
  }
  return openSession('/v1/session', {tmdbAccessToken}, startedIn);
};

// The token for the requests, and for the first message of the socket. One
// sign-in serves the requests that start at the same time.
export const bffSessionToken = (): Promise<string> => {
  if (session && session.expiresAt - SESSION_MARGIN_MS > Date.now()) {
    return Promise.resolve(session.token);
  }
  if (signingIn) {
    return signingIn;
  }
  const started = signIn();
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
  resetBffSession();
  await openSession('/v1/session/guest', {roomId}, generation);
};

// The address of the socket of the server. Null: the app has no server.
export const bffSocketUrl = (): string | null =>
  config.baseUrl === undefined
    ? null
    : `${config.baseUrl.replace(/^http/, 'ws')}/v1/ws`;

// Returns unknown so that each slice must validate the response.
export async function bffRequest(
  path: string,
  options: FetchOptions = {},
): Promise<unknown> {
  const token = await bffSessionToken();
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
      return send(path, options, await bffSessionToken());
    }
    throw error;
  }
}
