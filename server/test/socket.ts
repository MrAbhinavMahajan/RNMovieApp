import type {ClientEvent, ServerEvent} from '@cinema/contracts';
import type {TestWorld} from './helpers';

export interface TestSocket {
  events: ServerEvent[];
  // A message that is not a valid event is for the tests of the refusals.
  send: (event: ClientEvent | Record<string, unknown>) => void;
  sendRaw: (text: string) => void;
  // The next event of the type that comes after this call, or that waits.
  next: <Type extends ServerEvent['type']>(
    type: Type,
  ) => Promise<Extract<ServerEvent, {type: Type}>>;
  // The newest state of the room that passes the test.
  room: (
    test: (room: Extract<ServerEvent, {type: 'room.state'}>['room']) => boolean,
  ) => Promise<Extract<ServerEvent, {type: 'room.state'}>['room']>;
  close: () => void;
  closed: Promise<number>;
}

// A socket to the server of the test, with no network port.
export const openSocket = async (world: TestWorld, token?: string): Promise<TestSocket> => {
  await world.app.ready();
  const ws = await world.app.injectWS('/v1/ws');
  const events: ServerEvent[] = [];
  let read = 0;
  const waiters: (() => void)[] = [];
  ws.on('message', (data: unknown) => {
    events.push(JSON.parse(String(data)) as ServerEvent);
    waiters.splice(0).forEach(wake => wake());
  });
  const closed = new Promise<number>(resolve => ws.on('close', (code: number) => resolve(code)));
  const wait = async <T>(find: () => T | undefined): Promise<T> => {
    const deadline = Date.now() + 5000;
    for (;;) {
      const found = find();
      if (found !== undefined) {
        return found;
      }
      if (Date.now() > deadline) {
        throw new Error(
          `No event came. Events: ${JSON.stringify(events.map(event => event.type))}`,
        );
      }
      await new Promise<void>(resolve => {
        waiters.push(resolve);
        setTimeout(resolve, 50);
      });
    }
  };
  const socket: TestSocket = {
    events,
    send: event => ws.send(JSON.stringify(event)),
    sendRaw: text => ws.send(text),
    next: <Type extends ServerEvent['type']>(type: Type) =>
      wait<Extract<ServerEvent, {type: Type}>>(() => {
        const at = events.findIndex((event, index) => index >= read && event.type === type);
        if (at === -1) {
          return undefined;
        }
        read = at + 1;
        return events[at] as Extract<ServerEvent, {type: Type}>;
      }),
    room: test =>
      wait(() => {
        for (let index = events.length - 1; index >= 0; index--) {
          const event = events[index]!;
          if (event.type === 'room.state') {
            return test(event.room) ? event.room : undefined;
          }
        }
        return undefined;
      }),
    close: () => ws.close(),
    closed,
  };
  if (token !== undefined) {
    socket.send({type: 'auth', token});
    await socket.next('ready');
  }
  return socket;
};
