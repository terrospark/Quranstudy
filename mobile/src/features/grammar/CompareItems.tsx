import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useReviewGrammarItem, type GrammarItem } from '../../api/grammar';
import { localDate } from '../../api/dates';
import { createReviewRequestId } from '../../api/vocab';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { MixedText } from './MixedText';
import { MushafItemCard } from './MushafItem';
import { gradedToday, useVisits } from './visitStore';
import { useLanguageCode } from '../../i18n/store';

interface Props {
  items: readonly GrammarItem[];
  learnerId: string | null;
  /** Called after the last item, or straight away when there is nothing to ask. */
  onDone: () => void;
  doneLabel: string;
}

/**
 * Compare: curated bank items asked on the Mushaf after a reviewed Stop. The first answer to an
 * item is sent to the one Review queue, at most once a day per Learner (kept on the phone, so
 * leaving and coming back, or meeting the item again in Grammar, does not grade it twice).
 * Right and picked are told apart by words and frame style, never by colour alone.
 */
export function CompareItems({ items, learnerId, onDone, doneLabel }: Props) {
  const j = useJariya();
  const lang = useLanguageCode();
  const review = useReviewGrammarItem(learnerId);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const item = items[idx];
  if (!item || (item.type !== 'tap_mushaf' && item.type !== 'multiple_choice')) return null;

  const right = item.answer;
  const answered = picked !== null;
  const correct = picked === right;

  const answer = (i: number) => {
    if (answered) return;
    setPicked(i);
    void (i === right ? haptics.success() : haptics.tick());
    if (!learnerId) return;
    const day = localDate();
    const store = useVisits.getState();
    if (gradedToday(store.graded, learnerId, item.id, day)) return;
    review.mutate(
      { itemId: item.id, correctFirstTry: i === right, usedHint: false, requestId: createReviewRequestId() },
      {
        // Saved (or queued on this phone): it counts for today. A rejected save is not marked, so
        // the item can still be graded later; the visit goes on either way.
        onSuccess: () => useVisits.getState().markGraded(learnerId, item.id, day),
        onError: () => undefined,
      },
    );
  };

  const next = () => {
    if (idx + 1 < items.length) {
      setIdx(idx + 1);
      setPicked(null);
    } else onDone();
  };

  const mushafMarked =
    item.type === 'tap_mushaf' ? (answered ? [right + 1] : []) : item.mushaf ? [item.mushaf.marked] : [];
  const mushafMissed = item.type === 'tap_mushaf' && answered && !correct ? [picked + 1] : [];

  return (
    <View style={styles.wrap} testID="compare-items">
      {lang !== 'en' ? (
        // Bank questions are English only for now.
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]} testID="compare-lang-note">
          {lang === 'ha' ? copy.visitHausaComing : copy.shownInEnglish}
        </Text>
      ) : null}
      <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.ink }]}>
        {item.prompt}
      </MixedText>
      <MushafItemCard
        key={item.id}
        item={item}
        caption={null}
        marked={mushafMarked}
        missed={mushafMissed}
        onPick={item.type === 'tap_mushaf' ? answer : undefined}
        locked={answered}
      />

      {item.type === 'multiple_choice' ? (
        <View style={styles.options}>
          {item.options.map((opt, i) => {
            const isRight = answered && i === right;
            const isMiss = answered && i === picked && i !== right;
            const tag = isRight ? copy.compareRight : isMiss ? copy.compareYours : null;
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={tag ? `${opt}, ${tag}` : opt}
                accessibilityState={{ selected: i === picked, disabled: answered }}
                onPress={() => answer(i)}
                style={[
                  styles.opt,
                  { borderColor: isRight ? j.accent : j.outline, backgroundColor: j.card },
                  isRight && styles.optRight,
                  isMiss && styles.optMiss,
                ]}
                testID={`compare-option-${i}`}
              >
                <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optText, { color: j.ink }]}>
                  {opt}
                </MixedText>
                {tag ? (
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tag, { color: isRight ? j.accent : j.soft }]}>
                    {isRight ? `✓ ${tag}` : tag}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {answered ? (
        <View style={styles.after} accessibilityLiveRegion="polite">
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.verdict, { color: correct ? j.accent : j.soft }]}>
            {correct ? copy.quizCorrect : copy.quizIncorrect}
          </Text>
          <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
            {item.explanation}
          </MixedText>
          <Pressable
            style={[styles.primary, { backgroundColor: j.buttonFill }]}
            onPress={next}
            accessibilityRole="button"
            testID="compare-next"
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.primaryText, { color: j.buttonInk }]}>
              {idx + 1 < items.length ? copy.fieldMarkNext : doneLabel}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  prompt: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 23 },
  options: { gap: 10 },
  opt: { borderWidth: 1.5, borderRadius: 12, padding: 14, minHeight: 48, justifyContent: 'center', gap: 4 },
  optRight: { borderWidth: 2.5 },
  optMiss: { borderStyle: 'dashed' },
  optText: { fontFamily: font.ui, fontSize: 16 },
  tag: { fontFamily: font.uiSemiBold, fontSize: 13 },
  after: { gap: 10 },
  verdict: { fontFamily: font.uiSemiBold, fontSize: 15 },
  note: { fontFamily: font.ui, fontSize: 15, lineHeight: 22 },
  primary: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  primaryText: { fontFamily: font.uiSemiBold, fontSize: 16 },
});
