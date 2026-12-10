import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { MAX_FONT_SCALE } from '../../theme/type';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import type { PrayerName } from '../prayer/times';
import { usePrayerData } from '../prayer/usePrayerData';
import { skyPalette, type SkyPalette } from './skyPalette';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

/** The page glows in the theme's colour for the current prayer period, fading to its background. */
export function SkyTint({ prayer, height, sky }: { prayer: PrayerName; height: number; sky: SkyPalette }) {
  const inner = sky.glow[prayer] ?? sky.glow.Isha;
  const outer = sky.base;
  return (
    <Svg style={StyleSheet.absoluteFill} height={height} pointerEvents="none">
      <Defs>
        <RadialGradient id="sky" cx="50%" cy="30%" rx="90%" ry="55%">
          <Stop offset="0" stopColor={inner} />
          <Stop offset="1" stopColor={outer} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={outer} />
      <Rect x="0" y="0" width="100%" height={height} fill="url(#sky)" />
    </Svg>
  );
}

/** The sky colours for the current theme and accent. */
export function useSky(): SkyPalette {
  return skyPalette(useJariya());
}

/** Horizontal padding shared by every sky page, so headers, panels and the dock line up. */
export const SKY_GUTTER = 18;

/**
 * A full-screen page on the Memorize sky: eyebrow and title with a close button, scrolling content,
 * and an optional button docked at the bottom over a fade into the background.
 */
export function SkyPage({
  eyebrow,
  title,
  onClose,
  dock,
  children,
  testID,
}: {
  eyebrow: string;
  title: string;
  onClose: () => void;
  dock?: ReactNode;
  children: ReactNode;
  testID?: string;
}) {
  const sky = useSky();
  const insets = useSafeAreaInsets();
  const { height } = useContentDimensions();
  const prayer = usePrayerData();
  const dockSpace = dock ? 104 : 24;
  return (
    <View style={[styles.root, { backgroundColor: sky.base }]} testID={testID}>
      <SkyTint prayer={prayer.currentPrayer} height={height * 0.8} sky={sky} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + dockSpace }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={[styles.eyebrow, { color: sky.soft }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
              {eyebrow.toLocaleUpperCase()}
            </Text>
            <Text accessibilityRole="header" style={[styles.title, { color: sky.ink }]}>
              {title}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={copy.readerClose}
            hitSlop={8}
            style={({ pressed }) => [
              styles.close,
              { backgroundColor: sky.chip, borderColor: sky.chipEdge },
              pressed && styles.pressed,
            ]}
          >
            <Icon name="close" color={sky.soft} size={20} />
          </Pressable>
        </View>
        {children}
      </ScrollView>
      {dock ? (
        <View style={[styles.dock, { paddingBottom: insets.bottom + 14 }]} pointerEvents="box-none">
          <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <LinearGradient id="dockFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={sky.base} stopOpacity={0} />
                <Stop offset="0.4" stopColor={sky.base} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#dockFade)" />
          </Svg>
          {dock}
        </View>
      ) : null}
    </View>
  );
}

/** A section heading in small capitals, with an optional note on the right. */
export function SkySection({ label, note, sky }: { label: string; note?: string; sky: SkyPalette }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionLabel, { color: sky.soft }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
        {label.toLocaleUpperCase()}
      </Text>
      {note ? (
        <Text style={[styles.sectionNote, { color: sky.soft }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/** A frosted panel on the sky. */
export function SkyPanel({ children, sky, style }: { children: ReactNode; sky: SkyPalette; style?: object }) {
  return <View style={[styles.panel, { backgroundColor: sky.panel, borderColor: sky.panelEdge }, style]}>{children}</View>;
}

/** A round − or + button, 44pt, with the amount's name in its spoken label. */
export function SkyStepButton({
  sign,
  label,
  disabled,
  onPress,
  sky,
}: {
  sign: -1 | 1;
  label: string;
  disabled: boolean;
  onPress: () => void;
  sky: SkyPalette;
}) {
  return (
    <Pressable
      onPress={() => {
        haptics.select();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${sign < 0 ? copy.decreaseAmount : copy.increaseAmount}, ${label}`}
      accessibilityState={{ disabled }}
      hitSlop={4}
      style={({ pressed }) => [
        styles.step,
        { backgroundColor: sky.chip, borderColor: sky.chipEdge },
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Svg width={16} height={16} viewBox="0 0 16 16">
        <Rect x="1" y="7.1" width="14" height="1.8" rx="0.9" fill={sky.ink} />
        {sign > 0 ? <Rect x="7.1" y="1" width="1.8" height="14" rx="0.9" fill={sky.ink} /> : null}
      </Svg>
    </Pressable>
  );
}

/** The docked main button: a plain tap in the theme's button colour. */
export function SkyButton({
  label,
  onPress,
  disabled = false,
  sky,
  testID,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  sky: SkyPalette;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: sky.button, shadowColor: sky.button },
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.buttonText, { color: sky.buttonInk }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A small selectable pill (one of a group). */
export function SkyChip({
  label,
  selected,
  onPress,
  sky,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  sky: SkyPalette;
}) {
  return (
    <Pressable
      onPress={() => {
        haptics.select();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [
        styles.chip,
        selected
          ? { backgroundColor: sky.button, borderColor: sky.button }
          : { backgroundColor: sky.chip, borderColor: sky.chipEdge },
        pressed && styles.pressed,
      ]}
    >
      <Text
        style={[styles.chipText, { color: selected ? sky.buttonInk : sky.ink }, selected && styles.chipTextOn]}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: SKY_GUTTER, gap: 0 },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  headerText: { flex: 1, gap: 4 },
  eyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 12, lineHeight: 16, letterSpacing: 1.6 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
  },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.35 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: SKY_GUTTER, paddingTop: 28 },
  section: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 28,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  sectionLabel: { fontFamily: 'Inter-SemiBold', fontSize: 11.5, lineHeight: 16, letterSpacing: 1.6, flexShrink: 1 },
  sectionNote: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, flexShrink: 1, textAlign: 'right' },
  panel: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  step: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  button: {
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16.5, lineHeight: 22 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontFamily: 'Inter-Regular', fontSize: 13.5, lineHeight: 18 },
  chipTextOn: { fontFamily: 'Inter-SemiBold' },
});

/** "From  −  7  +" in one row of the range panel. */
export function SkyRangeStepper({
  label,
  value,
  min,
  max,
  onChange,
  sky,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  sky: SkyPalette;
}) {
  return (
    <View style={rangeStyles.row}>
      <Text style={[rangeStyles.label, { color: sky.soft }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
        {label}
      </Text>
      <SkyStepButton sign={-1} label={label} disabled={value <= min} onPress={() => onChange(value - 1)} sky={sky} />
      <Text
        style={[rangeStyles.value, { color: sky.ink }]}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        accessibilityLabel={`${label} ${value}`}
      >
        {value}
      </Text>
      <SkyStepButton sign={1} label={label} disabled={value >= max} onPress={() => onChange(value + 1)} sky={sky} />
    </View>
  );
}

const rangeStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  label: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 20 },
  value: {
    minWidth: 40,
    textAlign: 'center',
    fontFamily: 'Inter-SemiBold',
    fontSize: 18,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
});
