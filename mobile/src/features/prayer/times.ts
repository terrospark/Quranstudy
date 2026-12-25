import {
  CalculationMethod,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PolarCircleResolution,
  PrayerTimes,
  SunnahTimes,
} from 'adhan';
import type { PrayerCity } from './cities';
import { dayPeriod } from '../../i18n/calendar';
import { hijriDate } from './hijri';

export type CalculationMethodId =
  | 'mwl'
  | 'isna'
  | 'umm-al-qura'
  | 'egyptian'
  | 'karachi'
  | 'moonsighting'
  | 'dubai'
  | 'qatar'
  | 'kuwait'
  | 'singapore'
  | 'turkey'
  | 'tehran';

export type HighLatitudeRuleId = 'auto' | 'middle-of-the-night' | 'seventh-of-the-night' | 'twilight-angle';
export type AsrSchool = 'standard' | 'hanafi';
export type PrayerName = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
export type PrayerTimesByName = Record<PrayerName, Date>;

export interface SunnahTimesByName {
  sunrise: Date;
  middleOfTheNight: Date;
  lastThirdOfTheNight: Date;
}

export interface MethodAstronomicalSpec {
  id: CalculationMethodId;
  label: string;
  shortLabel: string;
  region: string;
  fajrAngle: number;
  ishaSpec: string;
  maghribSpec?: string;
}

export const CALCULATION_METHODS: readonly { value: CalculationMethodId; label: string }[] = [
  { value: 'mwl', label: 'Muslim World League' },
  { value: 'isna', label: 'ISNA' },
  { value: 'umm-al-qura', label: 'Umm al-Qura' },
  { value: 'egyptian', label: 'Egyptian' },
  { value: 'karachi', label: 'Karachi' },
  { value: 'moonsighting', label: 'Moonsighting Committee' },
  { value: 'dubai', label: 'Dubai (UAE)' },
  { value: 'qatar', label: 'Qatar' },
  { value: 'kuwait', label: 'Kuwait' },
  { value: 'singapore', label: 'Singapore (MUIS)' },
  { value: 'turkey', label: 'Türkiye (Diyanet)' },
  { value: 'tehran', label: 'Tehran' },
];

export const CALCULATION_METHOD_IDS: readonly CalculationMethodId[] = CALCULATION_METHODS.map((m) => m.value);

export const HIGH_LATITUDE_RULES: readonly { value: HighLatitudeRuleId; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'middle-of-the-night', label: 'Mid Night' },
  { value: 'seventh-of-the-night', label: '1/7 Night' },
  { value: 'twilight-angle', label: 'Angle' },
];

export const METHOD_SPECS: Record<CalculationMethodId, MethodAstronomicalSpec> = {
  mwl: {
    id: 'mwl',
    label: 'Muslim World League',
    shortLabel: 'MWL',
    region: 'Europe, Far East & parts of Americas',
    fajrAngle: 18,
    ishaSpec: '17°',
  },
  isna: {
    id: 'isna',
    label: 'ISNA (North America)',
    shortLabel: 'ISNA',
    region: 'United States & Canada',
    fajrAngle: 15,
    ishaSpec: '15°',
  },
  'umm-al-qura': {
    id: 'umm-al-qura',
    label: 'Umm al-Qura University, Makkah',
    shortLabel: 'Umm al-Qura',
    region: 'Saudi Arabia & Arabian Peninsula',
    fajrAngle: 18.5,
    ishaSpec: '90 min (120 min in Ramadan)',
  },
  egyptian: {
    id: 'egyptian',
    label: 'Egyptian General Authority of Survey',
    shortLabel: 'Egyptian',
    region: 'Egypt, Africa, Syria & Lebanon',
    fajrAngle: 19.5,
    ishaSpec: '17.5°',
  },
  karachi: {
    id: 'karachi',
    label: 'University of Islamic Sciences, Karachi',
    shortLabel: 'Karachi',
    region: 'Pakistan, Bangladesh, India & Afghanistan',
    fajrAngle: 18,
    ishaSpec: '18°',
  },
  moonsighting: {
    id: 'moonsighting',
    label: 'Moonsighting Committee Worldwide',
    shortLabel: 'Moonsighting',
    region: 'UK, high-latitude Europe & North America',
    fajrAngle: 18,
    ishaSpec: '18° (season-adjusted shafaq)',
  },
  dubai: {
    id: 'dubai',
    label: 'Dubai / UAE AWQAF',
    shortLabel: 'Dubai',
    region: 'United Arab Emirates',
    fajrAngle: 18.2,
    ishaSpec: '18.2° (+3m Dhuhr/Asr/Maghrib)',
  },
  qatar: {
    id: 'qatar',
    label: 'Qatar Calendar House',
    shortLabel: 'Qatar',
    region: 'Qatar & Gulf',
    fajrAngle: 18,
    ishaSpec: '90 min (120 min in Ramadan)',
  },
  kuwait: {
    id: 'kuwait',
    label: 'Kuwait Ministry of Awqaf',
    shortLabel: 'Kuwait',
    region: 'Kuwait',
    fajrAngle: 18,
    ishaSpec: '17.5°',
  },
  singapore: {
    id: 'singapore',
    label: 'MUIS Singapore',
    shortLabel: 'Singapore',
    region: 'Singapore, Malaysia & Indonesia',
    fajrAngle: 20,
    ishaSpec: '18° (rounded up)',
  },
  turkey: {
    id: 'turkey',
    label: 'Diyanet İşleri Başkanlığı',
    shortLabel: 'Diyanet',
    region: 'Türkiye & Balkans',
    fajrAngle: 18,
    ishaSpec: '17° (with Diyanet tamkin offsets)',
  },
  tehran: {
    id: 'tehran',
    label: 'Institute of Geophysics, Tehran',
    shortLabel: 'Tehran',
    region: 'Iran',
    fajrAngle: 17.7,
    ishaSpec: '14°',
    maghribSpec: '4.5°',
  },
};

export const PRAYER_NAMES: readonly PrayerName[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

export type PrayerMinuteAdjustments = Partial<Record<PrayerName, number>>;

export interface PrayerCalculationOptions {
  highLatitudeRule?: HighLatitudeRuleId;
  hijriAdjustment?: -1 | 0 | 1;
  /** Meters above sea level for horizon-dip sunset/Maghrib calculation. */
  elevation?: number;
  /** Per-prayer manual minute adjustments (-15..+15 min). */
  adjustments?: PrayerMinuteAdjustments;
}

/**
 * Computes the apparent solar depression angle at sunset/sunrise for an observer at `elevationMeters`
 * above sea level:
 *   h0 = 50' (0.8333° refraction + solar semi-diameter) + 0.0347° * sqrt(elevationMeters)
 * At elevated cities (e.g. Abuja at 480m, Medina at 608m, Riyadh at 612m), the horizon dips by
 * 0.76°..0.86°, meaning actual sunset (Maghrib) occurs ~3–4 minutes later than sea-level 0m sunset.
 */
export function sunsetDepressionAngle(elevationMeters = 0): number {
  const safeElevation = Number.isFinite(elevationMeters) && elevationMeters > 0 ? Math.min(elevationMeters, 5000) : 0;
  return 50 / 60 + 0.0347 * Math.sqrt(safeElevation);
}

function resolveHighLatitudeRule(
  rule: HighLatitudeRuleId | undefined,
  coordinates: Coordinates,
): (typeof HighLatitudeRule)[keyof typeof HighLatitudeRule] {
  if (rule === 'middle-of-the-night') return HighLatitudeRule.MiddleOfTheNight;
  if (rule === 'seventh-of-the-night') return HighLatitudeRule.SeventhOfTheNight;
  if (rule === 'twilight-angle') return HighLatitudeRule.TwilightAngle;
  // Auto: use latitude-aware recommendation (SeventhOfTheNight above 48° N/S, MiddleOfTheNight otherwise).
  const absCoords = new Coordinates(Math.abs(coordinates.latitude), coordinates.longitude);
  return HighLatitudeRule.recommended(absCoords);
}

export function buildCalculationParameters(
  method: CalculationMethodId,
  asrSchool: AsrSchool,
  coordinates: Coordinates,
  utcCalendarDate: Date,
  options?: PrayerCalculationOptions,
) {
  const factory = {
    mwl: CalculationMethod.MuslimWorldLeague,
    isna: CalculationMethod.NorthAmerica,
    'umm-al-qura': CalculationMethod.UmmAlQura,
    egyptian: CalculationMethod.Egyptian,
    karachi: CalculationMethod.Karachi,
    moonsighting: CalculationMethod.MoonsightingCommittee,
    dubai: CalculationMethod.Dubai,
    qatar: CalculationMethod.Qatar,
    kuwait: CalculationMethod.Kuwait,
    singapore: CalculationMethod.Singapore,
    turkey: CalculationMethod.Turkey,
    tehran: CalculationMethod.Tehran,
  }[method] ?? CalculationMethod.MuslimWorldLeague;

  const result = factory();
  result.madhab = asrSchool === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  result.highLatitudeRule = resolveHighLatitudeRule(options?.highLatitudeRule, coordinates);
  result.polarCircleResolution = PolarCircleResolution.AqrabYaum;

  // Apply observer elevation horizon-dip correction to Maghrib for all sunset-based methods
  // (Tehran uses its own 4.5° redness-disappearance angle).
  const elevation = options?.elevation ?? 0;
  if (method !== 'tehran' && elevation > 0) {
    result.maghribAngle = sunsetDepressionAngle(elevation);
  }

  // Standard 1-minute precautionary Ihtiyat for Maghrib on methods where adhan left maghrib=0
  // (matching adhan's +1m Dhuhr precaution), ensuring Maghrib is never called before the solar
  // upper limb has completely vanished below local terrain and atmospheric refraction.
  if (result.methodAdjustments.maghrib === 0 && method !== 'tehran' && method !== 'singapore') {
    result.methodAdjustments = {
      ...result.methodAdjustments,
      maghrib: 1,
    };
  }

  // Apply user per-prayer manual minute adjustments if configured.
  if (options?.adjustments) {
    result.adjustments = {
      ...result.adjustments,
      fajr: options.adjustments.Fajr ?? 0,
      dhuhr: options.adjustments.Dhuhr ?? 0,
      asr: options.adjustments.Asr ?? 0,
      maghrib: options.adjustments.Maghrib ?? 0,
      isha: options.adjustments.Isha ?? 0,
    };
  }

  // Official Umm al-Qura and Qatar calendars extend the Isha interval from 90 min to 120 min during Ramadan.
  if (method === 'umm-al-qura' || method === 'qatar') {
    const h = hijriDate(utcCalendarDate, options?.hijriAdjustment ?? 0);
    if (h.isRamadan) {
      result.ishaInterval = 120;
    }
  }

  return result;
}

/** Input date is interpreted as a calendar date in the selected location's timezone. */
export function calculatePrayerTimes(
  location: Pick<PrayerCity, 'latitude' | 'longitude' | 'elevation'> & { timeZone?: string },
  date: Date,
  method: CalculationMethodId = 'mwl',
  asrSchool: AsrSchool = 'standard',
  options?: PrayerCalculationOptions,
): PrayerTimesByName {
  // adhan uses the input's local calendar fields and emits Dates whose UTC clock
  // fields represent local wall time. Noon avoids crossing calendar boundaries.
  const localDate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const utcCalendarDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12));
  const coords = new Coordinates(location.latitude, location.longitude);
  const mergedOptions: PrayerCalculationOptions = {
    ...options,
    elevation: options?.elevation ?? location.elevation ?? 0,
  };
  const params = buildCalculationParameters(method, asrSchool, coords, utcCalendarDate, mergedOptions);
  const times = new PrayerTimes(coords, localDate, params);

  // For interval-based Isha methods (Umm al-Qura & Qatar), adhan adds ishaInterval to raw 0m
  // sunsetTime rather than elevation-corrected maghribTime. Keep Isha anchored to Maghrib + interval.
  let ishaInstant = times.isha;
  if (params.ishaInterval > 0) {
    const ishaUserAdj = params.adjustments.isha || 0;
    ishaInstant = new Date(times.maghrib.getTime() + (params.ishaInterval + ishaUserAdj) * 60_000);
  }

  // adhan returns true instants; the rest of the feature works in the city's wall clock (UTC fields).
  const wall = (instant: Date) => (location.timeZone ? instantToWallTime(instant, location.timeZone) : instant);
  return {
    Fajr: wall(times.fajr),
    Dhuhr: wall(times.dhuhr),
    Asr: wall(times.asr),
    Maghrib: wall(times.maghrib),
    Isha: wall(ishaInstant),
  };
}

/** Computes Sunrise (Shuruq), Islamic Midnight, and Last Third of the Night (Tahajjud) in city wall time. */
export function calculateSunnahTimes(
  location: Pick<PrayerCity, 'latitude' | 'longitude' | 'elevation'> & { timeZone?: string },
  date: Date,
  method: CalculationMethodId = 'mwl',
  asrSchool: AsrSchool = 'standard',
  options?: PrayerCalculationOptions,
): SunnahTimesByName {
  const localDate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const utcCalendarDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12));
  const coords = new Coordinates(location.latitude, location.longitude);
  const mergedOptions: PrayerCalculationOptions = {
    ...options,
    elevation: options?.elevation ?? location.elevation ?? 0,
  };
  const params = buildCalculationParameters(method, asrSchool, coords, utcCalendarDate, mergedOptions);
  const prayerTimes = new PrayerTimes(coords, localDate, params);
  const sunnah = new SunnahTimes(prayerTimes);
  const wall = (instant: Date) => (location.timeZone ? instantToWallTime(instant, location.timeZone) : instant);
  return {
    sunrise: wall(prayerTimes.sunrise),
    middleOfTheNight: wall(sunnah.middleOfTheNight),
    lastThirdOfTheNight: wall(sunnah.lastThirdOfTheNight),
  };
}

type ZoneFormats = { date: Intl.DateTimeFormat; clock: Intl.DateTimeFormat };
const zoneFormatCache = new Map<string, ZoneFormats>();

/**
 * The two formatters that read a zone's date and clock, made once per zone: making one costs far
 * more than using it, and Today asks for dozens of readings as the app opens. Only these fixed
 * number formats are kept. The ones a Learner reads follow the phone's 12 or 24 hour setting, so
 * they are made fresh each time.
 */
function zoneFormats(timeZone: string): ZoneFormats {
  let formats = zoneFormatCache.get(timeZone);
  if (!formats) {
    formats = {
      date: new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }),
      clock: new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }),
    };
    zoneFormatCache.set(timeZone, formats);
  }
  return formats;
}

/** The clock reading in `timeZone` at `instant`, stored in a Date's UTC fields. */
export function instantToWallTime(instant: Date, timeZone: string): Date {
  const zoned = getZonedDateParts(instant, timeZone);
  const clock = zoneFormats(timeZone).clock.formatToParts(instant);
  const part = (type: string) => Number(clock.find((p) => p.type === type)?.value);
  return new Date(Date.UTC(zoned.year, zoned.month, zoned.day, part('hour'), part('minute'), part('second')));
}

const CLOCK: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' };

/**
 * A prayer time split into its clock and its AM/PM mark, so a narrow tile can stack them and never
 * cut the time short. The civil clock adhan returned is read as it is, without the device timezone.
 * Without a locale the clock keeps the shape the phone gives English (12 or 24 hours, Western
 * digits) and the mark is said in the interface language.
 */
export function prayerTimeParts(time: Date, locale?: string): { clock: string; period: string } {
  const parts = new Intl.DateTimeFormat(locale ?? 'en', CLOCK).formatToParts(time);
  const mark = parts.find((part) => part.type === 'dayPeriod')?.value ?? '';
  const clock = parts.filter((part) => part.type !== 'dayPeriod').map((part) => part.value).join('').trim();
  return { clock, period: mark && !locale ? dayPeriod(time.getUTCHours() >= 12) : mark };
}

/** "5:12 AM" in the interface language, or as an explicit locale writes it. */
export function formatPrayerTime(time: Date, locale?: string): string {
  if (locale) return new Intl.DateTimeFormat(locale, CLOCK).format(time);
  const { clock, period } = prayerTimeParts(time);
  return period ? `${clock} ${period}` : clock;
}

export function getZonedDateParts(date: Date, timeZone: string): { year: number; month: number; day: number } {
  const parts = zoneFormats(timeZone).date.formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === 'year')?.value),
    month: Number(parts.find((part) => part.type === 'month')?.value) - 1,
    day: Number(parts.find((part) => part.type === 'day')?.value),
  };
}

/** Convert adhan's civil-time Date into an actual instant in the city's timezone. */
export function wallTimeToInstant(wallTime: Date, timeZone: string): Date {
  const target = Date.UTC(
    wallTime.getUTCFullYear(),
    wallTime.getUTCMonth(),
    wallTime.getUTCDate(),
    wallTime.getUTCHours(),
    wallTime.getUTCMinutes(),
    wallTime.getUTCSeconds(),
  );
  let instant = target;
  for (let i = 0; i < 2; i += 1) {
    const zoned = getZonedDateParts(new Date(instant), timeZone);
    const zonedClock = zoneFormats(timeZone).clock.formatToParts(new Date(instant));
    const hour = Number(zonedClock.find((part) => part.type === 'hour')?.value);
    const minute = Number(zonedClock.find((part) => part.type === 'minute')?.value);
    const second = Number(zonedClock.find((part) => part.type === 'second')?.value);
    const represented = Date.UTC(zoned.year, zoned.month, zoned.day, hour, minute, second);
    instant += target - represented;
  }
  return new Date(instant);
}
