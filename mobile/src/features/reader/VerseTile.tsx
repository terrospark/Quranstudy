import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useShallow } from 'zustand/react/shallow';
import type { Verse, Word } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { useJariya } from '../../theme/theme';
import { verseHighlight } from './highlight';
import { Icon } from '../../ui/icons';

/** How an ayah stands in today's wird portion. */
export type WirdMark = 'none' | 'todo' | 'done';

const WORD_MAX_WIDTH = 110;

/** Eastern Arabic-Indic digits for the ayah marker. */
export const arabicIndic = (n: number) =>
  String(n).replace(/\d/g, (d) => String.fromCharCode(0x0660 + Number(d)));

/** Translation text can carry footnote markup such as `<sup foot_note=1>1</sup>`; hide it. */
export const translationForDisplay = (html: string) =>
  html.replace(/<sup[^>]*>[\s\S]*?<\/sup>/g, '').replace(/<[^>]+>/g, '');

const fadeStyle = (backgroundColor: string, fadeMs: number) => ({
  backgroundColor,
  transitionProperty: 'backgroundColor' as const,
  transitionDuration: fadeMs,
});

type Highlight = ReturnType<typeof verseHighlight>;

interface WordCellProps {
  word: Word;
  active: boolean;
  fontScale: number;
  fadeMs: number;
  hl: Highlight;
}

function WordCell({ word, active, fontScale, fadeMs, hl }: WordCellProps) {
  const j = useJariya();
  const onPress = () => {
    if (word.audioUrl) void usePlayer.getState().playWord(word.audioUrl);
    router.push(`/reader/word?loc=${word.location}`);
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${word.transliteration.text}: ${word.translation.text}`}
      onPress={onPress}
    >
      {/* Only this background fades; the Quran text inside never animates. */}
      <Animated.View
        testID={`word-${word.location}`}
        style={[styles.word, fadeStyle(active ? hl.word : hl.clear, fadeMs)]}
      >
        <Text style={[styles.arabic, { fontSize: 27 * fontScale, lineHeight: 27 * fontScale * 2.1, color: j.ink }]}>
          {word.textUthmani}
        </Text>
        <Text style={[styles.gloss, { maxWidth: WORD_MAX_WIDTH * fontScale, color: active ? j.ink : j.muted }]}>{word.translation.text}</Text>
      </Animated.View>
    </Pressable>
  );
}

interface VerseTileProps {
  verse: Verse;
  fontScale: number;
  showTranslation: boolean;
  wird: WirdMark;
  /** HIGHLIGHT_MS, or 0 under Reduce Motion. */
  fadeMs: number;
  /** Marks a portion ayah done (the check beside the ring). Keep it stable for memo. */
  onMarkDone: (verseKey: string) => void;
}

/** One ayah: a right-to-left wrap of word cells, the ayah ring and the translation. */
export const VerseTile = memo(function VerseTile({ verse, fontScale, showTranslation, wird, fadeMs, onMarkDone }: VerseTileProps) {
  const j = useJariya();
  const hl = verseHighlight(j);
  // Only this ayah's slice of the player, so a word change re-renders the playing tile alone.
  const { active, word } = usePlayer(
    useShallow((s) => {
      const mine = s.verseKey === verse.verseKey;
      return { active: mine, word: mine ? s.word : null };
    }),
  );
  const ringColor = active ? j.accent : j.muted;

  return (
    <View style={styles.tile}>
      <Animated.View testID={`band-${verse.verseKey}`} style={[styles.band, fadeStyle(active ? hl.band : hl.clear, fadeMs)]}>
        <View style={styles.wrap}>
          {verse.words
            .filter((w) => w.charType === 'word')
            .map((w) => (
              <WordCell key={w.location} word={w} active={w.position === word} fontScale={fontScale} fadeMs={fadeMs} hl={hl} />
            ))}
          <View style={styles.marker}>
            <Pressable
              testID={`ring-${verse.verseKey}`}
              accessibilityRole="button"
              accessibilityLabel={`Ayah ${verse.verseNumber}, actions`}
              onPress={() => router.push(`/reader/ayah?key=${verse.verseKey}`)}
              style={styles.ringHit}
            >
              <View style={[styles.ring, { borderColor: ringColor }]}>
                <Text maxFontSizeMultiplier={1.3} style={[styles.ringText, { color: ringColor }]}>
                  {arabicIndic(verse.verseNumber)}
                </Text>
              </View>
            </Pressable>
            {wird === 'done' && (
              <View accessible accessibilityLabel={`Ayah ${verse.verseNumber} done`} style={styles.checkHit}>
                <Icon name="check" size={20} color={j.accent} />
              </View>
            )}
            {wird === 'todo' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Mark ayah ${verse.verseNumber} done`}
                onPress={() => onMarkDone(verse.verseKey)}
                style={styles.checkHit}
              >
                <Icon name="check" size={20} color={j.muted} />
              </Pressable>
            )}
          </View>
        </View>
        {showTranslation &&
          verse.translations.map((t) => (
            <Text key={t.resourceId} style={[styles.translation, { color: j.soft }]}>
              {translationForDisplay(t.text)}
            </Text>
          ))}
      </Animated.View>
      <View style={[styles.divider, { backgroundColor: j.glassEdge }]} />
    </View>
  );
});

const styles = StyleSheet.create({
  tile: { paddingHorizontal: 12 },
  band: { borderRadius: 18, padding: 12, gap: 12 },
  wrap: { flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 8 },
  word: { minWidth: 44, minHeight: 44, borderRadius: 12, paddingHorizontal: 4, paddingBottom: 4, alignItems: 'center' },
  arabic: { fontFamily: 'AmiriQuran', writingDirection: 'rtl', textAlign: 'center' },
  gloss: { fontFamily: 'Inter-Regular', fontSize: 12.5, textAlign: 'center' },
  marker: { flexDirection: 'row-reverse', alignItems: 'center' },
  ringHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  checkHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ringText: { fontFamily: 'NotoKufiArabic-Regular', fontSize: 12 },
  translation: { fontFamily: 'Inter-Regular', fontSize: 14.5, lineHeight: 22 },
  divider: { height: StyleSheet.hairlineWidth, marginTop: 4 },
});
