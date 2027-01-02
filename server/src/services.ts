import type {EnrichedMovie} from '@cinema/contracts';
import type {Adapters} from './adapters/registry';
import type {Cache} from './cache/cache';
import type {Db} from './db/db';
import * as repo from './db/repo';
import type {Logger} from './log';
import {PipelineDeps, enrichMovie} from './pipeline/enrich';

const READ_MODEL_TTL_MS = 6 * 60 * 60 * 1000;
const DEGRADED_TTL_MS = 5 * 60 * 1000;
const RETRY_COOLDOWN_MS = 30 * 60 * 1000;

export interface Services {
  // The read model of the movie page. For a movie that the pipeline did not
  // see, it starts the enrichment and answers 'pending'.
  enrichedMovie: (tmdbId: number, region: string) => Promise<EnrichedMovie>;
  // Resolves when no enrichment is in progress. For tests and for shutdown.
  idle: () => Promise<void>;
}

const pendingMovie = (tmdbId: number): EnrichedMovie => ({
  tmdbId,
  status: 'pending',
  title: null,
  runtimeMin: null,
  microTropes: [],
  ratings: null,
  divergenceScore: null,
  postCredits: 'unknown',
  palette: null,
  providers: [],
  hasRecap: false,
  attribution: [repo.ATTRIBUTION.tmdb],
  degraded: ['enrichment'],
});

export const createServices = (deps: {
  db: Db;
  cache: Cache;
  adapters: Adapters;
  regions: string[];
  log: Logger;
}): Services => {
  const {db, cache, log} = deps;
  const pipeline: PipelineDeps = {
    db,
    adapters: deps.adapters,
    regions: deps.regions,
    log,
  };
  // One enrichment for one movie, also when many users open its page.
  const running = new Map<number, Promise<void>>();
  const keyOf = (tmdbId: number, region: string) => `movie:${tmdbId}:enriched:${region}`;
  const cooldownKey = (tmdbId: number) => `enrich:cooldown:${tmdbId}`;

  const startEnrichment = (tmdbId: number): void => {
    if (running.has(tmdbId)) {
      return;
    }
    const job = (async () => {
      // A movie that failed, or that has a step that failed, gets its next
      // try after this time, and not at each view of its page.
      if ((await cache.get(cooldownKey(tmdbId))) !== null) {
        return;
      }
      await cache.set(cooldownKey(tmdbId), '1', RETRY_COOLDOWN_MS);
      try {
        await enrichMovie(pipeline, tmdbId);
        await Promise.all(deps.regions.map(region => cache.del(keyOf(tmdbId, region))));
      } catch (error) {
        log.warn('on-demand enrichment failed', {tmdbId, error: String(error)});
      }
    })()
      .catch(error => log.error('enrichment job failed', {tmdbId, error: String(error)}))
      .finally(() => running.delete(tmdbId));
    running.set(tmdbId, job);
  };

  return {
    enrichedMovie: async (tmdbId, region) => {
      const key = keyOf(tmdbId, region);
      try {
        const cached = await cache.get(key);
        if (cached !== null) {
          return JSON.parse(cached) as EnrichedMovie;
        }
      } catch (error) {
        log.warn('cache read failed', {key, error: String(error)});
      }
      const movie = await repo.getEnrichedMovie(db, tmdbId, region);
      if (movie === null) {
        startEnrichment(tmdbId);
        return pendingMovie(tmdbId);
      }
      if (movie.degraded.length > 0) {
        // The steps that failed get a new try, and this answer has a short life.
        startEnrichment(tmdbId);
      }
      try {
        await cache.set(
          key,
          JSON.stringify(movie),
          movie.degraded.length > 0 ? DEGRADED_TTL_MS : READ_MODEL_TTL_MS,
        );
      } catch (error) {
        log.warn('cache write failed', {key, error: String(error)});
      }
      return movie;
    },
    idle: async () => {
      while (running.size > 0) {
        await Promise.all([...running.values()]);
      }
    },
  };
};
