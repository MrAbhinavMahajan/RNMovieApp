const FIRST_DELAY_MS = 2000;
const MAX_DELAY_MS = 30000;

// The wait before the next status read: 2 s, 4 s, 8 s, to a maximum of 30 s.
export const statusDelay = (readsDone: number): number =>
  Math.min(FIRST_DELAY_MS * 2 ** readsDone, MAX_DELAY_MS);
