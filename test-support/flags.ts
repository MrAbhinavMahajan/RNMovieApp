import {FLAG_NAMES} from '@contracts';

// The answer of the server to a read of the flags, with these flags on.
export const flagsAnswer = (on: string[]) => ({
  flags: Object.fromEntries(FLAG_NAMES.map(name => [name, on.includes(name)])),
  ttlSeconds: 900,
});
