import type {RoomState, VibeChip} from '@contracts';
import {useEffect, useMemo, useRef, useState} from 'react';
import {LiveSocket, SocketStatus, openLiveSocket} from '@shared/lib/socket';

export interface RoomController {
  room: RoomState | null;
  connection: SocketStatus;
  // The code of the last refusal of the server. Null: none.
  errorCode: string | null;
  setChips: (chips: VibeChip[]) => void;
  swipe: (tmdbId: number, verdict: 1 | -1) => void;
  start: () => void;
  finish: () => void;
  leave: () => void;
}

// A refusal of these kinds ends the visit: the user cannot be in the room.
const FATAL = ['room_full', 'room_closed', 'room_not_found', 'unauthorized'];

// The live state of a room. The server sends the whole state after each
// change, and again after a reconnection, so the hook keeps the newest one.
export const useRoom = (
  roomId: string,
  displayName: string,
): RoomController => {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [connection, setConnection] = useState<SocketStatus>('connecting');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const socketRef = useRef<LiveSocket | null>(null);

  useEffect(() => {
    const socket: LiveSocket = openLiveSocket(() =>
      socket.send({type: 'room.join', roomId, displayName}),
    );
    socketRef.current = socket;
    // The join is the answer to 'ready', which can come before this line in
    // a test: the socket sends it when it is ready, with no second copy.
    const offEvent = socket.onEvent(event => {
      if (event.type === 'room.state' && event.room.roomId === roomId) {
        setRoom(event.room);
        setErrorCode(null);
      } else if (event.type === 'error') {
        setErrorCode(event.code);
        if (FATAL.includes(event.code)) {
          socket.close();
        }
      }
    });
    const offStatus = socket.onStatus(setConnection);
    return () => {
      offEvent();
      offStatus();
      socket.close();
      socketRef.current = null;
    };
  }, [roomId, displayName]);

  return useMemo(
    () => ({
      room,
      connection,
      errorCode,
      setChips: chips => socketRef.current?.send({type: 'room.prefs', chips}),
      swipe: (tmdbId, verdict) => {
        // The answer shows at once. The state of the server replaces it.
        setRoom(current =>
          current === null
            ? current
            : {
                ...current,
                yourVotes: {...current.yourVotes, [String(tmdbId)]: verdict},
              },
        );
        socketRef.current?.send({type: 'room.swipe', tmdbId, verdict});
      },
      start: () => socketRef.current?.send({type: 'room.start'}),
      finish: () => socketRef.current?.send({type: 'room.finish'}),
      leave: () => {
        socketRef.current?.send({type: 'room.leave'});
        socketRef.current?.close();
      },
    }),
    [room, connection, errorCode],
  );
};
