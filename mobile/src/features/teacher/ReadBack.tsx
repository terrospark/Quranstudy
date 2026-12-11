import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import type { Verse, Word } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AlloBoard, AlloLines, useAlloColors } from './Allo';
import { tileFits, type RenderBack, type RenderBackTile } from './ayahLesson';
import { useLessonProgress, type ReadBackProgress } from './lessonProgress';
import { MushafAyah } from './MushafAyah';

interface Props {
  verse: Verse;
  readBack: RenderBack;
  /** Called once, when every word has its meaning. */
  onDone: (result: { slips: number }) => void;
  /** Keeps a half-finished read-back while the app is open, e.g. "lesson" or "slate". */
  progressKey?: string;
  /** The slate was washed: the meanings are wiped from the allo (never the ayah). */
  washed?: boolean;
}

/**
 * "Read it back to the Malam" (ADR 0009). The book above: the ayah in the Mushaf's own words, the
 * word being read back framed. The slate below: one numbered line per word, in the Mushaf's order,
 * on which the Learner writes each word's Quran Foundation meaning from the tray. A wrong tile is
 * a slip: noted quietly and tried again; it is never graded. Tapping a word plays its recitation
 * only, and screen readers do not speak its meaning, so the answer is never given away.
 */
export function ReadBack(props: Props) {
  // A new ayah or a new set of meanings starts a fresh read-back, never a half-filled one.
  const signature = props.readBack.slots.map((s) => s.key).join('|');
  return <ReadBackInner key={`${props.readBack.verseKey}:${signature}`} {...props} signature={signature} />;
}

/** The saved place, if it was made for these very meanings and still fits them. */
function restore(saved: ReadBackProgress | undefined, signature: string, slots: number): ReadBackProgress | undefined {
  if (!saved || saved.signature !== signature || saved.filled <= 0 || saved.filled >= slots) return undefined;
  return saved;
}

function ReadBackInner({ verse, readBack, onDone, progressKey, washed = false, signature }: Props & { signature: string }) {
  const j = useJariya();
  const allo = useAlloColors();
  const storeKey = progressKey ? `${progressKey}:${readBack.verseKey}` : null;
  const [initial] = useState(() =>
    restore(storeKey ? useLessonProgress.getState().readBacks[storeKey] : undefined, signature, readBack.slots.length),
  );
  const [filled, setFilled] = useState(initial?.filled ?? 0);
  // Slips from an attempt left earlier are not carried over: they must never stop a clean recital.
  const [slips, setSlips] = useState(0);
  const [used, setUsed] = useState<Record<string, number>>(initial?.used ?? {});
  const [wrongKey, setWrongKey] = useState<string | null>(null);
  const reported = useRef(false);

  const { slots, tiles } = readBack;
  const current = slots[filled];
  const done = filled >= slots.length;

  useEffect(() => {
    if (!storeKey) return;
    const store = useLessonProgress.getState();
    if (done) store.clear(storeKey);
    else if (filled > 0) store.save(storeKey, { signature, filled, used, slips });
  }, [storeKey, signature, done, filled, used, slips]);

  useEffect(() => {
    if (done && !reported.current) {
      reported.current = true;
      void haptics.complete();
      onDone({ slips });
    }
  }, [done, slips, onDone]);

  const tray = useMemo(() => tiles.filter((t) => (used[t.key] ?? 0) < t.uses), [tiles, used]);
  const lines = slots.map((s, i) => ({ key: s.location, text: i < filled ? s.gloss : null, current: i === filled }));

  const choose = (tile: RenderBackTile) => {
    if (!current) return;
    if (tileFits(current, tile)) {
      void haptics.select();
      setWrongKey(null);
      setUsed((u) => ({ ...u, [tile.key]: (u[tile.key] ?? 0) + 1 }));
      setFilled((n) => n + 1);
      AccessibilityInfo.announceForAccessibility(copy.teacherWordOf(filled + 1, slots.length, current.gloss));
    } else {
      void haptics.tick();
      setWrongKey(tile.key);
      setSlips((n) => n + 1);
      AccessibilityInfo.announceForAccessibility(copy.teacherTryAnother);
    }
  };

  const hear = (w: Word) => {
    if (w.audioUrl) void usePlayer.getState().playWord(w.audioUrl);
  };

  return (
    <View style={styles.stack} testID="read-back">
      <View style={[styles.book, { backgroundColor: j.card, borderColor: j.outline }]}>
        <MushafAyah verse={verse} marked={current ? [current.location] : []} onWordPress={hear} />
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ref, { color: j.muted }]}>
          {verse.verseKey}
        </Text>
      </View>

      {initial && initial.filled > 0 && !done ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]} testID="read-back-resume">
          {copy.teacherResume(initial.filled + 1)}
        </Text>
      ) : null}

      <AlloBoard testID="read-back-allo">
        <AlloLines lines={lines} washed={washed} />
      </AlloBoard>

      {!done ? (
        <View style={styles.tray} accessibilityRole="list">
          {tray.map((tile) => {
            const wrong = wrongKey === tile.key;
            const left = tile.uses - (used[tile.key] ?? 0);
            return (
              <Pressable
                key={tile.key}
                accessibilityRole="button"
                accessibilityLabel={left > 1 ? `${tile.gloss}, ${left}` : tile.gloss}
                accessibilityHint={wrong ? copy.teacherTryAnother : undefined}
                onPress={() => choose(tile)}
                style={({ pressed }) => [
                  styles.tile,
                  {
                    backgroundColor: j.surface,
                    borderColor: wrong ? j.muted : allo.edge,
                    borderStyle: wrong ? 'dashed' : 'solid',
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
                testID={`read-back-tile-${tile.key}`}
              >
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tileText, { color: j.ink, fontFamily: j.fonts.reading }]}>
                  {tile.gloss}
                </Text>
                {left > 1 ? (
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tally, { color: j.muted }]}>
                    {'|'.repeat(Math.min(left, 5))}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {wrongKey && !done ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
          {copy.teacherTryAnother}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  book: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  ref: { fontSize: 12, textAlign: 'center' },
  note: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  tray: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 44,
  },
  tileText: { fontSize: 17 },
  tally: { fontSize: 13, letterSpacing: 1 },
});
