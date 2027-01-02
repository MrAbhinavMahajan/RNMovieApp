import {spawn, spawnSync} from 'node:child_process';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {Cache, createMemoryCache, createRedisCache} from '../src/cache/cache';
import {silentLogger} from '../src/log';
import {createProviderGuard} from '../src/resilience/guard';

const contract = (name: string, make: () => Cache, wait: (ms: number) => Promise<void>) =>
  describe(name, () => {
    let cache: Cache;
    beforeAll(() => {
      cache = make();
    });
    afterAll(() => cache.close());

    it('keeps a value until its time ends', async () => {
      await cache.set('a', '1', 80);
      expect(await cache.get('a')).toBe('1');
      await wait(120);
      expect(await cache.get('a')).toBeNull();
      expect(await cache.get('missing')).toBeNull();
    });

    it('deletes a value', async () => {
      await cache.set('b', '1', 10_000);
      await cache.del('b');
      expect(await cache.get('b')).toBeNull();
    });

    it('counts, and starts the time limit at the first call', async () => {
      expect(await cache.incr('n', 1, 80)).toBe(1);
      expect(await cache.incr('n', 2, 80)).toBe(3);
      await wait(120);
      expect(await cache.incr('n', 1, 80)).toBe(1);
    });

    it('works as the cache of a provider guard', async () => {
      const guard = createProviderGuard({
        provider: `p-${name}`,
        cache,
        log: silentLogger,
        rate: {capacity: 10, perSecond: 10},
      });
      const policy = {key: 'k', freshMs: 10_000, staleMs: 10_000};
      expect(await guard.cached(policy, async () => ({title: 'x'}))).toEqual({
        value: {title: 'x'},
        from: 'network',
      });
      expect(await guard.cached(policy, async () => ({title: 'y'}))).toEqual({
        value: {title: 'x'},
        from: 'fresh',
      });
    });
  });

{
  let time = 0;
  contract(
    'memory cache',
    () => createMemoryCache(() => time),
    async ms => {
      time += ms;
    },
  );
}

// The Redis tests run when a redis-server is on the machine.
const hasRedis = spawnSync('redis-server', ['--version']).status === 0;
const PORT = 16379;
describe.skipIf(!hasRedis)('redis', () => {
  let server: ReturnType<typeof spawn>;
  beforeAll(async () => {
    server = spawn('redis-server', ['--port', String(PORT), '--save', '', '--appendonly', 'no'], {
      stdio: 'ignore',
    });
    await new Promise(resolve => setTimeout(resolve, 500));
  });
  afterAll(() => {
    server.kill();
  });
  contract(
    'redis cache',
    () => createRedisCache(`redis://127.0.0.1:${PORT}`),
    ms => new Promise(resolve => setTimeout(resolve, ms)),
  );
});
