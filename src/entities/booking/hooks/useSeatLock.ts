import {useEffect, useState} from 'react';
import {useMutation} from '@tanstack/react-query';
import {bookingClient} from '../client';
import {secondsLeft} from '../model/lock';
import {SeatsTakenError} from '../model/types';
import {useBookingStore, useDraft} from '../store';

// The seconds that stay of the seat lock. 0 when there is no lock.
export const useLockSeconds = (): number => {
  const expiresAt = useDraft()?.lock?.expiresAt;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (expiresAt === undefined) {
      return;
    }
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return expiresAt === undefined ? 0 : secondsLeft(expiresAt, now);
};

// Holds the seats of the order again, after the lock ended.
export const useRelock = (onSeatsTaken: () => void) => {
  const draft = useDraft();
  const updateDraft = useBookingStore(state => state.updateDraft);
  return useMutation({
    networkMode: 'always',
    mutationFn: () => {
      if (!draft) {
        throw new Error('No order');
      }
      return bookingClient().lockSeats(
        draft.showtime.id,
        draft.seats.map(seat => seat.id),
      );
    },
    onSuccess: lock => updateDraft({lock}),
    onError: error => {
      if (error instanceof SeatsTakenError) {
        onSeatsTaken();
      }
    },
  });
};
