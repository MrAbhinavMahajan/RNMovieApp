jest.mock('../src/shared/lib/bff', () => ({
  ...jest.requireActual('../src/shared/lib/bff'),
  bffRequest: jest.fn(),
  bffGuestSignIn: jest.fn(async () => undefined),
  bffSessionToken: jest.fn(async () => 'session-token'),
  bffSocketUrl: jest.fn(() => 'wss://bff.test/v1/ws'),
}));

import type {RoomState} from '@contracts';
import React from 'react';
import {AccessibilityInfo, Share} from 'react-native';
import {RoomEntryScreen, RoomScreen} from '../src/features/group-consensus';
import {
  answeredCount,
  chipLabel,
  isHost,
  nextCard,
  personLabel,
  roomErrorMessage,
  toggleChip,
  whereLabel,
} from '../src/features/group-consensus/model/room';
import {BffError, bffGuestSignIn, bffRequest} from '../src/shared/lib/bff';
import {installFakeSockets} from '../test-support/fakeSocket';
import {renderScreen, typeIn} from '../test-support/render';

const bffMock = bffRequest as jest.Mock;
const guestMock = bffGuestSignIn as jest.Mock;
const ROOM_ID = 'abcdefghij';

const card = (tmdbId: number, title: string) => ({
  tmdbId,
  title,
  overview: `About ${title}.`,
  posterPath: null,
  runtimeMin: 94,
});

const state = (changes: Partial<RoomState> = {}): RoomState =>
  ({
    roomId: ROOM_ID,
    status: 'lobby',
    hostId: 'p1',
    you: 'p1',
    participants: [
      {
        id: 'p1',
        displayName: 'Asha',
        isGuest: false,
        connected: true,
        chips: [],
        swiped: 0,
      },
    ],
    deck: [],
    yourVotes: {},
    result: null,
    expiresAt: '2026-12-31T12:00:00.000Z',
    ...changes,
  } as RoomState);

const second = {
  id: 'p2',
  displayName: 'Ben',
  isGuest: true,
  connected: true,
  chips: [],
  swiped: 0,
};

const openRoom = async (onOpenMovie?: jest.Mock) => {
  const fake = installFakeSockets();
  const onLeave = jest.fn();
  const screen = await renderScreen(
    <RoomScreen
      roomId={ROOM_ID}
      displayName="Asha"
      onOpenMovie={onOpenMovie}
      onLeave={onLeave}
    />,
  );
  return {screen, socket: fake.last(), fake, onLeave};
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
});

describe('the model of a room', () => {
  test('a vibe is added and removed, and the fourth is not added', () => {
    expect(toggleChip([], 'cozy')).toEqual(['cozy']);
    expect(toggleChip(['cozy'], 'cozy')).toEqual([]);
    const three = ['cozy', 'funny', 'tense'] as Parameters<
      typeof toggleChip
    >[0];
    expect(toggleChip(three, 'epic' as (typeof three)[number])).toBe(three);
  });

  test('the next card is the first with no answer', () => {
    const room = state({
      status: 'voting',
      deck: [card(1, 'One'), card(2, 'Two')],
      yourVotes: {'1': 1},
    });
    expect(nextCard(room)?.tmdbId).toBe(2);
    expect(answeredCount(room)).toBe(1);
    expect(nextCard({...room, yourVotes: {'1': 1, '2': -1}})).toBeNull();
  });

  test('labels of people, places and refusals', () => {
    const room = state({
      participants: [
        {
          id: 'p1',
          displayName: 'Asha',
          isGuest: false,
          connected: true,
          chips: [],
          swiped: 0,
        },
        {...second, connected: false},
      ],
    });
    expect(personLabel(room, room.participants[0])).toBe('Asha (you)');
    expect(personLabel(room, room.participants[1])).toBe('Ben, away');
    expect(isHost(room)).toBe(true);
    expect(isHost({...room, you: 'p2'})).toBe(false);
    expect(chipLabel('slow-burn')).toBe('Slow burn');
    expect(whereLabel({inTheatres: true, streamingOn: ['Netflix']})).toBe(
      'In theatres · On Netflix',
    );
    expect(whereLabel({inTheatres: false, streamingOn: []})).toBe('');
    expect(roomErrorMessage('room_full')).toBe('The room is full.');
    expect(roomErrorMessage('rate_limited')).toBe(
      'The room did not accept that. Try again.',
    );
  });
});

describe('the screen that starts or joins a room', () => {
  test('a new room needs a service or a city', async () => {
    const onEntered = jest.fn();
    const screen = await renderScreen(
      <RoomEntryScreen
        entry={{mode: 'create', cityId: null}}
        onEntered={onEntered}
        onBack={jest.fn()}
      />,
    );
    await typeIn(screen.renderer, 'Your name in the room', 'Asha');
    await screen.press('Start the room');
    expect(bffMock).not.toHaveBeenCalled();
    expect(onEntered).not.toHaveBeenCalled();

    bffMock.mockResolvedValue({
      roomId: ROOM_ID,
      joinUrl: `rn-movie-app://room/${ROOM_ID}`,
      expiresAt: '2026-12-31T12:00:00.000Z',
    });
    await screen.press('Netflix');
    await screen.press('Start the room');
    expect(bffMock).toHaveBeenCalledWith('/v1/rooms', {
      method: 'POST',
      body: {providerNames: ['netflix']},
    });
    expect(onEntered).toHaveBeenCalledWith(ROOM_ID, 'Asha');
  });

  test('a new room with no name is not made', async () => {
    const screen = await renderScreen(
      <RoomEntryScreen
        entry={{mode: 'create', cityId: 'BLR'}}
        onEntered={jest.fn()}
        onBack={jest.fn()}
      />,
    );
    await typeIn(screen.renderer, 'Your name in the room', '  ');
    await screen.press('Start the room');
    expect(bffMock).not.toHaveBeenCalled();
  });

  test('a guest gets a session for the room of the link', async () => {
    const onEntered = jest.fn();
    const screen = await renderScreen(
      <RoomEntryScreen
        entry={{mode: 'join', roomId: ROOM_ID, signedIn: false}}
        onEntered={onEntered}
        onBack={jest.fn()}
      />,
    );
    await typeIn(screen.renderer, 'Your name in the room', 'Ben');
    await screen.press('Join');
    expect(guestMock).toHaveBeenCalledWith(ROOM_ID);
    expect(onEntered).toHaveBeenCalledWith(ROOM_ID, 'Ben');
  });

  test('a link to no room shows the reason, and a member uses the account', async () => {
    guestMock.mockRejectedValueOnce(new BffError(404, 'room_not_found'));
    const onEntered = jest.fn();
    const guest = await renderScreen(
      <RoomEntryScreen
        entry={{mode: 'join', roomId: ROOM_ID, signedIn: false}}
        onEntered={onEntered}
        onBack={jest.fn()}
      />,
    );
    await typeIn(guest.renderer, 'Your name in the room', 'Ben');
    await guest.press('Join');
    expect(onEntered).not.toHaveBeenCalled();
    expect(
      guest.hasText('This room link does not work, or the room ended.'),
    ).toBe(true);
    await guest.unmount();

    guestMock.mockClear();
    const member = await renderScreen(
      <RoomEntryScreen
        entry={{mode: 'join', roomId: ROOM_ID, signedIn: true}}
        onEntered={onEntered}
        onBack={jest.fn()}
      />,
    );
    await typeIn(member.renderer, 'Your name in the room', 'Asha');
    await member.press('Join');
    expect(guestMock).not.toHaveBeenCalled();
    expect(onEntered).toHaveBeenCalledWith(ROOM_ID, 'Asha');
  });
});

describe('the room', () => {
  test('joins with the name, and the host sets vibes and starts', async () => {
    const {screen, socket} = await openRoom();
    expect(socket.sent).toEqual([
      {type: 'room.join', roomId: ROOM_ID, displayName: 'Asha'},
    ]);
    await socket.emit({type: 'room.state', room: state()});
    expect(screen.hasText('In the room · 1')).toBe(true);
    expect(screen.hasText('Asha (you)')).toBe(true);

    await screen.press('Cozy');
    expect(socket.sent[1]).toEqual({type: 'room.prefs', chips: ['cozy']});
    await screen.press('Start the cards');
    expect(socket.sent[2]).toEqual({type: 'room.start'});
  });

  test('the link of the room goes to the share sheet', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({action: 'sharedAction', activityType: undefined});
    const {screen, socket} = await openRoom();
    await socket.emit({type: 'room.state', room: state()});
    await screen.press('Share the room link');
    expect(share).toHaveBeenCalledWith({
      message: `Help me select a movie: rn-movie-app://room/${ROOM_ID}`,
    });
  });

  test('a person who is not the host waits for the start', async () => {
    const {screen, socket} = await openRoom();
    await socket.emit({
      type: 'room.state',
      room: state({
        you: 'p2',
        participants: [state().participants[0], second],
      }),
    });
    expect(screen.byLabel('Start the cards')).toHaveLength(0);
    expect(screen.hasText('The host starts the cards.')).toBe(true);
  });

  test('a new person is announced to a screen reader', async () => {
    const {socket} = await openRoom();
    await socket.emit({type: 'room.state', room: state()});
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
    await socket.emit({
      type: 'room.state',
      room: state({participants: [state().participants[0], second]}),
    });
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      '2 in the room',
    );
  });

  test('the buttons answer a card with no swipe, and the next card shows at once', async () => {
    const {screen, socket} = await openRoom();
    await socket.emit({
      type: 'room.state',
      room: state({
        status: 'voting',
        deck: [card(1, 'One'), card(2, 'Two')],
      }),
    });
    expect(screen.hasText('Card 1 of 2')).toBe(true);
    await screen.press('Yes to One');
    expect(socket.sent[1]).toEqual({
      type: 'room.swipe',
      tmdbId: 1,
      verdict: 1,
    });
    expect(screen.hasText('Card 2 of 2')).toBe(true);
    await screen.press('No to Two');
    expect(socket.sent[2]).toEqual({
      type: 'room.swipe',
      tmdbId: 2,
      verdict: -1,
    });
    expect(
      screen.hasText('Your answers are in. The others are on their cards.'),
    ).toBe(true);
    await screen.press('Show the result now');
    expect(socket.sent[3]).toEqual({type: 'room.finish'});
  });

  const done = (picks: unknown[]) =>
    state({status: 'done', result: {picks, mediator: 'rules'}} as never);
  const pick = {
    tmdbId: 9004,
    title: 'Rainlight',
    overview: 'One night of rain.',
    posterPath: null,
    runtimeMin: 94,
    rationale: 'It fits the vibes of each person.',
    minFit: 0.62,
    meanFit: 0.7,
    inTheatres: false,
    streamingOn: ['Netflix'],
  };

  test('the result opens the movie, and is announced one time', async () => {
    const onOpenMovie = jest.fn();
    const {screen, socket} = await openRoom(onOpenMovie);
    await socket.emit({type: 'room.state', room: done([pick])});
    await socket.emit({type: 'room.state', room: done([pick])});
    expect(screen.hasText('1. Rainlight')).toBe(true);
    expect(screen.hasText('Fit for the group: 62%')).toBe(true);
    expect(
      screen.hasText(
        'This product uses the TMDB API but is not endorsed or certified by TMDB.',
      ),
    ).toBe(true);
    expect(screen.hasText('Streaming availability data by JustWatch.')).toBe(
      true,
    );
    expect(
      (
        AccessibilityInfo.announceForAccessibility as jest.Mock
      ).mock.calls.filter(([text]) => text.includes('Rainlight')),
    ).toHaveLength(1);
    await screen.press(
      'Rainlight, On Netflix, It fits the vibes of each person., Fit for the group: 62%',
    );
    expect(onOpenMovie).toHaveBeenCalledWith({id: 9004, title: 'Rainlight'});
  });

  test('a guest sees the result with no link to a movie page', async () => {
    const {screen, socket} = await openRoom();
    await socket.emit({type: 'room.state', room: done([pick])});
    expect(screen.hasText('1. Rainlight')).toBe(true);
    expect(
      screen.renderer.root.findAll(
        node =>
          typeof node.props.onPress === 'function' &&
          String(node.props.accessibilityLabel).startsWith('Rainlight'),
      ),
    ).toHaveLength(0);
  });

  test('a full room shows the reason, and the socket closes', async () => {
    const {screen, socket, fake, onLeave} = await openRoom();
    await socket.emit({type: 'error', code: 'room_full', message: 'full'});
    expect(screen.hasText('The room is full.')).toBe(true);
    expect(socket.closed).toBe(true);
    expect(fake.sockets).toHaveLength(1);
    await screen.press('Back');
    expect(onLeave).toHaveBeenCalled();
  });

  test('the state of a different room changes nothing', async () => {
    const {screen, socket} = await openRoom();
    await socket.emit({
      type: 'room.state',
      room: state({roomId: 'zzzzzzzzzz'}),
    });
    expect(screen.hasText('In the room · 1')).toBe(false);
  });

  test('after a drop the screen keeps the room and says that it tries again', async () => {
    const {screen, socket} = await openRoom();
    await socket.emit({type: 'room.state', room: state()});
    expect(screen.hasText('The connection dropped. Trying again.')).toBe(false);
    await socket.drop();
    expect(screen.hasText('In the room · 1')).toBe(true);
    expect(screen.hasText('The connection dropped. Trying again.')).toBe(true);
    // The timer of the next try stops with the screen.
    await screen.unmount();
  });

  test('leaving tells the server and closes the socket', async () => {
    const {screen, socket, onLeave} = await openRoom();
    await socket.emit({type: 'room.state', room: state()});
    await screen.press('Back');
    expect(socket.sent[socket.sent.length - 1]).toEqual({type: 'room.leave'});
    expect(socket.closed).toBe(true);
    expect(onLeave).toHaveBeenCalled();
  });
});
