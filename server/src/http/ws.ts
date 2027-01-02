import {ClientEventSchema} from '@cinema/contracts';
import type {FlagName, ServerEvent} from '@cinema/contracts';
import type {FastifyInstance} from 'fastify';
import type {CompanionService} from '../ai/companion';
import type {Logger} from '../log';
import {RoomError, RoomsService} from '../rooms';
import {TokenPayload, verifyToken} from './auth';

const AUTH_TIMEOUT_MS = 5000;
// The messages of one socket in 10 seconds.
const MESSAGE_LIMIT = 40;

export interface SocketDeps {
  rooms: RoomsService;
  companion: CompanionService;
  log: Logger;
  sessionSecret: string;
  flagsOn: string[];
  now: () => number;
}

// One socket for the live features: the rooms, and the answers of the
// companion. The first message is the session token.
export const registerSocket = (app: FastifyInstance, deps: SocketDeps): void => {
  const {rooms, companion, log} = deps;
  const isOn = (flag: FlagName) => deps.flagsOn.includes(flag);

  app.get('/v1/ws', {websocket: true}, socket => {
    let principal: TokenPayload | null = null;
    let room: {roomId: string; leave: () => void} | null = null;
    let windowStart = deps.now();
    let inWindow = 0;

    const send = (event: ServerEvent): void => {
      if (socket.readyState === socket.OPEN) {
        socket.send(JSON.stringify(event));
      }
    };
    const fail = (code: string, message: string): void => send({type: 'error', code, message});
    const authTimer = setTimeout(() => {
      if (principal === null) {
        fail('unauthorized', 'No session token came');
        socket.close(4401);
      }
    }, AUTH_TIMEOUT_MS);

    const handle = async (raw: string): Promise<void> => {
      if (deps.now() - windowStart > 10_000) {
        windowStart = deps.now();
        inWindow = 0;
      }
      if (++inWindow > MESSAGE_LIMIT) {
        return fail('rate_limited', 'Too many messages');
      }
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        return fail('invalid_message', 'The message is not JSON');
      }
      const parsed = ClientEventSchema.safeParse(json);
      if (!parsed.success) {
        return fail('invalid_message', 'The message is not valid');
      }
      const event = parsed.data;

      if (event.type === 'auth') {
        principal = verifyToken(event.token, deps.sessionSecret, Math.floor(deps.now() / 1000));
        if (principal === null) {
          fail('unauthorized', 'The session token is not valid');
          socket.close(4401);
          return;
        }
        return send({type: 'ready'});
      }
      if (principal === null) {
        fail('unauthorized', 'Send the session token first');
        socket.close(4401);
        return;
      }
      if (event.type === 'ping') {
        return send({type: 'pong'});
      }

      if (event.type === 'companion.ask' || event.type === 'companion.cancel') {
        // A guest has a token for one room, and for nothing else.
        if (!isOn('ai_companion') || principal.room !== undefined) {
          return fail('feature_off', 'The companion is not available');
        }
        if (event.type === 'companion.cancel') {
          return companion.cancel(principal.sub, event.askId);
        }
        return companion.ask(principal.sub, event, send);
      }

      if (!isOn('group_consensus')) {
        return fail('feature_off', 'The rooms are not available');
      }
      if (event.type === 'room.join') {
        if (principal.room !== undefined && principal.room !== event.roomId) {
          return fail('unauthorized', 'This token is for a different room');
        }
        room?.leave();
        room = null;
        const leave = rooms.join(
          event.roomId,
          principal.sub,
          principal.room !== undefined,
          event.displayName,
          send,
        );
        room = {roomId: event.roomId, leave};
        return;
      }
      if (room === null) {
        return fail('not_in_room', 'Join a room first');
      }
      switch (event.type) {
        case 'room.prefs':
          return rooms.setChips(room.roomId, principal.sub, event.chips);
        case 'room.swipe':
          return rooms.swipe(room.roomId, principal.sub, event.tmdbId, event.verdict);
        case 'room.start':
          return rooms.start(room.roomId, principal.sub);
        case 'room.finish':
          return rooms.finish(room.roomId, principal.sub);
        case 'room.leave': {
          const {roomId, leave} = room;
          room = null;
          leave();
          return rooms.leave(roomId, principal.sub);
        }
      }
    };

    socket.on('message', (data: Buffer) => {
      handle(data.toString('utf8')).catch(error => {
        if (error instanceof RoomError) {
          fail(error.code, error.message);
        } else {
          log.error('socket message failed', {error: String(error)});
          fail('internal', 'The server failed');
        }
      });
    });
    socket.on('close', () => {
      clearTimeout(authTimer);
      room?.leave();
      room = null;
    });
    socket.on('error', (error: Error) => log.warn('socket error', {error: String(error)}));
  });
};
