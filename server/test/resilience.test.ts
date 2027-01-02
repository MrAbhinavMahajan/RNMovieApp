import {describe, expect, it} from 'vitest';
import {createMemoryCache} from '../src/cache/cache';
import {silentLogger} from '../src/log';
import {createCircuitBreaker} from '../src/resilience/circuitBreaker';
import {ProviderError} from '../src/resilience/errors';
import {createProviderGuard} from '../src/resilience/guard';
import {runPatient} from '../src/resilience/patience';
import {createTokenBucket} from '../src/resilience/tokenBucket';

const clock = (start = 1_000_000) => {
  let time = start;
  return {now: () => time, advance: (ms: number) => (time += ms)};
};

const serverError = () => new ProviderError('p', 'http', 'HTTP 500', 500);

describe('token bucket', () => {
  it('gives the burst, then one token for each refill time', () => {
    const time = clock();
    const bucket = createTokenBucket(2, 1, time.now);
    expect([bucket.tryTake(), bucket.tryTake(), bucket.tryTake()]).toEqual([true, true, false]);
    expect(bucket.msUntilToken()).toBe(1000);
    time.advance(999);
    expect(bucket.tryTake()).toBe(false);
    time.advance(1);
    expect(bucket.tryTake()).toBe(true);
  });

  it('does not keep more tokens than its capacity', () => {
    const time = clock();
    const bucket = createTokenBucket(2, 1, time.now);
    time.advance(60_000);
    expect([bucket.tryTake(), bucket.tryTake(), bucket.tryTake()]).toEqual([true, true, false]);
  });
});

describe('circuit breaker', () => {
  it('opens after the failures of one window, and not for old failures', () => {
    const time = clock();
    const breaker = createCircuitBreaker({failureThreshold: 3, windowMs: 1000, now: time.now});
    breaker.onFailure();
    breaker.onFailure();
    time.advance(1001);
    breaker.onFailure();
    expect(breaker.state()).toBe('closed');
    breaker.onFailure();
    breaker.onFailure();
    expect(breaker.state()).toBe('open');
    expect(breaker.canPass()).toBe(false);
  });

  it('lets one probe pass after the cooldown, and closes when it works', () => {
    const time = clock();
    const breaker = createCircuitBreaker({failureThreshold: 1, cooldownMs: 500, now: time.now});
    breaker.onFailure();
    time.advance(500);
    expect(breaker.state()).toBe('half-open');
    expect(breaker.canPass()).toBe(true);
    expect(breaker.canPass()).toBe(false);
    breaker.onSuccess();
    expect(breaker.state()).toBe('closed');
    expect(breaker.canPass()).toBe(true);
  });

  it('opens again when the probe fails', () => {
    const time = clock();
    const breaker = createCircuitBreaker({failureThreshold: 1, cooldownMs: 500, now: time.now});
    breaker.onFailure();
    time.advance(500);
    breaker.canPass();
    breaker.onFailure();
    expect(breaker.state()).toBe('open');
    time.advance(500);
    expect(breaker.canPass()).toBe(true);
  });
});

describe('provider guard', () => {
  const make = (
    options: Partial<Parameters<typeof createProviderGuard>[0]> = {},
    time = clock(),
  ) => ({
    time,
    guard: createProviderGuard({
      provider: 'p',
      cache: createMemoryCache(time.now),
      log: silentLogger,
      rate: {capacity: 100, perSecond: 100},
      now: time.now,
      ...options,
    }),
  });
  const policy = {key: 'k', freshMs: 1000, staleMs: 5000};

  it('serves a fresh value with no request', async () => {
    const {guard} = make();
    let calls = 0;
    const load = async () => ++calls;
    expect(await guard.cached(policy, load)).toEqual({value: 1, from: 'network'});
    expect(await guard.cached(policy, load)).toEqual({value: 1, from: 'fresh'});
    expect(calls).toBe(1);
  });

  it('serves a stale value and reads a new one in the background', async () => {
    const {guard, time} = make();
    let calls = 0;
    const load = async () => ++calls;
    await guard.cached(policy, load);
    time.advance(1500);
    expect(await guard.cached(policy, load)).toEqual({value: 1, from: 'stale'});
    await new Promise(resolve => setTimeout(resolve, 5));
    expect(await guard.cached(policy, load)).toEqual({value: 2, from: 'fresh'});
  });

  it('serves the stale value when the provider fails', async () => {
    const {guard, time} = make();
    await guard.cached(policy, async () => 'old');
    time.advance(1500);
    const result = await guard.cached(policy, async () => {
      throw serverError();
    });
    expect(result).toEqual({value: 'old', from: 'stale'});
  });

  it('rejects when the provider fails and the stale time is over', async () => {
    const {guard, time} = make();
    await guard.cached(policy, async () => 'old');
    time.advance(6001);
    await expect(
      guard.cached(policy, async () => {
        throw serverError();
      }),
    ).rejects.toMatchObject({reason: 'http', status: 500});
  });

  it('makes one request for callers that ask at the same time', async () => {
    const {guard} = make();
    let calls = 0;
    const load = async () => {
      calls += 1;
      await new Promise(resolve => setTimeout(resolve, 10));
      return 'v';
    };
    const results = await Promise.all([1, 2, 3].map(() => guard.cached(policy, load)));
    expect(results.map(result => result.value)).toEqual(['v', 'v', 'v']);
    expect(calls).toBe(1);
  });

  it('opens the circuit after 5 failures and makes no more requests', async () => {
    const {guard} = make();
    let calls = 0;
    const fail = async () => {
      calls += 1;
      throw serverError();
    };
    for (let index = 0; index < 5; index++) {
      await expect(guard.call(fail)).rejects.toMatchObject({reason: 'http'});
    }
    await expect(guard.call(fail)).rejects.toMatchObject({reason: 'circuit-open'});
    expect(calls).toBe(5);
    expect(guard.breaker.state()).toBe('open');
  });

  it('does not count a 404 as a failure of the provider', async () => {
    const {guard} = make();
    for (let index = 0; index < 10; index++) {
      await expect(
        guard.call(async () => {
          throw new ProviderError('p', 'http', 'HTTP 404', 404);
        }),
      ).rejects.toMatchObject({status: 404});
    }
    expect(guard.breaker.state()).toBe('closed');
  });

  it('fails a request of a user at once when the rate limit is reached', async () => {
    const {guard} = make({rate: {capacity: 1, perSecond: 1}});
    await guard.call(async () => 1);
    await expect(guard.call(async () => 2)).rejects.toMatchObject({reason: 'rate-limited'});
    expect(guard.breaker.state()).toBe('closed');
  });

  it('makes a job in the background wait for the rate limit', async () => {
    const time = clock();
    const sleeps: number[] = [];
    const {guard} = make(
      {
        rate: {capacity: 1, perSecond: 2},
        sleep: async ms => {
          sleeps.push(ms);
          time.advance(ms);
        },
      },
      time,
    );
    await guard.call(async () => 1);
    expect(await runPatient(() => guard.call(async () => 2))).toBe(2);
    expect(sleeps).toEqual([500]);
  });

  it('stops at the quota of the period and starts again in the next period', async () => {
    const day = 24 * 60 * 60 * 1000;
    const {guard, time} = make({quota: {limit: 2, period: 'day'}}, clock(Date.UTC(2027, 0, 1, 12)));
    await guard.call(async () => 1);
    await guard.call(async () => 2);
    await expect(guard.call(async () => 3)).rejects.toMatchObject({reason: 'quota'});
    time.advance(day);
    expect(await guard.call(async () => 4)).toBe(4);
  });

  it('lets a new probe pass when the rate limit stopped the last one', async () => {
    const time = clock();
    const {guard} = make({rate: {capacity: 5, perSecond: 0.001}, breaker: {cooldownMs: 100}}, time);
    for (let index = 0; index < 5; index++) {
      await expect(
        guard.call(async () => {
          throw serverError();
        }),
      ).rejects.toBeDefined();
    }
    time.advance(100);
    // No token is left, so the probe does not start.
    await expect(guard.call(async () => 1)).rejects.toMatchObject({reason: 'rate-limited'});
    time.advance(1_000_000);
    expect(await guard.call(async () => 'probe')).toBe('probe');
    expect(guard.breaker.state()).toBe('closed');
  });
});
