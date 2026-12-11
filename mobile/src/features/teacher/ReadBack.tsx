import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Verse, Word } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { tileFits, type RenderBack, type RenderBackTile } from './ayahLesson';
import { MushafAyah } from './MushafAyah';

interface Props {
  verse: Verse;
  readBack: RenderBack;
  /** Called once, when every word has its meaning. */
  onDone: (result: { slips: number }) => void;
}

/**
 * "Read it back to the Malam" (ADR 0009). The ayah stays in the Mushaf's own words; the Learner
 * gives each word's Quran Foundation meaning in order, right to left, from a tray holding the
 * ayah's meanings. A wrong tile is a slip: it is counted and the Learner tries again. Tapping a
 * word plays its recitation only, so the meaning is never given away.
 */
export function ReadBack({ verse, readBack, onDone }: Props) {
  const j = useJariya();
  const [filled, setFilled] = useState(0);
  const [slips, setSlips] = useState(0);
  const [used, setUsed] = useState<Record<string, number>>({});
  const [wrongKey, setWrongKey] = useState<string | null>(null);
  const reported = useRef(false);

  const { slots, tiles } = readBack;
  const current = slots[filled];
  const done = filled >= slots.length;

  useEffect(() => {
    if (done && !reported.current) {
      reported.current = true;
      onDone({ slips });
    }
  }, [done, slips, onDone]);

  const tray = useMemo(() => tiles.filter((t) => (used[t.key] ?? 0) < t.uses), [tiles, used]);

  const choose = (tile: RenderBackTile) => {
    if (!current) return;
    if (tileFits(current, tile)) {
      void haptics.select();
      setWrongKey(null);
      setUsed((u) => ({ ...u, [tile.key]: (u[tile.key] ?? 0) + 1 }));
      setFilled((n) => n + 1);
    } else {
      void haptics.warn();
      setWrongKey(tile.key);
      setSlips((n) => n + 1);
    }
  };

  const hear = (w: Word) => {
    if (w.audioUrl) void usePlayer.getState().playWord(w.audioUrl);
  };

  return (
    <View style={styles.stack} testID="read-back">
      <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}>
        <MushafAyah verse={verse} marked={current ? [current.location] : []} onWordPress={hear} />
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ref, { color: j.muted }]}>
          {verse.verseKey}
        </Text>
      </View>

      <View style={styles.reading} accessibilityLiveRegion="polite">
        {slots.slice(0, filled).map((s) => (
          <View key={s.location} style={[styles.chip, { borderColor: j.accent }]}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipText, { color: j.ink }]}>
              {s.gloss}
            </Text>
          </View>
        ))}
      </View>

      {!done ? (
        <View style={styles.tray}>
          {tray.map((tile) => {
            const wrong = wrongKey === tile.key;
            return (
              <Pressable
                key={tile.key}
                accessibilityRole="button"
                accessibilityLabel={tile.gloss}
                accessibilityHint={wrong ? copy.quizIncorrect : undefined}
                onPress={() => choose(tile)}
                style={[
                  styles.tile,
                  { backgroundColor: j.surface, borderColor: wrong ? j.muted : j.outline, opacity: wrong ? 0.6 : 1 },
                ]}
                testID={`read-back-tile-${tile.key}`}
              >
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tileText, { color: j.ink }]}>
                  {tile.gloss}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.slips, { color: j.muted }]}>
        {copy.teacherSlips(slips)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  ref: { fontSize: 12, textAlign: 'center' },
  reading: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, minHeight: 8 },
  chip: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 },
  chipText: { fontSize: 14 },
  tray: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  tileText: { fontSize: 15 },
  slips: { fontSize: 12, textAlign: 'center' },
});
