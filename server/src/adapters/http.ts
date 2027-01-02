import type {z} from '@cinema/contracts';
import {ProviderError} from '../resilience/errors';

export interface FetchOptions {
  provider: string;
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 8000;

// Reads JSON from a provider. Each failure becomes a ProviderError.
export const fetchJson = async (
  url: string,
  {provider, method = 'GET', headers = {}, body, timeoutMs = DEFAULT_TIMEOUT_MS}: FetchOptions,
): Promise<unknown> => {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        accept: 'application/json',
        ...(body === undefined ? {} : {'content-type': 'application/json'}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (name === 'TimeoutError' || name === 'AbortError') {
      throw new ProviderError(provider, 'timeout', `no answer in ${timeoutMs} ms`);
    }
    throw new ProviderError(provider, 'network', String(error));
  }
  if (!response.ok) {
    throw new ProviderError(provider, 'http', `HTTP ${response.status}`, response.status);
  }
  try {
    return await response.json();
  } catch {
    throw new ProviderError(provider, 'schema', 'the response is not JSON');
  }
};

export const fetchBytes = async (
  url: string,
  {provider, timeoutMs = DEFAULT_TIMEOUT_MS}: Pick<FetchOptions, 'provider' | 'timeoutMs'>,
): Promise<Uint8Array> => {
  let response: Response;
  try {
    response = await fetch(url, {signal: AbortSignal.timeout(timeoutMs)});
  } catch (error) {
    throw new ProviderError(provider, 'network', String(error));
  }
  if (!response.ok) {
    throw new ProviderError(provider, 'http', `HTTP ${response.status}`, response.status);
  }
  return new Uint8Array(await response.arrayBuffer());
};

// A response that does not match its schema is an error of the provider,
// and the message names the fields that are wrong.
export const parseWith = <Schema extends z.ZodType>(
  provider: string,
  schema: Schema,
  data: unknown,
): z.infer<Schema> => {
  const result = schema.safeParse(data);
  if (!result.success) {
    const paths = result.error.issues
      .slice(0, 5)
      .map(issue => issue.path.join('.') || '(root)')
      .join(', ');
    throw new ProviderError(provider, 'schema', `the response has invalid fields: ${paths}`);
  }
  return result.data;
};

// Reads JSON from a provider, and checks it against its schema.
export const fetchParsed = async <Schema extends z.ZodType>(
  schema: Schema,
  url: string,
  options: FetchOptions,
): Promise<z.infer<Schema>> => parseWith(options.provider, schema, await fetchJson(url, options));
