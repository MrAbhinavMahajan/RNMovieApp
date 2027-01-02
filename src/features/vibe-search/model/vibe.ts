import type {MoodName, VibeFilters, VibeParsed, VibeResult} from '@contracts';
import {MessageKey, fill, t} from '@shared/lib/i18n';
import {whereLabel} from '@shared/lib/watch';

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
  const {runtimeMaxMin, runtimeMinMin, availability, providerNames} = filters;
  const years = yearsLabel(filters);
  const chips: (FilterChip | false)[] = [
    runtimeMaxMin !== null && {
      key: 'runtimeMax',
      label: fill(t('vibe.chip.runtimeMax'), {minutes: runtimeMaxMin}),
    },
    runtimeMinMin !== null && {
      key: 'runtimeMin',
      label: fill(t('vibe.chip.runtimeMin'), {minutes: runtimeMinMin}),
    },
    years !== null && {key: 'years', label: years},
    availability === 'theatres' && {
      key: 'availability',
      label: t('vibe.chip.theatres'),
    },
    availability === 'streaming' &&
      providerNames.length === 0 && {
        key: 'availability',
        label: t('vibe.chip.streaming'),
      },
    ...providerNames.map(name => ({
      key: `provider:${name}`,
      label: fill(t('vibe.chip.provider'), {name}),
    })),
    ...filters.languages.map(code => ({
      key: `language:${code}`,
      label: fill(t('vibe.chip.language'), {code: code.toUpperCase()}),
    })),
    ...tropes.map(tag => ({key: `trope:${tag}`, label: tag})),
  ];
  return chips.filter(chip => chip !== false);
};

const without = (parsed: VibeParsed, key: string): VibeParsed => {
  const {filters} = parsed;
  const [kind, value] = key.split(':');
  const withFilters = (change: Partial<VibeFilters>): VibeParsed => ({
    ...parsed,
    filters: {...filters, ...change},
  });
  switch (kind) {
    case 'runtimeMax':
      return withFilters({runtimeMaxMin: null});
    case 'runtimeMin':
      return withFilters({runtimeMinMin: null});
    case 'years':
      return withFilters({yearFrom: null, yearTo: null});
    case 'availability':
      return withFilters({availability: 'any'});
    case 'provider': {
      const providerNames = filters.providerNames.filter(
        name => name !== value,
      );
      // The last provider that goes takes the streaming filter with it.
      const endsStreaming =
        providerNames.length === 0 && filters.availability === 'streaming';
      return withFilters({
        providerNames,
        availability: endsStreaming ? 'any' : filters.availability,
      });
    }
    case 'language':
      return withFilters({
        languages: filters.languages.filter(code => code !== value),
      });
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
export const whereToWatch = (result: VibeResult): string | null =>
  whereLabel(result) || null;

// The line under the title: the runtime, the mood, and the matched tropes.
export const resultDetails = (result: VibeResult): string =>
  [
    result.runtimeMin !== null &&
      fill(t('vibe.result.runtime'), {minutes: result.runtimeMin}),
    result.mood !== null && moodLabel(result.mood),
    result.matchedTropes.length > 0 &&
      fill(t('vibe.result.matches'), {tropes: result.matchedTropes.join(', ')}),
  ]
    .filter(part => part !== false)
    .join(' · ');
