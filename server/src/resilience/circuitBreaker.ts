export type BreakerState = 'closed' | 'open' | 'half-open';

export interface CircuitBreaker {
  state: () => BreakerState;
  // False while the circuit is open. In 'half-open', one call can pass.
  canPass: () => boolean;
  onSuccess: () => void;
  onFailure: () => void;
}

export interface BreakerOptions {
  failureThreshold?: number;
  windowMs?: number;
  cooldownMs?: number;
  now?: () => number;
}

// Opens after `failureThreshold` failures in `windowMs`. After `cooldownMs`
// one probe call can pass: its success closes the circuit, and its failure
// opens the circuit again.
export const createCircuitBreaker = ({
  failureThreshold = 5,
  windowMs = 30_000,
  cooldownMs = 60_000,
  now = Date.now,
}: BreakerOptions = {}): CircuitBreaker => {
  let failures: number[] = [];
  let openedAt: number | null = null;
  let probeInFlight = false;

  const state = (): BreakerState => {
    if (openedAt === null) {
      return 'closed';
    }
    return now() - openedAt >= cooldownMs ? 'half-open' : 'open';
  };

  return {
    state,
    canPass: () => {
      const current = state();
      if (current === 'closed') {
        return true;
      }
      if (current === 'half-open' && !probeInFlight) {
        probeInFlight = true;
        return true;
      }
      return false;
    },
    onSuccess: () => {
      failures = [];
      openedAt = null;
      probeInFlight = false;
    },
    onFailure: () => {
      const time = now();
      if (openedAt !== null) {
        // The probe failed.
        openedAt = time;
        probeInFlight = false;
        return;
      }
      failures = failures.filter(at => time - at < windowMs);
      failures.push(time);
      if (failures.length >= failureThreshold) {
        openedAt = time;
        failures = [];
      }
    },
  };
};
