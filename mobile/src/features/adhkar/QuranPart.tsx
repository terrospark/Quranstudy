import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useVerseRange } from '../../api/queries';
import type { Verse } from '../../api/types';
import { copy } from '../../copy';
import { withAlpha } from '../../theme/contrast';
import { radius, size as fontSize, space, text } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useMushafBasmala } from '../reader/useMushafBasmala';
import { translationForDisplay } from '../reader/VerseTile';
import { MushafAyah } from '../teacher/MushafAyah';
import type { HisnPart } from './types';

type QuranRef = Extract<HisnPart, { kind: 'quran' }>;

/** The Mushaf's size on a dhikr page: a touch larger than the du'a, so it stands as the Quran. */
const MUSHAF_SIZE = 28;

interface DrawnAyah {
  verse: Verse;
  /** Only part of the ayah is drawn, so its meaning is labelled as the whole ayah's. */
  partial: boolean;
  translit: string;
  meaning: string;
}

/** "2:255", "2:285–286": the passage as the panel's caption names it. */
export function quranKeyLabel(part: QuranRef): string {
  return part.from === part.to ? `${part.chapter}:${part.from}` : `${part.chapter}:${part.from}–${part.to}`;
}

/**
 * The words of each ayah the book quotes, in Mushaf order: `fromWord` cuts the first ayah's start,
 * `toWord` the last ayah's end, and the end-of-ayah marker stays only when the span reaches the
 * ayah's last word. Null when QF's answer cannot show the passage whole (an ayah missing, a span
 * matching no word or running past the ayah's last word): the panel then says it could not load,
 * rather than draw a part of it.
 */
export function drawnAyat(part: QuranRef, verses: Verse[]): DrawnAyah[] | null {
  const out: DrawnAyah[] = [];
  for (let n = part.from; n <= part.to; n++) {
    const verse = verses.find((v) => v.verseNumber === n);
    if (!verse) return null;
    // Exactly what the build verified (`char_type_name === 'word'`): the span counts QF word
    // positions, and marks that are not words (pause, sajdah, rub el hizb) are never drawn.
    const words = verse.words.filter((w) => w.charType === 'word');
    const last = words.reduce((m, w) => Math.max(m, w.position), 0);
    const lo = n === part.from && part.fromWord ? part.fromWord : 1;
    const hi = n === part.to && part.toWord ? part.toWord : last;
    if (hi > last) return null; // a span past the last word is not the passage that was checked
    const kept = words.filter((w) => w.position >= lo && w.position <= hi);
    if (kept.length === 0) return null;
    const reachesEnd = hi === last;
    const drawn = verse.words.filter((w) => (w.charType === 'end' ? reachesEnd : kept.includes(w)));
    out.push({
      verse: { ...verse, words: drawn },
      partial: lo > 1 || !reachesEnd,
      translit: kept
        .map((w) => w.transliteration?.text?.trim() ?? '')
        .filter(Boolean)
        .join(' '),
      meaning: translationForDisplay(verse.translations?.[0]?.text ?? '').trim(),
    });
  }
  return out;
}

/**
 * The basmala before a surah, drawn exactly as the reader draws it over a surah: the four 1:1
 * glyphs in the page 1 QCF font once it is on the phone, until then the fetched words of 1:1 in the
 * bundled Hafs face. Never the du'a face: it is Quran wording, so it sits in a Quran frame.
 */
function MushafBasmalaLine({ scale = 1 }: { scale?: number }) {
  const j = useJariya();
  const basmala = useMushafBasmala('uthmani', 'UthmanicHafs');
  return (
    <Text
      testID="quran-basmala"
      accessibilityLanguage="ar"
      accessible={basmala.label !== ''}
      accessibilityLabel={basmala.label}
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={[styles.basmala, { fontFamily: basmala.fontFamily, color: j.ink, fontSize: MUSHAF_SIZE * scale, lineHeight: MUSHAF_SIZE * scale * 1.9 }]}
    >
      {basmala.text}
    </Text>
  );
}

/** The double rule a printed book draws round a quotation from the Mushaf. */
function QuranFrame({ testID, children }: { testID: string; children: ReactNode }) {
  const j = useJariya();
  return (
    <View testID={testID} style={[styles.panel, { borderColor: withAlpha(j.gold, 0.55), backgroundColor: withAlpha(j.gold, 0.05) }]}>
      <View style={[styles.inner, { borderColor: withAlpha(j.gold, 0.28) }]}>{children}</View>
    </View>
  );
}

/** A basmala with no surah drawn after it (the book data never has one): framed on its own, still as Mushaf. */
export function BasmalaPart({ scale = 1 }: { scale?: number }) {
  return (
    <QuranFrame testID="quran-basmala-panel">
      <MushafBasmalaLine scale={scale} />
    </QuranFrame>
  );
}

/**
 * A passage of the Quran inside a dhikr, in a framed panel captioned "Quran · 2:255" so it never
 * reads as the du'a around it. The Arabic is QF's, drawn by `MushafAyah`; the transliteration is
 * QF's for the drawn words; the meaning is QF translation 20. While it loads, a spinner; if it
 * fails, the error and a retry, and no text at all. With `basmala` (a surah the dhikr recites from
 * its start), the surah's basmala heads the drawn ayat inside the same frame.
 */
export function QuranPart({
  part,
  basmala = false,
  showTranslit = true,
  showMeaning = true,
  scale = 1,
}: {
  part: QuranRef;
  basmala?: boolean;
  showTranslit?: boolean;
  showMeaning?: boolean;
  /** The page's text size against the default; the Mushaf, transliteration and meaning grow with it. */
  scale?: number;
}) {
  const j = useJariya();
  const range = useVerseRange(part.chapter, part.from, part.to);
  const ayat = range.data ? drawnAyat(part, range.data) : null;
  const failed = range.isError || (range.data !== undefined && ayat === null);

  return (
    <QuranFrame testID="quran-part">
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.caption, { color: j.goldText }]}>
        {copy.adhkar.quranLabel(quranKeyLabel(part))}
      </Text>
      {failed ? (
        <View style={styles.state} accessibilityLiveRegion="polite">
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.error, { color: j.soft }]}>
            {copy.adhkar.quranError}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.adhkar.retry}
            onPress={() => void range.refetch?.()}
            style={({ pressed }) => [styles.retry, { backgroundColor: j.tintFill }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.retryText, { color: j.tintInk }]}>
              {copy.adhkar.retry}
            </Text>
          </Pressable>
        </View>
      ) : !ayat ? (
        <View style={styles.state}>
          <ActivityIndicator testID="quran-part-loading" color={j.goldText} accessibilityLabel={copy.adhkar.loading} />
        </View>
      ) : (
        <>
          {basmala ? <MushafBasmalaLine scale={scale} /> : null}
          {ayat.map((a) => (
            <View key={a.verse.verseKey} style={styles.ayah}>
              <MushafAyah verse={a.verse} size={MUSHAF_SIZE * scale} />
              {showTranslit && a.translit ? (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.translit, { color: j.muted, fontSize: fontSize.subhead * scale, lineHeight: 22 * scale }]}>
                  {a.translit}
                </Text>
              ) : null}
              {showMeaning && a.meaning ? (
                <View style={styles.meaningBlock}>
                  {a.partial ? (
                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaningLabel, { color: j.muted }]}>
                      {copy.adhkar.wholeAyahMeaning(a.verse.verseKey)}
                    </Text>
                  ) : null}
                  <Text accessibilityLanguage="en" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaning, { color: j.soft, fontSize: 18 * scale, lineHeight: 26 * scale }]}>
                    {a.meaning}
                  </Text>
                </View>
              ) : null}
            </View>
          ))}
        </>
      )}
    </QuranFrame>
  );
}

const styles = StyleSheet.create({
  // A double rule, as a printed book frames a quotation from the Mushaf.
  panel: { borderWidth: 1, borderRadius: radius.control, padding: space.xs },
  inner: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.control - space.xs, paddingHorizontal: space.md, paddingVertical: space.md, gap: space.md },
  caption: { fontFamily: typeTokens.uiMedium, fontSize: fontSize.caption, lineHeight: 16, letterSpacing: 0.6, textAlign: 'center' },
  ayah: { gap: space.sm },
  // The Mushaf size the ayat below use (MushafAyah's line height), centred as the reader centres it.
  basmala: { fontSize: MUSHAF_SIZE, lineHeight: MUSHAF_SIZE * 1.9, textAlign: 'center', writingDirection: 'rtl', includeFontPadding: false },
  translit: { fontFamily: typeTokens.ui, fontStyle: 'italic', fontSize: fontSize.subhead, lineHeight: 22, textAlign: 'center' },
  meaningBlock: { gap: space.xs },
  meaningLabel: { fontFamily: typeTokens.uiMedium, fontSize: fontSize.caption, lineHeight: 16, textAlign: 'center' },
  meaning: { fontFamily: typeTokens.reading, fontSize: 18, lineHeight: 26, textAlign: 'center' },
  state: { alignItems: 'center', gap: space.md, paddingVertical: space.lg },
  error: { fontFamily: typeTokens.ui, ...text.subhead, textAlign: 'center' },
  retry: { minHeight: 44, paddingHorizontal: space.xl, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  retryText: { fontFamily: typeTokens.uiMedium, ...text.subhead },
  pressed: { opacity: 0.72 },
});
