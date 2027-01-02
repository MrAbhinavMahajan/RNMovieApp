import {useEffect, useReducer, useState} from 'react';
import {useMutation} from '@tanstack/react-query';
import {bookingClient} from '../client';
import {toDeviceLock} from '../model/flow';
import {secondsLeft} from '../model/lock';
import {SeatsTakenError} from '../model/types';
import {useBookingStore, useLock, useOrder} from '../store';

// The seconds that stay of the seat lock. 0 when there is no lock. The
// component renders each second: use it only for the countdown itself.
export const useLockSeconds = (): number => {
  const expiresAt = useLock()?.expiresAt;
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

// True while the seats are held. The component renders one time, at the
// end of the lock, and not each second.
export const useIsHeld = (): boolean => {
  const expiresAt = useLock()?.expiresAt;
  const [, renderAtEnd] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    const wait = expiresAt === undefined ? 0 : expiresAt - Date.now();
    if (wait <= 0) {
      return;
    }
    const timer = setTimeout(renderAtEnd, wait);
    return () => clearTimeout(timer);
  }, [expiresAt]);
  return expiresAt !== undefined && expiresAt > Date.now();
};

// Holds the seats of the order again, after the lock ended.
export const useRelock = (onSeatsTaken: () => void) => {
  const order = useOrder();
  const relock = useBookingStore(state => state.relock);
  return useMutation({
    networkMode: 'always',
    mutationFn: () => {
      if (!order) {
        throw new Error('No order');
      }
      return bookingClient().lockSeats(
        order.showtime.id,
        order.seats.map(seat => seat.id),
      );
    },
    onSuccess: grant => relock(toDeviceLock(grant, Date.now())),
    onError: error => {
      if (error instanceof SeatsTakenError) {
        onSeatsTaken();
      }
    },
  });
};
