import {ClientEvent, ServerEvent, ServerEventSchema} from '@contracts';
import {bffSessionToken, bffSocketUrl} from './bff';
import {logError} from './telemetry';

// The socket of the live features: the rooms and the answers of the
// companion. It sends the session token first, and connects again after a
// drop, with a longer wait each time.

export type SocketStatus = 'connecting' | 'ready' | 'offline' | 'closed';

export interface LiveSocket {
  send: (event: ClientEvent) => void;
  // Returns the function that removes the listener.
  onEvent: (listener: (event: ServerEvent) => void) => () => void;
  onStatus: (listener: (status: SocketStatus) => void) => () => void;
  close: () => void;
}

// The part of WebSocket that the client uses, so a test can give a fake.
export interface SocketLike {
  send: (data: string) => void;
  close: () => void;
  onopen: (() => void) | null;
  onmessage: ((message: {data: unknown}) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
}

let createSocket: (url: string) => SocketLike = url =>
  new WebSocket(url) as unknown as SocketLike;

export const setSocketFactory = (
  factory: (url: string) => SocketLike,
): void => {
  createSocket = factory;
};

const RETRY_MS = [1000, 2000, 4000, 8000, 15000];

// `onReady` runs after each connection, also after a reconnection: the
// caller joins its room again there, and the server sends the state.
export const openLiveSocket = (onReady: () => void = () => {}): LiveSocket => {
  let socket: SocketLike | null = null;
  let status: SocketStatus = 'connecting';
  let attempts = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let queue: ClientEvent[] = [];
  const eventListeners = new Set<(event: ServerEvent) => void>();
  const statusListeners = new Set<(status: SocketStatus) => void>();

  const setStatus = (next: SocketStatus): void => {
    if (status !== next) {
      status = next;
      statusListeners.forEach(listener => listener(next));
    }
  };

  const retryLater = (): void => {
    if (status === 'closed' || timer !== null) {
      return;
    }
    setStatus('offline');
    const wait = RETRY_MS[Math.min(attempts, RETRY_MS.length - 1)];
    attempts += 1;
    timer = setTimeout(() => {
      timer = null;
      connect();
    }, wait);
  };

  const connect = async (): Promise<void> => {
    const url = bffSocketUrl();
    if (status === 'closed' || url === null) {
      return;
    }
    let token: string;
    try {
      token = await bffSessionToken();
    } catch (error) {
      logError(`Socket: no session: ${error}`);
      return retryLater();
    }
    // A close in the wait for the token.
    if ((status as SocketStatus) === 'closed') {
      return;
    }
    const mine = createSocket(url);
    socket = mine;
    mine.onopen = () => mine.send(JSON.stringify({type: 'auth', token}));
    mine.onmessage = message => {
      let json: unknown;
      try {
        json = JSON.parse(String(message.data));
      } catch {
        return;
      }
      const parsed = ServerEventSchema.safeParse(json);
      if (!parsed.success) {
        logError('Socket: an event that is not valid');
        return;
      }
      if (parsed.data.type === 'ready') {
        attempts = 0;
        setStatus('ready');
        onReady();
        const waiting = queue;
        queue = [];
        waiting.forEach(event => mine.send(JSON.stringify(event)));
        return;
      }
      eventListeners.forEach(listener => listener(parsed.data));
    };
    const dropped = () => {
      if (socket === mine) {
        socket = null;
        retryLater();
      }
    };
    mine.onclose = dropped;
    mine.onerror = dropped;
  };

  connect();

  return {
    send: event => {
      if (status === 'ready' && socket) {
        socket.send(JSON.stringify(event));
      } else if (status !== 'closed') {
        // Sent after the connection. A join is not kept: `onReady` sends it.
        if (event.type !== 'room.join') {
          queue.push(event);
        }
      }
    },
    onEvent: listener => {
      eventListeners.add(listener);
      return () => eventListeners.delete(listener);
    },
    onStatus: listener => {
      statusListeners.add(listener);
      listener(status);
      return () => statusListeners.delete(listener);
    },
    close: () => {
      setStatus('closed');
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      const open = socket;
      socket = null;
      queue = [];
      open?.close();
    },
  };
};
