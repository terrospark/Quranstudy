import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useVerseByKey } from '../../api/queries';
import type { ApplyStep } from '../../api/quranLessons';
import type { Verse, Word } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { quranLtr } from '../../ui/quranDirection';
import { AR, arLine } from '../grammar/arabicFace';
import { verseKeyOf } from '../grammar/quranWords';
import { translationForDisplay } from '../reader/VerseTile';
import { MushafAyah, type WordFrame } from '../teacher/MushafAyah';

/** How a lesson writes the gap a question asks about. */
const BLANK = '____';

const play = (word: Word) => {
  if (word.audioUrl) void usePlayer.getState().playWord(word.audioUrl);
};

/** Neighbouring places of one ayah belong together, so a phrase is drawn as the Mushaf writes it. */
export function phrasesOf(places: readonly string[]): { verseKey: string; places: string[] }[] {
  const out: { verseKey: string; places: string[] }[] = [];
  for (const place of places) {
    const verseKey = verseKeyOf(place);
    const last = out[out.length - 1];
    if (last?.verseKey === verseKey) last.places.push(place);
    else out.push({ verseKey, places: [place] });
  }
  return out;
}

/** The Mushaf words standing at these places, or null when the ayah that came back does not hold them all. */
function wordsAt(verse: Verse, places: readonly string[]): Word[] | null {
  const words = places.flatMap((p) => verse.words.filter((w) => w.charType === 'word' && w.location === p));
  return words.length === places.length ? words : null;
}

/** Loading, or a failed load with its way back. Quran text is never replaced by other text. */
function Waiting({ failed, onRetry, minHeight, testID }: { failed: boolean; onRetry: () => void; minHeight: number; testID: string }) {
  const j = useJariya();
  if (!failed) {
    return (
      <View testID={`${testID}-loading`} style={[styles.waiting, { minHeight }]}>
        <ActivityIndicator color={j.gold} />
      </View>
    );
  }
  return (
    <View testID={`${testID}-failed`} style={[styles.waiting, { minHeight }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {copy.quranWordFailed}
      </Text>
      <Pressable
        testID={`${testID}-retry`}
        accessibilityRole="button"
        onPress={onRetry}
        style={({ pressed }) => [styles.retry, { borderColor: j.gold }, pressed && styles.pressed]}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.retryText, { color: j.ink }]}>
          {copy.retry}
        </Text>
      </Pressable>
    </View>
  );
}

function Phrase({ verseKey, places, size }: { verseKey: string; places: readonly string[]; size: number }) {
  const query = useVerseByKey(verseKey);
  const verse = query.data;
  const words = verse ? wordsAt(verse, places) : null;
  const testID = `lesson-words-${places[0]}`;
  if (!verse || !words) {
    return (
      <Waiting testID={testID} minHeight={size * 2} failed={query.isError || verse !== undefined} onRetry={() => void query.refetch()} />
    );
  }
  return (
    <View testID={testID}>
      <MushafAyah verse={{ ...verse, words }} size={size} onWordPress={play} />
    </View>
  );
}

/**
 * What a lesson teaches or asks about. Quran words are drawn from the Mushaf by their places, each
 * saying itself when tapped. An item without places holds only a gap or bare root letters: those
 * are written in the lesson face, which never looks like the Mushaf.
 */
export function LessonWords({ places = [], typed = '', size }: { places?: readonly string[]; typed?: string; size: number }) {
  const j = useJariya();
  if (places.length === 0) {
    return typed ? <LessonLetters text={typed} size={size} /> : null;
  }
  return (
    <View testID="lesson-words" style={styles.phrases}>
      {phrasesOf(places).map((p) => (
        <Phrase key={p.places[0]} verseKey={p.verseKey} places={p.places} size={size} />
      ))}
      {typed.includes(BLANK) ? (
        <Text testID="lesson-gap" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.gap, { color: j.soft }]}>
          {BLANK}
        </Text>
      ) : null}
    </View>
  );
}

/** Teaching letters: a root, a word's parts, a gap. Never Quran text, so never in a Mushaf-like face. */
export function LessonLetters({ text, size }: { text: string; size: number }) {
  const j = useJariya();
  return (
    <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.letters, { color: j.ink, fontSize: size, lineHeight: arLine(size) }]}>
      {text}
    </Text>
  );
}

/** The lesson's ayah whole, from the Mushaf, its taught words framed, with Quran Foundation's translation under it. */
export function LessonAyah({
  apply,
  selected,
  onSelect,
}: {
  apply: ApplyStep;
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  const j = useJariya();
  const query = useVerseByKey(apply.verseKey);
  const verse = query.data;
  if (!verse) {
    return <Waiting testID="lesson-ayah" minHeight={96} failed={query.isError} onRetry={() => void query.refetch()} />;
  }
  // The tapped word gets the solid frame, the words this lesson taught a dotted one.
  const chosen = verse.words.filter((w) => w.charType === 'word' && w.position - 1 === selected).map((w) => w.location);
  const frames: Record<string, WordFrame> = {};
  const notes: Record<string, string> = {};
  for (const w of verse.words) {
    if (w.charType !== 'word') continue;
    const known = apply.words[w.position - 1]?.known === true;
    if (known) frames[w.location] = 'partner';
    notes[w.location] = known ? copy.lessonLearnedHere : '';
  }
  const meaning = translationForDisplay(verse.translations[0]?.text ?? '').trim();
  return (
    <View testID="lesson-ayah" style={styles.ayah}>
      <MushafAyah
        verse={verse}
        marked={chosen}
        frames={frames}
        notes={notes}
        onWordPress={(w) => {
          play(w);
          onSelect(w.position - 1);
        }}
      />
      {meaning ? (
        <View style={styles.meaning}>
          <Text testID="lesson-ayah-meaning" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.translation, { color: j.ink }]}>
            {meaning}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
            {verse.translations[0]?.resourceName || 'Saheeh International'}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** The tapped word of the ayah: Quran Foundation's meaning, and whether this lesson taught it. */
export function LessonAyahWord({ apply, index }: { apply: ApplyStep; index: number }) {
  const j = useJariya();
  const verse = useVerseByKey(apply.verseKey).data;
  const word = verse?.words.find((w) => w.charType === 'word' && w.position === index + 1);
  const gloss = word?.translation?.text?.trim();
  if (!gloss) return null;
  const taught = apply.words[index];
  return (
    <View testID="lesson-ayah-word" accessibilityLiveRegion="polite" style={styles.word}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.gloss, { color: j.ink }]}>
        {gloss}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: taught?.known ? j.goldText : j.soft }]}>
        {taught?.known ? copy.lessonLearnedHere : copy.lessonPreviewWord}
      </Text>
      {taught?.root ? (
        <View style={styles.root}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
            {copy.lessonRoot}
          </Text>
          <LessonLetters text={taught.root} size={22} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  phrases: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 14 },
  waiting: { alignItems: 'center', justifyContent: 'center', gap: 10, minWidth: 96 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  retry: { minHeight: 44, borderRadius: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  retryText: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 21 },
  pressed: { opacity: 0.85 },
  gap: { fontFamily: font.ui, fontSize: 28, lineHeight: 40 },
  letters: { fontFamily: AR, textAlign: 'center', writingDirection: 'rtl' },
  ayah: { gap: 12 },
  meaning: { gap: 4 },
  translation: { fontFamily: font.display, fontSize: 18, lineHeight: 26, textAlign: 'center' },
  word: { gap: 4, alignItems: 'center' },
  gloss: { fontFamily: font.uiSemiBold, fontSize: 20, lineHeight: 27, textAlign: 'center' },
  root: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
