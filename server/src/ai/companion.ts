import {COMPANION_QUESTION_MAX} from '@cinema/contracts';
import type {CompanionInfo, CompanionRefusal, ServerEvent} from '@cinema/contracts';
import {readJsonObject} from '../adapters/llm';
import type {Adapters} from '../adapters/registry';
import type {Cache} from '../cache/cache';
import {Db, toVector} from '../db/db';
import {getRecap, recordLlmUsage} from '../db/repo';
import type {PostCredits} from '../domain/credits';
import type {TextEmbedder} from '../embedText';
import type {Logger} from '../log';
import {RECAP_LOCALE} from '../pipeline/enrich';

export const COMPANION_TURNS_PER_DAY = 30;
export const COMPANION_TIMEOUT_MS = 8000;
const CHUNKS = 4;
const MAX_SENTENCES = 5;

const SYSTEM =
  'You answer a question about one movie. Use only the texts in `chunks`. Each sentence of the ' +
  'answer must name, in `cites`, the ids of the chunks that it comes from. If the chunks do not ' +
  'answer the question, give no sentence. At most 5 sentences. Answer with one JSON object and ' +
  'no other text: {"sentences": [{"text": "text", "cites": [1]}]}.';

interface Chunk {
  id: number;
  body: string;
  source_url: string;
  spoiler: boolean;
}

export interface CompanionAsk {
  askId: string;
  tmdbId: number;
  mode: 'pre' | 'post';
  question: string;
  seen: boolean;
}

export interface CompanionService {
  info: (tmdbId: number) => Promise<CompanionInfo>;
  // Sends the answer as events: one for each sentence, then the end.
  ask: (
    principalId: string,
    ask: CompanionAsk,
    send: (event: ServerEvent) => void,
  ) => Promise<void>;
  cancel: (principalId: string, askId: string) => void;
}

// Keeps the sentences of the model that cite a chunk that the server gave.
// A sentence with no valid citation goes: the answer must be traceable.
export const keepGrounded = (
  answer: unknown,
  chunkIds: Set<number>,
): {text: string; cites: number[]}[] => {
  const sentences = (answer as {sentences?: unknown} | null)?.sentences;
  if (!Array.isArray(sentences)) {
    return [];
  }
  const kept: {text: string; cites: number[]}[] = [];
  sentences.forEach(item => {
    const {text, cites} = (item ?? {}) as {text?: unknown; cites?: unknown};
    const body = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
    const valid = (Array.isArray(cites) ? cites : []).filter(
      (id): id is number => typeof id === 'number' && chunkIds.has(id),
    );
    if (body.length > 0 && body.length <= 400 && valid.length > 0) {
      kept.push({text: body, cites: [...new Set(valid)]});
    }
  });
  return kept.slice(0, MAX_SENTENCES);
};

export const createCompanionService = (deps: {
  db: Db;
  cache: Cache;
  adapters: Adapters;
  embed: TextEmbedder;
  log: Logger;
  now?: () => number;
}): CompanionService => {
  const {db, cache, adapters, log} = deps;
  const now = deps.now ?? Date.now;
  const cancelled = new Set<string>();

  return {
    info: async tmdbId => {
      const [movie] = await db.query<{
        post_credits: PostCredits;
        pee_breaks: unknown;
        chunks: number | string;
      }>(
        `SELECT m.post_credits, m.pee_breaks,
                (SELECT count(*) FROM companion_chunks c WHERE c.tmdb_id = m.tmdb_id) AS chunks
         FROM movies_enriched m WHERE m.tmdb_id = $1 AND m.enriched_at IS NOT NULL`,
        [tmdbId],
      );
      const recap = await getRecap(db, tmdbId, RECAP_LOCALE);
      return {
        tmdbId,
        recap: recap ? {body: recap.body, sources: recap.sources} : null,
        postCredits: movie?.post_credits ?? 'unknown',
        // No provider gives scene times, so the field is always null.
        peeBreaks: null,
        canAnswer: Number(movie?.chunks ?? 0) > 0,
        degraded: movie ? [] : ['enrichment'],
      };
    },

    cancel: (principalId, askId) => {
      cancelled.add(`${principalId}/${askId}`);
    },

    ask: async (principalId, {askId, tmdbId, mode, question, seen}, send) => {
      const key = `${principalId}/${askId}`;
      const refuse = (reason: CompanionRefusal) => send({type: 'companion.refused', askId, reason});
      const text = question.replace(/\s+/g, ' ').trim();
      if (text.length < 2 || text.length > COMPANION_QUESTION_MAX) {
        return refuse('unsafe_input');
      }
      // The gate comes before each read: with no confirmation, no text with
      // a spoiler leaves the database.
      if (mode === 'post' && !seen) {
        return refuse('spoiler_gate');
      }
      try {
        const day = new Date(now()).toISOString().slice(0, 10);
        const used = await cache.incr(
          `budget:companion:${principalId}:${day}`,
          1,
          36 * 60 * 60 * 1000,
        );
        if (used > COMPANION_TURNS_PER_DAY) {
          return refuse('budget');
        }
      } catch (error) {
        log.warn('companion budget not counted', {error: String(error)});
        return refuse('budget');
      }

      let chunks: Chunk[] = [];
      try {
        const vector = await deps.embed(text);
        chunks = await db.query<Chunk>(
          `SELECT id::int AS id, body, source_url, spoiler FROM companion_chunks
           WHERE tmdb_id = $1 AND ($2 OR NOT spoiler)
           ORDER BY embedding <=> $3::vector, id LIMIT ${CHUNKS}`,
          [tmdbId, mode === 'post', toVector(vector)],
        );
      } catch (error) {
        log.warn('companion texts not read', {error: String(error)});
      }
      if (chunks.length === 0) {
        return refuse('no_grounding');
      }
      const byId = new Map(chunks.map(chunk => [chunk.id, chunk]));

      let sentences: {text: string; cites: number[]}[] = [];
      let fallback = false;
      const startedAt = now();
      try {
        const result = await adapters.llm.complete({
          task: 'companion_answer',
          system: SYSTEM,
          input: {question: text, chunks: chunks.map(chunk => ({id: chunk.id, text: chunk.body}))},
          maxTokens: 500,
          timeoutMs: COMPANION_TIMEOUT_MS,
        });
        await recordLlmUsage(db, {feature: 'companion', principalId, outcome: 'ok', ...result});
        sentences = keepGrounded(readJsonObject(result.text), new Set(byId.keys()));
        if (sentences.length === 0) {
          return refuse('no_grounding');
        }
      } catch (error) {
        // The model did not answer: the user gets the stored text that is
        // nearest to the question, as it is.
        log.warn('companion fell back to the stored text', {error: String(error)});
        await recordLlmUsage(db, {
          feature: 'companion',
          principalId,
          model: adapters.llm.model,
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: now() - startedAt,
          outcome: 'fallback',
        }).catch(() => undefined);
        const first = chunks[0]!;
        sentences = [{text: first.body, cites: [first.id]}];
        fallback = true;
      }

      const cited = new Set<number>();
      for (const sentence of sentences) {
        if (cancelled.has(key)) {
          cancelled.delete(key);
          return;
        }
        sentence.cites.forEach(id => cited.add(id));
        send({type: 'companion.delta', askId, text: sentence.text});
      }
      cancelled.delete(key);
      send({
        type: 'companion.done',
        askId,
        citations: [...new Set([...cited].map(id => byId.get(id)!.source_url))],
        fallback,
      });
    },
  };
};
