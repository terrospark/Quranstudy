import { t } from '../../i18n/store';

/** Wording for the Today tab. The words live in shared/strings (todayScreen.*); read at render time. */
export const todayText = {
  get prayerTimesTitle() { return t('settingsPrayerTimes'); },
  get prayerSunrise() { return t('shareTplSunrise'); },
  get prayerMidnight() { return t('presetMidnight'); },
  get prayerLastThird() { return t('todayScreen.prayerLastThird'); },
};

/** "Abuja, next is Asr at 15:45": the line under the prayer card's title. */
export const prayerNextLine = (city: string, prayer: string, time: string) =>
  t('todayScreen.prayerNextLine', { city, prayer, time });

/** What a screen reader says for the highlighted tile: "Asr, next prayer, 15:45, in 1h 20m". */
export const nextPrayerTileLabel = (prayer: string, time: string, countdown: string) =>
  t('todayScreen.nextPrayerTileLabel', { prayer, time, countdown });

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
