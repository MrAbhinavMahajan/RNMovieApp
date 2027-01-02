import {z} from '@cinema/contracts';
import {ProviderError} from '../resilience/errors';
import type {ProviderGuard} from '../resilience/guard';
import {fetchJson, parseWith} from './http';

const PROVIDER = 'embeddings';
export const MOCK_EMBEDDINGS_BASE = 'https://embeddings.mock.invalid/v1';

// The shape of POST /embeddings that OpenAI defined and many providers
// accept. The provider is not selected (decision 7 of the design).
const ResponseSchema = z.object({
  data: z.array(z.object({index: z.number().int(), embedding: z.array(z.number())})),
});

export interface EmbeddingsAdapter {
  model: string;
  dimension: number;
  embed: (texts: string[]) => Promise<number[][]>;
}

export const createEmbeddingsAdapter = (
  guard: ProviderGuard,
  options: {baseUrl: string; apiKey: string; model: string; dimension: number},
): EmbeddingsAdapter => ({
  model: options.model,
  dimension: options.dimension,
  embed: texts =>
    texts.length === 0
      ? Promise.resolve([])
      : guard.call(async () => {
          const response = parseWith(
            PROVIDER,
            ResponseSchema,
            await fetchJson(`${options.baseUrl}/embeddings`, {
              provider: PROVIDER,
              method: 'POST',
              headers: {Authorization: `Bearer ${options.apiKey}`},
              body: {model: options.model, input: texts, dimensions: options.dimension},
            }),
          );
          const vectors = [...response.data]
            .sort((a, b) => a.index - b.index)
            .map(item => item.embedding);
          if (
            vectors.length !== texts.length ||
            vectors.some(vector => vector.length !== options.dimension)
          ) {
            // The column of the database has a fixed dimension.
            throw new ProviderError(
              PROVIDER,
              'schema',
              `expected ${texts.length} vectors of ${options.dimension} numbers`,
            );
          }
          return vectors;
        }),
});

// An embedding with no model: each word adds to one position that its hash
// selects, and the vector has length 1. Texts that share words are near.
// It is for development and tests, and not for a search of real quality.
export const hashEmbedding = (text: string, dimension: number): number[] => {
  const vector = new Array<number>(dimension).fill(0);
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  words.forEach(word => {
    let hash = 2166136261;
    for (let index = 0; index < word.length; index++) {
      hash = Math.imul(hash ^ word.charCodeAt(index), 16777619) >>> 0;
    }
    const at = hash % dimension;
    vector[at] = (vector[at] ?? 0) + ((hash >>> 16) % 2 === 0 ? 1 : -1);
  });
  const length = Math.hypot(...vector);
  if (length === 0) {
    vector[0] = 1;
    return vector;
  }
  return vector.map(value => value / length);
};
