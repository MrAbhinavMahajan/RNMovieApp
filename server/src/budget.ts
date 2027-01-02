import type {Cache} from './cache/cache';

const BUDGET_TTL_MS = 36 * 60 * 60 * 1000;

// The date of a time, in UTC, as YYYY-MM-DD.
export const dayOf = (time: number): string => new Date(time).toISOString().slice(0, 10);

// Counts one use of a feature by a principal today, and returns the uses of
// the day.
export const spendDailyBudget = (
  cache: Cache,
  feature: string,
  principalId: string,
  time: number,
): Promise<number> =>
  cache.incr(`budget:${feature}:${principalId}:${dayOf(time)}`, 1, BUDGET_TTL_MS);
