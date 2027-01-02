import {AsyncLocalStorage} from 'node:async_hooks';

// A request of a user must get its answer fast, so a call that the rate
// limit stops fails at once and the page shows without that section. A job
// in the background has time: in `runPatient`, the same call waits for the
// rate limit.
const storage = new AsyncLocalStorage<true>();

export const runPatient = <T>(run: () => Promise<T>): Promise<T> => storage.run(true, run);

export const isPatient = (): boolean => storage.getStore() === true;
