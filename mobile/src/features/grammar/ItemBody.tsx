import { arabicLineHeight } from '../../theme/arabicLine';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import type { GrammarItem } from '../../api/grammar';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { quranLtr } from '../../ui/quranDirection';
import { Card } from '../../ui/primitives/Card';
import { MixedText } from './MixedText';
import { MushafItemCard } from './MushafItem';
import { spacedRoot, type DrillView, type OptionMark } from './useGrammarDrill';

export type QuestionView = Extract<DrillView, { phase: 'question' }>;

const ARABIC = /[؀-ۿ]/;
const LATIN = /[A-Za-z]/;
/** True for text that is Arabic all the way through; English with Arabic words in it is not (see MixedText). */
export const isArabic = (s: string) => ARABIC.test(s) && !LATIN.test(s);
const BLANK = '____';

/** The sentence's words, right to left, with the blank drawn as a dotted slot in its place. */
function SentenceWords({ arabic, size }: { arabic: string; size: number }) {
  const j = useJariya();
  const textStyle = [styles.sentenceWord, { color: j.ink, fontSize: size, lineHeight: size * 2 }];
  // One flat, wrapping row: each word is its own Text, so the blank sits inline between them.
  const pieces: ({ word: string } | { blank: true })[] = [];
  arabic.split(BLANK).forEach((part, p) => {
    if (p > 0) pieces.push({ blank: true });
    for (const word of part.split(/\s+/)) if (word) pieces.push({ word });
  });
  return (
    <View style={styles.sentenceRow} accessible accessibilityLabel={arabic.split(BLANK).join(' … ')} {...arabicA11y}>
      {pieces.map((piece, i) =>
        'word' in piece ? (
          <Text key={i} maxFontSizeMultiplier={MAX_FONT_SCALE} style={textStyle}>
            {piece.word}
          </Text>
        ) : (
          <View key={i} testID="grammar-blank" style={styles.blank}>
            {[0, 1, 2, 3, 4].map((d) => (
              <View key={d} style={[styles.blankDash, { backgroundColor: j.accent }]} />
            ))}
          </View>
        ),
      )}
    </View>
  );
}

/** The "Al-Fatiha 1:5" line under a Quran sentence; nothing for an invented one. */
export function Caption({ caption }: { caption: string | null }) {
  const j = useJariya();
  if (!caption) return null;
  return (
    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.caption, { color: j.soft }]}>
      {caption}
    </Text>
  );
}

/** The card every item's sentence sits in. A Quran sentence (it has a caption) gets a thin accent border. */
export function QuranCard({ caption, style, children }: { caption: string | null; style?: ViewStyle; children: ReactNode }) {
  const j = useJariya();
  return (
    <Card style={[styles.sentenceCard, style, caption ? { borderColor: j.accent, borderWidth: 1.5 } : null]}>
      {children}
      <Caption caption={caption} />
    </Card>
  );
}

/** The Arabic in a card; a Quran sentence gets the accent border and its caption. */
export function SentenceCard({ arabic, caption, size = 28 }: { arabic: string; caption: string | null; size?: number }) {
  return (
    <QuranCard caption={caption}>
      <SentenceWords arabic={arabic} size={size} />
    </QuranCard>
  );
}

/**
 * How an option or word is drawn: the right answer in green with a tick (also when it is
 * shown after two wrong tries); a wrong pick in the error colour with a cross; one already tried
 * on an earlier go dimmed (and not pressable).
 */
export type Mark = OptionMark;

function answerLook(j: ReturnType<typeof useJariya>, mark: OptionMark) {
  if (mark === 'right') return { bg: j.right, border: j.right, ink: j.rightInk, dim: false };
  if (mark === 'wrong') return { bg: 'transparent', border: j.error, ink: j.error, dim: false };
  if (mark === 'tried') return { bg: 'transparent', border: j.outline, ink: j.muted, dim: true };
  return { bg: 'transparent', border: j.outline, ink: j.ink, dim: false };
}

export function markFor(v: QuestionView, i: number): Mark {
  const a = v.question.answer;
  if (a.kind !== 'choice') return null;
  if (v.answered && a.picked === i) return v.wasRight || v.revealed ? 'right' : 'wrong';
  return v.question.tried.includes(i) ? 'tried' : null;
}

export { spacedRoot };

/** Which go at the question this is (0 for the first); it moves on at each Try again, not at a check. */
export const tryNumber = (v: QuestionView) => Math.max(0, v.question.attempts - (v.answered ? 1 : 0));

const answerValue = (mark: Mark) =>
  mark ? { text: mark === 'right' ? copy.grammarAnswerRight : copy.grammarAnswerWrong } : undefined;

/** Full-width answer buttons, one per option. They wrap and grow with their text. */
function Options({ v }: { v: QuestionView }) {
  const j = useJariya();
  return (
    <View style={styles.options}>
      {v.options.map(({ label: option, mark, locked }, i) => {
        const look = answerLook(j, mark);
        const arabic = isArabic(option);
        return (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={copy.grammarOptionChip(i + 1, v.options.length, option)}
            accessibilityState={{ selected: mark === 'right' || mark === 'wrong', disabled: locked }}
            accessibilityValue={answerValue(mark)}
            disabled={locked}
            onPress={() => v.pick(i)}
            style={({ pressed }) => [
              styles.option,
              { backgroundColor: look.bg, borderColor: look.border },
              look.dim ? styles.dim : null,
              pressed && !locked ? { backgroundColor: j.goldFaint } : null,
            ]}
          >
            {/* The text takes the row and the mark keeps its size, so a long wrapping option never squeezes the icon. */}
            {arabic ? (
              <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optionArabic, { color: look.ink }]}>
                {option}
              </Text>
            ) : (
              <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optionText, { color: look.ink }]}>
                {option}
              </MixedText>
            )}
            {mark === 'right' || mark === 'wrong' ? (
              <View style={styles.optionMark}>
                <Icon name={mark === 'right' ? 'check' : 'close'} color={look.ink} size={18} />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Tap-the-word: each word of the sentence is a chip, read right to left, wrapping onto new lines. */
export function WordChips({ v, words }: { v: QuestionView; words: string[] }) {
  const j = useJariya();
  const locked = v.answered;
  return (
    <QuranCard caption={v.caption}>
      <View style={styles.chipRow}>
        {words.map((word, i) => {
          const mark = markFor(v, i);
          const look = answerLook(j, mark);
          const off = locked || mark === 'tried';
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={copy.grammarWordChip(i + 1, words.length, word)}
              accessibilityState={{ selected: mark === 'right' || mark === 'wrong', disabled: off }}
              accessibilityValue={answerValue(mark)}
              disabled={off}
              onPress={() => v.pick(i)}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: look.bg, borderColor: look.border },
                look.dim ? styles.dim : null,
                pressed && !off ? { backgroundColor: j.goldFaint } : null,
              ]}
            >
              <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipText, { color: look.ink }]}>
                {word}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </QuranCard>
  );
}

/** Build-a-sentence: the English on top, the learner's sentence in a dashed row, the unused words below. */
export function Builder({ v, english }: { v: QuestionView; english: string }) {
  const j = useJariya();
  const { answer, shuffled = [] } = v.question;
  if (answer.kind !== 'build') return null;
  const locked = v.answered;
  const n = shuffled.length;
  const done = v.wasRight || v.revealed;
  const rowBorder = v.answered ? (done ? j.right : j.error) : j.outline;
  return (
    <View style={styles.builder}>
      <QuranCard caption={v.caption}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.english, { color: j.ink }]}>
          “{english}”
        </Text>
      </QuranCard>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.smallLabel, { color: j.soft }]}>
        {copy.grammarBuildAnswer}
      </Text>
      <View
        testID="grammar-build-answer"
        style={[styles.answerRow, { borderColor: rowBorder, borderStyle: v.answered ? 'solid' : 'dashed' }]}
      >
        {answer.order.length === 0 ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.placeholder, { color: j.muted }]}>
            {copy.grammarBuildPlaceholder}
          </Text>
        ) : null}
        {answer.order.map((token, position) => (
          <Pressable
            key={`${token}-${position}`}
            accessibilityRole="button"
            accessibilityLabel={copy.grammarWordChipUsed(position + 1, answer.order.length, shuffled[token] ?? '')}
            accessibilityState={{ disabled: locked }}
            disabled={locked}
            onPress={() => {
              void haptics.select();
              v.unplace(position);
            }}
            style={[styles.chip, done ? { backgroundColor: j.right, borderColor: j.right } : { backgroundColor: j.buttonFill, borderColor: j.buttonFill }]}
          >
            <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipText, { color: done ? j.rightInk : j.buttonInk }]}>
              {shuffled[token]}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.chipRow}>
        {answer.pool.map((token) => (
          <Pressable
            key={token}
            accessibilityRole="button"
            accessibilityLabel={copy.grammarWordChip(token + 1, n, shuffled[token] ?? '')}
            accessibilityState={{ disabled: locked }}
            disabled={locked}
            onPress={() => {
              void haptics.select();
              v.place(token);
            }}
            style={({ pressed }) => [
              styles.chip,
              { borderColor: j.outline, backgroundColor: pressed ? j.goldFaint : j.card },
            ]}
          >
            <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipText, { color: j.ink }]}>
              {shuffled[token]}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Find-the-root: the word large in its card, then the "Root" label over the options. */
export function RootCard({ word, caption }: { word: string; caption: string | null }) {
  const j = useJariya();
  return (
    <View style={styles.body}>
      <QuranCard caption={caption} style={styles.rootCard}>
        <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rootWord, { color: j.ink }]}>
          {word}
        </Text>
      </QuranCard>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.smallLabel, { color: j.soft }]}>
        {copy.grammarRootLabel}
      </Text>
    </View>
  );
}

function Body({ v, item }: { v: QuestionView; item: GrammarItem }) {
  switch (item.type) {
    case 'multiple_choice':
      if (item.mushaf) {
        return (
          <>
            <MushafItemCard item={item} caption={v.caption} marked={[item.mushaf.marked]} />
            <Options v={v} />
          </>
        );
      }
      return (
        <>
          {item.arabic ? <SentenceCard arabic={item.arabic} caption={v.caption} /> : <Caption caption={v.caption} />}
          <Options v={v} />
        </>
      );
    case 'tap_mushaf': {
      // The words are the answers: the right one is framed once it is shown, the picked one as well.
      const a = v.question.answer;
      const marked =
        v.wasRight || v.revealed ? [item.answer + 1]
        : v.answered && a.kind === 'choice' && a.picked !== null ? [a.picked + 1]
        : [];
      return <MushafItemCard item={item} caption={v.caption} marked={marked} onPick={v.pick} locked={v.answered} />;
    }
    case 'choose_ending':
      return (
        <>
          <SentenceCard arabic={item.arabic} caption={v.caption} />
          <Options v={v} />
        </>
      );
    case 'find_root':
      return (
        <>
          <RootCard word={item.word} caption={v.caption} />
          <Options v={v} />
        </>
      );
    case 'tap_word':
      return <WordChips v={v} words={item.words} />;
    case 'build_sentence':
      return <Builder v={v} english={item.english} />;
  }
}

/** One question: the prompt, then the type's own body. Everything wraps; nothing has a fixed height. */
export function ItemBody({ v }: { v: QuestionView }) {
  const j = useJariya();
  const { item } = v.question;
  return (
    <View style={styles.body}>
      <MixedText accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.ink }]}>
        {item.prompt}
      </MixedText>
      <Body v={v} item={item} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16 },
  prompt: { fontFamily: 'Fraunces-SemiBold', fontSize: 22, lineHeight: 29 },
  sentenceCard: { paddingHorizontal: 18, paddingVertical: 14, gap: 8 },
  sentenceRow: { ...quranLtr, width: '100%', flexDirection: 'row-reverse', flexWrap: 'wrap', columnGap: 8, alignItems: 'stretch' },
  sentenceWord: { fontFamily: 'AmiriQuran', writingDirection: 'rtl', textAlign: 'right' },
  blank: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, paddingBottom: 14, minWidth: 64 },
  blankDash: { width: 8, height: 2, borderRadius: 1 },
  caption: { fontFamily: 'Inter-Medium', fontSize: 13, lineHeight: 18, textAlign: 'center' },
  options: { gap: 10 },
  option: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 18,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  optionText: { fontFamily: 'Inter-Regular', fontSize: 17, lineHeight: 23, textAlign: 'center', flex: 1 },
  optionMark: { flexShrink: 0 },
  dim: { opacity: 0.45 },
  placeholder: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 20, textAlign: 'center' },
  optionArabic: {
    fontFamily: 'AmiriQuran',
    fontSize: 24,
    lineHeight: arabicLineHeight(24),
    includeFontPadding: false,
    textAlignVertical: 'center',
    writingDirection: 'rtl',
    textAlign: 'center',
    flex: 1,
  },
  chipRow: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10 },
  chip: {
    minHeight: 52,
    minWidth: 52,
    maxWidth: '100%',
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontFamily: 'AmiriQuran', fontSize: 24, lineHeight: arabicLineHeight(24), includeFontPadding: false, textAlignVertical: 'center', writingDirection: 'rtl', textAlign: 'center' },
  rootCard: { alignItems: 'center' },
  rootWord: { fontFamily: 'AmiriQuran', fontSize: 40, lineHeight: 80, writingDirection: 'rtl', textAlign: 'center' },
  smallLabel: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  builder: { gap: 12 },
  english: { fontFamily: 'CrimsonPro-Regular', fontStyle: 'italic', fontSize: 18, lineHeight: 26 },
  answerRow: {
    minHeight: 64,
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 8,
    ...quranLtr,
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
});
