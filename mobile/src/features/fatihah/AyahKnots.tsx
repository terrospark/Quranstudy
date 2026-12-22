import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { quranLtr } from '../../ui/quranDirection';
import { JOURNEY_VERSE_KEYS } from './journeyKeys';
import type { DyeState } from './dyedPage';

interface Props {
  states: ReadonlyMap<string, DyeState>;
  selected: string | null;
  onSelect: (verseKey: string) => void;
  /** The dye colour, for knots that have been untied. */
  thread: string;
  /** The ayat on the thread, in order; Al-Fātiḥah's seven unless given. */
  keys?: readonly string[];
  /** The line under the thread, when it is not Al-Fātiḥah's own count. */
  count?: string;
  /** False for a surah that has no dyed page above it. */
  onPage?: boolean;
}

export function stateText(state: DyeState, onPage = true): string | null {
  if (state === 'done') return onPage ? copy.fatihahStateDone : copy.prayerStateDone;
  if (state === 'current') return copy.fatihahStateCurrent;
  if (state === 'later') return copy.fatihahStateLater;
  return null;
}

/**
 * The ayat as knots on the dyer's thread, in order (right to left, as the page reads).
 * A knot is tied until its ayah is dyed, then it hangs loose. Not a score: there is nothing to
 * collect, only the place each ayah has reached. To a screen reader they are the ayat.
 */
export function AyahKnots({ states, selected, onSelect, thread, keys = JOURNEY_VERSE_KEYS, count, onPage = true }: Props) {
  const j = useJariya();
  const done = [...states.values()].filter((s) => s === 'done').length;
  const known = states.size > 0;
  return (
    <View style={styles.wrap} testID="ayah-knots">
      {/* Drawn right to left like the page, but read from ayah 1 on by a screen reader. */}
      <View style={styles.row} experimental_accessibilityOrder={keys.map((k) => `knot-${k}`)}>
        {keys.map((verseKey, i) => {
          const state = states.get(verseKey) ?? 'neutral';
          const label = copy.fatihahAyahLabel(i + 1, stateText(state, onPage) ?? '').replace(/\.\s*$/, '');
          const isSelected = selected === verseKey;
          return (
            <Pressable
              key={verseKey}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isSelected }}
              onPress={() => {
                void haptics.select();
                onSelect(verseKey);
              }}
              hitSlop={4}
              style={({ pressed }) => [
                styles.knot,
                { borderColor: isSelected ? j.accent : 'transparent' },
                pressed && styles.pressed,
              ]}
              testID={`knot-${verseKey}`}
              nativeID={`knot-${verseKey}`}
            >
              <Knot state={state} ink={j.ink} thread={thread} faint={withAlpha(j.ink, 0.35)} />
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.num, { color: j.soft }]}>
                {i + 1}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {known ? (
        <Text style={[styles.count, { color: j.ink }]} testID="knots-count">
          {count ?? copy.fatihahKnots(done)}
        </Text>
      ) : null}
    </View>
  );
}

function Knot({ state, ink, thread, faint }: { state: DyeState; ink: string; thread: string; faint: string }) {
  // Untied: the thread hangs loose in the dye's colour. Tied: a tight knot. Current: tied, waiting.
  if (state === 'done') {
    return (
      <Svg width={28} height={28} viewBox="0 0 28 28" accessibilityElementsHidden importantForAccessibility="no">
        <Path d="M4 6 C 12 6, 10 16, 14 16 S 18 24, 24 24" stroke={thread} strokeWidth={3} fill="none" strokeLinecap="round" />
      </Svg>
    );
  }
  const colour = state === 'current' ? ink : faint;
  return (
    <Svg width={28} height={28} viewBox="0 0 28 28" accessibilityElementsHidden importantForAccessibility="no">
      <Path d="M2 14 H 9 M19 14 H 26" stroke={colour} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={14} cy={14} r={5} stroke={colour} strokeWidth={2.5} fill={state === 'current' ? colour : 'none'} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6, alignItems: 'center' },
  // Ayah 1 sits on the right, as on the page above it.
  row: { ...quranLtr, flexDirection: 'row-reverse', justifyContent: 'center', flexWrap: 'wrap', gap: 4 },
  knot: { minWidth: 44, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 2 },
  pressed: { opacity: 0.6 },
  num: { fontFamily: font.uiMedium, fontSize: 12, lineHeight: 16 },
  count: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 20, textAlign: 'center' },
});
