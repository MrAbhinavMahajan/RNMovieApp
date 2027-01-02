jest.mock('../src/shared/lib/bff', () => ({
  ...jest.requireActual('../src/shared/lib/bff'),
  bffSessionToken: jest.fn(async () => 'session-token'),
  bffSocketUrl: jest.fn(() => 'wss://bff.test/v1/ws'),
}));

import {bffSessionToken, bffSocketUrl} from '../src/shared/lib/bff';
import {
  SocketLike,
  SocketStatus,
  openLiveSocket,
  setSocketFactory,
} from '../src/shared/lib/socket';

type Raw = SocketLike & {sent: string[]; closed: boolean; url: string};
let raws: Raw[] = [];
const tick = async () => {
  for (let index = 0; index < 5; index++) {
    await Promise.resolve();
  }
};
const receive = (raw: Raw, event: unknown) =>
  raw.onmessage?.({data: JSON.stringify(event)});

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  raws = [];
  (bffSocketUrl as jest.Mock).mockReturnValue('wss://bff.test/v1/ws');
  (bffSessionToken as jest.Mock).mockResolvedValue('session-token');
  setSocketFactory(url => {
    const raw: Raw = {
      url,
      sent: [],
      closed: false,
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
      send: data => raw.sent.push(data),
      close: () => {
        raw.closed = true;
      },
    };
    raws.push(raw);
    return raw;
  });
});
afterEach(() => jest.useRealTimers());

test('sends the session token first, and is ready after the answer of the server', async () => {
  const onReady = jest.fn();
  const statuses: SocketStatus[] = [];
  const socket = openLiveSocket(onReady);
  socket.onStatus(status => statuses.push(status));
  await tick();
  expect(raws[0].url).toBe('wss://bff.test/v1/ws');
  raws[0].onopen?.();
  expect(raws[0].sent).toEqual([
    JSON.stringify({type: 'auth', token: 'session-token'}),
  ]);
  expect(onReady).not.toHaveBeenCalled();
  receive(raws[0], {type: 'ready'});
  expect(onReady).toHaveBeenCalledTimes(1);
  expect(statuses).toEqual(['connecting', 'ready']);
  socket.close();
});

test('keeps an event that is sent before the connection, but not a join', async () => {
  const socket = openLiveSocket();
  socket.send({type: 'room.prefs', chips: ['cozy']});
  socket.send({type: 'room.join', roomId: 'abcdefghij', displayName: 'A'});
  await tick();
  raws[0].onopen?.();
  receive(raws[0], {type: 'ready'});
  expect(raws[0].sent.slice(1)).toEqual([
    JSON.stringify({type: 'room.prefs', chips: ['cozy']}),
  ]);
  socket.send({type: 'ping'});
  expect(raws[0].sent[2]).toBe(JSON.stringify({type: 'ping'}));
  socket.close();
});

test('gives valid events to the listeners, and drops the others', async () => {
  const events: unknown[] = [];
  const socket = openLiveSocket();
  const off = socket.onEvent(event => events.push(event));
  await tick();
  raws[0].onopen?.();
  receive(raws[0], {type: 'ready'});
  receive(raws[0], {type: 'companion.delta', askId: 'a', text: 'One.'});
  receive(raws[0], {type: 'made.up', text: 'x'});
  receive(raws[0], {type: 'companion.delta', askId: 'a'});
  raws[0].onmessage?.({data: '{not json'});
  expect(events).toEqual([{type: 'companion.delta', askId: 'a', text: 'One.'}]);
  off();
  receive(raws[0], {type: 'pong'});
  expect(events).toHaveLength(1);
  socket.close();
});

test('connects again after a drop, with a longer wait each time, and joins again', async () => {
  const onReady = jest.fn();
  const statuses: SocketStatus[] = [];
  const socket = openLiveSocket(onReady);
  socket.onStatus(status => statuses.push(status));
  await tick();
  raws[0].onopen?.();
  receive(raws[0], {type: 'ready'});

  raws[0].onclose?.();
  expect(statuses[statuses.length - 1]).toBe('offline');
  jest.advanceTimersByTime(999);
  await tick();
  expect(raws).toHaveLength(1);
  jest.advanceTimersByTime(1);
  await tick();
  expect(raws).toHaveLength(2);

  // The second try fails also: the next wait is 2 seconds.
  raws[1].onerror?.();
  raws[1].onclose?.();
  jest.advanceTimersByTime(1999);
  await tick();
  expect(raws).toHaveLength(2);
  jest.advanceTimersByTime(1);
  await tick();
  expect(raws).toHaveLength(3);
  raws[2].onopen?.();
  receive(raws[2], {type: 'ready'});
  expect(onReady).toHaveBeenCalledTimes(2);
  expect(statuses[statuses.length - 1]).toBe('ready');
  socket.close();
});

test('tries again when the session cannot be made', async () => {
  (bffSessionToken as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  const socket = openLiveSocket();
  await tick();
  expect(raws).toHaveLength(0);
  jest.advanceTimersByTime(1000);
  await tick();
  expect(raws).toHaveLength(1);
  socket.close();
});

test('does not connect again after a close, and opens nothing with no server', async () => {
  const socket = openLiveSocket();
  await tick();
  raws[0].onopen?.();
  receive(raws[0], {type: 'ready'});
  socket.close();
  expect(raws[0].closed).toBe(true);
  raws[0].onclose?.();
  jest.advanceTimersByTime(60000);
  await tick();
  expect(raws).toHaveLength(1);
  socket.send({type: 'ping'});
  expect(raws[0].sent).toHaveLength(1);

  (bffSocketUrl as jest.Mock).mockReturnValue(null);
  openLiveSocket();
  await tick();
  expect(raws).toHaveLength(1);
});
