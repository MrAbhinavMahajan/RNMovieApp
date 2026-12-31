import {getLocale} from '@shared/lib/i18n';

const pad = (value: number): string => String(value).padStart(2, '0');

// The date of the device, as YYYY-MM-DD.
export const localDate = (time: Date): string =>
  `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())}`;

export const nextDates = (now: number, count: number): string[] =>
  Array.from({length: count}, (_, index) => {
    const day = new Date(now);
    day.setDate(day.getDate() + index);
    return localDate(day);
  });

// Noon, so the label is the same date in each time zone.
export const dateLabel = (date: string): string =>
  new Intl.DateTimeFormat(getLocale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(`${date}T12:00:00`));

// A showtime has the time of the cinema, with no time zone.
export const timeLabel = (startsAt: string): string => startsAt.slice(11, 16);
