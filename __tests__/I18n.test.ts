import {formatDate, getLocale, setLocale, t} from '../src/shared/lib/i18n';

afterEach(() => setLocale('en-US'));

test('returns the message for the key', () => {
  setLocale('en-IN');

  expect(getLocale()).toBe('en-IN');
  expect(t('common.retry')).toBe('Retry');
});

test('falls back to English for a locale without a dictionary', () => {
  setLocale('hi-IN');

  expect(t('common.back')).toBe('Back');
});

describe('formatDate', () => {
  beforeEach(() => setLocale('en-US'));

  test('shows the date of TMDB in a time zone west of UTC', () => {
    // The test setup must give a zone where local midnight is the day before.
    expect(new Date('2024-05-01').getDate()).toBe(30);

    expect(formatDate('2024-05-01')).toBe('May 01, 2024');
  });

  test('shows nothing for a value that is not a date', () => {
    expect(formatDate('soon')).toBe('');
  });
});
