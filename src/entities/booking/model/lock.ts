// The times, in seconds before the end, at which the user hears a warning.
export const LOCK_MILESTONES = [300, 120, 60, 30] as const;

export type LockMilestone = (typeof LOCK_MILESTONES)[number];

export const secondsLeft = (expiresAt: number, now: number): number =>
  Math.max(0, Math.ceil((expiresAt - now) / 1000));

// The milestone that the countdown reached between two ticks, if any.
export const milestoneCrossed = (
  previousSeconds: number,
  currentSeconds: number,
): LockMilestone | null =>
  LOCK_MILESTONES.find(
    milestone => previousSeconds > milestone && currentSeconds <= milestone,
  ) ?? null;

export const formatCountdown = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// The same key for each retry of one payment, so the server charges once. A
// declined payment is final, so the next try has a new key.
export const idempotencyKey = (lockId: string, attempt: number): string =>
  `${lockId}:${attempt}`;
