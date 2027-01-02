import {createHash} from 'node:crypto';
import type {Adapters} from './adapters/registry';
import {Cache, readJson} from './cache/cache';
import type {Logger} from './log';

const VECTOR_TTL_MS = 24 * 60 * 60 * 1000;

export type TextEmbedder = (text: string) => Promise<number[]>;

// The vector of a short text of a user: a query, a question, a set of
// vibes. The same text gives the same vector, so it is kept for a day.
export const createTextEmbedder =
  (deps: {cache: Cache; adapters: Adapters; log: Logger}): TextEmbedder =>
  async text => {
    const model = deps.adapters.embeddings.model;
    const key = `vec:${model}:${createHash('sha1').update(text).digest('hex')}`;
    const cached = await readJson<number[]>(deps.cache, deps.log, key);
    if (cached !== null) {
      return cached;
    }
    const [vector] = await deps.adapters.embeddings.embed([text]);
    if (!vector) {
      throw new Error('no vector');
    }
    deps.cache.set(key, JSON.stringify(vector), VECTOR_TTL_MS).catch(() => undefined);
    return vector;
  };
