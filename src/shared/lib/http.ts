export type HttpAuth = 'app' | 'user';

export interface HttpConfig {
  baseUrl: string;
  getToken: (auth: HttpAuth) => Promise<string | undefined>;
  onUnauthorized: () => void;
}

export interface FetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  signal?: AbortSignal;
}

export interface RequestOptions extends FetchOptions {
  method?: 'GET' | 'POST' | 'DELETE';
  auth?: HttpAuth;
  // For a request that has a fallback: a 401 then does not end the session.
  keepSession?: boolean;
}

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    // The time that a 429 response asks the client to wait.
    public readonly retryAfterMs?: number,
  ) {
    super(`HTTP error ${status}`);
    this.name = 'HttpError';
  }
}

export const REQUEST_TIMEOUT_MS = 20000;

let config: HttpConfig | undefined;

export const configureHttp = (value: HttpConfig): void => {
  config = value;
};

const toQueryString = (query: FetchOptions['query'] = {}): string => {
  const pairs = Object.entries(query)
    .filter(([, value]) => value !== undefined)
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
    );
  return pairs.length ? `?${pairs.join('&')}` : '';
};

// Aborts when the caller aborts or when the time limit ends.
const withTimeout = (callerSignal?: AbortSignal) => {
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  const timer = setTimeout(() => {
    timedOut = true;
    abort();
  }, REQUEST_TIMEOUT_MS);
  if (callerSignal?.aborted) {
    abort();
  }
  callerSignal?.addEventListener('abort', abort);
  return {
    signal: controller.signal,
    didTimeOut: () => timedOut,
    release: () => {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', abort);
    },
  };
};

// One request with the time limit. `toError` gives the error of a response
// that is not OK. Returns unknown so that each slice must validate the response.
export const fetchJson = async (
  url: string,
  {method = 'GET', query, body, signal}: FetchOptions,
  headers: Record<string, string>,
  toError: (response: Response) => HttpError | Promise<HttpError>,
): Promise<unknown> => {
  const timeout = withTimeout(signal);
  try {
    const response = await fetch(url + toQueryString(query), {
      method,
      headers: {accept: 'application/json', ...headers},
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: timeout.signal,
    });
    if (!response.ok) {
      throw await toError(response);
    }
    return await response.json();
  } catch (error) {
    throw timeout.didTimeOut() ? new Error('The request timed out') : error;
  } finally {
    timeout.release();
  }
};

const retryAfterMs = (response: Response): number | undefined => {
  const seconds = Number(response.headers?.get('retry-after'));
  return response.status === 429 && seconds > 0 ? seconds * 1000 : undefined;
};

export async function request(
  path: string,
  {auth = 'app', keepSession = false, ...options}: RequestOptions = {},
): Promise<unknown> {
  if (!config) {
    throw new Error('configureHttp was not called');
  }
  // Only a rejected user token ends the session. The app token is a build setting.
  const expireUser =
    auth === 'user' && !keepSession ? config.onUnauthorized : () => undefined;
  const token = await config.getToken(auth);
  if (!token) {
    expireUser();
    throw new HttpError(401);
  }
  const headers = {
    'content-type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
  return fetchJson(config.baseUrl + path, options, headers, response => {
    if (response.status === 401) {
      expireUser();
    }
    return new HttpError(response.status, retryAfterMs(response));
  });
}

// A 4xx response does not change on a retry. 429 is the exception.
export const shouldRetry = (failureCount: number, error: unknown): boolean => {
  const isFinal =
    error instanceof HttpError && error.status < 500 && error.status !== 429;
  return !isFinal && failureCount < 2;
};

const MAX_RETRY_DELAY_MS = 30000;

// Doubles from 1 second. A 429 response can give a longer time. Each client
// waits a different part of the time, from half to all of it, so the clients
// of a server that was down do not all come back in the same moment.
export const retryDelay = (
  failureCount: number,
  error: unknown,
  random: () => number = Math.random,
): number => {
  const backoff = 1000 * 2 ** failureCount * (0.5 + random() / 2);
  const asked = error instanceof HttpError ? error.retryAfterMs ?? 0 : 0;
  return Math.min(Math.max(backoff, asked), MAX_RETRY_DELAY_MS);
};
