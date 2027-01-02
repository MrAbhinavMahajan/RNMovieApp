import {EnrichResult, PipelineDeps, enrichMovie} from './enrich';

export interface RunOptions {
  // Movie ids. Without them, the ids come from the lists of TMDB.
  ids?: number[];
  limit?: number;
  force?: boolean;
  concurrency?: number;
}

export interface RunSummary {
  discovered: number;
  enriched: number;
  skipped: number;
  failed: {tmdbId: number; error: string}[];
  degraded: Record<string, number>;
}

const LISTS = ['trending', 'now_playing', 'upcoming'] as const;

export const discoverIds = async (deps: PipelineDeps): Promise<number[]> => {
  const ids = new Set<number>();
  for (const list of LISTS) {
    try {
      (await deps.adapters.tmdb.listIds(list)).forEach(id => ids.add(id));
    } catch (error) {
      deps.log.warn('list not read', {list, error: String(error)});
    }
  }
  return [...ids];
};

// Enriches the movies. One movie that fails does not stop the others.
export const runPipeline = async (
  deps: PipelineDeps,
  {ids, limit, force = false, concurrency = 3}: RunOptions = {},
): Promise<RunSummary> => {
  const all = ids ?? (await discoverIds(deps));
  const queue = limit === undefined ? all : all.slice(0, limit);
  const summary: RunSummary = {
    discovered: queue.length,
    enriched: 0,
    skipped: 0,
    failed: [],
    degraded: {},
  };
  let next = 0;
  const record = (result: EnrichResult) => {
    summary[result.outcome] += 1;
    result.degraded.forEach(name => {
      summary.degraded[name] = (summary.degraded[name] ?? 0) + 1;
    });
  };
  const worker = async (): Promise<void> => {
    while (next < queue.length) {
      const tmdbId = queue[next++]!;
      try {
        record(await enrichMovie(deps, tmdbId, {force}));
      } catch (error) {
        summary.failed.push({tmdbId, error: String(error)});
        deps.log.error('movie not enriched', {tmdbId, error: String(error)});
      }
    }
  };
  await Promise.all(Array.from({length: Math.max(1, concurrency)}, worker));
  return summary;
};
