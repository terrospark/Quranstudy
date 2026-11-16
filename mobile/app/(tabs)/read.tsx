import { useCallback, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { useSharedValue } from 'react-native-reanimated';
import { JuzList } from '../../src/features/reader/JuzList';
import { SurahList } from '../../src/features/reader/SurahList';
import { haptics } from '../../src/haptics';
import { useJariya } from '../../src/theme/theme';
import { Glass } from '../../src/ui/Glass';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LargeTitle, restoreOffset } from '../../src/ui/LargeTitle';
import { useTabContentInset } from '../../src/ui/NowPlaying';
import { ProfileButton } from '../../src/ui/ProfileButton';
import { useFirstFocus } from '../../src/ui/useFirstFocus';
import { ReadSwift } from '../../src/screens/read/ReadSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';
import { MAX_FONT_SCALE } from '../../src/theme/type';

/** SwiftUI on iOS (spec §4.6); the React Native screen everywhere else. */
export default function Read() {
  return swiftUIScreens() ? <ReadSwift /> : <ReadNative />;
}

type Tab = 'surah' | 'juz';
const TABS: readonly { value: Tab; label: string }[] = [
  { value: 'surah', label: 'Surah' },
  { value: 'juz', label: 'Juz' },
];
const SWIPE_PX = 50;

function Switcher({ value, onChange }: { value: Tab; onChange: (t: Tab) => void }) {
  const j = useJariya();
  return (
    <Glass strength="bar" radius={22} style={styles.switch}>
      <View accessibilityRole="tablist" style={styles.switchRow}>
        {TABS.map((t) => {
          const selected = t.value === value;
          return (
            <Pressable
              key={t.value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => onChange(t.value)}
              style={[styles.segment, selected && { backgroundColor: j.buttonFill }]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentText, { color: selected ? j.buttonInk : j.ink }]}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Glass>
  );
}

export function ReadNative() {
  const [tab, setTab] = useState<Tab>('surah');
  const contentInset = useTabContentInset();
  // The 114 rows mount when the tab is first seen, not at launch.
  const ready = useFirstFocus();
  const insetTop = useSafeAreaInsets().top;
  const current = useRef<Tab>('surah');
  const scrollRef = useRef<ScrollViewInstance>(null);
  // The title's scroll worklet keeps this current; it is read only when the lists switch.
  const scrollY = useSharedValue(0);
  // Each list keeps its own scroll offset.
  const offsets = useRef<Record<Tab, number>>({ surah: 0, juz: 0 });

  const show = useCallback((next: Tab) => {
    if (next === current.current) return;
    void haptics.select();
    offsets.current[current.current] = scrollY.value;
    current.current = next;
    setTab(next);
    requestAnimationFrame(() => restoreOffset(scrollRef, offsets.current[next], insetTop));
  }, [insetTop, scrollY]);

  const swipe = useMemo(
    () =>
      // The handlers only run on touch, never during render.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
        onPanResponderRelease: (_, g) => {
          if (g.dx <= -SWIPE_PX) show('juz');
          else if (g.dx >= SWIPE_PX) show('surah');
        },
      }),
    [show],
  );

  return (
    <LargeTitle
      title="Read the Quran"
      right={<ProfileButton />}
      bottomInset={contentInset}
      scrollRef={scrollRef}
      scrollY={scrollY}
      pinned={<Switcher value={tab} onChange={show} />}
    >
      {ready ? (
        <View {...swipe.panHandlers}>{tab === 'surah' ? <SurahList /> : <JuzList />}</View>
      ) : (
        <View style={styles.pending} />
      )}
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  switch: { padding: 3 },
  pending: { minHeight: 400 },
  switchRow: { flexDirection: 'row', gap: 3 },
  segment: { flex: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
});
