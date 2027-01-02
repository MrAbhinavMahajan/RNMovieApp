import type {RoomCard, RoomState, VibeChip} from '@contracts';
import {ROOM_MAX_CHIPS} from '@contracts';
import {fill, t} from '@shared/lib/i18n';

// The streaming services that a host can select, as the server reads them.
export const SERVICES = [
  {id: 'netflix', label: 'Netflix'},
  {id: 'prime', label: 'Prime Video'},
  {id: 'hotstar', label: 'JioHotstar'},
  {id: 'apple tv', label: 'Apple TV'},
  {id: 'zee5', label: 'ZEE5'},
  {id: 'sony', label: 'Sony LIV'},
];

export const chipLabel = (chip: string): string =>
  chip.charAt(0).toUpperCase() + chip.slice(1).replace(/-/g, ' ');

// Adds or removes a vibe. At the limit, a new vibe is not added.
export const toggleChip = (chips: VibeChip[], chip: VibeChip): VibeChip[] => {
  if (chips.includes(chip)) {
    return chips.filter(item => item !== chip);
  }
  return chips.length >= ROOM_MAX_CHIPS ? chips : [...chips, chip];
};

export const me = (room: RoomState) =>
  room.participants.find(person => person.id === room.you);

export const isHost = (room: RoomState): boolean => room.you === room.hostId;

const isAnswered = (room: RoomState, card: RoomCard): boolean =>
  room.yourVotes[String(card.tmdbId)] !== undefined;

// The first card that the user did not answer. Null: each card has an answer.
export const nextCard = (room: RoomState): RoomCard | null =>
  room.deck.find(card => !isAnswered(room, card)) ?? null;

export const answeredCount = (room: RoomState): number =>
  room.deck.filter(card => isAnswered(room, card)).length;

export const personLabel = (
  room: RoomState,
  person: RoomState['participants'][number],
): string => {
  if (person.id === room.you) {
    return fill(t('room.people.you'), {name: person.displayName});
  }
  return person.connected
    ? person.displayName
    : fill(t('room.people.away'), {name: person.displayName});
};

export const fitPercent = (fit: number): number => Math.round(fit * 100);

export {whereLabel} from '@shared/lib/watch';

// The refusals that have their own message.
const KNOWN_ERRORS = ['room_full', 'room_closed', 'room_not_found'] as const;

const isKnownError = (code: string): code is (typeof KNOWN_ERRORS)[number] =>
  (KNOWN_ERRORS as readonly string[]).includes(code);

export const roomErrorMessage = (code: string): string =>
  t(isKnownError(code) ? `room.error.${code}` : 'room.error.generic');

// A refusal of these kinds ends the visit: the user cannot be in the room.
export const isFatalError = (code: string): boolean =>
  code === 'unauthorized' || isKnownError(code);
