import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useAnnounce } from '../../ui/a11y';
import { quranLtr } from '../../ui/quranDirection';
import { useReduceMotion } from '../orbits/useSkyMotion';
import { AR, arLine } from './arabicFace';
import { Sounded } from './ChapterPages';
import type { PutBack } from './forms';
import { seedOf, shuffled } from './shuffle';
import { SpeakButton, useWarm } from './Speak';

/** The tiles in a mixed order that is never the answer itself. */
export function mixedTiles(task: PutBack, seed: number): string[] {
  for (let turn = 0; turn < 8; turn++) {
    const tiles = shuffled(task.parts, seed + turn);
    if (tiles.some((t, i) => t !== task.parts[i])) return tiles;
  }
  return [...task.parts].reverse();
}

/**
 * Make it yourself (ADR 0029): put a sentence's words, or a word's letters, back in order. The next
 * right tile moves up into the line; a wrong one stays where it is and says so. The English shows
 * all along. The line can be heard before the first tile and again once it is whole, but not in
 * between: then it is remembered, not copied tile by tile.
 */
export function PutPage({
  task,
  seed,
  onNext,
  onFirst,
}: {
  task: PutBack;
  /** Mixes the tiles; the same seed gives the same order, so turning back does not deal them again. */
  seed: number;
  onNext: () => void;
  /** Told once, when the line is whole: whether every tile was right at the first touch. */
  onFirst?: (right: boolean) => void;
}) {
  const j = useJariya();
  const reduce = useReduceMotion();
  const tiles = useMemo(() => mixedTiles(task, seed + seedOf(task.id)), [task, seed]);
  /** Places in `tiles`, in the order they were laid. */
  const [laid, setLaid] = useState<readonly number[]>([]);
  const [slip, setSlip] = useState<number | null>(null);
  const [slipped, setSlipped] = useState(false);
  useWarm(task.ar);
  const whole = laid.length === task.parts.length;
  const spell = task.kind === 'spell';

  const press = (i: number) => {
    if (whole || laid.includes(i)) return;
    if (tiles[i] !== task.parts[laid.length]) {
      void haptics.select();
      setSlip(i);
      setSlipped(true);
      return;
    }
    const next = [...laid, i];
    setLaid(next);
    setSlip(null);
    if (next.length === task.parts.length) {
      void haptics.success();
      onFirst?.(!slipped);
    } else {
      void haptics.select();
    }
  };

  const line = laid.map((i) => tiles[i]);
  const feedback = whole ? (slipped ? copy.putWhole : copy.putWholeFirst) : slip !== null ? copy.putNotYet : ' ';
  useAnnounce(feedback, `${laid.length}:${slip}`);
  return (
    <View testID={`put-${task.id}`} style={styles.gap}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {spell ? copy.putSpellTitle : copy.putBuildTitle}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
        {spell ? copy.putSpellHint : copy.putBuildHint}
      </Text>
      <View style={[styles.slate, { borderColor: whole ? j.gold : j.cardBorder, backgroundColor: j.bg }]}>
        <Text
          testID="put-line"
          accessibilityLiveRegion="polite"
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.line, { color: line.length ? j.ink : j.soft }]}
        >
          {whole ? task.ar : line.length ? line.join(spell ? '' : ' ') : '…'}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.english, { color: j.ink }]}>
          <Sounded text={task.en} />
        </Text>
        <View style={styles.speak}>
          {laid.length === 0 || whole ? <SpeakButton text={task.ar} testID="put-speak" /> : null}
        </View>
      </View>
      {whole ? null : (
        <View style={styles.tiles}>
          {tiles.map((t, i) => {
            const used = laid.includes(i);
            return (
              <Pressable
                key={i}
                testID={`put-tile-${i}`}
                accessibilityRole="button"
                accessibilityLabel={slip === i ? `${t}, ${copy.putNotYet}` : t}
                accessibilityState={{ disabled: used }}
                disabled={used}
                onPress={() => press(i)}
                style={({ pressed }) => [
                  styles.tile,
                  { borderColor: slip === i ? j.soft : j.gold, backgroundColor: j.card },
                  slip === i && styles.slip,
                  used && styles.used,
                  pressed && styles.keyDown,
                ]}
              >
                <Text maxFontSizeMultiplier={1.4} style={[styles.tileText, { color: j.ink }]}>
                  {t}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <Text testID="put-feedback" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: whole ? j.goldText : j.soft }]}>
        {feedback}
      </Text>
      {whole ? (
        <Animated.View entering={reduce ? undefined : ZoomIn.duration(240)} style={styles.gap}>
          <View style={[styles.aloud, { backgroundColor: withAlpha(j.gold, 0.1), borderColor: withAlpha(j.gold, 0.45) }]}>
            <Text testID="put-aloud" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
              {copy.putSayAloud}
            </Text>
          </View>
          <Pressable
            testID="put-next"
            accessibilityRole="button"
            onPress={onNext}
            style={({ pressed }) => [styles.filled, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.buttonInk }]}>
              {copy.routePracticeNext}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  title: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  slate: { borderWidth: 1.5, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
  line: { fontFamily: AR, fontSize: 32, lineHeight: arLine(32), writingDirection: 'rtl', textAlign: 'center' },
  english: { fontFamily: font.display, fontSize: 18, lineHeight: 25, textAlign: 'center' },
  speak: { alignItems: 'center' },
  // Arabic tiles are dealt from the right, whatever language the interface is in.
  tiles: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  tile: { minWidth: 52, minHeight: 56, borderWidth: 1.5, borderBottomWidth: 4, borderRadius: 16, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontFamily: AR, fontSize: 26, lineHeight: arLine(26), writingDirection: 'rtl', textAlign: 'center' },
  slip: { borderStyle: 'dashed', opacity: 0.6 },
  used: { opacity: 0.2 },
  aloud: { borderWidth: 1, borderRadius: 16, padding: 12 },
  filled: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  keyDown: { opacity: 0.85, transform: [{ translateY: 2 }] },
  pressed: { opacity: 0.85 },
});
