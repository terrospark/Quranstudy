import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Glass } from '../../ui/Glass';

/** The colours the tafsir screen draws with, taken from the reading-style surface it sits on. */
export interface TafsirColours {
  page: string;
  ink: string;
  heading: string;
  muted: string;
  edge: string;
  card: string;
  /** Accent as text or line on the page. */
  accent: string;
  /** Fill of a chosen segment or a main button, and the text on it. */
  fill: string;
  onFill: string;
  /** A faint accent wash: chips, the passage being read. */
  wash: string;
  gold: string;
  /** True when the page is a fixed reading style (paper, night, high contrast), not the app theme. */
  solid: boolean;
}

export const GLYPHS = {
  down: 'M5 9l7 7 7-7',
  up: 'M5 15l7-7 7 7',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  leaveFull: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  close: 'M6 6l12 12M18 6L6 18',
  info: 'M12 11v6M12 7.2v.2',
  copy: 'M9 9h11v11H9zM5 15V4h11',
  share: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8',
  check: 'M5 12l5 5 9-10',
  play: 'M8 5v14l11-7z',
  pause: 'M8 5v14M16 5v14',
  stop: 'M7 7h10v10H7z',
} as const;

/** A line glyph. `d` is drawn as given: it never mirrors, so a rotated or directional path stays put. */
export function Glyph({ d, color, size = 20, filled = false }: { d: string; color: string; size?: number; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={d} stroke={color} strokeWidth={2} fill={filled ? color : 'none'} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** A bar or card that floats over the commentary: glass on the app theme, solid on a fixed reading style. */
export function Surface({
  c,
  radius,
  style,
  children,
  testID,
}: {
  c: TafsirColours;
  radius: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  testID?: string;
}) {
  if (c.solid) {
    return (
      <View testID={testID} style={[{ borderRadius: radius, borderWidth: 1, borderColor: c.edge, backgroundColor: c.page }, style]}>
        {children}
      </View>
    );
  }
  return (
    <Glass kind="chrome" strength="bar" radius={radius} style={style} testID={testID}>
      {children}
    </Glass>
  );
}

/** A 44pt round icon button. */
export function IconButton({
  label,
  onPress,
  children,
  pressed,
  expanded,
  disabled,
  ring,
  testID,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
  pressed?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  /** Edge colour, for a button that stands on its own. */
  ring?: string;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{
        ...(pressed === undefined ? {} : { selected: pressed }),
        ...(expanded === undefined ? {} : { expanded }),
        ...(disabled ? { disabled: true } : {}),
      }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.icon, ring ? { borderWidth: 1, borderColor: ring } : null, disabled && styles.disabled]}
    >
      {children}
    </Pressable>
  );
}

/** One choice of a segmented control. */
export interface Segment<T extends string> {
  value: T;
  label: string;
  /** Spoken name when the label is an abbreviation. */
  spoken?: string;
}

/** The board's segmented control: a ringed track with the chosen segment filled. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  c,
  fill = false,
  pad = 6,
  style,
}: {
  label: string;
  options: readonly Segment<T>[];
  value: T;
  onChange: (next: T) => void;
  c: TafsirColours;
  /** Segments share the width equally. */
  fill?: boolean;
  pad?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.track, { borderColor: c.edge }, style]}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.spoken ?? option.label}
            accessibilityState={{ checked: on }}
            onPress={() => onChange(option.value)}
            hitSlop={{ top: 4, bottom: 4 }}
            style={[styles.segment, fill && styles.segmentFill, { paddingHorizontal: pad }, on && { backgroundColor: c.fill }]}
          >
            <Text numberOfLines={1} style={[styles.segmentText, { color: on ? c.onFill : c.muted }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A 44pt pill button: outlined, or filled for the main action. */
export function ActionButton({
  label,
  onPress,
  c,
  filled = false,
  grow = false,
  height = 44,
  disabled = false,
  accessibilityLabel,
  testID,
}: {
  label: string;
  onPress: () => void;
  c: TafsirColours;
  filled?: boolean;
  grow?: boolean;
  height?: number;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={disabled ? { disabled: true } : undefined}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.action,
        { minHeight: height, borderRadius: height / 2, borderColor: filled ? c.fill : c.edge },
        filled && { backgroundColor: c.fill },
        grow && styles.grow,
        disabled && styles.disabled,
      ]}
    >
      <Text numberOfLines={2} style={[styles.actionText, { color: filled ? c.onFill : c.ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A small fact about the entry: reading time, part, covered range. */
export function Chip({ text, c }: { text: string; c: TafsirColours }) {
  return (
    <View style={[styles.chip, { borderColor: c.edge }]}>
      <Text style={[styles.chipText, { color: c.muted }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  track: { flexDirection: 'row', padding: 4, borderRadius: 22, borderWidth: 1 },
  segment: { minHeight: 36, minWidth: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  segmentFill: { flex: 1 },
  segmentText: { fontFamily: font.uiSemiBold, fontSize: 13 },
  action: { paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: font.uiSemiBold, fontSize: 13, textAlign: 'center' },
  grow: { flex: 1 },
  chip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1 },
  chipText: { fontFamily: font.uiSemiBold, fontSize: 12 },
});
