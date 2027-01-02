import {Redis} from 'ioredis';
import type {Logger} from '../log';

// The small part of Redis that the server needs. Values are strings.
export interface Cache {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string, ttlMs: number) => Promise<void>;
  del: (key: string) => Promise<void>;
  // Adds to a counter and returns the new value. The time limit starts at
  // the first call.
  incr: (key: string, by: number, ttlMs: number) => Promise<number>;
  close: () => Promise<void>;
}

export const createMemoryCache = (now: () => number = Date.now): Cache => {
  const entries = new Map<string, {value: string; expiresAt: number}>();
  const read = (key: string): string | null => {
    const entry = entries.get(key);
    if (!entry) {
      return null;
    }
    if (entry.expiresAt <= now()) {
      entries.delete(key);
      return null;
    }
    return entry.value;
  };
  return {
    get: async key => read(key),
    set: async (key, value, ttlMs) => {
      entries.set(key, {value, expiresAt: now() + ttlMs});
    },
    del: async key => {
      entries.delete(key);
    },
    incr: async (key, by, ttlMs) => {
      const current = read(key);
      const next = (current === null ? 0 : Number(current)) + by;
      const expiresAt = entries.get(key)?.expiresAt ?? now() + ttlMs;
      entries.set(key, {value: String(next), expiresAt});
      return next;
    },
    close: async () => {
      entries.clear();
    },
  };
};

export const createRedisCache = (url: string): Cache => {
  const redis = new Redis(url, {maxRetriesPerRequest: 2, lazyConnect: false});
  return {
    get: key => redis.get(key),
    set: async (key, value, ttlMs) => {
      await redis.set(key, value, 'PX', Math.max(1, Math.round(ttlMs)));
    },
    del: async key => {
      await redis.del(key);
    },
    incr: async (key, by, ttlMs) => {
      const next = await redis.incrby(key, by);
      if (next === by) {
        await redis.pexpire(key, Math.max(1, Math.round(ttlMs)));
      }
      return next;
    },
    close: async () => {
      await redis.quit();
    },
  };
};

// Reads a JSON value. A cache that fails must not fail the request, so a
// failure reads as null.
export const readJson = async <T>(cache: Cache, log: Logger, key: string): Promise<T | null> => {
  try {
    const cached = await cache.get(key);
    return cached === null ? null : (JSON.parse(cached) as T);
  } catch (error) {
    log.warn('cache read failed', {key, error: String(error)});
    return null;
  }
};
