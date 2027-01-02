import {en} from './en';

export type MessageKey = keyof typeof en;
type Dictionary = Partial<Record<MessageKey, string>>;

const dictionaries: Record<string, Dictionary> = {en};
let locale = Intl.DateTimeFormat().resolvedOptions().locale;

export const getLocale = (): string => locale;

export const setLocale = (value: string): void => {
  locale = value;
};

export const t = (key: MessageKey): string =>
  dictionaries[locale.split('-')[0]]?.[key] ?? en[key];

// Puts values in the places of a message:
// fill('Under {minutes} min', {minutes: 100}) gives 'Under 100 min'.
export const fill = (
  message: string,
  values: Record<string, string | number>,
): string =>
  message.replace(/\{(\w+)\}/g, (place, name: string) =>
    name in values ? String(values[name]) : place,
  );

// TMDB dates have no time, so the date is read and shown in UTC.
export const formatDate = (isoDate: string): string => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
};
