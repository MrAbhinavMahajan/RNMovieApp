import {useCallback, useEffect, useRef, useState} from 'react';
import {trackEvent} from '@shared/lib/analytics';
import {LiveSocket, SocketStatus, openLiveSocket} from '@shared/lib/socket';
import {Answer, isBusy, newAnswer, reduceAnswer} from '../model/companion';

// The questions and the answers of one movie. The socket opens with the
// first question, and closes with the sheet.
export const useCompanionAnswer = (movieId: number) => {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [connection, setConnection] = useState<SocketStatus>('connecting');
  const socketRef = useRef<LiveSocket | null>(null);
  const counter = useRef(0);

  useEffect(
    () => () => {
      socketRef.current?.close();
      socketRef.current = null;
    },
    [],
  );

  const ask = useCallback(
    (question: string, mode: 'pre' | 'post', seen: boolean) => {
      if (socketRef.current === null) {
        const socket = openLiveSocket();
        socket.onEvent(event =>
          setAnswer(current =>
            current === null ? current : reduceAnswer(current, event),
          ),
        );
        socket.onStatus(setConnection);
        socketRef.current = socket;
      }
      counter.current += 1;
      const askId = `${movieId}-${Date.now()}-${counter.current}`;
      setAnswer(newAnswer(askId));
      trackEvent('companion_asked', {mode});
      socketRef.current.send({
        type: 'companion.ask',
        askId,
        tmdbId: movieId,
        mode,
        question,
        seen,
      });
    },
    [movieId],
  );

  const stop = useCallback(() => {
    setAnswer(current => {
      if (current === null || !isBusy(current)) {
        return current;
      }
      socketRef.current?.send({type: 'companion.cancel', askId: current.askId});
      return {...current, status: 'stopped'};
    });
  }, []);

  return {answer, connection, ask, stop};
};
