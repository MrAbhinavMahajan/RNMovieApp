jest.mock('../src/shared/lib/bff', () => ({
  ...jest.requireActual('../src/shared/lib/bff'),
  bffRequest: jest.fn(),
  bffSessionToken: jest.fn(async () => 'session-token'),
  bffSocketUrl: jest.fn(() => 'wss://bff.test/v1/ws'),
}));

import React from 'react';
import {AccessibilityInfo} from 'react-native';
import {CompanionSheet, hasWatchedTicket} from '../src/features/ai-companion';
import {
  isBusy,
  newAnswer,
  reduceAnswer,
} from '../src/features/ai-companion/model/companion';
import {bffRequest} from '../src/shared/lib/bff';
import {installFakeSockets} from '../test-support/fakeSocket';
import {renderScreen, typeIn} from '../test-support/render';

const bffMock = bffRequest as jest.Mock;

const info = (changes: Record<string, unknown> = {}) => ({
  tmdbId: 9002,
  recap: {body: 'In the first movie, the crew lost the ship.', sources: []},
  postCredits: 'mid',
  peeBreaks: null,
  canAnswer: true,
  degraded: [],
  ...changes,
});

const open = async (watched = false) => {
  const fake = installFakeSockets();
  const screen = await renderScreen(
    <CompanionSheet
      movieId={9002}
      visible
      watched={watched}
      onClose={jest.fn()}
    />,
  );
  return {screen, fake};
};

const turn = () => new Promise<void>(resolve => setTimeout(resolve, 0));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
  bffMock.mockResolvedValue(info());
});

describe('the model of an answer', () => {
  const HOUR = 60 * 60 * 1000;
  const start = Date.parse('2026-12-01T18:00:00.000Z');
  const tickets = [{movieTitle: 'Rainlight', startsAt: '2026-12-01T18:00:00Z'}];

  test('a ticket counts as watched 3 hours after the start of the show', () => {
    expect(hasWatchedTicket(tickets, 'Rainlight', start + 3 * HOUR)).toBe(true);
    expect(hasWatchedTicket(tickets, 'Rainlight', start + 3 * HOUR - 1)).toBe(
      false,
    );
    expect(hasWatchedTicket(tickets, 'Other', start + 9 * HOUR)).toBe(false);
    expect(hasWatchedTicket([], 'Rainlight', start + 9 * HOUR)).toBe(false);
  });

  test('sentences add up, and the end has the sources', () => {
    let answer = newAnswer('a1');
    expect(isBusy(answer)).toBe(true);
    answer = reduceAnswer(answer, {
      type: 'companion.delta',
      askId: 'a1',
      text: 'One.',
    });
    answer = reduceAnswer(answer, {
      type: 'companion.delta',
      askId: 'a1',
      text: 'Two.',
    });
    expect(answer.status).toBe('streaming');
    answer = reduceAnswer(answer, {
      type: 'companion.done',
      askId: 'a1',
      citations: ['https://www.themoviedb.org/movie/9002'],
      fallback: true,
    });
    expect(answer).toMatchObject({
      status: 'done',
      sentences: ['One.', 'Two.'],
      citations: ['https://www.themoviedb.org/movie/9002'],
      fallback: true,
    });
    expect(isBusy(answer)).toBe(false);
  });

  test('an event of a different question, or after a stop, changes nothing', () => {
    const answer = newAnswer('a1');
    const other = {
      type: 'companion.delta' as const,
      askId: 'a0',
      text: 'Old.',
    };
    expect(reduceAnswer(answer, other)).toBe(answer);
    expect(reduceAnswer(answer, {type: 'pong'})).toBe(answer);
    const stopped = {...answer, status: 'stopped' as const};
    expect(reduceAnswer(stopped, {...other, askId: 'a1'})).toBe(stopped);
    expect(
      reduceAnswer(answer, {
        type: 'companion.refused',
        askId: 'a1',
        reason: 'budget',
      }),
    ).toMatchObject({status: 'refused', refusal: 'budget'});
  });
});

describe('the companion sheet', () => {
  test('shows the recap and the credits scene with no socket and no model', async () => {
    const {screen, fake} = await open();
    expect(bffMock).toHaveBeenCalledWith(
      '/v1/movies/9002/companion',
      expect.anything(),
    );
    expect(screen.hasText('In the first movie, the crew lost the ship.')).toBe(
      true,
    );
    expect(screen.hasText('Stay: one scene during the credits.')).toBe(true);
    expect(fake.sockets).toHaveLength(0);
  });

  test('a closed sheet reads nothing', async () => {
    await renderScreen(
      <CompanionSheet
        movieId={9002}
        visible={false}
        watched={false}
        onClose={jest.fn()}
      />,
    );
    expect(bffMock).not.toHaveBeenCalled();
  });

  test('a movie with no text has no question field', async () => {
    bffMock.mockResolvedValue(info({recap: null, canAnswer: false}));
    const {screen} = await open();
    expect(screen.byLabel('Ask')).toHaveLength(0);
    expect(
      screen.hasText('The companion has no text for this movie yet.'),
    ).toBe(true);
  });

  test('a question goes with no spoilers, and the answer comes by sentence', async () => {
    const {screen, fake} = await open();
    await typeIn(screen.renderer, 'Your question', '  Who made the music?  ');
    await screen.press('Ask');
    await screen.settle();
    const socket = fake.last();
    expect(socket.sent).toHaveLength(1);
    expect(socket.sent[0]).toMatchObject({
      type: 'companion.ask',
      tmdbId: 9002,
      mode: 'pre',
      seen: false,
      question: 'Who made the music?',
    });
    const askId = socket.sent[0].askId;
    expect(screen.hasText('Reading the sources')).toBe(true);
    expect(screen.byLabel('Stop')).not.toHaveLength(0);

    await socket.emit({type: 'companion.delta', askId, text: 'Ira Sen did.'});
    expect(screen.hasText('Ira Sen did.')).toBe(true);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      'Ira Sen did.',
    );
    await socket.emit({
      type: 'companion.done',
      askId,
      citations: ['https://www.themoviedb.org/movie/9002'],
      fallback: false,
    });
    expect(screen.hasText('Sources')).toBe(true);
    expect(
      screen.byLabel('https://www.themoviedb.org/movie/9002'),
    ).not.toHaveLength(0);
    expect(screen.byLabel('Ask')).not.toHaveLength(0);
  });

  test('a short question is not sent', async () => {
    const {screen, fake} = await open();
    await typeIn(screen.renderer, 'Your question', ' a ');
    await screen.press('Ask');
    expect(fake.sockets).toHaveLength(0);
  });

  test('spoilers need the word of the user, or a ticket of a show that is over', async () => {
    const first = await open();
    await typeIn(first.screen.renderer, 'Your question', 'How does it end?');
    await first.screen.press('I have seen it');
    expect(
      first.screen.hasText('The answers can tell the end of the movie.'),
    ).toBe(true);
    await first.screen.press('Ask');
    await first.screen.settle();
    expect(first.fake.last().sent[0]).toMatchObject({mode: 'post', seen: true});
    await first.screen.unmount();

    const second = await open(true);
    await typeIn(second.screen.renderer, 'Your question', 'How does it end?');
    await second.screen.press('Ask');
    await second.screen.settle();
    expect(second.fake.last().sent[0]).toMatchObject({
      mode: 'post',
      seen: true,
    });
  });

  test('a refusal shows its reason', async () => {
    const {screen, fake} = await open();
    await typeIn(screen.renderer, 'Your question', 'How does it end?');
    await screen.press('Ask');
    await screen.settle();
    const socket = fake.last();
    await socket.emit({
      type: 'companion.refused',
      askId: socket.sent[0].askId,
      reason: 'budget',
    });
    expect(screen.hasText('You reached the questions of today.')).toBe(true);
    expect(screen.byLabel('Ask')).not.toHaveLength(0);
  });

  test('a stop tells the server, and later sentences do not show', async () => {
    const {screen, fake} = await open();
    await typeIn(screen.renderer, 'Your question', 'Who made the music?');
    await screen.press('Ask');
    await screen.settle();
    const socket = fake.last();
    const askId = socket.sent[0].askId;
    await screen.press('Stop');
    expect(socket.sent[1]).toEqual({type: 'companion.cancel', askId});
    await socket.emit({type: 'companion.delta', askId, text: 'Late.'});
    expect(screen.hasText('Late.')).toBe(false);
  });

  test('the socket closes with the sheet', async () => {
    const {screen, fake} = await open();
    await typeIn(screen.renderer, 'Your question', 'Who made the music?');
    await screen.press('Ask');
    await screen.settle();
    await screen.unmount();
    await turn();
    expect(fake.last().closed).toBe(true);
  });
});
