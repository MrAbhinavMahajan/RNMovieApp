export type HttpAuth = 'app' | 'user';

export interface HttpConfig {
  baseUrl: string;
  getToken: (auth: HttpAuth) => Promise<string | undefined>;
  onUnauthorized: () => void;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE';
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  signal?: AbortSignal;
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

const toQueryString = (query: RequestOptions['query'] = {}): string => {
  const pairs = Object.entries(query)
    .filter(([, value]) => value !== undefined)
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
    );
  return pairs.length ? `?${pairs.join('&')}` : '';
};

// Aborts when the caller aborts or when the time limit ends.
export const withTimeout = (callerSignal?: AbortSignal) => {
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

const retryAfterMs = (response: Response): number | undefined => {
  const seconds = Number(response.headers?.get('retry-after'));
  return response.status === 429 && seconds > 0 ? seconds * 1000 : undefined;
};

// Returns unknown so that each slice must validate the response.
export async function request(
  path: string,
  {
    method = 'GET',
    query,
    body,
    signal,
    auth = 'app',
    keepSession = false,
  }: RequestOptions = {},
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
  const timeout = withTimeout(signal);
  try {
    const response = await fetch(config.baseUrl + path + toQueryString(query), {
      method,
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: timeout.signal,
    });
    if (!response.ok) {
      if (response.status === 401) {
        expireUser();
      }
      throw new HttpError(response.status, retryAfterMs(response));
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
}

// A 4xx response does not change on a retry. 429 is the exception.
export const shouldRetry = (failureCount: number, error: unknown): boolean => {
  if (
    error instanceof HttpError &&
    error.status < 500 &&
    error.status !== 429
  ) {
    return false;
  }
  return failureCount < 2;
};

const MAX_RETRY_DELAY_MS = 30000;

// Doubles from 1 second. A 429 response can give a longer time.
export const retryDelay = (failureCount: number, error: unknown): number => {
  const backoff = 1000 * 2 ** failureCount;
  const asked = error instanceof HttpError ? error.retryAfterMs ?? 0 : 0;
  return Math.min(Math.max(backoff, asked), MAX_RETRY_DELAY_MS);
};
