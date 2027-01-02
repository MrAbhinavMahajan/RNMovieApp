// An error of a provider. `retryable` tells the caller if a later try can work.
export class ProviderError extends Error {
  constructor(
    public readonly provider: string,
    public readonly reason:
      | 'http'
      | 'timeout'
      | 'schema'
      | 'circuit-open'
      | 'rate-limited'
      | 'quota'
      | 'network'
      // No key in production: the adapter makes no request.
      | 'disabled',
    message: string,
    public readonly status?: number,
  ) {
    super(`${provider}: ${message}`);
    this.name = 'ProviderError';
  }

  get retryable(): boolean {
    return (
      this.reason !== 'schema' &&
      this.reason !== 'disabled' &&
      !(
        this.reason === 'http' &&
        this.status !== undefined &&
        this.status < 500 &&
        this.status !== 429
      )
    );
  }
}
