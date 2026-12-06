import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useChapters } from '../../api/queries';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { gradeAyah, type AyahTally } from './grade';
import type { SubmitView } from './useSubmitTest';

export interface TestSummaryProps {
  tallies: AyahTally[];
  submit: SubmitView;
  /** Ayat the learner has marked Learning; only these are offered "Mark as memorized". */
  learningKeys: ReadonlySet<string>;
  onMarkMemorized: (keys: string[]) => void;
  /** Marking them memorized did not go through: say so, and offer the button again. */
  markFailed?: boolean;
  onDone: () => void;
}

/**
 * What to look at again, and nothing like a score: the ayat with a missed or helped word, how many
 * words were shown with help or needed a second try, and (for Learning ayat said cleanly) a way to mark them memorized.
 */
export function TestSummary({ tallies, submit, learningKeys, onMarkMemorized, markFailed = false, onDone }: TestSummaryProps) {
  const j = useJariya();
  const chapters = useChapters();
  const [marked, setMarked] = useState(false);

  const nameOf = (chapter: number) => chapters.data?.find((c) => c.id === chapter)?.nameSimple ?? copy.surahNumber(chapter);
  const refOf = (verseKey: string) => {
    const [chapter, ayah] = verseKey.split(':').map(Number);
    return copy.ayahRef(nameOf(chapter), ayah);
  };

  const again = tallies.filter((t) => gradeAyah(t) !== 'good');
  // Recite tallies keep help and slips apart; every other flow has only `hinted`.
  const helped = tallies.reduce((n, t) => n + (t.shown ?? t.hinted), 0);
  const slips = tallies.reduce((n, t) => n + (t.slipped ?? 0), 0);
  const memorizable = tallies.filter((t) => gradeAyah(t) === 'good' && learningKeys.has(t.verseKey)).map((t) => t.verseKey);

  return (
    <View style={styles.stack}>
      {again.length > 0 ? (
        <Card style={styles.card}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heading, { color: j.ink }]}>
            {copy.hifzTestLookAgain}
          </Text>
          {again.map((t) => (
            <Text key={t.verseKey} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.ink }]}>
              {refOf(t.verseKey)}
            </Text>
          ))}
        </Card>
      ) : null}
      {helped > 0 ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.soft }]}>
          {copy.reciteHelped(helped)}
        </Text>
      ) : null}
      {slips > 0 ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.soft }]}>
          {copy.reciteSlips(slips)}
        </Text>
      ) : null}
      {again.length === 0 && helped === 0 && slips === 0 ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.ink }]}>
          {copy.hifzTestAllClear}
        </Text>
      ) : null}
      {submit.status === 'saving' ? (
        <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.soft }]}>
          {copy.hifzTestSaving}
        </Text>
      ) : null}
      {submit.status === 'failed' ? (
        <View accessibilityLiveRegion="polite" style={styles.failed}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.soft }]}>
            {copy.hifzTestSaveFailed}
          </Text>
          <ActionButton label={copy.retry} variant="tinted" onPress={submit.retry} />
        </View>
      ) : null}
      {memorizable.length > 0 && markFailed ? (
        <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.soft }]}>
          {copy.hifzTestSaveFailed}
        </Text>
      ) : null}
      {memorizable.length > 0 && (!marked || markFailed) ? (
        <ActionButton
          label={copy.hifzTestMarkMemorized}
          variant="tinted"
          onPress={() => {
            setMarked(true);
            onMarkMemorized(memorizable);
          }}
        />
      ) : null}
      <ActionButton label={copy.done} variant="filled" onPress={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  card: { padding: 16, gap: 8 },
  heading: { fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24 },
  line: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
  failed: { gap: 10 },
});
