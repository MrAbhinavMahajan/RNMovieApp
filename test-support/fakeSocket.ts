import {act} from 'react-test-renderer';
import {SocketLike, setSocketFactory} from '../src/shared/lib/socket';

export interface FakeSocket extends SocketLike {
  url: string;
  // The events that the app sent, but the first 'auth'.
  sent: Record<string, any>[];
  closed: boolean;
  // An event from the server, in an act of React.
  emit: (event: Record<string, unknown>) => Promise<void>;
  // The server drops the connection.
  drop: () => Promise<void>;
}

// Replaces the WebSocket of the app. Each fake answers the session token
// with 'ready', as the server does, unless `autoReady` is false.
export const installFakeSockets = ({autoReady = true} = {}) => {
  const sockets: FakeSocket[] = [];
  setSocketFactory(url => {
    const socket: FakeSocket = {
      url,
      sent: [],
      closed: false,
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
      send: data => {
        const event = JSON.parse(data);
        if (event.type === 'auth') {
          if (autoReady) {
            socket.onmessage?.({data: JSON.stringify({type: 'ready'})});
          }
          return;
        }
        socket.sent.push(event);
      },
      close: () => {
        socket.closed = true;
      },
      emit: async event => {
        await act(async () => {
          socket.onmessage?.({data: JSON.stringify(event)});
        });
      },
      drop: async () => {
        await act(async () => {
          socket.onclose?.();
        });
      },
    };
    sockets.push(socket);
    // The connection opens after the caller set its handlers.
    Promise.resolve().then(() => socket.onopen?.());
    return socket;
  });
  return {
    sockets,
    last: (): FakeSocket => sockets[sockets.length - 1],
  };
};
