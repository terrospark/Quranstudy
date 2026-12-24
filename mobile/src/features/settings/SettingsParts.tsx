import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedSwitch } from '../../ui/ThemedSwitch';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon, type IconName } from '../../ui/icons';

/** One row of Settings: a link (onPress), a switch (toggle), or plain information. */
export type SettingsItem = {
  id: string;
  icon: IconName;
  label: string;
  hint?: string;
  /** The current choice, shown at the trailing edge of a link row. */
  value?: string;
  onPress?: () => void;
  /** Set on a row that opens a panel in place: says whether the panel is showing. */
  expanded?: boolean;
  toggle?: { on: boolean; set: (on: boolean) => void };
};

/** The accent wash behind a row's icon: stronger in dark so the tile still shows on a dark card. */
export function useTileFill(): string {
  const j = useJariya();
  return withAlpha(j.accent, j.dark ? 0.22 : 0.13);
}

/** A round 44pt icon button for a screen header, such as Back. */
/** `mirror={false}` draws `icon` as given, for a screen that turns its arrows by its own language. */
export function HeaderIconButton({ icon, label, onPress, testID, mirror }: { icon: IconName; label: string; onPress: () => void; testID?: string; mirror?: boolean }) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.iconButton, { backgroundColor: j.card, borderColor: j.cardBorder }]}
    >
      <Icon name={icon} color={j.ink} size={20} mirror={mirror} />
    </Pressable>
  );
}

/** Uppercase group heading with the card of rows under it. */
export function SettingsCard({ title, children }: { title?: string; children: ReactNode }) {
  const j = useJariya();
  return (
    <View style={styles.group}>
      {title ? (
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heading, { color: j.muted }]}>
          {title}
        </Text>
      ) : null}
      <View style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder }]}>{children}</View>
    </View>
  );
}

/** Icon tile, label over hint, then the current value and a chevron, or a switch. */
export function SettingsItemRow({ item, first }: { item: SettingsItem; first?: boolean }) {
  const j = useJariya();
  const tile = useTileFill();
  const { toggle, onPress } = item;
  const spoken = [item.label, item.hint, toggle ? undefined : item.value].filter(Boolean).join(', ');
  const body = (
    <>
      <View style={[styles.tile, { backgroundColor: tile }]}>
        <Icon name={item.icon} color={j.tintInk} size={18} />
      </View>
      <View style={styles.text}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.ink }]}>
          {item.label}
        </Text>
        {item.hint ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.muted }]}>
            {item.hint}
          </Text>
        ) : null}
      </View>
      {toggle ? (
        <ThemedSwitch
          testID={`settings-switch-${item.id}`}
          accessibilityLabel={spoken}
          value={toggle.on}
          onValueChange={toggle.set}
        />
      ) : (
        <>
          {item.value ? (
            <Text numberOfLines={2} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.value, { color: j.muted }]}>
              {item.value}
            </Text>
          ) : null}
          {onPress ? (
            <View style={item.expanded ? styles.turned : undefined}>
              <Icon name="chevron" color={j.muted} size={16} mirror={!item.expanded} />
            </View>
          ) : null}
        </>
      )}
    </>
  );
  const border = first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: j.cardBorder };
  if (onPress && !toggle) {
    return (
      <Pressable
        testID={`settings-row-${item.id}`}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityState={item.expanded === undefined ? undefined : { expanded: item.expanded }}
        onPress={onPress}
        style={[styles.row, border]}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View testID={`settings-row-${item.id}`} style={[styles.row, border]}>
      {body}
    </View>
  );
}

/** A group heading and its rows. Draws nothing when there are no rows. */
export function SettingsItems({ title, items, children }: { title: string; items: readonly SettingsItem[]; children?: ReactNode }) {
  if (items.length === 0 && !children) return null;
  return (
    <SettingsCard title={title}>
      {items.map((item, i) => (
        <SettingsItemRow key={item.id} item={item} first={i === 0} />
      ))}
      {children}
    </SettingsCard>
  );
}

type Option<T extends string> = { value: T; label: string };

/**
 * A rounded track of equal segments; the chosen one is filled with the accent.
 * `testIDPrefix` gives each segment `<prefix>-<value>`.
 */
export function PillSegments<T extends string>({
  label,
  options,
  value,
  onChange,
  testIDPrefix,
  small,
}: {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (v: T) => void;
  testIDPrefix?: string;
  small?: boolean;
}) {
  const j = useJariya();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.track, { borderColor: j.cardBorder }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={testIDPrefix ? `${testIDPrefix}-${o.value}` : undefined}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on, checked: on }}
            onPress={() => {
              if (on) return;
              void haptics.select();
              onChange(o.value);
            }}
            style={[styles.segment, on ? { backgroundColor: j.buttonFill } : null]}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={1.3}
              style={[small ? styles.segmentTextSmall : styles.segmentText, { color: on ? j.buttonInk : j.muted }]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Pill chips that wrap onto as many lines as they need; one is chosen. */
export function PillChoice<T extends string>({
  label,
  options,
  value,
  onChange,
  testIDPrefix,
}: {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (v: T) => void;
  testIDPrefix?: string;
}) {
  const j = useJariya();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.pills}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={testIDPrefix ? `${testIDPrefix}-${o.value}` : undefined}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on, checked: on }}
            onPress={() => {
              if (on) return;
              void haptics.select();
              onChange(o.value);
            }}
            style={[styles.pill, { backgroundColor: on ? j.buttonFill : j.tintFill }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillText, { color: on ? j.buttonInk : j.tintInk }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  iconButton: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  group: { gap: 8 },
  heading: { fontFamily: font.uiSemiBold, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', paddingHorizontal: 8 },
  card: { borderRadius: 22, borderWidth: 1, overflow: 'hidden' },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 14 },
  turned: { transform: [{ rotate: '90deg' }] },
  tile: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 1 },
  label: { fontFamily: font.uiSemiBold, fontSize: 15 },
  hint: { fontFamily: font.ui, fontSize: 12.5, lineHeight: 17 },
  value: { fontFamily: font.ui, fontSize: 13, lineHeight: 17, maxWidth: 132, textAlign: 'right' },
  track: { flexDirection: 'row', padding: 4, borderRadius: 26, borderWidth: 1 },
  segment: { flex: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  segmentText: { fontFamily: font.uiSemiBold, fontSize: 13 },
  segmentTextSmall: { fontFamily: font.uiSemiBold, fontSize: 12 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, borderRadius: 22, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: font.uiSemiBold, fontSize: 14 },
});
