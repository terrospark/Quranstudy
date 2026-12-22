import { formatCompact, formatDuration } from '../../format';
import { formatCountdown } from '../../features/prayer/nextPrayer';
import { hijriDate } from '../../features/prayer/hijri';
import { formatPrayerTime, prayerTimeParts } from '../../features/prayer/times';
import { formatGregorian, formatHijri, hijriMonthLabel } from '../../features/progress/hijri';
import { relativeDay } from '../../features/read/relativeDay';
import { weekDays } from '../../features/read/weekDays';
import { dateLine } from '../../features/today/dateLine';
import { weekdayLabel } from '../../features/today/WeekCircles';
import { useWelcome } from '../../state/welcome';
import { readableDate } from '../dates';
import type { LanguageCode } from '../generated/catalog';
import { useInterfaceLanguage } from '../store';

const speak = (account: LanguageCode | null) => {
  useWelcome.setState({ done: true });
  useInterfaceLanguage.setState({ account, byLearner: {} });
};

const RealDTF = Intl.DateTimeFormat;

/** A phone whose JS engine knows English only and has no Hijri calendar. */
function englishOnlyIntl() {
  jest.spyOn(Intl, 'DateTimeFormat').mockImplementation(((locale?: string | string[], options?: Intl.DateTimeFormatOptions) => {
    if (!String(locale).startsWith('en') || String(locale).includes('islamic')) throw new RangeError(`no data for ${String(locale)}`);
    return new RealDTF(locale, options);
  }) as unknown as typeof Intl.DateTimeFormat);
}

const day = new Date(Date.UTC(2026, 10, 27, 12));
const at = (h: number, m: number) => new Date(Date.UTC(2026, 10, 27, h, m));

afterEach(() => {
  jest.restoreAllMocks();
  speak(null);
});

it('keeps the English wording', () => {
  speak('en');
  expect(formatHijri(day)).toBe('17 Jumada al-Akhirah 1448 AH');
  expect(hijriMonthLabel(day)).toBe('Jumada al-Akhirah 1448');
  expect(formatGregorian(day)).toBe('27 November 2026');
  expect(formatDuration(59_400)).toBe('16h 30m');
  expect(formatPrayerTime(at(5, 12)).replace(/\s/g, ' ')).toBe('5:12 AM');
  expect(prayerTimeParts(at(13, 5))).toEqual({ clock: '1:05', period: 'PM' });
});

it('writes dates, times and durations in Arabic with Western digits', () => {
  speak('ar');
  expect(dateLine(new Date(2026, 10, 27), hijriDate(day).formatted, 'ar')).toBe('الجمعة 27 نوفمبر، 17 جمادى الآخرة 1448 هـ');
  expect(readableDate('2026-11-18')).toBe('18 نوفمبر 2026');
  expect(relativeDay('2026-11-03', '2026-11-09')).toBe('3 نوفمبر');
  expect(weekdayLabel('2026-11-27')).toBe('الجمعة');
  expect(weekDays(undefined, '2026-11-09')[6]).toMatchObject({ letter: 'ن', name: 'الاثنين' });
  expect(formatDuration(59_400)).toBe('16 س 30 د');
  expect(formatCountdown(59_999)).toBe('0 د');
  expect(formatCompact(894_700)).toBe('894.7 ألف');
  expect(formatPrayerTime(at(5, 12))).toBe('5:12 ص');
  expect(prayerTimeParts(at(0, 0))).toEqual({ clock: '12:00', period: 'ص' });
  expect(prayerTimeParts(at(12, 0))).toEqual({ clock: '12:00', period: 'م' });
});

it('writes dates in Hausa', () => {
  speak('ha');
  expect(formatGregorian(day)).toBe('27 Nuwamba 2026');
  expect(hijriMonthLabel(day)).toBe('Jumada Thani 1448');
  expect(dateLine(new Date(2026, 10, 27), null, 'ha')).toBe("Jumma’a 27 Nuwamba");
});

it('needs nothing from the phone but English: names stay translated and the Hijri date is still given', () => {
  englishOnlyIntl();
  speak('ar');
  const h = hijriDate(day);
  expect(h.year).toBe(1448);
  expect(h.day).toBeGreaterThan(0);
  expect(h.formatted).toMatch(/^\d{1,2} جمادى الآخرة 1448 هـ$/);
  expect(dateLine(new Date(2026, 10, 27), h.formatted, 'ar')).not.toMatch(/[A-Za-z]|NaN/);
  expect(readableDate('2026-11-18')).toBe('18 نوفمبر 2026');
  expect(formatPrayerTime(at(18, 40))).toBe('6:40 م');
});

it('knows Ramadan by its number in every language', () => {
  const ramadan = new Date(Date.UTC(2027, 1, 20, 12));
  for (const code of ['en', 'ar', 'ha'] as const) expect(hijriDate(ramadan, 0, code).isRamadan).toBe(true);
  expect(hijriDate(day).isRamadan).toBe(false);
});
