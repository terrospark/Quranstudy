import Constants from 'expo-constants';
import { router } from '../../navigation/router';
import { Linking } from 'react-native';
import { useActiveLearnerId } from '../../api/queries';
import { copy } from '../../copy';
import { useLanguageName } from '../../i18n/store';
import { useIsGuest } from '../../state/auth';
import { useThemeSettings } from '../../theme/settings';
import { resetAllHints } from '../hints';
import { cityById } from '../prayer/cities';
import { setPrayerNotificationsEnabled } from '../prayer/notifications';
import { usePrayerSettings } from '../prayer/settings';
import { useReaderSettings, readerSurface } from '../reader/readerSettings';
import { useAyahOfDay } from '../reminders/ayahOfDay';
import { useReminderSettings, type ReminderRowModel } from '../reminders/useReminderSettings';
import { notOnThisPlatform } from '../../platform/webPolicy';
import { isSelfLockAvailable } from '../../native/quranSelfLock';
import { useIsChildDevice } from '../../state/childDevice';
import type { SettingsSection } from './sections';
import { useReciterName } from './sections';
import type { SettingsItem } from './SettingsParts';
import { settingsText } from './settingsText';
import { shareJariya } from './share';
import { isRepeatTap } from '../../ui/tapGuard';

/**
 * The Self-lock row: a signed-in adult's iPhone with Screen Time, and never a Child Device
 * (one lock per phone: a Child Device runs the child lock its Parent set up).
 */
export function showSelfLockRow(i: { guest: boolean; activeId: string | null; available: boolean; childDevice: boolean }): boolean {
  return !i.guest && !!i.activeId && i.available && !i.childDevice;
}

export type SettingsGroupModel = { id: Exclude<SettingsSection, 'all' | 'look'>; title: string; items: SettingsItem[] };

const DONATE_URL = 'https://alameenfoundation.org/#waqf';

/** "15 min after Fajr" for a reminder that is on, "Off" for one that is not. */
function reminderHint(row: ReminderRowModel): string {
  if (!row.enabled) return settingsText.reminderOff;
  if (row.whenValue === 'time' && row.time) return row.time;
  return row.whenOptions.find((o) => o.value === row.whenValue)?.label ?? settingsText.reminderOn;
}

/** The city prayer times are worked out for, as the Prayer times row shows it. */
export function usePrayerPlaceLabel(): string {
  const useDevice = usePrayerSettings((s) => s.useDeviceLocation);
  const cityId = usePrayerSettings((s) => s.cityId);
  return useDevice ? copy.prayerCurrentLocationName : cityById(cityId).name;
}

/**
 * Every Settings row below the Look card, grouped as the board shows them. Shared by the React
 * Native and SwiftUI screens so the two cannot drift; each renders the items its own way.
 */
export function useSettingsGroups(times: { open: boolean; toggle: () => void }): { guest: boolean; groups: SettingsGroupModel[]; version: string } {
  const guest = useIsGuest();
  const activeId = useActiveLearnerId();
  const childDevice = useIsChildDevice();
  const languageName = useLanguageName();
  const reciterName = useReciterName();
  const surface = useReaderSettings((s) => readerSurface(s));
  const dim = useReaderSettings((s) => s.dimWhilePlaying);
  const haptics = useThemeSettings((s) => s.haptics);
  const prayerOn = usePrayerSettings((s) => s.notificationsEnabled);
  const place = usePrayerPlaceLabel();
  const ayahOn = useAyahOfDay((s) => s.enabled);
  const reminders = useReminderSettings();

  // On a Child Device the account, the family and the Daily Portion belong to the Parent; the child's own
  // menu holds Quran Lock and the sign-out behind the Parent PIN.
  const account: SettingsItem[] = guest
    ? []
    : childDevice
    ? [{ id: 'my-profile', icon: 'person', label: copy.profileMine, onPress: () => router.push('/child-menu') }]
    : [
        { id: 'account', icon: 'person', label: settingsText.yourAccount, hint: settingsText.accountHint, onPress: () => router.push('/account/profile') },
        { id: 'family', icon: 'profiles', label: copy.settingsFamily, hint: settingsText.familyHint, onPress: () => router.navigate('/family') },
      ];

  const reading: SettingsItem[] = [
    {
      id: 'reader',
      icon: 'book',
      label: copy.settingsReader,
      hint: settingsText.readerHint,
      value: surface === 'study' ? copy.readerModeStudy : copy.readerLayoutMushaf,
      onPress: () => router.push('/reader/settings'),
    },
    ...(guest || !activeId || childDevice
      ? []
      : [{
          id: 'portion',
          icon: 'target',
          label: copy.settingsDailyGoal,
          hint: settingsText.dailyPortionHint,
          onPress: () => router.push({ pathname: '/family/daily-goal', params: { id: activeId } }),
        } satisfies SettingsItem]),
    // Quran Lock on this iPhone: only where Screen Time is there to do it (iOS build, flag on).
    ...(!showSelfLockRow({ guest, activeId: activeId ?? null, available: isSelfLockAvailable(), childDevice })
      ? []
      : [{
          id: 'quran-lock',
          icon: 'lock',
          label: copy.quranLockTitle,
          hint: copy.quranSelfLockHint,
          onPress: () => router.push('/quran-self-lock'),
        } satisfies SettingsItem]),
    { id: 'language', icon: 'language', label: copy.settingsLanguage, hint: settingsText.languageHint, value: languageName, onPress: () => router.push('/language?from=settings') },
    ...(notOnThisPlatform('offlineMushaf')
      ? []
      : [{ id: 'offline', icon: 'download', label: settingsText.offlineMushaf, hint: settingsText.offlineMushafHint, onPress: () => router.push('/offline-mushaf') } satisfies SettingsItem]),
  ];

  const listening: SettingsItem[] = [
    { id: 'reciter', icon: 'sound', label: copy.reciter, hint: settingsText.reciterHint, value: reciterName, onPress: () => router.push('/reader/reciter') },
    { id: 'dim', icon: 'mode', label: copy.dimWhilePlaying, toggle: { on: dim, set: (on) => useReaderSettings.getState().setDimWhilePlaying(on) } },
  ];

  // A browser cannot ring a reminder (web build), so those rows are left out there.
  const remindersHere = !notOnThisPlatform('reminders');
  const reminderRows: SettingsItem[] = remindersHere && reminders.available === 'ready'
    ? reminders.rows.map((row) => ({
        id: `reminder-${row.kind}`,
        icon: 'bell',
        label: row.label,
        hint: reminderHint(row),
        toggle: { on: row.enabled, set: (on: boolean) => void row.toggle(on) },
      }))
    : [];

  const reminderGroup: SettingsItem[] = [
    ...reminderRows,
    // Times and permission for the two reminders above live in the panel this row opens under the card.
    ...(reminderRows.length
      ? [{
          id: 'reminder-times',
          icon: 'sliders',
          label: settingsText.reminderTimes,
          hint: settingsText.reminderTimesHint,
          expanded: times.open,
          onPress: times.toggle,
        } satisfies SettingsItem]
      : []),
    ...(remindersHere
      ? [{
          id: 'prayer-reminders',
          icon: 'bell',
          label: copy.prayerReminder,
          hint: prayerOn ? settingsText.prayerRemindersOn : settingsText.reminderOff,
          toggle: { on: prayerOn, set: (on: boolean) => void setPrayerNotificationsEnabled(usePrayerSettings.getState(), on) },
        } satisfies SettingsItem]
      : []),
    {
      id: 'ayah-of-day',
      icon: 'sparkle',
      label: settingsText.ayahOfDay,
      hint: settingsText.ayahOfDayHint,
      value: ayahOn ? settingsText.reminderOn : settingsText.reminderOff,
      onPress: () => router.push('/daily-ayah'),
    },
    { id: 'prayer-times', icon: 'sun', label: copy.settingsPrayerTimes, hint: settingsText.prayerTimesHint, value: place, onPress: () => router.push('/prayer-settings') },
  ];

  const about: SettingsItem[] = [
    { id: 'haptics', icon: 'check', label: copy.settingsHaptics, hint: copy.settingsHapticsHint, toggle: { on: haptics, set: (on) => useThemeSettings.getState().setHaptics(on) } },
    { id: 'tips', icon: 'sparkle', label: settingsText.showTipsAgain, hint: settingsText.showTipsAgainHint, onPress: resetAllHints },
    { id: 'share', icon: 'share', label: copy.settingsShare, onPress: () => void shareJariya() },
    { id: 'donate', icon: 'heart', label: copy.settingsDonate, hint: settingsText.donateHint, onPress: () => void (isRepeatTap(DONATE_URL) || Linking.openURL(DONATE_URL)) },
    { id: 'whats-new', icon: 'star', label: copy.settingsWhatsNew, onPress: () => router.push('/account/whats-new') },
    { id: 'privacy', icon: 'lock', label: copy.settingsPrivacy, onPress: () => router.push('/account/privacy') },
    { id: 'acknowledgements', icon: 'info', label: copy.settingsAcknowledgements, onPress: () => router.push('/account/about') },
  ];

  // Group order follows the board's page; the filter chips have their own order (sections.ts).
  const groups: SettingsGroupModel[] = [
    { id: 'family', title: settingsText.groupAccount, items: account },
    { id: 'reading', title: copy.settingsReading, items: reading },
    { id: 'listening', title: copy.settingsListening, items: listening },
    { id: 'reminders', title: settingsText.groupReminders, items: reminderGroup },
    { id: 'about', title: settingsText.groupAbout, items: about },
  ];
  return { guest, groups, version: Constants.expoConfig?.version ?? '—' };
}
