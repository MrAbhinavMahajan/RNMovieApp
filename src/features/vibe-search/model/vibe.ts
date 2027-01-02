import type {MoodName, VibeFilters, VibeParsed, VibeResult} from '@contracts';
import {MessageKey, fill, t} from '@shared/lib/i18n';

// A query shorter than this is not a description.
export const MIN_QUERY_LENGTH = 2;

export interface FilterChip {
  // 'runtimeMax', 'years', 'provider:netflix', 'trope:slow-burn', ...
  key: string;
  label: string;
}

// The edits of the user to the parse of the server: the chips that the user
// removed, and the mood that the user selected.
export interface VibeEdits {
  removed: string[];
  // Undefined: the mood of the parse. Null: no mood.
  mood: MoodName | null | undefined;
}

export const NO_EDITS: VibeEdits = {removed: [], mood: undefined};

export const moodLabel = (mood: string): string =>
  t(`vibe.mood.${mood}` as MessageKey) ?? mood;

const yearsLabel = ({yearFrom, yearTo}: VibeFilters): string | null => {
  if (yearFrom !== null && yearTo !== null) {
    return yearFrom === yearTo
      ? String(yearFrom)
      : fill(t('vibe.chip.years'), {from: yearFrom, to: yearTo});
  }
  if (yearFrom !== null) {
    return fill(t('vibe.chip.yearFrom'), {year: yearFrom});
  }
  return yearTo !== null ? fill(t('vibe.chip.yearTo'), {year: yearTo}) : null;
};

// The filters of a parse as chips, in a fixed order. The mood has its own
// control, so it is not a chip.
export const filterChips = ({filters, tropes}: VibeParsed): FilterChip[] => {
  const chips: FilterChip[] = [];
  if (filters.runtimeMaxMin !== null) {
    chips.push({
      key: 'runtimeMax',
      label: fill(t('vibe.chip.runtimeMax'), {minutes: filters.runtimeMaxMin}),
    });
  }
  if (filters.runtimeMinMin !== null) {
    chips.push({
      key: 'runtimeMin',
      label: fill(t('vibe.chip.runtimeMin'), {minutes: filters.runtimeMinMin}),
    });
  }
  const years = yearsLabel(filters);
  if (years !== null) {
    chips.push({key: 'years', label: years});
  }
  if (filters.availability === 'theatres') {
    chips.push({key: 'availability', label: t('vibe.chip.theatres')});
  } else if (
    filters.availability === 'streaming' &&
    filters.providerNames.length === 0
  ) {
    chips.push({key: 'availability', label: t('vibe.chip.streaming')});
  }
  filters.providerNames.forEach(name =>
    chips.push({
      key: `provider:${name}`,
      label: fill(t('vibe.chip.provider'), {name}),
    }),
  );
  filters.languages.forEach(code =>
    chips.push({
      key: `language:${code}`,
      label: fill(t('vibe.chip.language'), {code: code.toUpperCase()}),
    }),
  );
  tropes.forEach(tag => chips.push({key: `trope:${tag}`, label: tag}));
  return chips;
};

const without = (parsed: VibeParsed, key: string): VibeParsed => {
  const {filters} = parsed;
  const [kind, value] = key.split(':');
  switch (kind) {
    case 'runtimeMax':
      return {...parsed, filters: {...filters, runtimeMaxMin: null}};
    case 'runtimeMin':
      return {...parsed, filters: {...filters, runtimeMinMin: null}};
    case 'years':
      return {...parsed, filters: {...filters, yearFrom: null, yearTo: null}};
    case 'availability':
      return {...parsed, filters: {...filters, availability: 'any'}};
    case 'provider': {
      const providerNames = filters.providerNames.filter(
        name => name !== value,
      );
      return {
        ...parsed,
        filters: {
          ...filters,
          providerNames,
          // The last provider that goes takes the streaming filter with it.
          availability:
            providerNames.length === 0 && filters.availability === 'streaming'
              ? 'any'
              : filters.availability,
        },
      };
    }
    case 'language':
      return {
        ...parsed,
        filters: {
          ...filters,
          languages: filters.languages.filter(code => code !== value),
        },
      };
    case 'trope':
      return {...parsed, tropes: parsed.tropes.filter(tag => tag !== value)};
    default:
      return parsed;
  }
};

export const applyEdits = (
  parsed: VibeParsed,
  edits: VibeEdits,
): VibeParsed => {
  const edited = edits.removed.reduce(without, parsed);
  return edits.mood === undefined
    ? edited
    : {...edited, filters: {...edited.filters, mood: edits.mood}};
};

// A search with only a mood, for the browse by mood with no query.
export const moodOnly = (mood: MoodName, region: string): VibeParsed => ({
  filters: {
    runtimeMinMin: null,
    runtimeMaxMin: null,
    yearFrom: null,
    yearTo: null,
    languages: [],
    availability: 'any',
    providerNames: [],
    region,
    mood,
  },
  semanticText: '',
  tropes: [],
  parser: 'rules',
});

export const resultCountLabel = (count: number): string => {
  if (count === 0) {
    return t('vibe.results.none');
  }
  return count === 1
    ? t('vibe.results.one')
    : fill(t('vibe.results.count'), {count});
};

// Where a result can be watched, in words. Null: no source is known.
export const whereToWatch = (result: VibeResult): string | null => {
  const parts = [
    result.inTheatres ? t('vibe.result.inTheatres') : null,
    result.streamingOn.length > 0
      ? fill(t('vibe.result.streamingOn'), {
          names: result.streamingOn.join(', '),
        })
      : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
};

// The line under the title: the runtime, the mood, and the matched tropes.
export const resultDetails = (result: VibeResult): string =>
  [
    result.runtimeMin !== null
      ? fill(t('vibe.result.runtime'), {minutes: result.runtimeMin})
      : null,
    result.mood !== null ? moodLabel(result.mood) : null,
    result.matchedTropes.length > 0
      ? fill(t('vibe.result.matches'), {
          tropes: result.matchedTropes.join(', '),
        })
      : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');
