import { localDate } from '@/domain/time.ts';

import {
  formatDateTime,
  formatLongDate,
  formatNumber,
  formatPrice,
  formatTime,
  localeFor,
} from './format';
import { initI18n, setUiLanguage } from './index';

describe('formatting with Intl (D68)', () => {
  it('D68: Armenian formats as hy-AM, English as en', () => {
    expect(localeFor('hy')).toBe('hy-AM');
    expect(localeFor('en')).toBe('en');
  });

  it('D68: a long date is written out in each language', () => {
    expect(formatLongDate(localDate('2027-01-11'), 'en')).toBe('January 11, 2027');
    const hy = formatLongDate(localDate('2027-01-11'), 'hy');
    expect(hy).toContain('2027');
    expect(hy).toContain('11');
    expect(hy).not.toContain('January');
  });

  it('D68: a long date does not move with the time zone', () => {
    expect(formatLongDate(localDate('2027-12-31'), 'en')).toBe('December 31, 2027');
  });

  it('D68: English shows a 12-hour time, Armenian a 24-hour time', () => {
    expect(formatTime('19:00', 'en')).toMatch(/^7:00\sPM$/);
    expect(formatTime('06:30', 'en')).toMatch(/^6:30\sAM$/);
    expect(formatTime('19:00', 'hy')).toBe('19:00');
    expect(formatTime('06:30', 'hy')).toBe('06:30');
  });

  it('D68, D99: Russian formats as ru-RU with a 24-hour time, dates written out', () => {
    expect(localeFor('ru')).toBe('ru-RU');
    expect(formatTime('19:00', 'ru')).toBe('19:00');
    expect(formatTime('06:30', 'ru')).toBe('06:30');
    expect(formatLongDate(localDate('2027-01-11'), 'ru')).toMatch(/^11 января 2027/);
    expect(formatDateTime('2027-01-11T15:30:00.000Z', 'ru', 'UTC')).toContain('15:30');
    expect(formatNumber(12345, 'ru').replace(/\s/g, ' ')).toBe('12 345');
    expect(formatPrice(3, 'USD', 'ru').replace(/\s/g, ' ')).toBe('3 $');
  });

  it('D68: a time that is not HH:MM is shown as it is', () => {
    expect(formatTime('later', 'en')).toBe('later');
  });

  it('D68: a moment in time is shown with its date and time', () => {
    const text = formatDateTime('2027-01-11T15:30:00.000Z', 'en', 'UTC');
    expect(text).toContain('2027');
    expect(text).toMatch(/3:30\sPM/);
    expect(formatDateTime('2027-01-11T15:30:00.000Z', 'hy', 'UTC')).toContain('15:30');
  });

  it('D68: numbers are grouped the way each language writes them', () => {
    expect(formatNumber(1234, 'en')).toBe('1,234');
    expect(formatNumber(1234, 'hy')).not.toBe('1,234');
    expect(formatNumber(5, 'hy')).toBe('5');
  });

  it('D92: a plan amount is written with its currency, without cents when whole', () => {
    expect(formatPrice(3, 'USD', 'en')).toBe('$3');
    expect(formatPrice(2.5, 'USD', 'en')).toBe('$2.50');
    expect(formatPrice(3, 'USD', 'hy')).toMatch(/^3\s\$$/);
  });

  it('D68: numbers inside translated strings go through Intl', () => {
    const i18n = initI18n('en');
    setUiLanguage('en');
    expect(i18n.t('home.minutesLeft', { count: 1234 })).toContain('1,234');
    expect(i18n.t('home.minutesLeft', { count: 1 })).toBe("1 more minute to reach today's goal");
    setUiLanguage('hy');
    expect(i18n.t('home.minutesLeft', { count: 1234 })).not.toContain('1,234');
    setUiLanguage('en');
  });
});
