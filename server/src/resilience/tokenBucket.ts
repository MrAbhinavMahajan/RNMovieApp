// A token bucket in the memory of one process. With more than one instance
// of the server, each instance has its own bucket, so set the rate to the
// limit of the provider divided by the number of instances.
export interface TokenBucket {
  tryTake: () => boolean;
  // The time until the next token, in milliseconds. 0: a token is ready.
  msUntilToken: () => number;
}

export const createTokenBucket = (
  capacity: number,
  refillPerSecond: number,
  now: () => number = Date.now,
): TokenBucket => {
  let tokens = capacity;
  let updatedAt = now();
  const refill = (): void => {
    const time = now();
    tokens = Math.min(capacity, tokens + ((time - updatedAt) / 1000) * refillPerSecond);
    updatedAt = time;
  };
  return {
    tryTake: () => {
      refill();
      if (tokens < 1) {
        return false;
      }
      tokens -= 1;
      return true;
    },
    msUntilToken: () => {
      refill();
      return tokens >= 1 ? 0 : Math.ceil(((1 - tokens) / refillPerSecond) * 1000);
    },
  };
};
