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
import {
  AYAH_OF_DAY_AFTER, AYAH_OF_DAY_PRAYERS, AYAH_OF_DAY_SOURCES, AYAH_OF_DAY_TIME_STEP, AYAH_OF_DAY_WHEN, savedAyahKeys, useAyahOfDay,
} from '../reminders/ayahOfDay';
import { shiftTime } from '../reminders/prefs';
import { useBookmarks } from '../../state/bookmarks';
import { useUserHighlights } from '../reader/userHighlights';
import { ensureNotificationPermission } from '../../notifications/permission';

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

/** Ayah of the day: off until switched on here; switching it on is what asks iOS for notifications. */
function AyahOfDayRow() {
  const j = useJariya();
  const enabled = useAyahOfDay((s) => s.enabled);
  const setEnabled = useAyahOfDay((s) => s.setEnabled);
  const prayer = useAyahOfDay((s) => s.prayer);
  const after = useAyahOfDay((s) => s.after);
  const when = useAyahOfDay((s) => s.when);
  const time = useAyahOfDay((s) => s.time);
  const source = useAyahOfDay((s) => s.source);
  const bookmarks = useBookmarks((s) => s.items);
  const highlighted = useUserHighlights((s) => s.ayahs);
  const nothingSaved = savedAyahKeys(bookmarks.map((b) => b.verseKey), highlighted).length === 0;
  const days = useAyahOfDay((s) => s.days);
  const hideOnLock = useAyahOfDay((s) => s.hideOnLock);
  const showRef = useAyahOfDay((s) => s.showRef);
  const setOptions = useAyahOfDay((s) => s.setOptions);
  const toggleDay = useAyahOfDay((s) => s.toggleDay);
  const onChange = async (next: boolean) => {
    void haptics.tick();
    if (next && !(await ensureNotificationPermission({ ask: true }))) return;
    setEnabled(next);
  };
  const noDays = !days.some(Boolean);
  const whenLabel = { prayer: copy.ayahOfDayWhenPrayer, time: copy.reminderAtTime };
  const sourceLabel = { reading: copy.ayahOfDaySourceReading, saved: copy.ayahOfDaySourceSaved, any: copy.ayahOfDaySourceAny };
  const summary = when === 'time' ? `${copy.reminderAtTime} · ${time}` : copy.reminderAfterPrayer(after, copy[`prayer${prayer}` as const]);
  const step = (minutes: number) => {
    void haptics.tick();
    setOptions({ time: shiftTime(time, minutes) });
  };
  const chip = (key: string, label: string, selected: boolean, onPress: () => void, role: 'radio' | 'checkbox') => (
    <Pressable
      key={key}
      testID={`ayah-of-day-${key}`}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={role === 'radio' ? { selected } : { checked: selected }}
      onPress={() => {
        void haptics.tick();
        onPress();
      }}
      style={[styles.chip, { borderColor: selected ? j.accent : j.cardBorder, backgroundColor: selected ? `${j.accent}24` : 'transparent' }]}
    >
      <Text style={[styles.chipText, { color: selected ? j.accent : j.ink }]}>{label}</Text>
    </Pressable>
  );
  return (
    <>
      <View style={styles.switchRow}>
        <View style={styles.switchText}>
          <Text style={[styles.rowLabel, { color: j.ink }]}>{copy.ayahOfDayTitle}</Text>
          <Text style={[styles.rowHint, { color: j.muted }]}>
            {enabled ? (noDays ? copy.ayahOfDayNoDays : summary) : copy.ayahOfDayHint}
          </Text>
        </View>
        <Switch
          testID="ayah-of-day-switch"
          accessibilityLabel={copy.ayahOfDayTitle}
          value={enabled}
          onValueChange={(next) => void onChange(next)}
        />
      </View>
      {enabled ? (
        <View testID="ayah-of-day-options" style={styles.ayahOptions}>
          <Text style={[styles.rowHint, { color: j.muted }]}>{copy.reminderWhen}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={copy.reminderWhen} style={styles.chips}>
            {AYAH_OF_DAY_WHEN.map((w) => chip(`when-${w}`, whenLabel[w], w === when, () => setOptions({ when: w }), 'radio'))}
          </View>
          {when === 'time' ? (
            <View style={styles.timeRow}>
              <StepButton testID="ayah-of-day-time-earlier" label={`${copy.ayahOfDayTitle}, ${copy.reminderEarlier}`} glyph="−" onPress={() => step(-AYAH_OF_DAY_TIME_STEP)} />
              <Text testID="ayah-of-day-time" style={[styles.time, { color: j.ink }]}>{time}</Text>
              <StepButton testID="ayah-of-day-time-later" label={`${copy.ayahOfDayTitle}, ${copy.reminderLater}`} glyph="+" onPress={() => step(AYAH_OF_DAY_TIME_STEP)} />
            </View>
          ) : (
            <>
              <Text style={[styles.rowHint, { color: j.muted }]}>{copy.ayahOfDayPrayer}</Text>
              <View accessibilityRole="radiogroup" accessibilityLabel={copy.ayahOfDayPrayer} style={styles.chips}>
                {AYAH_OF_DAY_PRAYERS.map((p) => chip(`prayer-${p}`, copy[`prayer${p}` as const], p === prayer, () => setOptions({ prayer: p }), 'radio'))}
              </View>
              <Text style={[styles.rowHint, { color: j.muted }]}>{copy.ayahOfDayAfter}</Text>
              <View accessibilityRole="radiogroup" accessibilityLabel={copy.ayahOfDayAfter} style={styles.chips}>
                {AYAH_OF_DAY_AFTER.map((m) => chip(`after-${m}`, m === 0 ? copy.ayahOfDayAtPrayer : copy.ayahOfDayMinutes(m), m === after, () => setOptions({ after: m }), 'radio'))}
              </View>
            </>
          )}
          <Text style={[styles.rowHint, { color: j.muted }]}>{copy.ayahOfDaySource}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={copy.ayahOfDaySource} style={styles.chips}>
            {AYAH_OF_DAY_SOURCES.map((src) => chip(`source-${src}`, sourceLabel[src], src === source, () => setOptions({ source: src }), 'radio'))}
          </View>
          {source === 'saved' && nothingSaved ? (
            <Text testID="ayah-of-day-source-empty" style={[styles.rowHint, { color: j.muted }]}>{copy.ayahOfDaySourceSavedEmpty}</Text>
          ) : null}
          <Text style={[styles.rowHint, { color: j.muted }]}>{copy.ayahOfDayDays}</Text>
          <View style={styles.chips}>
            {days.map((on, d) => chip(`day-${d}`, copy.weekdayShort(d), on, () => toggleDay(d), 'checkbox'))}
          </View>
          <View style={styles.optionSwitch}>
            <View style={styles.switchText}>
              <Text style={[styles.rowLabel, { color: j.ink }]}>{copy.ayahOfDayHide}</Text>
              <Text style={[styles.rowHint, { color: j.muted }]}>{copy.ayahOfDayHideHint}</Text>
            </View>
            <Switch
              testID="ayah-of-day-hide"
              accessibilityLabel={copy.ayahOfDayHide}
              value={hideOnLock}
              onValueChange={(next) => setOptions({ hideOnLock: next })}
            />
          </View>
          {hideOnLock ? null : (
            <View style={styles.optionSwitch}>
              <View style={styles.switchText}>
                <Text style={[styles.rowLabel, { color: j.ink }]}>{copy.ayahOfDayShowRef}</Text>
              </View>
              <Switch
                testID="ayah-of-day-ref"
                accessibilityLabel={copy.ayahOfDayShowRef}
                value={showRef}
                onValueChange={(next) => setOptions({ showRef: next })}
              />
            </View>
          )}
        </View>
      ) : null}
    </>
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
  message: { minHeight: 58, paddingHorizontal: 16, paddingVertical: 12, justifyContent: 'center' },
  note: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  ayahOptions: { gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  optionSwitch: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 14 },
  openSettings: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 16, borderWidth: 1, borderRadius: 999, justifyContent: 'center' },
  openSettingsText: { fontFamily: 'Inter-Medium', fontSize: 15 },
});
