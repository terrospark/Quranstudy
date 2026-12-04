import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { SettingsGroup } from '../../ui/SettingsGroup';
import { useReminderSettings, type AnchorOption, type ReminderRowModel } from '../reminders/useReminderSettings';

/**
 * The "when" choice has 16 options (5 prayers x 3 delays, plus a set time). A fixed-width segmented pill
 * would leave each segment about 20pt wide, so this is a scrolling row of 44pt radio chips instead.
 */
function WhenChoices({ label, options, value, onChange }: {
  label: string;
  options: AnchorOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const j = useJariya();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      contentContainerStyle={styles.chips}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected }}
            onPress={() => { if (!selected) onChange(o.value); }}
            style={[
              styles.chip,
              { backgroundColor: selected ? j.buttonFill : j.track, borderColor: selected ? j.goldText : 'transparent' },
            ]}
          >
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.chipText, { color: selected ? j.buttonInk : j.ink, fontFamily: selected ? font.uiSemiBold : font.uiMedium }]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function StepButton({ label, glyph, onPress }: { label: string; glyph: string; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable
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
          <Text style={[styles.rowHint, { color: j.muted }]}>{copy.reminderHint}</Text>
        </View>
        <Switch
          accessibilityLabel={row.label}
          accessibilityHint={copy.reminderHint}
          value={row.enabled}
          onValueChange={(on) => { void row.toggle(on); }}
          trackColor={{ true: j.accent, false: j.ringTrack }}
        />
      </View>
      {row.enabled ? (
        <View style={styles.options}>
          <Text style={[styles.controlLabel, { color: j.soft }]}>{copy.reminderWhen}</Text>
          <WhenChoices label={copy.reminderWhen} options={row.whenOptions} value={row.whenValue} onChange={row.setWhen} />
          {row.time ? (
            <View style={styles.timeRow}>
              <StepButton label={copy.reminderEarlier} glyph="−" onPress={row.earlier} />
              <Text style={[styles.time, { color: j.ink }]}>{row.time}</Text>
              <StepButton label={copy.reminderLater} glyph="+" onPress={row.later} />
            </View>
          ) : null}
        </View>
      ) : null}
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
    </SettingsGroup>
  );
}

const styles = StyleSheet.create({
  switchRow: { minHeight: 58, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 14 },
  switchText: { flex: 1, gap: 2 },
  rowLabel: { fontFamily: 'Inter-Regular', fontSize: 16 },
  rowHint: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  controlLabel: { fontFamily: 'Inter-Medium', fontSize: 14 },
  options: { gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  chips: { gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 15 },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20, paddingTop: 4 },
  step: { minWidth: 44, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stepGlyph: { fontFamily: 'Inter-Medium', fontSize: 22 },
  time: { fontFamily: 'Inter-SemiBold', fontSize: 20, minWidth: 72, textAlign: 'center' },
  message: { minHeight: 58, paddingHorizontal: 16, paddingVertical: 12, justifyContent: 'center' },
  note: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  openSettings: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 16, borderWidth: 1, borderRadius: 999, justifyContent: 'center' },
  openSettingsText: { fontFamily: 'Inter-Medium', fontSize: 15 },
});
