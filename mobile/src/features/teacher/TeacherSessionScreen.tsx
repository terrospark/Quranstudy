import { useQueries } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useActiveLearnerId, verseByKeyQuery } from '../../api/queries';
import { useCompleteTeacherSession, useTeacherSession, type TeacherSessionResult } from '../../api/teacher';
import type { Verse, Word } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { buildMeaningQuestion, lessonVerseKeys, mushafWord, quranFoundationGloss, type MeaningQuestion } from './ayahLesson';
import { MushafAyah } from './MushafAyah';

type Beat = 'encounter' | 'drill' | 'unlock' | 'done';

/**
 * The Ayah Lesson (ADR 0009). The server chooses which word to teach and in which ayat, and sends
 * only Mushaf references. Every letter, word and ayah drawn here is Quran Foundation's Uthmani text
 * in the printed Mushaf's own QCF V2 glyphs, every sound is its per-word recitation, and every
 * meaning is its word-by-word gloss. Nothing is typed, transliterated or re-spelled by the app.
 *
 * 1. Encounter: the ayat containing the word, read word by word (tap to hear and see a meaning).
 * 2. Check: pick the marked word's meaning among Quran Foundation glosses of nearby words.
 * 3. Read: the whole ayah again, now with the word known.
 * 4. Done: one result per word goes to the one Review queue.
 */
export function TeacherSessionScreen() {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const { data: response, isLoading, isError } = useTeacherSession(learnerId);
  const data = response?.session ?? null;
  const complete = useCompleteTeacherSession(learnerId);
  const [beat, setBeat] = useState<Beat>('encounter');
  const [drillIdx, setDrillIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [results, setResults] = useState<{ location: string; correct: boolean }[]>([]);
  const [outcome, setOutcome] = useState<TeacherSessionResult | 'ungraded' | null>(null);
  const [focus, setFocus] = useState<Word | null>(null);

  const verseKeys = useMemo(() => (data ? lessonVerseKeys(data) : []), [data]);
  const verseQueries = useQueries({ queries: verseKeys.map((k) => verseByKeyQuery(k)) });
  const versesReady = verseQueries.length > 0 && verseQueries.every((q) => q.data);
  const versesFailed = verseQueries.some((q) => q.isError);
  // The query results array is a new reference every render; rebuild only when data arrives.
  const arrived = verseQueries.map((q) => q.dataUpdatedAt).join(',');
  const verses = useMemo(() => {
    const map = new Map<string, Verse>();
    for (const q of verseQueries) if (q.data) map.set(q.data.verseKey, q.data);
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived]);

  // Only drills whose word and both distractors have distinct Quran Foundation glosses are asked.
  const questions = useMemo<MeaningQuestion[]>(
    () =>
      data && versesReady
        ? data.beats.drills.map((d) => buildMeaningQuestion(d, verses)).filter((q): q is MeaningQuestion => q !== null)
        : [],
    [data, versesReady, verses],
  );

  if (isLoading || (data && !versesReady && !versesFailed)) {
    return (
      <View style={[styles.center, { backgroundColor: j.bg }]}>
        <ActivityIndicator color={j.accent} />
      </View>
    );
  }

  if (isError || !data || versesFailed) {
    return (
      <View style={[styles.center, { backgroundColor: j.bg }]} testID="teacher-session-screen">
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.soft, textAlign: 'center' }}>
          {copy.stageDone}
        </Text>
        <Pressable style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]} onPress={() => router.replace('/learn')}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
            {copy.done}
          </Text>
        </Pressable>
      </View>
    );
  }

  const { encounter, unlockAyah } = data.beats;
  const highlight = encounter.ayahs.flatMap((a) => a.highlightLocations);
  const example = data.target.example ? mushafWord(verses, data.target.example.location) : undefined;
  const question = questions[drillIdx];

  const hear = (word: Word) => {
    setFocus(word);
    void haptics.select();
    if (word.audioUrl) void usePlayer.getState().playWord(word.audioUrl);
  };

  const finish = (graded: { location: string; correct: boolean }[]) => {
    setBeat('done');
    // A lesson with nothing checked is not a pass: nothing is sent and nothing enters Review.
    if (graded.length === 0) {
      setOutcome('ungraded');
      return;
    }
    complete.mutate(
      { targetNodeId: data.target.nodeId, verseKey: graded[0]!.location.split(':').slice(0, 2).join(':'), results: graded },
      { onSuccess: (r) => setOutcome(r) },
    );
  };

  const answer = (idx: number) => {
    if (!question || picked !== null) return;
    setPicked(idx);
    const correct = idx === question.answerIndex;
    void (correct ? haptics.success() : haptics.tick());
    setResults((prev) => [...prev, { location: question.location, correct }]);
  };

  const nextDrill = () => {
    setPicked(null);
    setFocus(null);
    if (drillIdx + 1 < questions.length) setDrillIdx((i) => i + 1);
    else setBeat('unlock');
  };

  const focusPanel = focus ? (
    <View style={[styles.focus, { borderColor: j.outline, backgroundColor: j.surface }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.gloss, { color: j.ink }]}>
        {quranFoundationGloss(focus) ?? '—'}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.verseRef, { color: j.muted }]}>
        {focus.location}
      </Text>
    </View>
  ) : null;

  return (
    <ScrollView
      style={{ backgroundColor: j.bg }}
      contentContainerStyle={styles.content}
      testID="teacher-session-screen"
    >
      <View style={styles.topBar}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.beatLabel, { color: j.goldText }]}>
          {beat === 'encounter'
            ? copy.teacherBeatEncounter
            : beat === 'drill'
              ? copy.teacherBeatDrill
              : beat === 'unlock'
                ? copy.teacherBeatUnlock
                : copy.teacherBeatImpact}
        </Text>
        <Pressable onPress={() => router.replace('/learn')} accessibilityRole="button" accessibilityLabel={copy.cancel}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted }}>
            {copy.cancel}
          </Text>
        </Pressable>
      </View>

      {beat === 'encounter' ? (
        <>
          {example ? (
            <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}>
              <MushafAyah
                verse={{ ...verses.get(data.target.example!.verseKey)!, words: [example] }}
                size={44}
                onWordPress={hear}
              />
            </View>
          ) : null}
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.soft }]}>
            {copy.teacherTapWordHint}
          </Text>
          {encounter.ayahs.map((a) => {
            const verse = verses.get(a.verseKey);
            if (!verse) return null;
            return (
              <View key={a.verseKey} style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}>
                <MushafAyah verse={verse} marked={highlight} onWordPress={hear} />
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.verseRef, { color: j.muted }]}>
                  {a.verseKey}
                </Text>
              </View>
            );
          })}
          {focusPanel}
          <Pressable
            style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
            onPress={() => {
              setFocus(null);
              if (questions.length > 0) setBeat('drill');
              else setBeat('unlock');
            }}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
              {copy.teacherNextSession}
            </Text>
          </Pressable>
        </>
      ) : null}

      {beat === 'drill' && question ? (
        <>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.soft }]}>
            {copy.teacherPickMeaning}
          </Text>
          <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}>
            <MushafAyah
              verse={verses.get(question.location.split(':').slice(0, 2).join(':'))!}
              marked={[question.location]}
              dimOthers
              onWordPress={(w) => {
                // During the check, tapping only plays the sound; the meaning would give the answer away.
                if (w.audioUrl) void usePlayer.getState().playWord(w.audioUrl);
              }}
            />
          </View>
          <View style={styles.options}>
            {question.options.map((opt, idx) => {
              const shown = picked !== null;
              const isAnswer = idx === question.answerIndex;
              const border = shown && isAnswer ? j.accent : shown && idx === picked ? j.muted : j.outline;
              return (
                <Pressable
                  key={opt.location}
                  accessibilityRole="button"
                  accessibilityState={{ selected: idx === picked, disabled: shown }}
                  onPress={() => answer(idx)}
                  style={[styles.optBtn, { borderColor: border, backgroundColor: j.card }]}
                >
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optText, { color: j.ink }]}>
                    {opt.gloss}
                  </Text>
                  {shown && (isAnswer || idx === picked) ? (
                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: isAnswer ? j.accent : j.muted }}>
                      {isAnswer ? copy.quizCorrect : copy.quizIncorrect}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {picked !== null ? (
            <Pressable style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]} onPress={nextDrill}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
                {copy.teacherNextSession}
              </Text>
            </Pressable>
          ) : null}
        </>
      ) : null}

      {beat === 'unlock' ? (
        <>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.soft }]}>
            {copy.teacherReadAyah}
          </Text>
          {unlockAyah && verses.get(unlockAyah.verseKey) ? (
            <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}>
              <MushafAyah verse={verses.get(unlockAyah.verseKey)!} marked={highlight} onWordPress={hear} />
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.verseRef, { color: j.muted }]}>
                {unlockAyah.verseKey}
              </Text>
            </View>
          ) : null}
          {focusPanel}
          <Pressable
            style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
            onPress={() => finish(results)}
            disabled={complete.isPending}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
              {copy.stageDone}
            </Text>
          </Pressable>
        </>
      ) : null}

      {beat === 'done' ? (
        <>
          <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}>
            {outcome === 'ungraded' ? (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.soft }]}>
                {copy.teacherNothingGraded}
              </Text>
            ) : outcome ? (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.impactNum, { color: j.ink }]}>
                {copy.teacherScore(outcome.correct, outcome.total)}
              </Text>
            ) : (
              <ActivityIndicator color={j.accent} />
            )}
          </View>
          <Pressable style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]} onPress={() => router.replace('/learn')}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
              {copy.done}
            </Text>
          </Pressable>
        </>
      ) : null}

      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.source, { color: j.muted }]}>
        {copy.teacherMeaningSource}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  content: { padding: 20, gap: 16, paddingBottom: 48 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  beatLabel: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  hint: { fontSize: 15, lineHeight: 22 },
  focus: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  gloss: { fontSize: 17, fontWeight: '600' },
  verseRef: { fontSize: 12, textAlign: 'center' },
  options: { gap: 10 },
  optBtn: { borderWidth: 1.5, borderRadius: 12, padding: 14, gap: 4 },
  optText: { fontSize: 16 },
  primaryBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  btnText: { fontSize: 16, fontWeight: '700' },
  impactNum: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  source: { fontSize: 11, textAlign: 'center', marginTop: 8 },
});
