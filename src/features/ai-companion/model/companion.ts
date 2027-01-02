import type {CompanionInfo, CompanionRefusal, ServerEvent} from '@contracts';
import {t} from '@shared/lib/i18n';

// A ticket counts as watched this long after the start of the show: the
// ticket has no runtime, and 3 hours covers a long movie.
const WATCHED_AFTER_MS = 3 * 60 * 60 * 1000;

// True when the user has a ticket for this movie whose show is over. The
// post-show answers are then open with no question to the user.
export const hasWatchedTicket = (
  tickets: {movieTitle: string; startsAt: string}[],
  title: string,
  now: number,
): boolean =>
  tickets.some(
    ticket =>
      ticket.movieTitle === title &&
      Date.parse(ticket.startsAt) + WATCHED_AFTER_MS <= now,
  );

export const creditsMessage = (postCredits: CompanionInfo['postCredits']) =>
  t(`companion.credits.${postCredits}`);

export const refusalMessage = (reason: CompanionRefusal): string =>
  t(`companion.refused.${reason}`);

export interface Answer {
  askId: string;
  status: 'waiting' | 'streaming' | 'done' | 'refused' | 'stopped';
  sentences: string[];
  citations: string[];
  fallback: boolean;
  refusal: CompanionRefusal | null;
}

export const newAnswer = (askId: string): Answer => ({
  askId,
  status: 'waiting',
  sentences: [],
  citations: [],
  fallback: false,
  refusal: null,
});

// The answer after an event of the socket. An event of a different
// question, or after a stop, changes nothing.
export const reduceAnswer = (answer: Answer, event: ServerEvent): Answer => {
  if (
    !('askId' in event) ||
    event.askId !== answer.askId ||
    answer.status === 'stopped'
  ) {
    return answer;
  }
  switch (event.type) {
    case 'companion.delta':
      return {
        ...answer,
        status: 'streaming',
        sentences: [...answer.sentences, event.text],
      };
    case 'companion.done':
      return {
        ...answer,
        status: 'done',
        citations: event.citations,
        fallback: event.fallback,
      };
    case 'companion.refused':
      return {...answer, status: 'refused', refusal: event.reason};
    default:
      return answer;
  }
};

export const isBusy = (answer: Answer | null): boolean =>
  answer?.status === 'waiting' || answer?.status === 'streaming';
