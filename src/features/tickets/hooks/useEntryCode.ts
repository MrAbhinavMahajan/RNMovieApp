import {useEffect, useMemo, useState} from 'react';
import {TOTP_STEP_SECONDS, secondsToNextCode, totp} from '@entities/booking';

// The code of the ticket for the time of the device. It needs no network.
// The seconds change each second. The code is made one time for each step.
export const useEntryCode = (secret: string) => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const step = Math.floor(now / 1000 / TOTP_STEP_SECONDS);
  const code = useMemo(
    () => totp(secret, step * TOTP_STEP_SECONDS * 1000),
    [secret, step],
  );
  return {code, secondsLeft: secondsToNextCode(now)};
};
