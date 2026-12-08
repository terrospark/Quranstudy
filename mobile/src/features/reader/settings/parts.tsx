import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { Icon } from '../../../ui/icons';
import { settingsText, SETTINGS_TABS, type SettingsTab } from '../text/settings';

/** One card of related settings. */
export function Group({ children, label }: { children: ReactNode; label?: string }) {
  const j = useJariya();
  return (
    <View
      accessibilityLabel={label}
      style={[parts.group, { backgroundColor: j.surface, borderColor: j.outline }]}
    >
      {children}
    </View>
  );
}

/** A hairline between two rows of one card. */
export function Divider() {
  const j = useJariya();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: j.glassEdge }} />;
}

/** A row's name with an optional quieter note under it. */
export function RowLabel({ label, note }: { label: string; note?: string }) {
  const j = useJariya();
  return (
    <View style={parts.rowLabel}>
      <Text style={[parts.rowTitle, { color: j.ink }]}>{label}</Text>
      {note ? <Text style={[parts.rowNote, { color: j.muted }]}>{note}</Text> : null}
    </View>
  );
}

export function ToggleRow({
  label,
  note,
  value,
  onChange,
  disabled = false,
  testID,
}: {
  label: string;
  note?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  testID?: string;
}) {
  const j = useJariya();
  return (
    <View style={parts.row}>
      <RowLabel label={label} note={note} />
      <Switch
        testID={testID}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={note}
        accessibilityState={{ disabled }}
        disabled={disabled}
        value={value}
        onValueChange={(next) => {
          void haptics.select();
          onChange(next);
        }}
        trackColor={{ true: j.accent, false: j.ringTrack }}
      />
    </View>
  );
}

/** A row that opens another screen: name, current value, chevron. */
export function NavRow({
  label,
  value,
  onPress,
  role = 'button',
  testID,
}: {
  label: string;
  value?: string;
  onPress: () => void;
  role?: 'button' | 'link';
  testID?: string;
}) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityValue={value ? { text: value } : undefined}
      onPress={() => {
        void haptics.select();
        onPress();
      }}
      style={parts.row}
    >
      <Text style={[parts.rowTitle, parts.navTitle, { color: j.ink }]}>{label}</Text>
      {value ? (
        <Text numberOfLines={2} style={[parts.navValue, { color: j.muted }]}>
          {value}
        </Text>
      ) : null}
      <Icon name="chevron" color={j.muted} size={18} />
    </Pressable>
  );
}

/** A−, the percentage, A+; the percentage resets to 100% when it has moved. */
export function ScaleStepper({
  title,
  value,
  min,
  max,
  step,
  onChange,
  smallerLabel,
  largerLabel,
}: {
  title: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (scale: number) => void;
  smallerLabel: string;
  largerLabel: string;
}) {
  const j = useJariya();
  const percent = Math.round(value * 100);
  const round = (n: number) => Math.round(n * 100) / 100;
  const button = (label: string, glyph: string, next: number, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        void haptics.select();
        onChange(next);
      }}
      style={[parts.stepButton, { borderColor: j.outline, backgroundColor: j.bg, opacity: disabled ? 0.38 : 1 }]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[parts.stepGlyph, { color: j.ink }]}>
        {glyph}
      </Text>
    </Pressable>
  );
  return (
    <View style={parts.row}>
      <View style={parts.rowLabel}>
        <Text style={[parts.rowTitle, { color: j.ink }]}>{title}</Text>
        {percent === 100 ? (
          <Text style={[parts.rowNote, { color: j.muted }]}>100%</Text>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={settingsText.resetScale(title)}
            onPress={() => {
              void haptics.select();
              onChange(1);
            }}
            hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }}
            style={parts.scaleReset}
          >
            <Text style={[parts.rowNote, { color: j.goldText, fontFamily: font.uiMedium }]}>
              {`${percent}% · ${settingsText.reset}`}
            </Text>
          </Pressable>
        )}
      </View>
      {button(smallerLabel, 'A−', Math.max(min, round(value - step)), value <= min)}
      {button(largerLabel, 'A+', Math.min(max, round(value + step)), value >= max)}
    </View>
  );
}

/** The four groups, as one segmented track. */
export function SettingsTabs({ tab, onChange }: { tab: SettingsTab; onChange: (next: SettingsTab) => void }) {
  const j = useJariya();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={settingsText.tabsLabel}
      style={[parts.tabs, { backgroundColor: j.surface, borderColor: j.outline }]}
    >
      {SETTINGS_TABS.map((id) => {
        const selected = id === tab;
        return (
          <Pressable
            key={id}
            testID={`settings-tab-${id}`}
            accessibilityRole="tab"
            accessibilityLabel={settingsText.tabs[id]}
            accessibilityState={{ selected }}
            onPress={() => {
              if (selected) return;
              void haptics.select();
              onChange(id);
            }}
            style={[
              parts.tab,
              { backgroundColor: selected ? j.accent : 'transparent' },
            ]}
          >
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[parts.tabText, { color: selected ? j.buttonInk : j.soft }]}
            >
              {settingsText.tabs[id]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const parts = StyleSheet.create({
  group: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 6 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  rowLabel: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: font.uiMedium, fontSize: 16 },
  rowNote: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  navTitle: { flexShrink: 0 },
  navValue: { flex: 1, textAlign: 'right', fontFamily: font.ui, fontSize: 14 },
  block: { paddingVertical: 10, gap: 10 },
  scaleReset: { alignSelf: 'flex-start' },
  stepButton: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 4,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepGlyph: { fontFamily: font.uiSemiBold, fontSize: 16 },
  tabs: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 24, borderWidth: 1 },
  tab: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 6,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: { fontFamily: font.uiSemiBold, fontSize: 14, textAlign: 'center' },
});
