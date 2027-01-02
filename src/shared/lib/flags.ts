import {FLAG_NAMES, FlagName, FlagsSchema} from '@contracts';
import {create} from 'zustand';
import {createJSONStorage, persist} from 'zustand/middleware';
import {isBffEnabled} from './bff';
import {bffRead} from './bffRead';
import {getZustandStateStorage} from './storage';
import {logError} from './telemetry';

// The feature flags of the server. Each flag is off until the server says
// that it is on, and the last answer is saved, so the app starts with the
// same features with no network.

type FlagValues = Partial<Record<FlagName, boolean>>;

interface FlagStore {
  flags: FlagValues;
  // The time of the last answer of the server, in milliseconds.
  fetchedAt: number;
  ttlSeconds: number;
  set: (flags: FlagValues, ttlSeconds: number, fetchedAt: number) => void;
  reset: () => void;
}

const EMPTY = {flags: {}, fetchedAt: 0, ttlSeconds: 0};

export const useFlagStore = create<FlagStore>()(
  persist(
    set => ({
      ...EMPTY,
      set: (flags, ttlSeconds, fetchedAt) =>
        set({flags, ttlSeconds, fetchedAt}),
      reset: () => set(EMPTY),
    }),
    {
      name: 'flag-store',
      storage: createJSONStorage(() => getZustandStateStorage()),
      partialize: ({flags, fetchedAt, ttlSeconds}) => ({
        flags,
        fetchedAt,
        ttlSeconds,
      }),
    },
  ),
);

// 'bff_enabled' is the main switch: with it off, each other flag is off.
export const isFlagOn = (flags: FlagValues, name: FlagName): boolean =>
  isBffEnabled() &&
  flags.bff_enabled === true &&
  (name === 'bff_enabled' || flags[name] === true);

export const useFlag = (name: FlagName): boolean =>
  useFlagStore(state => isFlagOn(state.flags, name));

let refreshing: Promise<void> | null = null;

// Reads the flags when the saved answer is older than its time limit. A
// failure keeps the saved flags.
export const refreshFlags = (force = false): Promise<void> => {
  if (!isBffEnabled()) {
    return Promise.resolve();
  }
  const {fetchedAt, ttlSeconds} = useFlagStore.getState();
  if (!force && Date.now() - fetchedAt < ttlSeconds * 1000) {
    return Promise.resolve();
  }
  if (refreshing) {
    return refreshing;
  }
  refreshing = (async () => {
    try {
      const {flags, ttlSeconds: ttl} = await bffRead(FlagsSchema, '/v1/flags');
      const known: FlagValues = Object.fromEntries(
        FLAG_NAMES.map(name => [name, flags[name] === true]),
      );
      useFlagStore.getState().set(known, ttl, Date.now());
    } catch (error) {
      logError(`Flags not read: ${error}`);
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
};

export const resetFlags = (): void => useFlagStore.getState().reset();
