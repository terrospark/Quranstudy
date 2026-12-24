import { t } from '../../i18n/store';
import type { PrayerName } from '../prayer/times';

/** Wording for the Today tab. The words live in shared/strings (todayScreen.*); read at render time. */
export const todayText = {
  get prayerTimesTitle() { return t('settingsPrayerTimes'); },
  get prayerSunrise() { return t('shareTplSunrise'); },
  get prayerMidnight() { return t('todayScreen.prayerMidnight'); },
  get prayerLastThird() { return t('todayScreen.prayerLastThird'); },
};

/** A prayer's name in the interface language, the same words its reminders use. */
export const prayerLabel = (prayer: PrayerName) => t(`prayer${prayer}`);

/** "Asr, 15:45": what a screen reader says for a prayer or night-time tile. */
export const prayerTileLabel = (label: string, time: string) => t('todayScreen.prayerTile', { prayer: label, time });

/** "Abuja, next is Asr at 15:45": the line under the prayer card's title. */
export const prayerNextLine = (city: string, prayer: PrayerName, time: string) =>
  t('todayScreen.prayerNextLine', { city, prayer: prayerLabel(prayer), time });

/** What a screen reader says for the highlighted tile: "Asr, next prayer, 15:45, in 1h 20m". */
export const nextPrayerTileLabel = (prayer: PrayerName, time: string, countdown: string) =>
  t('todayScreen.nextPrayerTileLabel', { prayer: prayerLabel(prayer), time, countdown });

/** The prayer card's title opens the prayer settings. */
export const prayerSettingsLabel = (city: string) => t('todayScreen.prayerSettingsLabel', { city });

/** "Next up, Al-Baqarah": the small line of the row under a finished portion. */
export const nextUpSurah = (surah: string) => t('todayScreen.nextUpSurah', { surah });

/** The one-time card after a new Learner's first finished day. */
export const makeItYoursText = {
  get title() { return t('todayScreen.makeItYoursTitle'); },
  get body() { return t('todayScreen.makeItYoursBody'); },
  get more() { return t('todayScreen.makeItYoursMore'); },
  get done() { return t('done'); },
};

/** "Reflection of the day", over the day's ayah. */
export const reflectionText = {
  get title() { return t('todayScreen.reflectionTitle'); },
  get tag() { return t('todayScreen.quranTag'); },
};
