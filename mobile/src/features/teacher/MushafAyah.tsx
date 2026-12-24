import { copy } from '../../copy';
import { memo } from 'react';
import { Pressable, type PressableProps, StyleSheet, Text as RNText, useWindowDimensions, View, type StyleProp, type TextStyle } from 'react-native';
import { useVerseByKey } from '../../api/queries';
import type { Verse, Word } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { quranLtr } from '../../ui/quranDirection';
import { QuranText } from '../../ui/QuranText';
import { MushafFaceGroup, ROW_HOLD_MS } from '../reader/MushafFace';
import { useStudyGlyph } from '../reader/studyGlyph';
import { uthmanicHafsText } from '../reader/uthmanicHafsText';

/** Ayah Lessons always draw the printed Mushaf: Uthmani, no Tajweed colours, QCF V2 page glyphs. */
const MUSHAF = { script: 'uthmani', tajweed: false, mushafGlyphs: true } as const;
/** Line height of a word as a multiple of its size, and the frame's width above and below it. */
const LINE = 1.9;
const FRAME = 1.5;

/**
 * How a word is framed. `marked`: the word being taught or the right answer (solid frame, tinted).
 * `partner`: the word it leans on (dotted frame). `missed`: a word tapped that was not the answer
 * (dashed frame, no tint) — never drawn like the right answer.
 */
export type WordFrame = 'marked' | 'partner' | 'missed';

/** What drawing a word needs: Quran Foundation's text, and its place in the page font. */
export type PrintedWord = Pick<Word, 'textUthmani' | 'codeV2' | 'v2Page'> & Partial<Pick<Word, 'charType'>>;

interface MushafWordTextProps {
  word: PrintedWord;
  size: number;
  color: string;
  /** Line height as a multiple of the size. */
  line?: number;
  maxScale?: number;
  /** How long to wait for the page font (ms) when the word stands alone. */
  wait?: number;
  /** Spoken in place of the word; `null` when what holds the word already speaks it. */
  accessibilityLabel?: string | null;
  style?: StyleProp<TextStyle>;
}

/**
 * The letters of one Mushaf word exactly as Quran Foundation sends it: its QCF V2 page glyph, or its
 * Uthmani text in the KFGQPC Hafs face when that page's font did not come in time. The choice is
 * made before the word is drawn and stays (MushafFace), so a word never moves or changes shape.
 */
export function MushafWordText({ word, size, color, line = LINE, maxScale = MAX_FONT_SCALE, wait, accessibilityLabel, style }: MushafWordTextProps) {
  const glyph = useStudyGlyph(word, MUSHAF, wait);
  return (
    <RNText
      accessibilityLanguage="ar"
      // A page glyph is a private code point, so a screen reader is always given the word itself.
      accessibilityLabel={accessibilityLabel === null ? undefined : (accessibilityLabel ?? word.textUthmani)}
      maxFontSizeMultiplier={maxScale}
      style={[styles.word, { fontFamily: glyph?.family ?? 'UthmanicHafs', fontSize: size, lineHeight: size * line, color }, style, glyph?.waiting && placeOnly(color, glyph.slow)]}
    >
      {glyph?.text ?? uthmanicHafsText(word.textUthmani ?? '', word.charType === 'end')}
    </RNText>
  );
}

/** A button holding one Mushaf word. It cannot be tapped before its word is drawn: a tap on nothing is not an answer. */
export function WordButton({ word, disabled, ...rest }: PressableProps & { word: Word }) {
  const waiting = useStudyGlyph(word, MUSHAF)?.waiting === true;
  return <Pressable {...rest} disabled={disabled || waiting} />;
}

/** A word's empty place: no letters, and a faint ground once the wait is long enough to notice. */
const placeOnly = (color: string, slow: boolean): TextStyle => ({
  color: 'transparent',
  textShadowColor: 'transparent',
  ...(slow && color.startsWith('#') ? { backgroundColor: withAlpha(color, 0.07) } : null),
});

/** A coloured ground behind a word, and its ink where the usual ink would not do. */
interface Tint {
  color: string;
  ink?: string;
}

interface WordProps {
  word: Word;
  marked: boolean;
  frame?: WordFrame;
  dimmed: boolean;
  size: number;
  maxScale?: number;
  ink?: string;
  /** Ground behind a matched word, where a frame would be too much. */
  tint?: Tint;
  spokenByParent: boolean;
  speakGloss: boolean;
  note?: string;
  covered: boolean;
  onPress?: (word: Word) => void;
}

/** One word of an ayah, with its frame and what a screen reader says for it. */
const MushafWord = memo(function MushafWord({ word, marked, frame, dimmed, size, maxScale, ink, tint, spokenByParent, speakGloss, note, covered, onPress }: WordProps) {
  const j = useJariya();
  const marker = word.charType === 'end';
  const kind: WordFrame | undefined = marked ? 'marked' : frame;
  const body = (
    <MushafWordText
      word={word}
      size={size}
      maxScale={maxScale}
      color={dimmed ? j.muted : tint?.ink ?? ink ?? j.ink}
      accessibilityLabel={spokenByParent || kind || onPress ? null : undefined}
    />
  );
  // Its place is kept by the word itself, unseen and unspoken, so uncovering it moves nothing.
  if (covered) {
    return (
      <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={`covered-${word.location}`}
        style={[styles.cell, styles.covered, !marker && { borderBottomColor: j.outline }]}>
        <View style={styles.unseen}>{body}</View>
      </View>
    );
  }
  const framed =
    kind === 'marked'
      ? { backgroundColor: withAlpha(j.accent, 0.16), borderColor: j.accent }
      : kind === 'partner'
        ? // Ink, not an accent: a custom accent can make goldText and accent the same colour.
          { borderColor: j.ink, borderStyle: 'dotted' as const }
        : kind === 'missed'
          ? { borderColor: j.soft, borderStyle: 'dashed' as const }
          : tint
            ? { backgroundColor: tint.color }
            : null;
  // The meaning is spoken only where the screen shows it; in a check or a read-back it is the answer.
  const gloss = speakGloss ? word.translation?.text?.trim() : undefined;
  const tag =
    note !== undefined ? note : kind === 'marked' ? copy.wordFrameMarked : kind === 'partner' ? copy.wordFramePartner : kind === 'missed' ? copy.wordFrameMissed : undefined;
  const label = [word.textUthmani, gloss, tag].filter(Boolean).join(', ');
  // A label that carries English is not read in an Arabic voice.
  const labelLanguage = gloss || tag ? undefined : 'ar';
  if (marker) return <View style={[styles.cell, framed]}>{body}</View>;
  if (!onPress) {
    // A framed word is a result the screen shows, so a screen reader hears it too.
    return kind ? (
      <View accessible accessibilityLabel={label} accessibilityLanguage={labelLanguage} style={[styles.cell, framed]}>
        {body}
      </View>
    ) : (
      <View style={[styles.cell, framed]}>{body}</View>
    );
  }
  return (
    <WordButton
      word={word}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityLanguage={labelLanguage}
      accessibilityState={{ selected: marked }}
      onPress={() => onPress(word)}
      style={[styles.cell, framed]}
    >
      {body}
    </WordButton>
  );
});

interface Props {
  verse: Verse;
  /** Locations ("1:1:3") drawn with a frame, such as the word being taught. */
  marked?: readonly string[];
  /** Locations framed by kind (see WordFrame); `marked` wins over these. */
  frames?: Readonly<Record<string, WordFrame>>;
  /** Draw every other word in the muted ink. */
  dimOthers?: boolean;
  size?: number;
  /** Ink for the words, on a ground that is not the theme's paper. */
  ink?: string;
  /** Locations with a coloured ground instead of a frame: a match in a list, not an answer. */
  tinted?: Tint & { locations: readonly string[] };
  /** A screen reader reads the ayah as one piece, not word by word. */
  asOne?: boolean;
  /** `start` begins each line at the right, as a passage does; `center` is for an ayah on its own. */
  align?: 'center' | 'start';
  /** Largest text scale followed; 1 for a picture of a page that must keep its size. */
  maxScale?: number;
  /** Only the whole words that fit on one line: a preview of how the ayah begins. */
  oneLine?: boolean;
  /** Let screen readers speak each word's meaning (only where the meaning is not being asked). */
  speakGloss?: boolean;
  /** What a screen reader says after a word, by location, in place of the frame's own words ("" says nothing). */
  notes?: Readonly<Record<string, string>>;
  /** Only this many words from the start are uncovered; the rest keep their places, unseen. */
  shown?: number;
  onWordPress?: (word: Word) => void;
}

/** The ayah without its end-of-ayah marker, for a row that already names the ayah. */
export const wordsOnly = (verse: Verse): Verse => ({ ...verse, words: (verse.words ?? []).filter((w) => w.charType === 'word') });

/**
 * Several ayat drawn as one passage; undefined until all of them are here. One ayah without its
 * words leaves the whole passage to its text, so no ayah is ever skipped.
 */
export function joined(ayat: readonly (Verse | undefined)[]): Verse | undefined {
  const all = ayat.filter((v): v is Verse => !!v);
  if (!all.length || all.length < ayat.length) return undefined;
  const words = all.every((v) => v.words?.length) ? all.flatMap((v) => v.words) : [];
  return { ...all[0], textUthmani: all.map((v) => v.textUthmani).join(' '), words };
}

/** A whole ayah in the printed Mushaf's words, right to left, with its end-of-ayah marker. */
export function MushafAyah({ verse, marked = [], frames, dimOthers = false, size = 30, maxScale = MAX_FONT_SCALE, ink, tinted, align = 'center', oneLine = false, asOne = false, speakGloss = false, notes, shown, onWordPress }: Props) {
  const j = useJariya();
  const { fontScale } = useWindowDimensions();
  // An answer without its words still carries the ayah: the same Uthmani text, in the bundled face.
  if (!verse.words?.length) {
    if (shown !== undefined) return null;
    return (
      <QuranText maxFontSizeMultiplier={maxScale} numberOfLines={oneLine ? 1 : undefined} style={[{ fontSize: size, color: ink ?? j.ink }, align === 'start' ? styles.startText : styles.word]}>
        {verse.textUthmani}
      </QuranText>
    );
  }
  // One line: the words that wrap are cut off, and the gap keeps their tall marks out of sight too.
  return (
    <MushafFaceGroup words={verse.words} showing={verse.verseKey} wait={oneLine ? ROW_HOLD_MS : undefined}>
    <View style={[styles.row, align === 'start' && styles.start, oneLine && { height: Math.ceil(size * LINE * Math.min(fontScale, maxScale)) + 2 * FRAME, rowGap: size, overflow: 'hidden' }]}
      {...(asOne && shown === undefined ? { accessible: true, accessibilityLanguage: 'ar', accessibilityLabel: verse.textUthmani } : null)}
      testID={`mushaf-ayah-${verse.verseKey}`}>
      {verse.words.map((w, i) => {
        const isMarked = marked.includes(w.location);
        return (
          <MushafWord
            key={w.location || `${verse.verseKey}:${w.position}`}
            word={w}
            marked={isMarked}
            frame={frames?.[w.location]}
            dimmed={dimOthers && !isMarked && !frames?.[w.location] && w.charType !== 'end'}
            size={size}
            maxScale={maxScale}
            ink={ink}
            tint={tinted?.locations.includes(w.location) ? tinted : undefined}
            spokenByParent={asOne && shown === undefined}
            covered={shown !== undefined && (w.charType === 'end' || i >= shown)}
            speakGloss={speakGloss}
            note={notes?.[w.location]}
            onPress={onWordPress}
          />
        );
      })}
    </View>
    </MushafFaceGroup>
  );
}

const styles = StyleSheet.create({
  row: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: 4 },
  // The row runs right to left, so its start is the right edge.
  start: { justifyContent: 'flex-start' },
  startText: { ...quranLtr, textAlign: 'right', writingDirection: 'rtl' },
  cell: { borderRadius: 8, borderWidth: FRAME, borderColor: 'transparent', paddingHorizontal: 3 },
  word: { textAlign: 'center' },
  covered: { borderRadius: 0 },
  unseen: { opacity: 0 },
  preview: { alignItems: 'center', gap: 4 },
  previewGloss: { fontSize: 15, textAlign: 'center' },
});

/**
 * One Mushaf word by reference, as printed, with Quran Foundation's meaning under it. Draws
 * nothing until the ayah has loaded: the app never stands in its own spelling for the Mushaf's.
 */
export function MushafWordPreview({ verseKey, location, size = 40 }: { verseKey: string; location: string; size?: number }) {
  const j = useJariya();
  const verse = useVerseByKey(verseKey);
  const word = verse.data?.words.find((w) => w.location === location && w.charType !== 'end');
  if (!verse.data || !word) return null;
  const gloss = word.translation?.text?.trim();
  return (
    <View style={styles.preview}>
      <MushafAyah verse={{ ...verse.data, words: [word] }} size={size} onWordPress={(w) => w.audioUrl && void usePlayer.getState().playWord(w.audioUrl)} />
      {gloss ? (
        <RNText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.previewGloss, { color: j.soft }]}>
          {gloss}
        </RNText>
      ) : null}
    </View>
  );
}
