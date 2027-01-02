import type {RoomCard, RoomPick, RoomState, ServerEvent, VibeChip} from '@cinema/contracts';
import {ROOM_MAX_PARTICIPANTS} from '@cinema/contracts';
import {randomBytes} from 'node:crypto';
import {readJsonObject} from './adapters/llm';
import type {Adapters} from './adapters/registry';
import type {Cache} from './cache/cache';
import type {Db} from './db/db';
import {recordLlmUsage} from './db/repo';
import {Candidate, Voter, dealDeck, rankPicks} from './domain/consensus';
import type {TextEmbedder} from './embedText';
import type {Logger} from './log';

export const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
export const ROOMS_PER_HOUR = 10;
export const MEDIATIONS_PER_DAY = 5;
export const MEDIATION_TIMEOUT_MS = 5000;
const DECK_SIZE = 6;
const PICKS = 3;
const STREAMING_OFFERS = "('flatrate', 'free', 'ads')";

export class RoomError extends Error {
  constructor(
    public readonly code:
      | 'room_not_found'
      | 'room_full'
      | 'room_closed'
      | 'not_in_room'
      | 'not_host'
      | 'wrong_state'
      | 'rate_limited',
    message: string,
  ) {
    super(message);
  }
}

type Send = (event: ServerEvent) => void;

interface Participant {
  id: string;
  displayName: string;
  isGuest: boolean;
  chips: VibeChip[];
  votes: Map<number, 1 | -1>;
  sockets: Set<Send>;
}

interface CandidateRow extends RoomCard {
  mood: string | null;
  rating: number;
  tropes: string[];
  streamingOn: string[];
  inTheatres: boolean;
}

interface Room {
  roomId: string;
  hostId: string;
  region: string;
  cityId: string | null;
  providerNames: string[];
  status: RoomState['status'];
  participants: Map<string, Participant>;
  candidates: CandidateRow[];
  deck: RoomCard[];
  result: RoomState['result'];
  expiresAt: number;
}

export interface RoomsService {
  create: (
    hostId: string,
    options: {cityId?: string; providerNames: string[]; region: string},
  ) => Promise<{roomId: string; expiresAt: number}>;
  summary: (
    roomId: string,
  ) => {status: RoomState['status']; participants: number; expiresAt: number} | null;
  // Adds the socket to the room, and returns the function that takes it out.
  join: (
    roomId: string,
    participantId: string,
    isGuest: boolean,
    displayName: string,
    send: Send,
  ) => () => void;
  setChips: (roomId: string, participantId: string, chips: VibeChip[]) => void;
  swipe: (roomId: string, participantId: string, tmdbId: number, verdict: 1 | -1) => Promise<void>;
  start: (roomId: string, participantId: string) => Promise<void>;
  finish: (roomId: string, participantId: string) => Promise<void>;
  leave: (roomId: string, participantId: string) => void;
  // Resolves when no mediation is in progress.
  idle: () => Promise<void>;
  counts: () => Record<string, number>;
}

const RATIONALE_SYSTEM =
  'A group of friends selects a movie. For each movie in `picks`, write one sentence of at most ' +
  '25 words that says why it fits this group. Use only the facts in the input: the vibes of the ' +
  'group, the tropes of the movie, and where it can be watched. Answer with one JSON object and ' +
  'no other text: {"rationales": [{"tmdbId": 1, "sentence": "text"}]}.';

const newRoomId = (): string => {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  return [...randomBytes(10)].map(byte => letters[byte % letters.length]).join('');
};

// The rooms live in the memory of one process: with more than one instance
// of the server, the participants of a room must reach the same instance.
// The database gets the room at its start and its result at the end.
export const createRoomsService = (deps: {
  db: Db;
  cache: Cache;
  adapters: Adapters;
  embed: TextEmbedder;
  log: Logger;
  now?: () => number;
}): RoomsService => {
  const {db, cache, adapters, log} = deps;
  const now = deps.now ?? Date.now;
  const rooms = new Map<string, Room>();
  const running = new Set<Promise<void>>();

  const stateFor = (room: Room, you: string): RoomState => ({
    roomId: room.roomId,
    status: room.status,
    you,
    hostId: room.hostId,
    participants: [...room.participants.values()].map(participant => ({
      id: participant.id,
      displayName: participant.displayName,
      isGuest: participant.isGuest,
      connected: participant.sockets.size > 0,
      chips: participant.chips,
      swiped: room.deck.filter(card => participant.votes.has(card.tmdbId)).length,
    })),
    deck: room.status === 'lobby' ? [] : room.deck,
    yourVotes: Object.fromEntries(room.participants.get(you)?.votes ?? []),
    result: room.result,
    expiresAt: new Date(room.expiresAt).toISOString(),
  });

  const broadcast = (room: Room): void => {
    room.participants.forEach(participant =>
      participant.sockets.forEach(send => {
        try {
          send({type: 'room.state', room: stateFor(room, participant.id)});
        } catch (error) {
          log.warn('room state not sent', {error: String(error)});
        }
      }),
    );
  };

  const live = (roomId: string): Room => {
    const room = rooms.get(roomId);
    if (!room) {
      throw new RoomError('room_not_found', 'No such room');
    }
    if (room.status !== 'expired' && room.expiresAt <= now()) {
      room.status = 'expired';
      broadcast(room);
      db.query(
        "UPDATE consensus_rooms SET status = 'expired' WHERE room_id = $1 AND status <> 'done'",
        [roomId],
      ).catch(() => undefined);
    }
    return room;
  };

  const member = (room: Room, participantId: string): Participant => {
    const participant = room.participants.get(participantId);
    if (!participant) {
      throw new RoomError('not_in_room', 'Join the room first');
    }
    return participant;
  };

  // The movies that the group can watch: in the theatres of the city, or on
  // a streaming service of the group. No other movie can be a pick.
  const loadCandidates = async (room: Room): Promise<CandidateRow[]> => {
    let theatreIds: number[] = [];
    if (room.cityId) {
      try {
        theatreIds = await adapters.showtimes.nowPlaying(
          room.cityId,
          new Date(now()).toISOString().slice(0, 10),
          await adapters.tmdb.listIds('now_playing'),
        );
      } catch (error) {
        log.warn('theatre list not read', {error: String(error)});
      }
    }
    const patterns = room.providerNames.map(name => `%${name.replace(/[\\%_]/g, c => `\\${c}`)}%`);
    const rows = await db.query<{
      tmdb_id: number;
      title: string;
      overview: string;
      poster_path: string | null;
      runtime_min: number | null;
      vote_average: number | null;
      micro_tropes: string[];
      mood: string | null;
      streaming_on: string[] | null;
    }>(
      `SELECT m.tmdb_id, m.title, m.overview, m.poster_path, m.runtime_min, m.vote_average,
              m.micro_tropes, p.mood,
              (SELECT array_agg(DISTINCT w.provider_name ORDER BY w.provider_name)
               FROM watch_availability w
               WHERE w.tmdb_id = m.tmdb_id AND w.region = $1 AND w.offer IN ${STREAMING_OFFERS}
                 AND cardinality($2::text[]) > 0
                 AND lower(w.provider_name) LIKE ANY($2::text[])) AS streaming_on
       FROM movies_enriched m LEFT JOIN color_palettes p ON p.tmdb_id = m.tmdb_id
       WHERE m.enriched_at IS NOT NULL`,
      [room.region, patterns],
    );
    const inTheatres = new Set(theatreIds);
    return rows
      .map(row => ({
        tmdbId: row.tmdb_id,
        title: row.title,
        overview: row.overview,
        posterPath: row.poster_path,
        runtimeMin: row.runtime_min,
        mood: row.mood,
        rating: row.vote_average ?? 0,
        tropes: row.micro_tropes,
        streamingOn: row.streaming_on ?? [],
        inTheatres: inTheatres.has(row.tmdb_id),
      }))
      .filter(row => row.inTheatres || row.streamingOn.length > 0);
  };

  const card = ({tmdbId, title, overview, posterPath, runtimeMin}: CandidateRow): RoomCard => ({
    tmdbId,
    title,
    overview,
    posterPath,
    runtimeMin,
  });

  const whereText = (row: CandidateRow): string =>
    [
      row.inTheatres ? 'in theatres near you' : null,
      row.streamingOn.length ? `on ${row.streamingOn.join(' and ')}` : null,
    ]
      .filter(Boolean)
      .join(' and ');

  // The sentence with no model: the vibes that the group shares, and where.
  const templateRationale = (row: CandidateRow, room: Room): string => {
    const counts = new Map<string, number>();
    room.participants.forEach(participant =>
      participant.chips.forEach(chip => counts.set(chip, (counts.get(chip) ?? 0) + 1)),
    );
    const top = [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 2)
      .map(([chip]) => chip);
    const vibes =
      top.length > 0 ? `the group's ${top.join(' and ')} picks` : 'the answers of the group';
    return `The closest fit for ${vibes}, ${whereText(row)}.`;
  };

  const modelRationales = async (
    room: Room,
    rows: CandidateRow[],
  ): Promise<Map<number, string>> => {
    const day = new Date(now()).toISOString().slice(0, 10);
    const used = await cache.incr(`budget:room:${room.hostId}:${day}`, 1, 36 * 60 * 60 * 1000);
    if (used > MEDIATIONS_PER_DAY) {
      return new Map();
    }
    const startedAt = now();
    try {
      const result = await adapters.llm.complete({
        task: 'room_rationale',
        system: RATIONALE_SYSTEM,
        input: {
          vibes: [...room.participants.values()].map(participant => participant.chips),
          picks: rows.map(row => ({
            tmdbId: row.tmdbId,
            title: row.title,
            tropes: row.tropes,
            where: whereText(row),
          })),
        },
        maxTokens: 400,
        timeoutMs: MEDIATION_TIMEOUT_MS,
      });
      await recordLlmUsage(db, {
        feature: 'room_rationale',
        principalId: room.hostId,
        outcome: 'ok',
        ...result,
      });
      const answer = readJsonObject(result.text) as {rationales?: unknown};
      const allowed = new Set(rows.map(row => row.tmdbId));
      const sentences = new Map<number, string>();
      (Array.isArray(answer.rationales) ? answer.rationales : []).forEach(item => {
        const {tmdbId, sentence} = (item ?? {}) as {tmdbId?: unknown; sentence?: unknown};
        if (typeof tmdbId === 'number' && allowed.has(tmdbId) && typeof sentence === 'string') {
          const text = sentence.replace(/\s+/g, ' ').trim();
          if (text.length >= 10 && text.length <= 240) {
            sentences.set(tmdbId, text);
          }
        }
      });
      return sentences;
    } catch (error) {
      log.warn('room rationale fell back to the template', {error: String(error)});
      await recordLlmUsage(db, {
        feature: 'room_rationale',
        principalId: room.hostId,
        model: adapters.llm.model,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: now() - startedAt,
        outcome: 'fallback',
      }).catch(() => undefined);
      return new Map();
    }
  };

  const mediate = async (room: Room): Promise<void> => {
    room.status = 'mediating';
    broadcast(room);
    try {
      const ids = room.candidates.map(row => row.tmdbId);
      const vectors = new Map<number, number[]>();
      if (ids.length > 0) {
        const rows = await db.query<{tmdb_id: number; embedding: string}>(
          `SELECT tmdb_id, embedding::text AS embedding FROM embeddings
           WHERE kind = 'vibe' AND model = $1 AND tmdb_id = ANY($2::int[])`,
          [adapters.embeddings.model, ids],
        );
        rows.forEach(row => vectors.set(row.tmdb_id, JSON.parse(row.embedding) as number[]));
      }
      const candidates: Candidate[] = room.candidates.map(row => ({
        tmdbId: row.tmdbId,
        vector: vectors.get(row.tmdbId) ?? null,
        tropes: row.tropes,
      }));
      const voters: Voter[] = [];
      for (const participant of room.participants.values()) {
        let chipVector: number[] | null = null;
        if (participant.chips.length > 0) {
          try {
            chipVector = await deps.embed(participant.chips.join(', ').replace(/-/g, ' '));
          } catch (error) {
            log.warn('vibes not embedded', {error: String(error)});
          }
        }
        voters.push({id: participant.id, chipVector, votes: participant.votes});
      }
      const ranked = rankPicks(candidates, voters, PICKS);
      const byId = new Map(room.candidates.map(row => [row.tmdbId, row]));
      const rows = ranked.map(pick => byId.get(pick.tmdbId)!);
      const sentences =
        rows.length > 0 ? await modelRationales(room, rows) : new Map<number, string>();
      const picks: RoomPick[] = ranked.map(pick => {
        const row = byId.get(pick.tmdbId)!;
        return {
          ...card(row),
          inTheatres: row.inTheatres,
          streamingOn: row.streamingOn,
          minFit: Math.round(pick.minFit * 1000) / 1000,
          meanFit: Math.round(pick.meanFit * 1000) / 1000,
          rationale: sentences.get(pick.tmdbId) ?? templateRationale(row, room),
        };
      });
      room.result = {
        picks,
        // 'llm' when the model wrote each sentence.
        mediator:
          picks.length > 0 && picks.every(pick => sentences.has(pick.tmdbId)) ? 'llm' : 'rules',
      };
    } catch (error) {
      log.error('mediation failed', {roomId: room.roomId, error: String(error)});
      room.result = {picks: [], mediator: 'rules'};
    }
    room.status = 'done';
    broadcast(room);
    try {
      await db.transaction(async tx => {
        await tx.query(
          "UPDATE consensus_rooms SET status = 'done', result = $2::jsonb WHERE room_id = $1",
          [room.roomId, JSON.stringify(room.result)],
        );
        for (const participant of room.participants.values()) {
          await tx.query(
            `INSERT INTO consensus_participants (room_id, participant_id, display_name, is_guest, chips, ready)
             VALUES ($1, $2, $3, $4, $5::text[], true) ON CONFLICT DO NOTHING`,
            [
              room.roomId,
              participant.id,
              participant.displayName,
              participant.isGuest,
              participant.chips,
            ],
          );
          for (const [tmdbId, verdict] of participant.votes) {
            await tx.query(
              `INSERT INTO consensus_votes (room_id, participant_id, tmdb_id, verdict)
               VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
              [room.roomId, participant.id, tmdbId, verdict],
            );
          }
        }
      });
    } catch (error) {
      log.warn('room result not saved', {roomId: room.roomId, error: String(error)});
    }
  };

  const track = (job: Promise<void>): Promise<void> => {
    running.add(job);
    job.finally(() => running.delete(job)).catch(() => undefined);
    return job;
  };

  const everyoneAnswered = (room: Room): boolean =>
    room.deck.length > 0 &&
    [...room.participants.values()].every(participant =>
      room.deck.every(item => participant.votes.has(item.tmdbId)),
    );

  return {
    create: async (hostId, {cityId, providerNames, region}) => {
      const hour = Math.floor(now() / 3_600_000);
      if ((await cache.incr(`rl:rooms:${hostId}:${hour}`, 1, 2 * 3_600_000)) > ROOMS_PER_HOUR) {
        throw new RoomError('rate_limited', 'Too many rooms in one hour');
      }
      // The rooms that ended leave the memory.
      rooms.forEach((room, id) => {
        if (room.expiresAt + ROOM_TTL_MS < now()) {
          rooms.delete(id);
        }
      });
      const room: Room = {
        roomId: newRoomId(),
        hostId,
        region,
        cityId: cityId ?? null,
        providerNames,
        status: 'lobby',
        participants: new Map(),
        candidates: [],
        deck: [],
        result: null,
        expiresAt: now() + ROOM_TTL_MS,
      };
      await db.query(
        `INSERT INTO consensus_rooms (room_id, host_id, region, city_id, provider_names, status, expires_at)
         VALUES ($1, $2, $3, $4, $5::text[], 'lobby', $6)`,
        [
          room.roomId,
          hostId,
          region,
          room.cityId,
          providerNames,
          new Date(room.expiresAt).toISOString(),
        ],
      );
      rooms.set(room.roomId, room);
      return {roomId: room.roomId, expiresAt: room.expiresAt};
    },

    summary: roomId => {
      const room = rooms.get(roomId);
      if (!room) {
        return null;
      }
      live(roomId);
      return {status: room.status, participants: room.participants.size, expiresAt: room.expiresAt};
    },

    join: (roomId, participantId, isGuest, displayName, send) => {
      const room = live(roomId);
      if (room.status === 'expired') {
        throw new RoomError('room_closed', 'The room has ended');
      }
      let participant = room.participants.get(participantId);
      if (!participant) {
        // A person who comes after the cards started cannot answer them all
        // in time, so the room takes new people in the lobby only.
        if (room.status !== 'lobby') {
          throw new RoomError('room_closed', 'The room has started');
        }
        if (room.participants.size >= ROOM_MAX_PARTICIPANTS) {
          throw new RoomError('room_full', 'The room is full');
        }
        participant = {
          id: participantId,
          displayName,
          isGuest,
          chips: [],
          votes: new Map(),
          sockets: new Set(),
        };
        room.participants.set(participantId, participant);
      } else {
        participant.displayName = displayName;
      }
      participant.sockets.add(send);
      broadcast(room);
      const joined = participant;
      return () => {
        joined.sockets.delete(send);
        if (rooms.get(roomId) === room) {
          broadcast(room);
        }
      };
    },

    setChips: (roomId, participantId, chips) => {
      const room = live(roomId);
      const participant = member(room, participantId);
      if (room.status !== 'lobby' && room.status !== 'voting') {
        throw new RoomError('wrong_state', 'The vibes are closed');
      }
      participant.chips = [...new Set(chips)];
      broadcast(room);
    },

    start: async (roomId, participantId) => {
      const room = live(roomId);
      member(room, participantId);
      if (participantId !== room.hostId) {
        throw new RoomError('not_host', 'Only the host can start');
      }
      if (room.status !== 'lobby') {
        throw new RoomError('wrong_state', 'The room has started');
      }
      // The state changes before the first wait, so a second start is refused.
      room.status = 'voting';
      try {
        room.candidates = await loadCandidates(room);
      } catch (error) {
        log.error('candidates not read', {roomId, error: String(error)});
        room.candidates = [];
      }
      room.deck = dealDeck(room.candidates, DECK_SIZE).map(card);
      db.query("UPDATE consensus_rooms SET status = 'voting' WHERE room_id = $1", [roomId]).catch(
        () => undefined,
      );
      if (room.deck.length === 0) {
        // Nothing to vote on: the group gets an empty result at once.
        await track(mediate(room));
        return;
      }
      broadcast(room);
    },

    swipe: async (roomId, participantId, tmdbId, verdict) => {
      const room = live(roomId);
      const participant = member(room, participantId);
      if (room.status !== 'voting') {
        throw new RoomError('wrong_state', 'The cards are closed');
      }
      if (!room.deck.some(item => item.tmdbId === tmdbId)) {
        throw new RoomError('wrong_state', 'This movie is not a card of the room');
      }
      participant.votes.set(tmdbId, verdict);
      if (everyoneAnswered(room)) {
        await track(mediate(room));
        return;
      }
      broadcast(room);
    },

    finish: async (roomId, participantId) => {
      const room = live(roomId);
      member(room, participantId);
      if (participantId !== room.hostId) {
        throw new RoomError('not_host', 'Only the host can end the cards');
      }
      if (room.status !== 'voting') {
        throw new RoomError('wrong_state', 'The cards are not open');
      }
      await track(mediate(room));
    },

    leave: (roomId, participantId) => {
      const room = rooms.get(roomId);
      const participant = room?.participants.get(participantId);
      if (!room || !participant) {
        return;
      }
      participant.sockets.clear();
      // In the lobby the person goes. After the start the answers stay.
      if (room.status === 'lobby' && participantId !== room.hostId) {
        room.participants.delete(participantId);
      }
      broadcast(room);
      if (room.status === 'voting' && everyoneAnswered(room)) {
        track(mediate(room));
      }
    },

    idle: async () => {
      while (running.size > 0) {
        await Promise.all([...running]);
      }
    },

    counts: () => {
      const counts: Record<string, number> = {};
      rooms.forEach(room => {
        counts[room.status] = (counts[room.status] ?? 0) + 1;
      });
      return counts;
    },
  };
};
