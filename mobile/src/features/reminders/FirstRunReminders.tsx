import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ThemedSwitch } from '../../ui/ThemedSwitch';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { ensureNotificationPermission } from '../../notifications/permission';
import { useWelcome } from '../../state/welcome';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AdhkarOfDayCard } from '../adhkar/AdhkarOfDayCard';
import { useAdhkarOfDay } from '../adhkar/adhkarOfDay';
import { CityStep } from '../onboarding/CityStep';
import { onboardingText as text } from '../onboarding/onboardingText';
import { usePendingPortion } from '../onboarding/usePendingPortion';
import { cityById } from '../prayer/cities';
import { requestPrayerLocation } from '../prayer/location';
import { setPrayerNotificationsEnabled } from '../prayer/notifications';
import { usePrayerSettings } from '../prayer/settings';
import { useReminderPrefs } from './prefs';

type View_ = 'start' | 'city' | 'done';
/** Where prayer times come from: the phone's location, a chosen city id, or nothing yet. */
type Place = { exact: true } | { exact: false; cityId: string } | null;

/**
 * Asked once, over Today, after the welcome questions: prayer and daily-portion reminders, both
 * on unless switched off, the adhkar of the day, off unless switched on, and where the prayer
 * times are for. Nothing is asked of the phone until
 * the person picks how to give a place; "Not now" asks nothing and switches nothing on.
 */
export function FirstRunReminders() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const welcomed = useWelcome((s) => s.done);
  const asked = useWelcome((s) => s.remindersAsked);
  const wish = useWelcome((s) => s.portionWish);
  const learnerId = useActiveLearnerId();
  const prayerOn = usePrayerSettings((s) => s.notificationsEnabled);
  const [salah, setSalah] = useState(true);
  const [portion, setPortion] = useState(true);
  const [adhkar, setAdhkar] = useState(false);
  const [view, setView] = useState<View_>('start');
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [place, setPlace] = useState<Place>(null);
  // Null until the phone has been asked about notifications.
  const [notif, setNotif] = useState<boolean | null>(null);
  // A portion picked in the welcome as a guest is saved once there is a learner.
  usePendingPortion();

  // Someone who already has prayer alerts on has answered this; do not ask again.
  useEffect(() => {
    if (welcomed && !asked && prayerOn) useWelcome.getState().setRemindersAsked(true);
  }, [welcomed, asked, prayerOn]);

  // A guest who wanted the daily-portion reminder gets it once they have a learner.
  useEffect(() => {
    if (!wish || !learnerId) return;
    useReminderPrefs.getState().setEnabled(learnerId, 'portion', true);
    useWelcome.getState().setPortionWish(false);
  }, [wish, learnerId]);

  // Stay up to show the done step after the answer has been saved.
  if (!welcomed || (asked && view !== 'done')) return null;

  const any = salah || portion || adhkar;

  const close = () => {
    useAdhkarOfDay.getState().setAsked(true);
    useWelcome.getState().setRemindersAsked(true);
    setView('start');
  };

  /** A place is set: turn on what was asked for, asking the phone about notifications once. */
  const afterPlace = async (where: Place) => {
    setPlace(where);
    if (any) {
      const allowed = await ensureNotificationPermission({ ask: true });
      if (allowed) {
        if (salah) await setPrayerNotificationsEnabled(usePrayerSettings.getState(), true);
        if (portion) {
          if (learnerId) useReminderPrefs.getState().setEnabled(learnerId, 'portion', true);
          else useWelcome.getState().setPortionWish(true);
        }
        if (adhkar) useAdhkarOfDay.getState().setEnabled(true);
      }
      setNotif(allowed);
    }
    // Answered here, so the one-time adhkar question never follows.
    useAdhkarOfDay.getState().setAsked(true);
    useWelcome.getState().setRemindersAsked(true);
    setView('done');
  };

  const pickLocation = async () => {
    void haptics.tick();
    setBusy(true);
    try {
      if (await requestPrayerLocation()) {
        usePrayerSettings.getState().setUseDeviceLocation(true);
        await afterPlace({ exact: true });
      } else {
        setDenied(true);
        setView('city');
      }
    } finally {
      setBusy(false);
    }
  };

  const pickCity = async (cityId: string) => {
    setBusy(true);
    try {
      const prayer = usePrayerSettings.getState();
      prayer.setCity(cityId);
      prayer.setUseDeviceLocation(false);
      await afterPlace({ exact: false, cityId });
    } finally {
      setBusy(false);
    }
  };

  const notNow = () => {
    void haptics.tick();
    setSalah(false);
    setPortion(false);
    setAdhkar(false);
    setPlace(null);
    setNotif(null);
    useAdhkarOfDay.getState().setAsked(true);
    useWelcome.getState().setRemindersAsked(true);
    setView('done');
  };

  const reminder = !any ? text.reminderOff : notif ? text.reminderOn : text.reminderBlocked;
  const [doneTitle, doneNote] = !place
    ? [copy.firstRunNone, text.doneNoPlaceNote]
    : !any
      ? [text.donePlaceReady, copy.firstRunNoneNote]
      : notif
        ? [copy.firstRunDone, salah ? copy.firstRunDoneNote : portion ? copy.firstRunDonePortionNote : copy.adhkarOfDay.note]
        : [copy.firstRunBlocked, text.doneBlockedNote];
  const placeName = !place ? text.placeNotSet : place.exact ? text.placeExact : text.cityName(cityById(place.cityId).name, cityById(place.cityId).country);
  const doneRows: [string, string][] = [
    [text.rowPlace, placeName],
    [text.rowSalah, salah ? reminder : text.reminderOff],
    [text.rowPortion, portion ? (notif ? text.portionAfterFajr : reminder) : text.reminderOff],
    [copy.adhkarOfDay.name, adhkar ? (notif ? copy.adhkarOfDay.rowOn : reminder) : text.reminderOff],
  ];

  const row = (label: string, note: string, value: boolean, set: (v: boolean) => void, id: string) => (
    <View style={[styles.row, { borderColor: j.cardBorder }]}>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color: j.ink }]}>{label}</Text>
        <Text style={[styles.note, { color: j.muted }]}>{note}</Text>
      </View>
      <ThemedSwitch testID={id} accessibilityLabel={label} value={value} onValueChange={set} />
    </View>
  );

  const big = (label: string, kind: 'primary' | 'secondary' | 'text', onPress: () => void, id: string) => (
    <Pressable
      testID={id}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary' && { backgroundColor: j.buttonFill },
        kind === 'secondary' && { backgroundColor: j.card, borderColor: j.cardBorder, borderWidth: 1 },
        { opacity: busy ? 0.6 : pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={[styles.buttonText, { color: kind === 'primary' ? j.buttonInk : kind === 'secondary' ? j.ink : j.soft }]}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="slide" onRequestClose={view === 'city' ? () => setView('start') : close}>
      <View style={[styles.scrim, { paddingBottom: insets.bottom + 12, paddingTop: insets.top + 12 }]}>
        <View testID="first-run-reminders" accessibilityViewIsModal style={[styles.card, { backgroundColor: j.bg, borderColor: j.cardBorder }]}>
          {view === 'done' ? (
            <>
              <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{doneTitle}</Text>
              <Text style={[styles.lead, { color: j.soft }]}>{doneNote}</Text>
              <View testID="first-run-summary" style={[styles.summary, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
                {doneRows.map(([name, value], i) => (
                  <View key={name} accessible accessibilityLabel={`${name}, ${value}`} style={[styles.sumRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: j.cardBorder }]}>
                    <Text style={[styles.sumKey, { color: j.soft }]}>{name}</Text>
                    <Text style={[styles.sumValue, { color: j.ink }]}>{value}</Text>
                  </View>
                ))}
              </View>
              <Text style={[styles.note, styles.centre, { color: j.muted }]}>{copy.firstRunFooter}</Text>
              {big(copy.startReading, 'primary', close, 'first-run-start')}
            </>
          ) : view === 'city' ? (
            <CityStep denied={denied} onBack={() => setView('start')} onUse={(id) => void pickCity(id)} />
          ) : (
            <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
              <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.firstRunTitle}</Text>
              <Text style={[styles.lead, { color: j.soft }]}>{copy.firstRunLead}</Text>
              {row(copy.firstRunSalah, copy.firstRunSalahNote, salah, setSalah, 'first-run-salah')}
              {row(copy.firstRunPortion, copy.firstRunPortionNote, portion, setPortion, 'first-run-portion')}
              <AdhkarOfDayCard on={adhkar} onChange={setAdhkar} disabled={busy} />
              <View style={[styles.where, { borderColor: j.cardBorder }]}>
                <Text style={[styles.rowLabel, { color: j.ink }]}>{copy.firstRunWhere}</Text>
                <Text style={[styles.note, { color: j.muted }]}>{copy.firstRunWhereNote}</Text>
              </View>
              {big(copy.firstRunUseLocation, 'primary', () => void pickLocation(), 'first-run-location')}
              {big(copy.firstRunChooseCity, 'secondary', () => { setDenied(false); setView('city'); }, 'first-run-city')}
              {big(copy.firstRunNotNow, 'text', notNow, 'first-run-skip')}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end', paddingHorizontal: 12 },
  card: { borderRadius: 32, borderWidth: StyleSheet.hairlineWidth, padding: 20, gap: 10, maxWidth: 520, width: '100%', alignSelf: 'center', flexShrink: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollBody: { gap: 10 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 22, lineHeight: 28 },
  lead: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  note: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  centre: { textAlign: 'center' },
  where: { gap: 4, paddingTop: 10, paddingBottom: 4, borderTopWidth: StyleSheet.hairlineWidth },
  button: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  summary: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 14 },
  sumRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sumKey: { fontFamily: 'Inter-Regular', fontSize: 15 },
  sumValue: { fontFamily: 'Inter-SemiBold', fontSize: 15, flexShrink: 1, textAlign: 'right' },
});
