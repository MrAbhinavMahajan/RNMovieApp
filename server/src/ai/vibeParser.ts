import {MOOD_NAMES, z} from '@cinema/contracts';
import type {VibeFilters, VibeParsed} from '@cinema/contracts';
import {createHash} from 'node:crypto';
import type {Adapters} from '../adapters/registry';
import type {Cache} from '../cache/cache';
import type {Db} from '../db/db';
import {recordLlmUsage} from '../db/repo';
import {TROPE_VOCABULARY, keepKnownTropes} from '../domain/tropes';
import {isMood, parseVibeRules} from '../domain/vibeRules';
import type {Logger} from '../log';

// The parses with the model that one principal gets in one day. After
// that, the rules parse the queries.
export const VIBE_PARSES_PER_DAY = 20;
export const VIBE_PARSE_TIMEOUT_MS = 1500;
const PARSE_TTL_MS = 24 * 60 * 60 * 1000;
const BUDGET_TTL_MS = 36 * 60 * 60 * 1000;

const SYSTEM =
  'You read a search query for movies and fill the tool `set_search`. Put in the fields only what ' +
  'the query says. Leave a field out when the query does not say it. `semanticText` is the part ' +
  'of the query that describes the feel, the story or the style, in the words of the query, with ' +
  'the parts that became filters taken out. `tropes` has tags of the given vocabulary only.';

const TOOL = {
  name: 'set_search',
  description: 'Sets the filters and the descriptive text of a movie search.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      runtimeMinMin: {type: 'integer', description: 'The shortest runtime, in minutes.'},
      runtimeMaxMin: {type: 'integer', description: 'The longest runtime, in minutes.'},
      yearFrom: {type: 'integer'},
      yearTo: {type: 'integer'},
      languages: {type: 'array', items: {type: 'string', description: 'ISO 639-1 code'}},
      availability: {type: 'string', enum: ['any', 'streaming', 'theatres']},
      providerNames: {
        type: 'array',
        items: {type: 'string', description: 'A streaming service, in lower case: netflix'},
      },
      region: {type: 'string', description: 'ISO 3166-1 code of two letters'},
      mood: {type: 'string', enum: [...MOOD_NAMES], description: 'The visual mood, if named.'},
      tropes: {type: 'array', items: {type: 'string'}},
      semanticText: {type: 'string'},
    },
    required: ['semanticText'],
  },
};

// A field of the model that is not valid becomes null, and the other
// fields stay.
const number = z.number().finite().nullish().catch(null);
const texts = z.array(z.string()).nullish().catch(null);
const RawSchema = z.object({
  runtimeMinMin: number,
  runtimeMaxMin: number,
  yearFrom: number,
  yearTo: number,
  languages: texts,
  availability: z.enum(['any', 'streaming', 'theatres']).nullish().catch(null),
  providerNames: texts,
  region: z.string().nullish().catch(null),
  mood: z.string().nullish().catch(null),
  tropes: texts,
  semanticText: z.string().nullish().catch(null),
});

const inRange = (value: number | null | undefined, min: number, max: number): number | null =>
  typeof value === 'number' && value >= min && value <= max ? Math.round(value) : null;

// Makes the answer of the model safe: each value has its limits, and a
// region, a mood or a trope that the server does not know goes.
export const sanitizeModelParse = (
  input: unknown,
  query: string,
  defaultRegion: string,
  regions: string[],
  currentYear: number,
): Omit<VibeParsed, 'parser'> => {
  if (typeof input !== 'object' || input === null) {
    throw new Error('the tool input is not an object');
  }
  const raw = RawSchema.parse(input);
  const rules = parseVibeRules(query, defaultRegion, currentYear);
  let runtimeMinMin = inRange(raw.runtimeMinMin, 30, 400);
  let runtimeMaxMin = inRange(raw.runtimeMaxMin, 30, 400);
  if (runtimeMinMin !== null && runtimeMaxMin !== null && runtimeMinMin > runtimeMaxMin) {
    [runtimeMinMin, runtimeMaxMin] = [runtimeMaxMin, runtimeMinMin];
  }
  let yearFrom = inRange(raw.yearFrom, 1880, currentYear + 2);
  let yearTo = inRange(raw.yearTo, 1880, currentYear + 2);
  if (yearFrom !== null && yearTo !== null && yearFrom > yearTo) {
    [yearFrom, yearTo] = [yearTo, yearFrom];
  }
  const region = (raw.region ?? '').toUpperCase();
  const providerNames = [
    ...new Set(
      (raw.providerNames ?? [])
        .map(name => name.trim().toLowerCase())
        .filter(name => name.length >= 2 && name.length <= 40),
    ),
  ].slice(0, 5);
  const filters: VibeFilters = {
    runtimeMinMin,
    runtimeMaxMin,
    yearFrom,
    yearTo,
    languages: [...new Set((raw.languages ?? []).map(code => code.trim().toLowerCase()))]
      .filter(code => /^[a-z]{2}$/.test(code))
      .slice(0, 8),
    availability: raw.availability ?? (providerNames.length > 0 ? 'streaming' : 'any'),
    providerNames,
    region: regions.includes(region) ? region : defaultRegion,
    mood: isMood(raw.mood) ? raw.mood : null,
  };
  const semanticText = (raw.semanticText ?? rules.semanticText).trim().slice(0, 300);
  return {filters, semanticText, tropes: keepKnownTropes(raw.tropes ?? rules.tropes)};
};

export interface VibeParser {
  parse: (query: string, region: string, principalId: string) => Promise<VibeParsed>;
}

export const createVibeParser = (deps: {
  db: Db;
  cache: Cache;
  adapters: Adapters;
  regions: string[];
  log: Logger;
  now?: () => number;
}): VibeParser => {
  const {db, cache, adapters, log} = deps;
  const now = deps.now ?? Date.now;
  return {
    parse: async (query, region, principalId) => {
      const normal = query.trim().toLowerCase().replace(/\s+/g, ' ');
      const currentYear = new Date(now()).getUTCFullYear();
      const key = `vibe:parse:${createHash('sha1').update(`${region}|${normal}`).digest('hex')}`;
      const rules = (): VibeParsed => ({
        ...parseVibeRules(normal, region, currentYear),
        parser: 'rules',
      });
      try {
        const cached = await cache.get(key);
        if (cached !== null) {
          return JSON.parse(cached) as VibeParsed;
        }
        const day = new Date(now()).toISOString().slice(0, 10);
        const used = await cache.incr(`budget:vibe:${principalId}:${day}`, 1, BUDGET_TTL_MS);
        if (used > VIBE_PARSES_PER_DAY) {
          return rules();
        }
      } catch (error) {
        // With no cache, the budget cannot be counted, so the model does not run.
        log.warn('vibe parse cache failed', {error: String(error)});
        return rules();
      }
      const startedAt = now();
      try {
        const result = await adapters.llm.complete({
          task: 'vibe_parse',
          system: SYSTEM,
          input: {query: normal, defaultRegion: region, vocabulary: TROPE_VOCABULARY},
          maxTokens: 300,
          timeoutMs: VIBE_PARSE_TIMEOUT_MS,
          tool: TOOL,
        });
        const parsed: VibeParsed = {
          ...sanitizeModelParse(result.toolInput, normal, region, deps.regions, currentYear),
          parser: 'llm',
        };
        await recordLlmUsage(db, {feature: 'vibe_parse', principalId, outcome: 'ok', ...result});
        await cache.set(key, JSON.stringify(parsed), PARSE_TTL_MS);
        return parsed;
      } catch (error) {
        log.warn('vibe parse fell back to the rules', {error: String(error)});
        await recordLlmUsage(db, {
          feature: 'vibe_parse',
          principalId,
          model: adapters.llm.model,
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: now() - startedAt,
          outcome: 'fallback',
        }).catch(() => undefined);
        return rules();
      }
    },
  };
};
