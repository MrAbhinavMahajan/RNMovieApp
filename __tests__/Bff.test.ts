import {
  BffError,
  bffRequest,
  configureBff,
  isBffEnabled,
  resetBffSession,
} from '../src/shared/lib/bff';

const fetchMock = jest.fn();
const getTmdbToken = jest.fn(async (): Promise<string | undefined> => 'tmdb');

const json = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

const session = (token: string, lifeMs = 12 * 60 * 60 * 1000) =>
  json(200, {
    token,
    principalId: 'tmdb:42',
    expiresAt: new Date(Date.now() + lifeMs).toISOString(),
  });

const calls = () =>
  fetchMock.mock.calls.map(([url, options]) => ({
    url,
    method: options.method,
    authorization: options.headers.Authorization,
    body: options.body,
  }));

beforeEach(() => {
  jest.clearAllMocks();
  globalThis.fetch = fetchMock;
  configureBff({baseUrl: 'https://bff.test/', getTmdbToken});
});

test('signs in with the TMDB token, then sends the session token', async () => {
  fetchMock
    .mockResolvedValueOnce(session('s1'))
    .mockResolvedValueOnce(json(200, {ok: 1}));
  await expect(
    bffRequest('/v1/flags', {query: {a: 'b c', skip: undefined}}),
  ).resolves.toEqual({ok: 1});
  expect(calls()).toEqual([
    {
      url: 'https://bff.test/v1/session',
      method: 'POST',
      authorization: undefined,
      body: JSON.stringify({tmdbAccessToken: 'tmdb'}),
    },
    {
      url: 'https://bff.test/v1/flags?a=b%20c',
      method: 'GET',
      authorization: 'Bearer s1',
      body: undefined,
    },
  ]);
});

test('uses one sign-in for requests that start at the same time, and for the next ones', async () => {
  fetchMock.mockImplementation(async (url: string) =>
    url.endsWith('/v1/session') ? session('s1') : json(200, {}),
  );
  await Promise.all([bffRequest('/a'), bffRequest('/b'), bffRequest('/c')]);
  await bffRequest('/d');
  expect(calls().filter(call => call.url.endsWith('/v1/session'))).toHaveLength(
    1,
  );
  expect(calls()).toHaveLength(5);
});

test('signs in again one time when the server refuses the session', async () => {
  fetchMock
    .mockResolvedValueOnce(session('old'))
    .mockResolvedValueOnce(
      json(401, {
        error: {code: 'unauthorized', message: '', retryable: false},
      }),
    )
    .mockResolvedValueOnce(session('new'))
    .mockResolvedValueOnce(json(200, {ok: 1}));
  await expect(bffRequest('/v1/x')).resolves.toEqual({ok: 1});
  expect(calls().map(call => call.authorization)).toEqual([
    undefined,
    'Bearer old',
    undefined,
    'Bearer new',
  ]);
});

test('does not try a third time when the new session is refused also', async () => {
  fetchMock.mockImplementation(async (url: string) =>
    url.endsWith('/v1/session')
      ? session('s')
      : json(401, {
          error: {code: 'unauthorized', message: '', retryable: false},
        }),
  );
  await expect(bffRequest('/v1/x')).rejects.toMatchObject({status: 401});
  expect(calls()).toHaveLength(4);
});

test('signs in again when the session is in its last minute', async () => {
  fetchMock
    .mockResolvedValueOnce(session('short', 30 * 1000))
    .mockResolvedValueOnce(json(200, {}))
    .mockResolvedValueOnce(session('next'))
    .mockResolvedValueOnce(json(200, {}));
  await bffRequest('/a');
  await bffRequest('/b');
  expect(calls()[3].authorization).toBe('Bearer next');
});

test('gives the code and the wait time of an error of the server', async () => {
  fetchMock.mockResolvedValueOnce(session('s1')).mockResolvedValueOnce(
    json(429, {
      error: {
        code: 'rate_limited',
        message: 'Too many requests',
        retryable: true,
        retryAfterMs: 5000,
      },
    }),
  );
  const error = await bffRequest('/v1/x').catch(caught => caught);
  expect(error).toBeInstanceOf(BffError);
  expect(error).toMatchObject({
    status: 429,
    code: 'rate_limited',
    retryAfterMs: 5000,
  });
});

test('gives the code "unknown" for an error body that is not of the server', async () => {
  fetchMock.mockResolvedValueOnce(session('s1')).mockResolvedValueOnce({
    ok: false,
    status: 502,
    json: async () => {
      throw new Error('not JSON');
    },
  });
  await expect(bffRequest('/v1/x')).rejects.toMatchObject({
    status: 502,
    code: 'unknown',
  });
});

test('rejects a session answer that does not match the contract', async () => {
  fetchMock.mockResolvedValueOnce(json(200, {token: 5}));
  await expect(bffRequest('/v1/x')).rejects.toBeDefined();
  expect(calls()).toHaveLength(1);
});

test('makes no request when the user has no TMDB token', async () => {
  getTmdbToken.mockResolvedValueOnce(undefined);
  await expect(bffRequest('/v1/x')).rejects.toMatchObject({
    status: 401,
    code: 'unauthorized',
  });
  expect(fetchMock).not.toHaveBeenCalled();
});

test('makes no request when the app has no server', async () => {
  configureBff({baseUrl: undefined, getTmdbToken});
  expect(isBffEnabled()).toBe(false);
  await expect(bffRequest('/v1/x')).rejects.toMatchObject({code: 'bff_off'});
  configureBff({baseUrl: '', getTmdbToken});
  expect(isBffEnabled()).toBe(false);
  expect(fetchMock).not.toHaveBeenCalled();
});

test('does not give the session of one user to the next user', async () => {
  fetchMock.mockImplementation(async (url: string) =>
    url.endsWith('/v1/session')
      ? session(`s${fetchMock.mock.calls.length}`)
      : json(200, {}),
  );
  await bffRequest('/a');
  resetBffSession();
  await bffRequest('/b');
  expect(calls().map(call => call.authorization)).toEqual([
    undefined,
    'Bearer s1',
    undefined,
    'Bearer s3',
  ]);
});

test('does not keep a session that arrives after a sign-out', async () => {
  let finishSignIn: (value: unknown) => void = () => {};
  fetchMock.mockImplementationOnce(
    () => new Promise(resolve => (finishSignIn = resolve)),
  );
  const first = bffRequest('/a');
  await Promise.resolve();
  await Promise.resolve();
  resetBffSession();
  fetchMock.mockImplementation(async (url: string) =>
    url.endsWith('/v1/session') ? session('second-user') : json(200, {}),
  );
  finishSignIn(session('first-user'));
  await first;
  await bffRequest('/b');
  const last = calls()[calls().length - 1];
  expect(last.authorization).toBe('Bearer second-user');
});
