import {CreateRoomResponseSchema, RoomSummarySchema, SessionSchema} from '@cinema/contracts';
import {HttpResponse, http} from 'msw';
import {afterEach, describe, expect, it} from 'vitest';
import {Candidate, Voter, dealDeck, fitOf, rankPicks} from '../src/domain/consensus';
import {runPipeline} from '../src/pipeline/run';
import {TestWorld, createWorld} from './helpers';
import {TestSocket, openSocket} from './socket';

const LLM_URL = 'https://api.anthropic.com/v1/messages';
const voter = (
  id: string,
  votes: [number, 1 | -1][] = [],
  chipVector: number[] | null = null,
): Voter => ({
  id,
  chipVector,
  votes: new Map(votes),
});
const movie = (
  tmdbId: number,
  tropes: string[] = [],
  vector: number[] | null = null,
): Candidate => ({
  tmdbId,
  tropes,
  vector,
});

describe('scoring', () => {
  it('gives a yes to the card more weight than the vibes, and a no the least', () => {
    const cards = [movie(1), movie(2), movie(3)];
    const byId = new Map(cards.map(card => [card.tmdbId, card]));
    const person = voter('a', [
      [1, 1],
      [2, -1],
    ]);
    expect(fitOf(person, cards[0]!, byId)).toBeCloseTo(0.85);
    expect(fitOf(person, cards[1]!, byId)).toBeCloseTo(0.15);
    // No answer and no shared trope: the middle.
    expect(fitOf(person, cards[2]!, byId)).toBeCloseTo(0.5);
  });

  it('moves a movie with no answer by the tropes that it shares with the answers', () => {
    const cards = [
      movie(1, ['heist', 'twisty']),
      movie(2, ['grief']),
      movie(3, ['heist', 'twisty']),
      movie(4, ['grief']),
    ];
    const byId = new Map(cards.map(card => [card.tmdbId, card]));
    const person = voter('a', [
      [1, 1],
      [2, -1],
    ]);
    expect(fitOf(person, cards[2]!, byId)).toBeGreaterThan(0.5);
    expect(fitOf(person, cards[3]!, byId)).toBeLessThan(0.5);
  });

  it('uses the vibes of the voter when the movie has a vector', () => {
    const byId = new Map<number, Candidate>();
    const near = fitOf(voter('a', [], [1, 0]), movie(1, [], [1, 0]), byId);
    const far = fitOf(voter('a', [], [1, 0]), movie(2, [], [-1, 0]), byId);
    expect(near).toBeCloseTo(0.8);
    expect(far).toBeCloseTo(0.2);
  });

  it('puts first the movie that is best for the person who likes it least', () => {
    // Movie 1: one loves it, one refuses it. Movie 2: the two accept it.
    const cards = [movie(1), movie(2), movie(3)];
    const voters = [
      voter('a', [
        [1, 1],
        [2, 1],
        [3, -1],
      ]),
      voter('b', [
        [1, -1],
        [2, 1],
        [3, -1],
      ]),
    ];
    const picks = rankPicks(cards, voters, 3);
    expect(picks.map(pick => pick.tmdbId)).toEqual([2, 1, 3]);
    expect(picks[0]).toMatchObject({minFit: 0.85, meanFit: 0.85});
    expect(picks[1]?.minFit).toBeCloseTo(0.15);
  });

  it('takes a movie that a different movie dominates after the Pareto front only', () => {
    // 3 is worse than 2 for each voter. 1 is in the front: best for voter a.
    const cards = [movie(1), movie(2), movie(3)];
    const voters = [
      voter('a', [
        [1, 1],
        [2, 1],
        [3, -1],
      ]),
      voter('b', [
        [1, -1],
        [2, 1],
      ]),
    ];
    expect(rankPicks(cards, voters, 3).map(pick => pick.tmdbId)).toEqual([2, 1, 3]);
    expect(rankPicks(cards, voters, 1).map(pick => pick.tmdbId)).toEqual([2]);
  });

  it('gives the same picks for the same answers, and none with no voter or no movie', () => {
    const cards = [movie(5), movie(4), movie(6)];
    const voters = [voter('a'), voter('b')];
    expect(rankPicks(cards, voters).map(pick => pick.tmdbId)).toEqual([4, 5, 6]);
    expect(rankPicks(cards, [])).toEqual([]);
    expect(rankPicks([], voters)).toEqual([]);
  });

  it('deals cards of different moods, the best rating first', () => {
    const movies = [
      {tmdbId: 1, mood: 'a', rating: 9},
      {tmdbId: 2, mood: 'a', rating: 8},
      {tmdbId: 3, mood: 'b', rating: 7},
      {tmdbId: 4, mood: null, rating: 6},
      {tmdbId: 5, mood: 'a', rating: 5},
    ];
    expect(dealDeck(movies, 4).map(item => item.tmdbId)).toEqual([1, 3, 4, 2]);
    expect(dealDeck(movies, 10)).toHaveLength(5);
    expect(dealDeck([], 6)).toEqual([]);
  });
});

describe('rooms', () => {
  let world: TestWorld;
  let sockets: TestSocket[] = [];
  let hostToken: string;
  afterEach(async () => {
    sockets.forEach(socket => socket.close());
    sockets = [];
    await world?.close();
  });

  const open = async (options: Parameters<typeof createWorld>[0] = {}) => {
    world = await createWorld({flagsOn: ['group_consensus'], ...options});
    await runPipeline({
      db: world.db,
      adapters: world.adapters,
      regions: world.config.regions,
      log: world.log,
    });
    hostToken = await world.signIn();
  };
  const createRoom = async (payload: object = {cityId: 'blr', providerNames: ['netflix']}) => {
    const response = await world.app.inject({
      method: 'POST',
      url: '/v1/rooms',
      payload,
      headers: {authorization: `Bearer ${hostToken}`},
    });
    expect(response.statusCode).toBe(200);
    return CreateRoomResponseSchema.parse(response.json());
  };
  const guestToken = async (roomId: string) => {
    const response = await world.app.inject({
      method: 'POST',
      url: '/v1/session/guest',
      payload: {roomId},
    });
    expect(response.statusCode).toBe(200);
    return SessionSchema.parse(response.json());
  };
  const connect = async (token?: string) => {
    const socket = await openSocket(world, token);
    sockets.push(socket);
    return socket;
  };
  const join = async (token: string, roomId: string, displayName: string) => {
    const socket = await connect(token);
    socket.send({type: 'room.join', roomId, displayName});
    await socket.room(room => room.participants.some(person => person.displayName === displayName));
    return socket;
  };
  const answerAll = async (socket: TestSocket, verdict: (tmdbId: number) => 1 | -1) => {
    const room = await socket.room(state => state.deck.length > 0);
    room.deck.forEach(card =>
      socket.send({type: 'room.swipe', tmdbId: card.tmdbId, verdict: verdict(card.tmdbId)}),
    );
  };

  it('takes a host and a guest from the link to three picks that the group can watch', async () => {
    await open();
    const {roomId, joinUrl} = await createRoom();
    expect(joinUrl).toBe(`rn-movie-app://room/${roomId}`);
    expect(roomId).toMatch(/^[a-z2-9]{10}$/);

    const host = await join(hostToken, roomId, 'Asha');
    const guestSession = await guestToken(roomId);
    expect(guestSession.principalId).toMatch(/^guest:/);
    const guest = await join(guestSession.token, roomId, 'Ravi');

    host.send({type: 'room.prefs', chips: ['rainy-night', 'mystery']});
    guest.send({type: 'room.prefs', chips: ['mystery', 'cozy', 'cozy']});
    const lobby = await host.room(room =>
      room.participants.every(person => person.chips.length === 2),
    );
    expect(lobby).toMatchObject({status: 'lobby', you: 'tmdb:42', hostId: 'tmdb:42', deck: []});
    expect(
      lobby.participants.map(person => [person.displayName, person.isGuest, person.connected]),
    ).toEqual([
      ['Asha', false, true],
      ['Ravi', true, true],
    ]);

    host.send({type: 'room.start'});
    const voting = await guest.room(room => room.status === 'voting');
    // In theatres in the city: 9007, 9008, 9003. On Netflix in India: 9001, 9002.
    expect(voting.deck.map(card => card.tmdbId).sort()).toEqual([9001, 9002, 9003, 9007, 9008]);
    expect(voting.you).toBe(guestSession.principalId);

    await answerAll(host, tmdbId => (tmdbId === 9008 || tmdbId === 9001 ? 1 : -1));
    await answerAll(guest, tmdbId => (tmdbId === 9008 ? 1 : -1));
    const done = await host.room(room => room.status === 'done');
    const picks = done.result?.picks ?? [];
    expect(picks).toHaveLength(3);
    // The one movie that the two said yes to.
    expect(picks[0]).toMatchObject({
      tmdbId: 9008,
      title: 'Glass Harbor',
      inTheatres: true,
      streamingOn: [],
    });
    expect(picks[0]!.minFit).toBeGreaterThan(picks[1]!.minFit);
    expect(picks[1]).toMatchObject({tmdbId: 9001, inTheatres: false, streamingOn: ['Netflix']});
    expect(picks.every(pick => [9001, 9002, 9003, 9007, 9008].includes(pick.tmdbId))).toBe(true);
    expect(done.result?.mediator).toBe('llm');
    expect(picks[0]!.rationale).toBe('Glass Harbor suits this group and is in theatres near you.');
    expect((await guest.room(room => room.status === 'done')).result).toEqual(done.result);

    await world.rooms.idle();
    expect(
      await world.db.query('SELECT status FROM consensus_rooms WHERE room_id = $1', [roomId]),
    ).toEqual([{status: 'done'}]);
    expect(
      Number(
        (await world.db.query<{n: number}>('SELECT count(*)::int AS n FROM consensus_votes'))[0]!.n,
      ),
    ).toBe(10);
  });

  it('gives picks from the streaming services only, for a room with no city', async () => {
    await open();
    const {roomId} = await createRoom({providerNames: ['prime']});
    const host = await join(hostToken, roomId, 'Asha');
    host.send({type: 'room.start'});
    await answerAll(host, () => 1);
    const done = await host.room(room => room.status === 'done');
    expect(done.result?.picks.map(pick => pick.tmdbId).sort()).toEqual([9004, 9005]);
    expect(
      done.result?.picks.every(
        pick => !pick.inTheatres && pick.streamingOn[0] === 'Amazon Prime Video',
      ),
    ).toBe(true);
  });

  it('ends with no pick when the group can watch nothing', async () => {
    await open();
    const {roomId} = await createRoom({providerNames: ['a-service-with-no-movie']});
    const host = await join(hostToken, roomId, 'Asha');
    host.send({type: 'room.start'});
    expect((await host.room(room => room.status === 'done')).result).toEqual({
      picks: [],
      mediator: 'rules',
    });
  });

  it('writes the sentences with the template when the model fails', async () => {
    await open({handlers: [http.post(LLM_URL, () => new HttpResponse(null, {status: 500}))]});
    const {roomId} = await createRoom();
    const host = await join(hostToken, roomId, 'Asha');
    host.send({type: 'room.prefs', chips: ['tense']});
    host.send({type: 'room.start'});
    await answerAll(host, tmdbId => (tmdbId === 9008 ? 1 : -1));
    const done = await host.room(room => room.status === 'done');
    expect(done.result?.mediator).toBe('rules');
    expect(done.result?.picks[0]).toMatchObject({
      tmdbId: 9008,
      rationale: "The closest fit for the group's tense picks, in theatres near you.",
    });
  });

  it('drops a sentence of the model for a movie that is not a pick', async () => {
    await open({
      handlers: [
        http.post(LLM_URL, async ({request}) => {
          const body = (await request.clone().json()) as {messages: {content: string}[]};
          if (!body.messages[0]?.content.includes('room_rationale')) {
            return undefined;
          }
          return HttpResponse.json({
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  rationales: [{tmdbId: 1, sentence: 'Watch this other movie instead.'}],
                }),
              },
            ],
            usage: {input_tokens: 1, output_tokens: 1},
          });
        }),
      ],
    });
    const {roomId} = await createRoom();
    const host = await join(hostToken, roomId, 'Asha');
    host.send({type: 'room.start'});
    await answerAll(host, () => 1);
    const done = await host.room(room => room.status === 'done');
    expect(done.result?.mediator).toBe('rules');
    expect(done.result?.picks.every(pick => pick.rationale.startsWith('The closest fit'))).toBe(
      true,
    );
  });

  it('lets the host end the cards before each person answered', async () => {
    await open();
    const {roomId} = await createRoom();
    const host = await join(hostToken, roomId, 'Asha');
    const guest = await join((await guestToken(roomId)).token, roomId, 'Ravi');
    host.send({type: 'room.start'});
    await answerAll(host, () => 1);
    expect((await host.room(room => room.participants[0]!.swiped === 5)).status).toBe('voting');
    guest.send({type: 'room.finish'});
    expect((await guest.next('error')).code).toBe('not_host');
    host.send({type: 'room.finish'});
    expect((await host.room(room => room.status === 'done')).result?.picks).toHaveLength(3);
  });

  it('gives the state again to a person who comes back', async () => {
    await open();
    const {roomId} = await createRoom();
    const host = await join(hostToken, roomId, 'Asha');
    host.send({type: 'room.prefs', chips: ['epic']});
    host.send({type: 'room.start'});
    const deck = (await host.room(room => room.status === 'voting')).deck;
    host.send({type: 'room.swipe', tmdbId: deck[0]!.tmdbId, verdict: 1});
    await host.room(room => room.participants[0]!.swiped === 1);
    host.close();
    const again = await connect(hostToken);
    again.send({type: 'room.join', roomId, displayName: 'Asha'});
    const state = await again.room(room => room.status === 'voting');
    expect(state.participants).toHaveLength(1);
    expect(state.participants[0]).toMatchObject({chips: ['epic'], swiped: 1, connected: true});
    expect(state.yourVotes).toEqual({[deck[0]!.tmdbId]: 1});
  });

  it('refuses what a participant must not do', async () => {
    await open();
    const {roomId} = await createRoom();
    const host = await join(hostToken, roomId, 'Asha');
    const guest = await join((await guestToken(roomId)).token, roomId, 'Ravi');
    guest.send({type: 'room.start'});
    expect((await guest.next('error')).code).toBe('not_host');
    guest.send({type: 'room.swipe', tmdbId: 9008, verdict: 1});
    expect((await guest.next('error')).code).toBe('wrong_state');
    host.send({type: 'room.start'});
    await host.room(room => room.status === 'voting');
    host.send({type: 'room.swipe', tmdbId: 9004, verdict: 1});
    expect((await host.next('error')).code).toBe('wrong_state');
    host.send({type: 'room.start'});
    expect((await host.next('error')).code).toBe('wrong_state');
    // A new person cannot come in after the start.
    const late = await connect((await guestToken(roomId)).token);
    late.send({type: 'room.join', roomId, displayName: 'Late'});
    expect((await late.next('error')).code).toBe('room_closed');
  });

  it('keeps a guest in the room of the token', async () => {
    await open();
    const first = await createRoom();
    const second = await createRoom();
    const {token} = await guestToken(first.roomId);
    const guest = await connect(token);
    guest.send({type: 'room.join', roomId: second.roomId, displayName: 'Ravi'});
    expect((await guest.next('error')).code).toBe('unauthorized');
    guest.send({
      type: 'companion.ask',
      askId: 'a',
      tmdbId: 9004,
      mode: 'pre',
      question: 'What is it?',
      seen: false,
    });
    expect((await guest.next('error')).code).toBe('feature_off');
    const headers = {authorization: `Bearer ${token}`};
    for (const [method, url] of [
      ['GET', '/v1/flags'],
      ['GET', '/v1/movies/9004/enriched'],
      ['POST', '/v1/rooms'],
      ['GET', `/v1/rooms/${second.roomId}`],
    ] as const) {
      const response = await world.app.inject({
        method,
        url,
        headers,
        payload: method === 'POST' ? {cityId: 'blr'} : undefined,
      });
      expect([url, response.statusCode]).toEqual([url, 403]);
    }
    const own = await world.app.inject({method: 'GET', url: `/v1/rooms/${first.roomId}`, headers});
    expect(RoomSummarySchema.parse(own.json())).toMatchObject({
      status: 'lobby',
      participants: 0,
      isFull: false,
    });
  });

  it('takes 8 people, and no more', async () => {
    await open();
    const {roomId} = await createRoom();
    await join(hostToken, roomId, 'Host');
    for (let index = 1; index < 8; index++) {
      await join((await guestToken(roomId)).token, roomId, `Guest ${index}`);
    }
    const ninth = await connect((await guestToken(roomId)).token);
    ninth.send({type: 'room.join', roomId, displayName: 'Ninth'});
    expect((await ninth.next('error')).code).toBe('room_full');
  });

  it('ends a room after 2 hours', async () => {
    let time = Date.UTC(2027, 0, 5, 10);
    await open({now: () => time});
    const {roomId} = await createRoom();
    const {token} = await guestToken(roomId);
    time += 2 * 60 * 60 * 1000 + 1;
    expect(
      (await world.app.inject({method: 'POST', url: '/v1/session/guest', payload: {roomId}}))
        .statusCode,
    ).toBe(404);
    // The token of the guest ended with the room.
    const socket = await connect();
    socket.send({type: 'auth', token});
    expect((await socket.next('error')).code).toBe('unauthorized');
    expect(await socket.closed).toBe(4401);
  });

  it('refuses a socket with no token, and a message that is not valid', async () => {
    await open();
    const anonymous = await connect();
    anonymous.send({type: 'room.join', roomId: 'abcdefghij', displayName: 'X'});
    expect((await anonymous.next('error')).code).toBe('unauthorized');
    expect(await anonymous.closed).toBe(4401);

    const socket = await connect(hostToken);
    socket.sendRaw('{not json');
    expect((await socket.next('error')).code).toBe('invalid_message');
    socket.sendRaw(JSON.stringify({type: 'room.prefs', chips: ['not-a-chip']}));
    expect((await socket.next('error')).code).toBe('invalid_message');
    socket.send({type: 'room.prefs', chips: ['cozy']});
    expect((await socket.next('error')).code).toBe('not_in_room');
    socket.send({type: 'room.join', roomId: 'nosuchroom', displayName: 'X'});
    expect((await socket.next('error')).code).toBe('room_not_found');
    socket.send({type: 'ping'});
    await socket.next('pong');
  });

  it('needs a city or a service to make a room, and limits the rooms of one host', async () => {
    await open();
    const headers = {authorization: `Bearer ${hostToken}`};
    expect(
      (await world.app.inject({method: 'POST', url: '/v1/rooms', headers, payload: {}})).statusCode,
    ).toBe(400);
    for (let index = 0; index < 10; index++) {
      await createRoom();
    }
    const eleventh = await world.app.inject({
      method: 'POST',
      url: '/v1/rooms',
      headers,
      payload: {cityId: 'blr'},
    });
    expect(eleventh.statusCode).toBe(429);
  });

  it('does not exist when its flag is off', async () => {
    world = await createWorld();
    hostToken = await world.signIn();
    const headers = {authorization: `Bearer ${hostToken}`};
    expect(
      (
        await world.app.inject({
          method: 'POST',
          url: '/v1/rooms',
          headers,
          payload: {cityId: 'blr'},
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await world.app.inject({
          method: 'POST',
          url: '/v1/session/guest',
          payload: {roomId: 'abcdefghij'},
        })
      ).statusCode,
    ).toBe(404);
    const socket = await connect(hostToken);
    socket.send({type: 'room.join', roomId: 'abcdefghij', displayName: 'X'});
    expect((await socket.next('error')).code).toBe('feature_off');
  });
});
