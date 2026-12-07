import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, View } from 'react-native';
import { useActiveLearnerId } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { ensureNotificationPermission } from '../../notifications/permission';
import { useWelcome } from '../../state/welcome';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { cityById, cityForTimeZone } from '../prayer/cities';
import { requestPrayerLocation } from '../prayer/location';
import { setPrayerNotificationsEnabled } from '../prayer/notifications';
import { usePrayerSettings } from '../prayer/settings';
import { CityPicker } from '../settings/PrayerSettings';
import { useReminderPrefs } from './prefs';

type Outcome = 'set' | 'blocked' | 'none';

const zoneCity = () => {
  try {
    return cityForTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone)?.id ?? null;
  } catch {
    return null;
  }
};

/**
 * Asked once, over Today, after the welcome questions: prayer and daily-portion reminders, both
 * on unless switched off, and where the prayer times are for. Nothing is asked of the system
 * until Continue is pressed.
 */
export function FirstRunReminders() {
  const j = useJariya();
  const welcomed = useWelcome((s) => s.done);
  const asked = useWelcome((s) => s.remindersAsked);
  const wish = useWelcome((s) => s.portionWish);
  const learnerId = useActiveLearnerId();
  const prayerOn = usePrayerSettings((s) => s.notificationsEnabled);
  const [salah, setSalah] = useState(true);
  const [portion, setPortion] = useState(true);
  const [cityId, setCityId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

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

  if (!welcomed || (asked && !outcome)) return null;

  const close = () => {
    useWelcome.getState().setRemindersAsked(true);
    setOutcome(null);
  };

  const go = async () => {
    void haptics.tick();
    if (!salah && !portion) {
      useWelcome.getState().setRemindersAsked(true);
      setOutcome('none');
      return;
    }
    setBusy(true);
    try {
      const prayer = usePrayerSettings.getState();
      if (salah) {
        if (cityId) {
          prayer.setCity(cityId);
          prayer.setUseDeviceLocation(false);
        } else if (await requestPrayerLocation()) {
          prayer.setUseDeviceLocation(true);
        } else {
          const near = zoneCity();
          if (near) prayer.setCity(near);
          prayer.setUseDeviceLocation(false);
        }
      }
      const allowed = await ensureNotificationPermission({ ask: true });
      if (allowed) {
        if (salah) await setPrayerNotificationsEnabled(usePrayerSettings.getState(), true);
        if (portion) {
          if (learnerId) useReminderPrefs.getState().setEnabled(learnerId, 'portion', true);
          else useWelcome.getState().setPortionWish(true);
        }
      }
      useWelcome.getState().setRemindersAsked(true);
      setOutcome(allowed ? 'set' : 'blocked');
    } finally {
      setBusy(false);
    }
  };

  const result: Record<Outcome, [string, string]> = {
    set: [copy.firstRunDone, salah ? copy.firstRunDoneNote : copy.firstRunDonePortionNote],
    blocked: [copy.firstRunBlocked, copy.reminderPermissionOff],
    none: [copy.firstRunNone, copy.firstRunNoneNote],
  };

  const row = (label: string, note: string, value: boolean, set: (v: boolean) => void, id: string) => (
    <View style={[styles.row, { borderColor: j.cardBorder }]}>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color: j.ink }]}>{label}</Text>
        <Text style={[styles.note, { color: j.muted }]}>{note}</Text>
      </View>
      <Switch testID={id} accessibilityLabel={label} value={value} onValueChange={set} trackColor={{ true: j.accent }} />
    </View>
  );

  const choice = (label: string, on: boolean, onPress: () => void, id: string) => (
    <Pressable
      testID={id}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.choice, { borderColor: on ? j.accent : j.cardBorder, backgroundColor: on ? j.goldFaint : 'transparent' }]}
    >
      <Text style={[styles.choiceText, { color: j.ink }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.scrim}>
        <View testID="first-run-reminders" accessibilityViewIsModal style={[styles.card, { backgroundColor: j.bg, borderColor: j.cardBorder }]}>
          {outcome ? (
            <>
              <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{result[outcome][0]}</Text>
              <Text style={[styles.lead, { color: j.soft }]}>{result[outcome][1]}</Text>
              <Text style={[styles.note, { color: j.muted }]}>{copy.firstRunFooter}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={copy.firstRunClose} onPress={close} style={[styles.button, { backgroundColor: j.accent }]}>
                <Text style={[styles.buttonText, { color: j.buttonInk }]}>{copy.firstRunClose}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.firstRunTitle}</Text>
              <Text style={[styles.lead, { color: j.soft }]}>{copy.firstRunLead}</Text>
              {row(copy.firstRunSalah, copy.firstRunSalahNote, salah, setSalah, 'first-run-salah')}
              {row(copy.firstRunPortion, copy.firstRunPortionNote, portion, setPortion, 'first-run-portion')}
              {salah && (
                <View style={styles.where}>
                  <Text style={[styles.rowLabel, { color: j.ink }]}>{copy.firstRunWhere}</Text>
                  <View accessibilityRole="radiogroup" style={styles.choices}>
                    {choice(copy.firstRunUseLocation, !cityId, () => setCityId(null), 'first-run-location')}
                    {choice(cityId ? cityById(cityId).name : copy.firstRunChooseCity, !!cityId, () => setPicking(true), 'first-run-city')}
                  </View>
                  <Text style={[styles.note, { color: j.muted }]}>{copy.firstRunWhereNote}</Text>
                </View>
              )}
              <Pressable
                testID="first-run-continue"
                accessibilityRole="button"
                accessibilityLabel={copy.firstRunContinue}
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => void go()}
                style={[styles.button, { backgroundColor: j.accent, opacity: busy ? 0.6 : 1 }]}
              >
                <Text style={[styles.buttonText, { color: j.buttonInk }]}>{copy.firstRunContinue}</Text>
              </Pressable>
              <Pressable testID="first-run-skip" accessibilityRole="button" accessibilityLabel={copy.firstRunNotNow} onPress={close} style={styles.skip}>
                <Text style={[styles.choiceText, { color: j.soft }]}>{copy.firstRunNotNow}</Text>
              </Pressable>
              <Text style={[styles.note, styles.centre, { color: j.muted }]}>{copy.firstRunFooter}</Text>
            </>
          )}
        </View>
      </View>
      <CityPicker visible={picking} onClose={() => setPicking(false)} onSelect={setCityId} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 },
  card: { borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, padding: 20, gap: 12, maxWidth: 460, width: '100%', alignSelf: 'center' },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 22, lineHeight: 28 },
  lead: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  note: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  centre: { textAlign: 'center' },
  where: { gap: 8 },
  choices: { flexDirection: 'row', gap: 8 },
  choice: { flex: 1, minHeight: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  choiceText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  button: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  skip: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
