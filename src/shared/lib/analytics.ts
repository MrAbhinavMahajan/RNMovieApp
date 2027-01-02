import {TELEMETRY_EVENTS} from '@contracts';
import {bffRequest} from './bff';
import {isFlagOn, useFlagStore} from './flags';
import {logDebug} from './telemetry';

// The events of the new features, for the numbers of the server: the share
// of searches that end in a movie, the rooms that reach a result. An event
// has a name of a fixed list and no text of the user.

export type AnalyticsEvent = (typeof TELEMETRY_EVENTS)[number];
type Properties = Record<string, string | number | boolean>;

const BATCH_SIZE = 10;
const FLUSH_MS = 15 * 1000;
const MAX_WAITING = 100;
// The server takes no more events in one request.
const MAX_PER_REQUEST = 50;

let waiting: {name: AnalyticsEvent; at: number; properties: Properties}[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

const cancelTimer = (): void => {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
};

// Sends the events that wait. A failure drops them: an event is not worth
// a retry that uses the battery.
export const flushEvents = async (): Promise<void> => {
  cancelTimer();
  const events = waiting.splice(0, MAX_PER_REQUEST);
  if (events.length === 0) {
    return;
  }
  try {
    await bffRequest('/v1/telemetry', {method: 'POST', body: {events}});
  } catch (error) {
    logDebug(`Events not sent: ${error}`);
  }
};

export const trackEvent = (
  name: AnalyticsEvent,
  properties: Properties = {},
): void => {
  // With no server, or with the main switch off, no event leaves the app.
  if (!isFlagOn(useFlagStore.getState().flags, 'bff_enabled')) {
    return;
  }
  if (waiting.length >= MAX_WAITING) {
    waiting.shift();
  }
  waiting.push({name, at: Date.now(), properties});
  if (waiting.length >= BATCH_SIZE) {
    flushEvents();
  } else if (timer === null) {
    timer = setTimeout(flushEvents, FLUSH_MS);
  }
};

// For the sign-out: the events of one user do not go with the next session.
export const dropEvents = (): void => {
  waiting = [];
  cancelTimer();
};
