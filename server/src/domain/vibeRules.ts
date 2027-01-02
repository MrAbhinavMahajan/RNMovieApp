import {MOOD_NAMES, VIBE_QUERY_MAX} from '@cinema/contracts';
import type {MoodName, VibeFilters} from '@cinema/contracts';
import {TROPE_VOCABULARY} from './tropes';

export interface RulesParse {
  filters: VibeFilters;
  semanticText: string;
  tropes: string[];
}

// The parser with no model: it reads the filters that have a fixed form, and
// the rest of the query goes to the similarity search. It is the fallback
// when the model does not answer, and it is the same for each run.

const LANGUAGES: Record<string, string> = {
  english: 'en',
  hindi: 'hi',
  tamil: 'ta',
  telugu: 'te',
  malayalam: 'ml',
  kannada: 'kn',
  bengali: 'bn',
  marathi: 'mr',
  punjabi: 'pa',
  gujarati: 'gu',
  korean: 'ko',
  japanese: 'ja',
  french: 'fr',
  spanish: 'es',
  german: 'de',
  italian: 'it',
  mandarin: 'zh',
  chinese: 'zh',
};

const REGIONS: [RegExp, string][] = [
  [/\bin (the )?(india)\b/, 'IN'],
  [/\bin (the )?(us|usa|united states|america)\b/, 'US'],
  [/\bin (the )?(uk|united kingdom|britain)\b/, 'GB'],
];

// A word of a query, and the part of the provider name that it selects.
const PROVIDERS: [RegExp, string][] = [
  [/\bnetflix\b/, 'netflix'],
  [/\b(amazon )?prime( video)?\b/, 'prime'],
  [/\b(disney\+? ?)?hotstar\b|\bjiohotstar\b/, 'hotstar'],
  [/\bdisney\+|\bdisney plus\b/, 'disney'],
  [/\bapple tv\+?/, 'apple tv'],
  [/\bjio ?cinema\b/, 'jio'],
  [/\bzee5\b/, 'zee5'],
  [/\bsony ?liv\b/, 'sony'],
  [/\bmubi\b/, 'mubi'],
];

const MOOD_WORDS: [RegExp, MoodName][] = [
  [/\bneon[- ]noir\b|\bneon[- ]lit\b/, 'neon-noir'],
  [/\bwarm pastels?\b|\bpastel\b/, 'warm-pastel'],
  [/\bblack[- ]and[- ]white\b|\bmonochrome\b|\bdesaturated\b/, 'desaturated-mono'],
  [/\bteal[- ](and[- ])?orange\b/, 'teal-orange'],
  [/\bgolden[- ]hour\b/, 'golden-hour'],
  [/\bcold steel\b|\bsteel[- ]blue\b/, 'cold-steel'],
  [/\bearthy\b|\bearth tones?\b/, 'earthy'],
  [/\bhigh[- ]key\b/, 'high-key'],
  [/\blow[- ]key\b/, 'low-key'],
];

const STREAMING = /\b(streaming|to stream|stream(able)?|on ott|ott|at home)\b/;
const THEATRES =
  /\b(in (the )?(theat(er|re)s?|cinemas?)|now playing|playing now|on the big screen|in (a )?cinema hall)\b/;
// Words about the time that are not a filter of the catalogue.
const TIME_WORDS = /\b(tonight|today|right now|this evening|now)\b/;

const toMinutes = (value: string, unit: string): number =>
  /^h/.test(unit) ? Math.round(Number(value) * 60) : Math.round(Number(value));

const DURATION = '(\\d+(?:\\.\\d+)?)\\s*(hours?|hrs?|h|minutes?|mins?|m)\\b';
const RUNTIME_MAX = new RegExp(
  `\\b(?:under|less than|shorter than|below|at most|max(?:imum)?|within)\\s+${DURATION}`,
);
const RUNTIME_MIN = new RegExp(
  `\\b(?:over|more than|longer than|above|at least|min(?:imum)?)\\s+${DURATION}`,
);

const clampRuntime = (minutes: number): number | null =>
  minutes >= 30 && minutes <= 400 ? minutes : null;

export const emptyFilters = (region: string): VibeFilters => ({
  runtimeMinMin: null,
  runtimeMaxMin: null,
  yearFrom: null,
  yearTo: null,
  languages: [],
  availability: 'any',
  providerNames: [],
  region,
  mood: null,
});

// The tags of the vocabulary that the text names: 'synth score' and
// 'synth-score' give the tag 'synth-score'.
export const tropesIn = (text: string): string[] => {
  const plain = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  return TROPE_VOCABULARY.filter(tag => plain.includes(` ${tag.replace(/-/g, ' ')} `)).slice(0, 8);
};

export const parseVibeRules = (
  query: string,
  defaultRegion: string,
  currentYear: number = new Date().getUTCFullYear(),
): RulesParse => {
  let rest = ` ${query.toLowerCase().slice(0, VIBE_QUERY_MAX)} `;
  const filters = emptyFilters(defaultRegion);
  // Removes the first match from the text and returns it.
  const take = (pattern: RegExp): RegExpMatchArray | null => {
    const match = rest.match(pattern);
    if (match) {
      rest = rest.replace(match[0], ' ');
    }
    return match;
  };

  const max = take(RUNTIME_MAX);
  if (max) {
    filters.runtimeMaxMin = clampRuntime(toMinutes(max[1]!, max[2]!));
  }
  const min = take(RUNTIME_MIN);
  if (min) {
    filters.runtimeMinMin = clampRuntime(toMinutes(min[1]!, min[2]!));
  }

  // The year filters. '90s' and '1990s' are 1990 to 1999.
  const decade = take(/\b(?:from |of |in )?(?:the )?((?:19|20)?\d0)'?s\b/);
  if (decade) {
    const digits = decade[1]!;
    const start =
      digits.length === 4 ? Number(digits) : Number(digits) + (Number(digits) >= 30 ? 1900 : 2000);
    filters.yearFrom = start;
    filters.yearTo = start + 9;
  }
  const after = take(/\b(?:after|since|newer than)\s+((?:19|20)\d{2})\b/);
  if (after) {
    filters.yearFrom = Number(after[1]) + (after[0].includes('since') ? 0 : 1);
  }
  const before = take(/\b(?:before|older than)\s+((?:19|20)\d{2})\b/);
  if (before) {
    filters.yearTo = Number(before[1]) - 1;
  }
  const exact = take(/\b(?:from|of|released in)\s+((?:19|20)\d{2})\b/);
  if (exact) {
    filters.yearFrom = Number(exact[1]);
    filters.yearTo = Number(exact[1]);
  }
  if (take(/\b(new|recent|latest) (releases?|movies?|films?)\b/)) {
    filters.yearFrom = currentYear - 1;
  }

  for (const [pattern, region] of REGIONS) {
    if (take(pattern)) {
      filters.region = region;
      break;
    }
  }
  PROVIDERS.forEach(([pattern, name]) => {
    if (
      take(pattern) &&
      !filters.providerNames.includes(name) &&
      filters.providerNames.length < 5
    ) {
      filters.providerNames.push(name);
    }
  });
  if (take(THEATRES)) {
    filters.availability = 'theatres';
  } else if (take(STREAMING) || filters.providerNames.length > 0) {
    filters.availability = 'streaming';
  }
  take(TIME_WORDS);

  Object.entries(LANGUAGES).forEach(([word, code]) => {
    if (take(new RegExp(`\\b${word}(?:[- ]language)?\\b`)) && !filters.languages.includes(code)) {
      filters.languages.push(code);
    }
  });

  for (const [pattern, mood] of MOOD_WORDS) {
    if (take(pattern)) {
      filters.mood = mood;
      break;
    }
  }

  const semanticText = rest
    // The joining words that a removed filter leaves.
    .replace(/\b(on|in|and|with|that is|which is)\s*(?=[,.;]|\s*$)/g, ' ')
    .replace(/\s*[,;]\s*(?=[,;]|\s*$)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;.]+|[\s,;.]+$/g, '')
    .trim();
  return {filters, semanticText: trimJoiningWords(semanticText), tropes: tropesIn(query)};
};

const JOINING = /^(on|in|and|or|with|the|a|an|for|to|that|which|is|,|;)$/;

// Takes the joining words from the two ends: 'on' and 'and' with no words
// after them mean nothing to the search.
const trimJoiningWords = (text: string): string => {
  const words = text.split(' ').filter(Boolean);
  while (words.length > 0 && JOINING.test(words[0]!)) {
    words.shift();
  }
  while (words.length > 0 && JOINING.test(words[words.length - 1]!)) {
    words.pop();
  }
  return words.join(' ');
};

export const isMood = (value: unknown): value is MoodName =>
  typeof value === 'string' && (MOOD_NAMES as readonly string[]).includes(value);
