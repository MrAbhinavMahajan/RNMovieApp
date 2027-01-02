import type {Cache} from '../cache/cache';
import type {Logger} from '../log';
import {BreakerOptions, CircuitBreaker, createCircuitBreaker} from './circuitBreaker';
import {ProviderError} from './errors';
import {isPatient} from './patience';
import {TokenBucket, createTokenBucket} from './tokenBucket';

export interface GuardOptions {
  provider: string;
  cache: Cache;
  log: Logger;
  // The requests that the provider allows: a burst, and a rate per second.
  rate: {capacity: number; perSecond: number};
  // A limit for a calendar period, such as 1,000 requests each day.
  quota?: {limit: number; period: 'day' | 'month'};
  breaker?: BreakerOptions;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export interface CachePolicy {
  key: string;
  // The value is served with no request for this time.
  freshMs: number;
  // After `freshMs` and for this time, the value is served and a request
  // in the background reads a new one. It is also served when the provider
  // fails.
  staleMs: number;
}

export interface Guarded<T> {
  value: T;
  from: 'network' | 'fresh' | 'stale';
}

export interface ProviderGuard {
  provider: string;
  breaker: CircuitBreaker;
  // Runs `load` with the rate limit, the quota and the circuit breaker.
  call: <T>(load: () => Promise<T>) => Promise<T>;
  // The same, with stale-while-revalidate caching.
  cached: <T>(policy: CachePolicy, load: () => Promise<T>) => Promise<Guarded<T>>;
}

interface Envelope<T> {
  value: T;
  freshUntil: number;
  staleUntil: number;
}

const periodKey = (period: 'day' | 'month', time: number): string =>
  new Date(time).toISOString().slice(0, period === 'day' ? 10 : 7);

// The longest time that a job in the background waits for the rate limit.
const MAX_WAIT_MS = 60_000;

const PERIOD_MS = {day: 36 * 60 * 60 * 1000, month: 32 * 24 * 60 * 60 * 1000};

export const createProviderGuard = ({
  provider,
  cache,
  log,
  rate,
  quota,
  breaker: breakerOptions,
  now = Date.now,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
}: GuardOptions): ProviderGuard => {
  const bucket: TokenBucket = createTokenBucket(rate.capacity, rate.perSecond, now);
  const breaker = createCircuitBreaker({...breakerOptions, now});
  const inFlight = new Map<string, Promise<unknown>>();

  const call = async <T>(load: () => Promise<T>): Promise<T> => {
    if (breaker.state() === 'open') {
      throw new ProviderError(provider, 'circuit-open', 'the circuit is open');
    }
    // The provider did not fail, so the breaker does not count this.
    let waitedMs = 0;
    while (!bucket.tryTake()) {
      const waitMs = bucket.msUntilToken();
      if (!isPatient() || waitedMs + waitMs > MAX_WAIT_MS) {
        throw new ProviderError(provider, 'rate-limited', 'the rate limit of the server');
      }
      await sleep(Math.max(1, waitMs));
      waitedMs += waitMs;
    }
    if (quota) {
      const used = await cache.incr(
        `quota:${provider}:${periodKey(quota.period, now())}`,
        1,
        PERIOD_MS[quota.period],
      );
      if (used > quota.limit) {
        throw new ProviderError(provider, 'quota', `the ${quota.period} quota is used`);
      }
    }
    // The last check, so a probe that the limits stop does not hold the
    // one place of the half-open state.
    if (!breaker.canPass()) {
      throw new ProviderError(provider, 'circuit-open', 'the circuit is open');
    }
    try {
      const value = await load();
      breaker.onSuccess();
      return value;
    } catch (error) {
      // A 4xx response is an answer of a provider that works.
      if (error instanceof ProviderError && !error.retryable) {
        breaker.onSuccess();
      } else {
        breaker.onFailure();
      }
      throw error;
    }
  };

  const cached = async <T>(
    {key, freshMs, staleMs}: CachePolicy,
    load: () => Promise<T>,
  ): Promise<Guarded<T>> => {
    const cacheKey = `prov:${provider}:${key}`;
    const read = async (): Promise<Envelope<T> | null> => {
      try {
        const raw = await cache.get(cacheKey);
        return raw === null ? null : (JSON.parse(raw) as Envelope<T>);
      } catch (error) {
        // A cache that fails must not fail the request.
        log.warn('cache read failed', {provider, error: String(error)});
        return null;
      }
    };
    // One request for one key, also when many callers ask at one time.
    const refresh = (): Promise<T> => {
      const running = inFlight.get(cacheKey) as Promise<T> | undefined;
      if (running) {
        return running;
      }
      const started = call(load)
        .then(async value => {
          const time = now();
          const envelope: Envelope<T> = {
            value,
            freshUntil: time + freshMs,
            staleUntil: time + freshMs + staleMs,
          };
          try {
            await cache.set(cacheKey, JSON.stringify(envelope), freshMs + staleMs);
          } catch (error) {
            log.warn('cache write failed', {provider, error: String(error)});
          }
          return value;
        })
        .finally(() => inFlight.delete(cacheKey));
      inFlight.set(cacheKey, started);
      return started;
    };

    const envelope = await read();
    const time = now();
    if (envelope && time < envelope.freshUntil) {
      return {value: envelope.value, from: 'fresh'};
    }
    if (envelope && time < envelope.staleUntil) {
      refresh().catch(error =>
        log.warn('background refresh failed', {provider, key, error: String(error)}),
      );
      return {value: envelope.value, from: 'stale'};
    }
    return {value: await refresh(), from: 'network'};
  };

  return {provider, breaker, call, cached};
};
