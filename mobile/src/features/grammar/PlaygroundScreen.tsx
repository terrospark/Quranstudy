import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGrammarPlayground } from '../../api/grammar';
import { useChapters } from '../../api/queries';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { Shimmer } from '../../ui/Shimmer';
import { MixedText } from './MixedText';

interface Props {
  initialChapter?: number;
  initialVerse?: number;
  startInQuiz?: boolean;
  onClose: () => void;
}

/**
 * 3-step free-play Ayah Grammar Playground (Select Ayah -> Quiz -> Results).
 * Never writes to FSRS-6 Review so Learners can explore any verse freely.
 */
export function PlaygroundScreen({ initialChapter = 1, initialVerse = 2, startInQuiz = false, onClose }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const chapters = useChapters();
  const [step, setStep] = useState<'select' | 'quiz' | 'results'>(startInQuiz ? 'quiz' : 'select');
  const [chapter, setChapter] = useState(initialChapter);
  const [verseText, setVerseText] = useState(String(initialVerse));
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);

  const verse = Math.max(1, Number.parseInt(verseText, 10) || 1);
  const quiz = useGrammarPlayground(chapter, verse, step === 'quiz');
  const activeChapter = chapters.data?.find((c) => c.id === chapter);

  const header = (title: string) => (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={onClose} style={styles.closeBtn}>
        <Icon name="close" color={j.ink} size={20} />
      </Pressable>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.headerTitle, { color: j.soft }]}>
        {title}
      </Text>
      <View style={styles.closeBtn} />
    </View>
  );

  if (step === 'select') {
    return (
      <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
        {header('Ayah Grammar Playground')}
        <ScrollView contentContainerStyle={styles.body}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heading, { color: j.ink }]}>
            1. Select an Ayah
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sub, { color: j.soft }]}>
            Free-play practice on any verse — never affects your FSRS review queue.
          </Text>
          <Card style={styles.card}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.accent }]}>
              Surah
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.surahRow}>
              {(chapters.data ?? []).slice(0, 30).map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => setChapter(c.id)}
                  style={[
                    styles.surahPill,
                    { borderColor: chapter === c.id ? j.accent : j.outline, backgroundColor: chapter === c.id ? j.goldFaint : 'transparent' },
                  ]}
                >
                  <Text style={{ fontFamily: 'Inter-Medium', fontSize: 13, color: j.ink }}>{`${c.id}. ${c.nameSimple}`}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.accent }]}>
              {`Ayah (1–${activeChapter?.versesCount ?? 286})`}
            </Text>
            <TextInput
              keyboardType="number-pad"
              value={verseText}
              onChangeText={setVerseText}
              style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
            />
          </Card>
          <ActionButton
            label="Start Quiz"
            variant="filled"
            tone="teal"
            onPress={() => {
              setIndex(0);
              setPicked(null);
              setScore(0);
              setStep('quiz');
            }}
          />
        </ScrollView>
      </View>
    );
  }

  if (step === 'quiz') {
    if (quiz.isLoading) {
      return (
        <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
          {header(`${chapter}:${verse}`)}
          <View style={styles.body}>
            <Shimmer width="100%" height={120} radius={16} />
          </View>
        </View>
      );
    }
    if (quiz.error) {
      return (
        <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
          {header(`${chapter}:${verse}`)}
          <View style={styles.center}>
            <Text style={[styles.sub, { color: j.soft }]}>{copy.grammarLoadError}</Text>
            <ActionButton label={copy.grammarRetry} variant="filled" onPress={() => void quiz.refetch()} />
            <ActionButton label="Pick another Ayah" variant="outline" onPress={() => setStep('select')} />
          </View>
        </View>
      );
    }
    const questions = quiz.data?.questions ?? [];
    const q = questions[index];
    if (!q) {
      return (
        <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
          {header(`${chapter}:${verse}`)}
          <View style={styles.center}>
            <Text style={[styles.sub, { color: j.soft }]}>No corpus questions found for this ayah.</Text>
            <ActionButton label="Pick another Ayah" variant="outline" onPress={() => setStep('select')} />
          </View>
        </View>
      );
    }
    const answered = picked !== null;
    const isRight = picked === q.answer;
    return (
      <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
        {header(`${chapter}:${verse} · ${index + 1} of ${questions.length}`)}
        <ScrollView contentContainerStyle={styles.body}>
          <MixedText style={[styles.heading, { color: j.ink }]}>{q.prompt}</MixedText>
          <Card style={styles.arabicCard}>
            <Text {...arabicA11y} style={[styles.arabicWord, { color: j.ink }]}>{q.arabic}</Text>
          </Card>
          <View style={{ gap: 10 }}>
            {q.options.map((opt, i) => {
              const mark = answered ? (i === q.answer ? 'right' : i === picked ? 'wrong' : null) : null;
              return (
                <Pressable
                  key={i}
                  disabled={answered}
                  onPress={() => {
                    setPicked(i);
                    if (i === q.answer) setScore((s) => s + 1);
                  }}
                  style={[
                    styles.option,
                    {
                      borderColor: mark === 'right' ? j.chipOn : mark === 'wrong' ? j.error : j.outline,
                      backgroundColor: mark === 'right' ? j.chipOn : 'transparent',
                    },
                  ]}
                >
                  <Text style={{ fontFamily: 'Inter-Medium', fontSize: 16, color: mark === 'right' ? j.buttonInk : mark === 'wrong' ? j.error : j.ink }}>
                    {opt}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {answered ? (
            <Card style={styles.card}>
              <Text style={[styles.label, { color: isRight ? j.chipOn : j.error }]}>
                {isRight ? copy.grammarRight : copy.grammarWrong}
              </Text>
              <MixedText style={[styles.sub, { color: j.ink }]}>{q.explanation}</MixedText>
            </Card>
          ) : null}
          <ActionButton
            label={index + 1 < questions.length ? copy.grammarNextQuestion : 'See Results'}
            variant={answered ? 'filled' : 'outline'}
            tone={answered ? 'teal' : undefined}
            disabled={!answered}
            onPress={() => {
              setPicked(null);
              if (index + 1 < questions.length) setIndex((i) => i + 1);
              else setStep('results');
            }}
          />
        </ScrollView>
      </View>
    );
  }

  const total = quiz.data?.questions.length ?? 0;
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      {header('Playground Results')}
      <View style={styles.center}>
        <Text style={[styles.heading, { color: j.ink }]}>{`${score} of ${total} on ${chapter}:${verse}`}</Text>
        <ActionButton label="Try another Ayah" variant="filled" tone="teal" onPress={() => setStep('select')} />
        <ActionButton label={copy.done} variant="outline" onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  body: { padding: 20, gap: 16 },
  heading: { fontFamily: 'Fraunces-SemiBold', fontSize: 22 },
  sub: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
  card: { padding: 16, gap: 10 },
  label: { fontFamily: 'Inter-SemiBold', fontSize: 12, textTransform: 'uppercase' },
  surahRow: { gap: 8 },
  surahPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  arabicCard: { padding: 20, alignItems: 'center' },
  arabicWord: { fontFamily: 'AmiriQuran', fontSize: 36, lineHeight: 64, writingDirection: 'rtl' },
  option: { minHeight: 52, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 14 },
});
