import {useEffect, useState} from 'react';
import {secondsToNextCode, totp} from '@entities/booking';

// The code of the ticket for the time of the device. It needs no network.
export const useEntryCode = (secret: string) => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return {code: totp(secret, now), secondsLeft: secondsToNextCode(now)};
};
