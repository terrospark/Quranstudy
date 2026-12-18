import { useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Switch, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { haptics } from '../../haptics';
import { SfSymbol } from '../../ui/native/Symbol';
import { SettingsGroup, SettingsRow } from '../../ui/SettingsGroup';
import { useReminderSettings, type AnchorOption, type ReminderRowModel } from '../reminders/useReminderSettings';
import { useWelcome } from '../../state/welcome';
import { useAyahOfDay } from '../reminders/ayahOfDay';
import { dailySummary } from '../reminders/daily/summary';
import { AdhkarOfDayCard } from '../adhkar/AdhkarOfDayCard';
import { turnOnAdhkarOfDay, useAdhkarOfDay } from '../adhkar/adhkarOfDay';
import { useIsChildDevice } from '../../state/childDevice';

/**
 * The "when" choice has 16 options (5 prayers x 3 delays, plus a set time), too many for a segmented pill or a chip
 * row where the current choice can sit off-screen. A row shows the current choice; pressing it opens a sheet.
 */
function WhenPicker({ label, options, value, onChange }: {
  label: string;
  options: AnchorOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const j = useJariya();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  const close = () => setOpen(false);
  return (
    <>
      <SettingsRow icon={null} label={label} hint={current?.label} onPress={() => setOpen(true)} />
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
        <View style={[styles.modal, { backgroundColor: j.bg }]}>
          <View style={styles.modalHeader}>
            <Text accessibilityRole="header" style={[styles.modalTitle, { color: j.ink }]}>{label}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={copy.done} onPress={close} style={styles.done}>
              <Text style={{ color: j.accent }}>{copy.done}</Text>
            </Pressable>
          </View>
          <FlatList
            data={options}
            keyExtractor={(o) => o.value}
            accessibilityRole="radiogroup"
            accessibilityLabel={label}
            renderItem={({ item }) => {
              const selected = item.value === value;
              return (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected, checked: selected }}
                  onPress={() => {
                    if (!selected) {
                      void haptics.select();
                      onChange(item.value);
                    }
                    close();
                  }}
                  style={[styles.optionRow, { borderBottomColor: j.cardBorder }]}
                >
                  <Text style={{ color: j.ink, fontFamily: selected ? font.uiSemiBold : font.uiMedium }}>{item.label}</Text>
                  {selected ? <SfSymbol name="check" color={j.accent} size={18} /> : null}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </>
  );
}

function StepButton({ label, glyph, onPress, testID }: { label: string; glyph: string; onPress: () => void; testID?: string }) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.step, { backgroundColor: j.track }]}
    >
      <Text style={[styles.stepGlyph, { color: j.ink }]}>{glyph}</Text>
    </Pressable>
  );
}

function ReminderRow({ row }: { row: ReminderRowModel }) {
  const j = useJariya();
  return (
    <View>
      <View style={styles.switchRow}>
        <View style={styles.switchText}>
          <Text style={[styles.rowLabel, { color: j.ink }]}>{row.label}</Text>
          {row.enabled ? null : <Text style={[styles.rowHint, { color: j.muted }]}>{copy.reminderHint}</Text>}
        </View>
        <Switch
          accessibilityLabel={row.label}
          accessibilityHint={row.enabled ? undefined : copy.reminderHint}
          value={row.enabled}
          onValueChange={(on) => { void row.toggle(on); }}
          trackColor={{ true: j.accent, false: j.ringTrack }}
        />
      </View>
      {row.enabled ? (
        <View style={styles.options}>
          <WhenPicker label={copy.reminderWhen} options={row.whenOptions} value={row.whenValue} onChange={row.setWhen} />
          {row.time ? (
            <View style={styles.timeRow}>
              <StepButton label={`${row.label}, ${copy.reminderEarlier}`} glyph="−" onPress={row.earlier} />
              <Text style={[styles.time, { color: j.ink }]}>{row.time}</Text>
              <StepButton label={`${row.label}, ${copy.reminderLater}`} glyph="+" onPress={row.later} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Brings the first-open reminders pop-up back the next time Today is shown. */
function ShowFirstRunAgain() {
  return (
    <SettingsRow
      icon={null}
      label={copy.firstRunAgain}
      onPress={() => {
        void haptics.tick();
        useWelcome.getState().setRemindersAsked(false);
      }}
    />
  );
}

/** Ayah of the day: a row that opens its own screen, where it is switched on and shaped. */
function AyahOfDayRow() {
  const enabled = useAyahOfDay((s) => s.enabled);
  const when = useAyahOfDay((s) => s.when);
  const prayer = useAyahOfDay((s) => s.prayer);
  const after = useAyahOfDay((s) => s.after);
  const time = useAyahOfDay((s) => s.time);
  const days = useAyahOfDay((s) => s.days);
  return (
    <SettingsRow
      icon={null}
      label={copy.ayahOfDayTitle}
      hint={enabled ? dailySummary(true, { when, prayer, after, time, days }) : copy.ayahOfDayHint}
      href="/daily-ayah"
    />
  );
}

/**
 * Adhkar of the day: the same card the first-run reminders show, smaller. Switching it on asks the
 * phone for notifications; refused, it stays off and says why. Not offered on a child's device.
 */
function AdhkarOfDaySetting() {
  const j = useJariya();
  const enabled = useAdhkarOfDay((s) => s.enabled);
  const child = useIsChildDevice();
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  if (child) return null;
  const change = async (on: boolean) => {
    if (!on) {
      useAdhkarOfDay.getState().setEnabled(false);
      useAdhkarOfDay.getState().setAsked(true);
      setBlocked(false);
      return;
    }
    setBusy(true);
    try {
      setBlocked(!(await turnOnAdhkarOfDay()));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View testID="settings-adhkar-of-day" style={styles.adhkar}>
      <AdhkarOfDayCard compact on={enabled} disabled={busy} onChange={(on) => void change(on)} />
      {blocked ? <Text style={[styles.rowHint, { color: j.muted }]}>{copy.adhkarOfDay.blocked}</Text> : null}
    </View>
  );
}

export function ReminderSettingsPanel() {
  const j = useJariya();
  const { available, permissionOff, rows, openSystemSettings } = useReminderSettings();

  if (available === 'loading') {
    return (
      <SettingsGroup title={copy.settingsReminders}>
        <View style={styles.message}>
          <ActivityIndicator accessibilityLabel={copy.readLoading} color={j.accent} />
        </View>
      </SettingsGroup>
    );
  }
  if (available === 'guest') {
    return (
      <SettingsGroup title={copy.settingsReminders}>
        <View style={styles.message}>
          <Text style={[styles.rowHint, { color: j.muted }]}>{copy.reminderGuest}</Text>
        </View>
        <AyahOfDayRow />
        <AdhkarOfDaySetting />
        <ShowFirstRunAgain />
      </SettingsGroup>
    );
  }
  return (
    <SettingsGroup title={copy.settingsReminders}>
      {rows.map((row) => <ReminderRow key={row.kind} row={row} />)}
      {permissionOff ? (
        <View style={styles.note}>
          <Text style={[styles.rowHint, { color: j.muted }]}>{copy.reminderPermissionOff}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.reminderOpenSettings}
            onPress={openSystemSettings}
            style={[styles.openSettings, { borderColor: j.cardBorder }]}
          >
            <Text style={[styles.openSettingsText, { color: j.accent }]}>{copy.reminderOpenSettings}</Text>
          </Pressable>
        </View>
      ) : null}
      <AyahOfDayRow />
      <AdhkarOfDaySetting />
      <ShowFirstRunAgain />
    </SettingsGroup>
  );
}

const styles = StyleSheet.create({
  switchRow: { minHeight: 58, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 14 },
  switchText: { flex: 1, gap: 2 },
  rowLabel: { fontFamily: 'Inter-Regular', fontSize: 16 },
  rowHint: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  options: { paddingBottom: 12 },
  modal: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  modalTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 24 },
  done: { minHeight: 44, justifyContent: 'center' },
  optionRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20, paddingTop: 4, paddingHorizontal: 16 },
  step: { minWidth: 44, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stepGlyph: { fontFamily: 'Inter-Medium', fontSize: 22 },
  time: { fontFamily: 'Inter-SemiBold', fontSize: 20, minWidth: 72, textAlign: 'center' },
  adhkar: { paddingHorizontal: 12, paddingVertical: 8, gap: 6 },
  message: { minHeight: 58, paddingHorizontal: 16, paddingVertical: 12, justifyContent: 'center' },
  note: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  openSettings: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 16, borderWidth: 1, borderRadius: 999, justifyContent: 'center' },
  openSettingsText: { fontFamily: 'Inter-Medium', fontSize: 15 },
});
