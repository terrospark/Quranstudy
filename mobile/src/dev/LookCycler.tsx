import { usePathname } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { Appearance, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { create } from 'zustand';
import { LookPreview } from '../theme/look';
import { lookOf, useThemeSettings, VALID_FAMILIES, type Look } from '../theme/settings';
import { useJariya } from '../theme/theme';

/** Every theme in light and in dark: the looks a three-finger tap steps through. */
export const CYCLE: readonly Pick<Look, 'family' | 'appearance'>[] = VALID_FAMILIES.flatMap((family) => [
  { family, appearance: 'light' as const },
  { family, appearance: 'dark' as const },
]);

/** Where the cycler is. Kept in memory only: closing the app always returns to the saved look. */
export const useLookCycler = create<{ at: number | null; next: () => void; off: () => void }>((set) => ({
  at: null,
  next: () => set((s) => ({ at: s.at === null ? 0 : (s.at + 1) % CYCLE.length })),
  off: () => set({ at: null }),
}));

/**
 * Development only. A three-finger tap anywhere draws the whole app in the next theme, without
 * saving it; a long press on the label goes back to the saved look. In a release build, and while
 * it is off, this is its children and nothing else.
 */
export function DevLookCycler({ children }: { children: ReactNode }) {
  if (!__DEV__) return <>{children}</>;
  return <Cycler>{children}</Cycler>;
}

function Cycler({ children }: { children: ReactNode }) {
  const at = useLookCycler((s) => s.at);
  const next = useLookCycler((s) => s.next);
  const step = at === null ? null : CYCLE[at];

  // The system tab bar and SwiftUI controls follow UIKit's scheme, not our tokens.
  const wasOn = useRef(false);
  useEffect(() => {
    if (typeof Appearance.setColorScheme !== 'function') return;
    if (step) {
      wasOn.current = true;
      Appearance.setColorScheme(step.appearance === 'dark' ? 'dark' : 'light');
      return;
    }
    // Never switched on: leave the scheme to useAppearanceSync.
    if (!wasOn.current) return;
    wasOn.current = false;
    const saved = useThemeSettings.getState().appearance;
    Appearance.setColorScheme(saved === 'system' ? 'unspecified' : saved);
  }, [step]);

  // Off passes null: to useLook and useInLookPreview that is the same as no preview at all, and
  // the tree keeps its shape, so turning the cycler on does not remount the screens.
  const look = step ? { ...lookOf(useThemeSettings.getState()), colour: null, trim: null, ...step } : null;
  return (
    <View
      testID="dev-look-root"
      style={styles.fill}
      onTouchStart={(e) => {
        if (e.nativeEvent.touches.length === 3) next();
      }}
    >
      <LookPreview look={look as Look}>
        {children}
        {step ? <Chip label={`${step.family} ${step.appearance}`} /> : null}
      </LookPreview>
    </View>
  );
}

function Chip({ label }: { label: string }) {
  const j = useJariya();
  const path = usePathname();
  const { width } = useWindowDimensions();
  const next = useLookCycler((s) => s.next);
  const off = useLookCycler((s) => s.off);
  return (
    <View pointerEvents="box-none" style={styles.chipWrap}>
      <Pressable
        testID="dev-look-chip"
        accessibilityRole="button"
        accessibilityLabel={`Look: ${label}. Tap for the next, hold to stop.`}
        onPress={next}
        onLongPress={off}
        style={[styles.chip, { backgroundColor: j.ink }]}
      >
        <Text style={[styles.chipText, { color: j.bg }]}>{`${label} · ${path} · ${Math.round(width)} pt`}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  chipWrap: { position: 'absolute', top: 4, start: 0, end: 0, alignItems: 'center' },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 999, opacity: 0.85 },
  chipText: { fontSize: 12 },
});
