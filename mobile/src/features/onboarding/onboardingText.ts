import { t } from '../../i18n/store';

/**
 * Wording for the welcome flow and the first-open sheet. The words live in shared/strings
 * (onboardingFlow.*), so every read follows the current Interface Language.
 */
export const onboardingText = {
  // The first-open sheet: city step.
  get cityTitle() { return t('onboardingFlow.cityTitle'); },
  get cityNote() { return t('onboardingFlow.cityNote'); },
  get cityNoteDenied() { return t('onboardingFlow.cityNoteDenied'); },
  get citySearch() { return t('onboardingFlow.citySearch'); },
  get citySuggested() { return t('onboardingFlow.citySuggested'); },
  get cityList() { return t('onboardingFlow.cityList'); },
  get cityNone() { return t('onboardingFlow.cityNone'); },
  get cityPick() { return t('onboardingFlow.cityPick'); },

  // The first-open sheet: what was set.
  get donePlaceReady() { return t('onboardingFlow.donePlaceReady'); },
  get doneNoPlaceNote() { return t('onboardingFlow.doneNoPlaceNote'); },
  get doneBlockedNote() { return t('onboardingFlow.doneBlockedNote'); },
  get rowPlace() { return t('onboardingFlow.rowPlace'); },
  get rowSalah() { return t('firstRunSalah'); },
  get rowPortion() { return t('firstRunPortion'); },
  get placeExact() { return t('onboardingFlow.placeExact'); },
  get placeNotSet() { return t('onboardingFlow.placeNotSet'); },
  get reminderOn() { return t('settingsScreen.on'); },
  get reminderOff() { return t('translationAudioOff'); },
  get reminderBlocked() { return t('onboardingFlow.reminderBlocked'); },
  get portionAfterFajr() { return t('onboardingFlow.portionAfterFajr'); },

  // Welcome: "Make it yours".
  get lookTitle() { return t('onboardingFlow.lookTitle'); },
  get lookBody() { return t('onboardingFlow.lookBody'); },
  get lookSample() { return t('onboardingFlow.lookSample'); },
  get lookArabicSize() { return t('onboardingFlow.lookArabicSize'); },
  get lookSmaller() { return t('onboardingFlow.lookSmaller'); },
  get lookLarger() { return t('onboardingFlow.lookLarger'); },

  // Welcome: "Your daily portion".
  get portionTitle() { return t('onboardingFlow.portionTitle'); },
  get portionBody() { return t('onboardingFlow.portionBody'); },
  get portionCountBy() { return t('onboardingFlow.portionCountBy'); },
  get portionGuestNote() { return t('onboardingFlow.portionGuestNote'); },
  get whileYouRead() { return t('onboardingFlow.whileYouRead'); },

  // Welcome: "What does your day look like?".
  get dayTitle() { return t('onboardingFlow.dayTitle'); },
  get dayBody() { return t('onboardingFlow.dayBody'); },
  get dayRead() { return t('onboardingFlow.dayRead'); },
  get dayReadLine() { return t('onboardingFlow.dayReadLine'); },
  get dayMemorize() { return t('onboardingFlow.dayMemorize'); },
  get dayMemorizeLine() { return t('onboardingFlow.dayMemorizeLine'); },
  get dayBoth() { return t('onboardingFlow.dayBoth'); },
  get dayBothLine() { return t('onboardingFlow.dayBothLine'); },
  get dayAdhkar() { return t('onboardingFlow.dayAdhkar'); },
  get dayAdhkarHint() { return t('onboardingFlow.dayAdhkarHint'); },
  get dayChange() { return t('onboardingFlow.dayChange'); },
  get dayGuestNote() { return t('onboardingFlow.dayGuestNote'); },
  get recapDay() { return t('onboardingFlow.recapDay'); },
  get recapAdhkar() { return t('onboardingFlow.recapAdhkar'); },
  get recapAdhkarValue() { return t('onboardingFlow.recapAdhkarValue'); },

  // Welcome: the last step.
  get recapLook() { return t('settingsFilterLook'); },
  get next() { return t('firstRunContinue'); },

  cityUse: (city: string) => cityUse(city),
  cityName: (name: string, country: string) => cityName(name, country),
  lookSizeValue: (percent: number) => lookSizeValue(percent),
  recapLookValue: (theme: string, mode: string) => recapLookValue(theme, mode),
};

export const cityUse = (city: string) => t('onboardingFlow.cityUse', { city });
export const cityName = (name: string, country: string) => t('onboardingFlow.cityName', { name, country });
export const lookSizeValue = (percent: number) => t('tafsirTextSize', { percent });
export const recapLookValue = (theme: string, mode: string) => t('onboardingFlow.recapLookValue', { theme, mode });
