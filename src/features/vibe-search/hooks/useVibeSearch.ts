import type {MoodName, VibeResult} from '@contracts';
import {useEffect, useMemo, useState} from 'react';
import {isLoadError} from '@shared/lib/feed';
import {useVibeParse, useVibeResults} from '../api/vibeApi';
import {
  FilterChip,
  MIN_QUERY_LENGTH,
  NO_EDITS,
  VibeEdits,
  applyEdits,
  filterChips,
  moodOnly,
} from '../model/vibe';

// The region of a browse by mood with no query. The server has the regions.
const DEFAULT_REGION = 'IN';

export interface VibeSearchState {
  // 'idle': no query and no mood. 'unavailable': the server did not answer,
  // and the screen shows the title search.
  status: 'idle' | 'loading' | 'unavailable' | 'ready';
  chips: FilterChip[];
  mood: MoodName | null;
  items: VibeResult[];
  attribution: string[];
  isRefreshing: boolean;
  isFetchingNextPage: boolean;
  nextPageFailed: boolean;
  setMood: (mood: MoodName | null) => void;
  removeChip: (key: string) => void;
  onEndReached: () => void;
  onRefresh: () => void;
}

// The controller of the search by description: the parse of the query, the
// edits of the user to its filters, and the pages of results.
export const useVibeSearch = (
  query: string,
  cityId: string | null,
): VibeSearchState => {
  const trimmed = query.trim();
  const hasQuery = trimmed.length >= MIN_QUERY_LENGTH;
  const [edits, setEdits] = useState<VibeEdits>(NO_EDITS);
  // A new query starts with the filters of its own parse. A mood that the
  // user selected with no query stays when the query starts.
  useEffect(() => {
    setEdits(current => ({removed: [], mood: current.mood}));
  }, [trimmed]);

  const parse = useVibeParse(hasQuery ? trimmed : null);
  const parsed = useMemo(() => {
    if (hasQuery) {
      return parse.data ? applyEdits(parse.data, edits) : null;
    }
    return edits.mood ? moodOnly(edits.mood, DEFAULT_REGION) : null;
  }, [hasQuery, parse.data, edits]);

  const results = useVibeResults(parsed, cityId);
  const pages = results.data?.pages;
  const items = useMemo(
    () => pages?.flatMap(page => page.items) ?? [],
    [pages],
  );

  let status: VibeSearchState['status'] = 'ready';
  if (!hasQuery && !edits.mood) {
    status = 'idle';
  } else if (parse.isError || isLoadError(results)) {
    status = 'unavailable';
  } else if (pages === undefined) {
    status = 'loading';
  }

  return {
    status,
    chips: parsed ? filterChips(parsed) : [],
    mood: parsed?.filters.mood ?? edits.mood ?? null,
    items,
    attribution: pages?.[0]?.attribution ?? [],
    isRefreshing: results.isRefetching && !results.isFetchingNextPage,
    isFetchingNextPage: results.isFetchingNextPage,
    nextPageFailed: results.isFetchNextPageError,
    setMood: mood => setEdits(current => ({...current, mood})),
    removeChip: key =>
      setEdits(current => ({...current, removed: [...current.removed, key]})),
    onEndReached: () => {
      if (results.hasNextPage && !results.isFetching) {
        results.fetchNextPage();
      }
    },
    onRefresh: () => {
      results.refetch();
    },
  };
};
