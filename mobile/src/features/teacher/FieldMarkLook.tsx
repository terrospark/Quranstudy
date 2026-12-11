import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useReviewGrammarItem, type GrammarItem } from '../../api/grammar';
import { createReviewRequestId } from '../../api/vocab';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { MixedText } from '../grammar/MixedText';
import { MushafItemCard } from '../grammar/MushafItem';
import type { FieldMark } from './fieldMarks';

interface Props {
  mark: FieldMark;
  items: readonly GrammarItem[];
  learnerId: string | null;
  onDone: () => void;
}

/**
 * The Look beat: after the ayah is read back, one Field Mark on the same ayah. A margin note says
 * it plainly, then names it; then each curated item is asked on the Mushaf. Only the first answer
 * to each item is sent, into the one Review queue. "Not now" always ends the lesson: the mark
 * never stands between the Learner and finishing.
 */
export function FieldMarkLook({ mark, items, learnerId, onDone }: Props) {
  const j = useJariya();
  const review = useReviewGrammarItem(learnerId);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const sent = useRef(new Set<string>());
  const item = items[idx];
  if (!item || (item.type !== 'tap_mushaf' && item.type !== 'multiple_choice')) return null;

  const right = item.answer;
  const answered = picked !== null;
  const correct = picked === right;

  const answer = (i: number) => {
    if (answered) return;
    setPicked(i);
    void (i === right ? haptics.success() : haptics.tick());
    if (!sent.current.has(item.id)) {
      sent.current.add(item.id);
      review.mutate(
        { itemId: item.id, correctFirstTry: i === right, usedHint: false, requestId: createReviewRequestId() },
        // A save that fails is already queued for later by the outbox; the Look goes on.
        { onError: () => undefined },
      );
    }
  };

  const next = () => {
    if (idx + 1 < items.length) {
      setIdx(idx + 1);
      setPicked(null);
    } else {
      onDone();
    }
  };

  const marked =
    item.type === 'tap_mushaf'
      ? answered
        ? [...new Set([right + 1, picked + 1])]
        : []
      : item.type === 'multiple_choice' && item.mushaf
        ? [item.mushaf.marked]
        : [];

  return (
    <View style={styles.wrap} testID="field-mark-look">
      <View style={[styles.margin, { borderLeftColor: j.goldText, backgroundColor: j.card }]} testID="field-mark-note">
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
          {mark.title}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
          {mark.note}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.term, { color: j.goldText }]}>
          {mark.term}
        </Text>
      </View>

      <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.ink }]}>
        {item.prompt}
      </MixedText>
      <MushafItemCard
        key={item.id}
        item={item}
        caption={null}
        marked={marked}
        onPick={item.type === 'tap_mushaf' ? answer : undefined}
        locked={answered}
      />

      {item.type === 'multiple_choice' ? (
        <View style={styles.options}>
          {item.options.map((opt, i) => {
            const isRight = i === right;
            const border = answered && isRight ? j.accent : answered && i === picked ? j.error : j.outline;
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityState={{ selected: i === picked, disabled: answered }}
                onPress={() => answer(i)}
                style={[styles.opt, { borderColor: border, backgroundColor: j.card }]}
                testID={`field-mark-option-${i}`}
              >
                <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optText, { color: j.ink }]}>
                  {opt}
                </MixedText>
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
            testID="field-mark-next"
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.primaryText, { color: j.buttonInk }]}>
              {idx + 1 < items.length ? copy.fieldMarkNext : copy.fieldMarkFinish}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <Pressable onPress={onDone} accessibilityRole="button" style={styles.notNow} testID="field-mark-not-now">
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted }}>
          {copy.fieldMarkNotNow}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  // A margin note (hāshiya): the Malam's aside beside the text, not on the allo.
  margin: { borderLeftWidth: 3, borderRadius: 10, padding: 14, gap: 6 },
  title: { fontSize: 17, fontWeight: '700' },
  note: { fontSize: 15, lineHeight: 22 },
  term: { fontSize: 13, fontWeight: '600', letterSpacing: 0.3 },
  prompt: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
  options: { gap: 10 },
  opt: { borderWidth: 1.5, borderRadius: 12, padding: 14, minHeight: 48, justifyContent: 'center' },
  optText: { fontSize: 16 },
  after: { gap: 10 },
  verdict: { fontSize: 15, fontWeight: '700' },
  primary: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  primaryText: { fontSize: 16, fontWeight: '700' },
  notNow: { alignSelf: 'center', paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
});
