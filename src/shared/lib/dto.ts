export type Dto = Record<string, unknown>;

export const isDto = (value: unknown): value is Dto =>
  typeof value === 'object' && value !== null;

export const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

export const textOrNull = (value: unknown): string | null =>
  text(value) || null;
