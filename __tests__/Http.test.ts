import {
  HttpError,
  REQUEST_TIMEOUT_MS,
  configureHttp,
  request,
  retryDelay,
  shouldRetry,
} from '../src/shared/lib/http';

const onUnauthorized = jest.fn();
const getToken = jest.fn();
const fetchMock = jest.fn();

const respond = (status: number, json: unknown = {}) =>
  fetchMock.mockResolvedValueOnce({
    ok: status < 400,
    status,
    json: async () => json,
  });

beforeEach(() => {
  jest.clearAllMocks();
  globalThis.fetch = fetchMock;
  getToken.mockResolvedValue('token');
  configureHttp({baseUrl: 'https://api.test', getToken, onUnauthorized});
});

test('encodes the query and sends the token', async () => {
  respond(200, {id: 1});

  const result = await request('/3/search/movie', {
    query: {query: 'tom & jerry', page: 2, skipped: undefined},
    auth: 'user',
  });

  expect(result).toEqual({id: 1});
  expect(getToken).toHaveBeenCalledWith('user');
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe(
    'https://api.test/3/search/movie?query=tom%20%26%20jerry&page=2',
  );
  expect(options.headers.Authorization).toBe('Bearer token');
});

test('rejects with the status and expires the session on 401', async () => {
  respond(401);

  await expect(request('/3/account', {auth: 'user'})).rejects.toEqual(
    new HttpError(401),
  );
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
});

test('does not call the network without a token', async () => {
  getToken.mockResolvedValue(undefined);

  await expect(request('/3/account', {auth: 'user'})).rejects.toEqual(
    new HttpError(401),
  );
  expect(fetchMock).not.toHaveBeenCalled();
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
});

test('keeps the session when the app token is rejected or not there', async () => {
  respond(401);
  await expect(request('/3/movie/1')).rejects.toEqual(new HttpError(401));

  getToken.mockResolvedValue(undefined);
  await expect(request('/3/movie/1')).rejects.toEqual(new HttpError(401));

  expect(onUnauthorized).not.toHaveBeenCalled();
});

describe('a request with no response', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    // Rejects when the request is aborted, as fetch does.
    fetchMock.mockImplementationOnce(
      (_url: string, {signal}: {signal: AbortSignal}) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('Aborted'))),
        ),
    );
  });
  afterEach(() => jest.useRealTimers());

  test('ends at the time limit with an error that is retried', async () => {
    const failure = request('/3/movie/1').catch(error => error);
    await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    const error = await failure;

    expect(error).toEqual(new Error('The request timed out'));
    expect(shouldRetry(0, error)).toBe(true);
  });

  test('ends when the caller aborts', async () => {
    const controller = new AbortController();
    const failure = request('/3/movie/1', {signal: controller.signal}).catch(
      error => error,
    );
    await jest.advanceTimersByTimeAsync(0);
    controller.abort();

    expect(await failure).toEqual(new Error('Aborted'));
  });
});

test('keeps the session on other errors', async () => {
  respond(500);

  await expect(request('/3/movie/1')).rejects.toEqual(new HttpError(500));
  expect(onUnauthorized).not.toHaveBeenCalled();
});

test('a 401 with keepSession keeps the session', async () => {
  respond(401);

  await expect(
    request('/3/movie/1/account_states', {auth: 'user', keepSession: true}),
  ).rejects.toEqual(new HttpError(401));
  expect(onUnauthorized).not.toHaveBeenCalled();
});

test('waits longer after each failure, and as long as a 429 asks', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: false,
    status: 429,
    headers: {get: () => '7'},
  });
  const limited = await request('/3/movie/1').catch(error => error);

  expect(limited).toMatchObject({status: 429, retryAfterMs: 7000});
  expect(retryDelay(0, limited)).toBe(7000);
  const delays = (random: () => number) =>
    [0, 1, 2, 9].map(count => retryDelay(count, new Error(), random));
  expect(delays(() => 1)).toEqual([1000, 2000, 4000, 30000]);
  // The shortest wait is half of the longest.
  expect(delays(() => 0)).toEqual([500, 1000, 2000, 30000]);
  expect(retryDelay(0, limited, () => 0)).toBe(7000);
});

test('retries only errors that can change', () => {
  expect(shouldRetry(0, new HttpError(404))).toBe(false);
  expect(shouldRetry(0, new HttpError(429))).toBe(true);
  expect(shouldRetry(1, new HttpError(503))).toBe(true);
  expect(shouldRetry(1, new Error('Network request failed'))).toBe(true);
  expect(shouldRetry(2, new HttpError(503))).toBe(false);
});
