import { copy } from '../../copy';
import { memo } from 'react';
import { Pressable, StyleSheet, Text as RNText, View } from 'react-native';
import { useVerseByKey } from '../../api/queries';
import type { Verse, Word } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { quranLtr } from '../../ui/quranDirection';
import { useStudyGlyph } from '../reader/studyGlyph';
import { uthmanicHafsText } from '../reader/uthmanicHafsText';

/** Ayah Lessons always draw the printed Mushaf: Uthmani, no Tajweed colours, QCF V2 page glyphs. */
const MUSHAF = { script: 'uthmani', tajweed: false, mushafGlyphs: true } as const;

/**
 * How a word is framed. `marked`: the word being taught or the right answer (solid frame, tinted).
 * `partner`: the word it leans on (dotted frame). `missed`: a word tapped that was not the answer
 * (dashed frame, no tint) — never drawn like the right answer.
 */
export type WordFrame = 'marked' | 'partner' | 'missed';

interface WordProps {
  word: Word;
  marked: boolean;
  frame?: WordFrame;
  dimmed: boolean;
  size: number;
  speakGloss: boolean;
  note?: string;
  onPress?: (word: Word) => void;
}

/**
 * One Mushaf word exactly as Quran Foundation sends it: its QCF V2 page glyph once that page's
 * font is on the phone, and until then its Uthmani text in the KFGQPC Hafs face.
 */
const MushafWord = memo(function MushafWord({ word, marked, frame, dimmed, size, speakGloss, note, onPress }: WordProps) {
  const j = useJariya();
  const glyph = useStudyGlyph(word, MUSHAF);
  const marker = word.charType === 'end';
  const text = glyph?.text ?? uthmanicHafsText(word.textUthmani ?? '', marker);
  const ink = dimmed ? j.muted : j.ink;
  const body = (
    <RNText
      accessibilityLanguage="ar"
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={[
        styles.word,
        {
          fontFamily: glyph?.family ?? 'UthmanicHafs',
          fontSize: size,
          lineHeight: size * 1.9,
          color: ink,
        },
      ]}
    >
      {text}
    </RNText>
  );
  const kind: WordFrame | undefined = marked ? 'marked' : frame;
  const framed =
    kind === 'marked'
      ? { backgroundColor: withAlpha(j.accent, 0.16), borderColor: j.accent }
      : kind === 'partner'
        ? // Ink, not an accent: a custom accent can make goldText and accent the same colour.
          { borderColor: j.ink, borderStyle: 'dotted' as const }
        : kind === 'missed'
          ? { borderColor: j.soft, borderStyle: 'dashed' as const }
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
    return framed ? (
      <View accessible accessibilityLabel={label} accessibilityLanguage={labelLanguage} style={[styles.cell, framed]}>
        {body}
      </View>
    ) : (
      <View style={[styles.cell, framed]}>{body}</View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityLanguage={labelLanguage}
      accessibilityState={{ selected: marked }}
      onPress={() => onPress(word)}
      style={[styles.cell, framed]}
    >
      {body}
    </Pressable>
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
  /** Let screen readers speak each word's meaning (only where the meaning is not being asked). */
  speakGloss?: boolean;
  /** What a screen reader says after a word, by location, in place of the frame's own words ("" says nothing). */
  notes?: Readonly<Record<string, string>>;
  onWordPress?: (word: Word) => void;
}

/** A whole ayah in the printed Mushaf's words, right to left, with its end-of-ayah marker. */
export function MushafAyah({ verse, marked = [], frames, dimOthers = false, size = 30, speakGloss = false, notes, onWordPress }: Props) {
  return (
    <View style={styles.row} testID={`mushaf-ayah-${verse.verseKey}`}>
      {verse.words.map((w) => {
        const isMarked = marked.includes(w.location);
        return (
          <MushafWord
            key={w.location || `${verse.verseKey}:${w.position}`}
            word={w}
            marked={isMarked}
            frame={frames?.[w.location]}
            dimmed={dimOthers && !isMarked && !frames?.[w.location] && w.charType !== 'end'}
            size={size}
            speakGloss={speakGloss}
            note={notes?.[w.location]}
            onPress={onWordPress}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: 4 },
  cell: { borderRadius: 8, borderWidth: 1.5, borderColor: 'transparent', paddingHorizontal: 3 },
  word: { textAlign: 'center' },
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
