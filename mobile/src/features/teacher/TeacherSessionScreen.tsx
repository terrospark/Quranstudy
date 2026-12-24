import { lessonCheckpointKey } from './journeyRoute';
import { useQueries } from '@tanstack/react-query';
import { router } from '../../navigation/router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useActiveLearnerId, verseByKeyQuery } from '../../api/queries';
import {
  useAyahDone,
  useAyahSession,
  useCompleteTeacherSession,
  useSlate,
  useTeacherSession,
  type TeacherSessionResult,
} from '../../api/teacher';
import type { Verse, Word } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { buildMeaningQuestion, buildRenderBack, lessonVerseKeys, mushafWord, quranFoundationGloss, turned, type MeaningQuestion } from './ayahLesson';
import { AlloBoard, AlloLines } from './Allo';
import { MushafAyah } from './MushafAyah';
import { ReadBack } from './ReadBack';
import { ErrorCard } from '../../ui/ErrorCard';
import { ayahSetLine } from '../fatihah/prayerSurahs';
import { freshCheckpoint, missedOf, resumeStep, useLessonProgress } from './lessonProgress';

type Beat = 'encounter' | 'drill' | 'unlock' | 'readBack' | 'done';

const STEP: Record<Beat, number | null> = { encounter: 1, drill: 2, unlock: 3, readBack: 4, done: null };

/**
 * The Ayah Lesson (ADR 0009). The server chooses which word to teach and in which ayat, and sends
 * only Mushaf references. Every letter, word and ayah drawn here is Quran Foundation's Uthmani text
 * in the printed Mushaf's own QCF V2 glyphs, every sound is its per-word recitation, and every
 * meaning is its word-by-word gloss. Nothing is typed, transliterated or re-spelled by the app.
 *
 * 1. Encounter: the ayat containing the word, read word by word (tap to hear and see a meaning).
 * 2. Check: pick the marked word's meaning among Quran Foundation glosses of nearby words. A
 *    missed word is asked again until it is known; only the first answer is graded.
 * 3. Listen: the Malam reads the whole ayah word by word, each word's own audio and meaning.
 * 4. Read it back: the Learner gives each word's meaning in order; the ayah goes on their slate.
 * 5. Done: one result per checked word goes to the one Review queue. Reading back is not graded
 *    into Review; it only writes the slate.
 *
 * Given `verseKey` (an ayah of Al-Fātiḥah or of a prayer surah), it is that ayah's lesson in the journey: the
 * word taught comes from that ayah, the Malam reads that ayah, and reading it back dyes the ayah
 * into the Learner's page. When the Learner already knows every word of it, the lesson starts at
 * the Malam's reading, and nothing is graded.
 */
export function TeacherSessionScreen({ verseKey = null }: { verseKey?: string | null } = {}) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useActiveLearnerId();
  const journey = verseKey !== null;
  // An ayah's lesson ends on the page it lights up, whether that screen is open underneath or not.
  const leaveLesson = () => (journey ? router.dismissTo('/practice/fatihah' as never) : router.replace('/learn'));
  const auto = useTeacherSession(journey ? null : learnerId);
  const ayahQuery = useAyahSession(journey ? learnerId : null, verseKey);
  const sessionQuery = journey ? ayahQuery : auto;
  const { data: response, isLoading, isError } = sessionQuery;
  const data = response?.session ?? null;
  // In the journey a lesson with no new word is still a lesson: the Malam reads, the Learner reads back.
  const readOnly = journey && response !== undefined && data === null;
  const complete = useCompleteTeacherSession(learnerId);
  const ayahDone = useAyahDone(learnerId);
  const [beat, setBeat] = useState<Beat>('encounter');
  const finished = useRef(false);
  const [drillIdx, setDrillIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [results, setResults] = useState<{ location: string; correct: boolean }[]>([]);
  // Missed words still to be asked again, and how often one has been: null during the first pass.
  const [pending, setPending] = useState<string[] | null>(null);
  const [turns, setTurns] = useState(1);
  const [outcome, setOutcome] = useState<TeacherSessionResult | 'ungraded' | null>(null);
  const [focus, setFocus] = useState<Word | null>(null);
  const [failed, setFailed] = useState(false);
  const [malamIdx, setMalamIdx] = useState(-1);
  const [readBackSlips, setReadBackSlips] = useState<number | null>(null);
  const slate = useSlate(learnerId);

  const verseKeys = useMemo(
    () => (data ? lessonVerseKeys(data) : readOnly && verseKey ? [verseKey] : []),
    [data, readOnly, verseKey],
  );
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

  const unlockKey = data?.beats.unlockAyah?.verseKey ?? (readOnly ? verseKey : null);
  const unlockVerse = unlockKey ? verses.get(unlockKey) : undefined;
  const readBack = useMemo(() => (unlockVerse ? buildRenderBack(unlockVerse) : null), [unlockVerse]);
  // Grammar is taught on the Arabic Ladder only (ADR 0018): the lesson has no Look step.
  const steps = 4;
  const malamWords = useMemo(() => (unlockVerse ? unlockVerse.words.filter((w) => w.charType !== 'end') : []), [unlockVerse]);
  // The Malam's fassara on the allo: one line per word that has a Quran Foundation meaning.
  const malamLines = useMemo(
    () =>
      malamWords.flatMap((w, i) => {
        const gloss = quranFoundationGloss(w);
        return gloss ? [{ key: w.location, gloss, index: i }] : [];
      }),
    [malamWords],
  );

  // H9: where this lesson stood is kept on the device, per Learner and lesson, until it is done.
  const checkpointKey = learnerId && (data || readOnly) && versesReady ? lessonCheckpointKey(learnerId, verseKey) : null;
  const signature = data ? `${data.target.nodeId}|${unlockKey ?? ''}` : `read|${unlockKey ?? ''}`;
  // Restored while rendering, once per lesson, so the first frame already shows the saved step.
  const [restoredKey, setRestoredKey] = useState<string | null>(null);
  if (checkpointKey && restoredKey !== checkpointKey) {
    setRestoredKey(checkpointKey);
    const saved = freshCheckpoint(useLessonProgress.getState().checkpoints[checkpointKey], signature);
    if (saved) {
      // A step that no longer exists (a check with fewer questions, an ayah too long to read back) resumes at the Malam.
      const step = resumeStep(saved, questions.length, Boolean(readBack));
      const again = step.pending?.filter((l) => questions.some((q) => q.location === l));
      setBeat(again?.length === 0 ? 'unlock' : step.beat);
      setPending(again?.length ? again : null);
      setDrillIdx(step.drillIdx);
      setResults(saved.results);
      setMalamIdx(saved.malamIdx);
    } else if (readOnly) {
      setBeat('unlock');
    }
  }
  useEffect(() => {
    if (!checkpointKey || restoredKey !== checkpointKey || beat === 'done') return;
    useLessonProgress.getState().saveCheckpoint(checkpointKey, {
      signature,
      beat,
      drillIdx,
      results,
      ...(pending ? { pending } : null),
      malamIdx,
      savedAt: Date.now(),
    });
  }, [checkpointKey, restoredKey, signature, beat, drillIdx, results, pending, malamIdx]);

  if (isLoading || ((data || readOnly) && !versesReady && !versesFailed)) {
    return (
      <View style={[styles.center, { backgroundColor: j.bg }]}>
        <ActivityIndicator color={j.accent} />
      </View>
    );
  }

  // A lesson that could not load says so and offers another try; it never looks like a finished one.
  if (isError || versesFailed) {
    const error = sessionQuery.error ?? verseQueries.find((q) => q.isError)?.error ?? new Error(copy.fatihahPageUnavailable);
    return (
      <View style={[styles.center, { backgroundColor: j.bg }]} testID="teacher-session-failed">
        <ErrorCard
          error={error}
          onRetry={() => {
            if (isError) void sessionQuery.refetch();
            for (const q of verseQueries) if (q.isError) void q.refetch();
          }}
        />
        <Pressable onPress={leaveLesson} accessibilityRole="button" hitSlop={12} style={styles.leave}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.soft }}>
            {copy.cancel}
          </Text>
        </Pressable>
      </View>
    );
  }

  if (!data && !readOnly) {
    return (
      <View style={[styles.center, { backgroundColor: j.bg }]} testID="teacher-session-screen">
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.soft, textAlign: 'center' }}>
          {copy.stageDone}
        </Text>
        <Pressable style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]} onPress={leaveLesson}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
            {copy.done}
          </Text>
        </Pressable>
      </View>
    );
  }

  const encounter = data?.beats.encounter ?? { ayahs: [] };
  const highlight = encounter.ayahs.flatMap((a) => a.highlightLocations);
  const example = data?.target.example ? mushafWord(verses, data.target.example.location) : undefined;
  const missedAgain = pending ? questions.find((q) => q.location === pending[0]) : undefined;
  const question = pending ? missedAgain && turned(missedAgain, turns) : questions[drillIdx];

  const hear = (word: Word) => {
    setFocus(word);
    void haptics.select();
    if (word.audioUrl) void usePlayer.getState().playWord(word.audioUrl);
  };

  const finish = (graded: { location: string; correct: boolean }[]) => {
    // A double tap on the last button must not send the lesson twice.
    if (finished.current) return;
    finished.current = true;
    setBeat('done');
    if (checkpointKey) useLessonProgress.getState().clearCheckpoint(checkpointKey);
    // In the journey, sitting through the ayah and reading it back is what dyes it into the page.
    if (journey && verseKey && !ayahDone.isPending && !ayahDone.isSuccess) ayahDone.mutate(verseKey);
    // A lesson with nothing checked is not a pass: nothing is sent and nothing enters Review.
    if (graded.length === 0 || !data) {
      setOutcome('ungraded');
      return;
    }
    complete.mutate(
      { targetNodeId: data.target.nodeId, verseKey: graded[0]!.location.split(':').slice(0, 2).join(':'), results: graded },
      { onSuccess: (r) => setOutcome(r), onError: () => setFailed(true) },
    );
  };

  const answer = (idx: number) => {
    if (!question || picked !== null) return;
    setPicked(idx);
    const correct = idx === question.answerIndex;
    void (correct ? haptics.success() : haptics.tick());
    // Only the first answer to a word is graded; asking again is for learning it.
    if (!pending) setResults((prev) => [...prev, { location: question.location, correct }]);
  };

  const nextDrill = () => {
    const known = question !== undefined && picked === question.answerIndex;
    setPicked(null);
    setFocus(null);
    if (!pending && drillIdx + 1 < questions.length) {
      setDrillIdx((i) => i + 1);
      return;
    }
    // Every missed word comes back, with its meanings in other places, until it is known.
    const left = pending ? (known ? pending.slice(1) : [...pending.slice(1), pending[0]!]) : missedOf(results);
    if (pending) setTurns((t) => t + 1);
    setPending(left.length > 0 ? left : null);
    if (left.length === 0) setBeat('unlock');
  };

  // The allo under the book: the meaning of the word just heard, written in the Malam's ink.
  const focusAllo = (
    <AlloBoard testID="teacher-focus-allo">
      <AlloLines lines={[{ key: focus?.location ?? 'blank', text: focus ? quranFoundationGloss(focus) ?? '—' : null, current: !focus }]} />
    </AlloBoard>
  );

  const step = STEP[beat];

  return (
    <ScrollView
      style={{ backgroundColor: j.bg }}
      // Keep the step header and Cancel clear of the status bar and notch.
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 48 }]}
      testID="teacher-session-screen"
    >
      <View style={styles.topBar}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.beatLabel, styles.shrink, { color: j.goldText }]}>
          {beat === 'encounter'
            ? copy.teacherBeatEncounter
            : beat === 'drill'
              ? copy.teacherBeatDrill
              : beat === 'unlock' || beat === 'readBack'
                ? copy.teacherBeatUnlock
                : copy.teacherBeatImpact}
        </Text>
        {step !== null ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.step, { color: j.muted }]} testID="teacher-step">
            {copy.teacherStep(step, steps)}
          </Text>
        ) : null}
        <Pressable onPress={leaveLesson} accessibilityRole="button" accessibilityLabel={copy.cancel} hitSlop={12}>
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
                verse={{ ...verses.get(data!.target.example!.verseKey)!, words: [example] }}
                size={44}
                speakGloss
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
                <MushafAyah verse={verse} marked={highlight} speakGloss onWordPress={hear} />
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.verseRef, { color: j.muted }]}>
                  {a.verseKey}
                </Text>
              </View>
            );
          })}
          {focusAllo}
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
          {pending ? (
            <Text testID="teacher-again" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.goldText }]}>
              {copy.routeAgain}
            </Text>
          ) : null}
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
            {malamWords.length > 0 ? copy.teacherMalamHint : copy.teacherReadAyah}
          </Text>
          {unlockVerse ? (
            <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}>
              <MushafAyah
                verse={unlockVerse}
                marked={malamIdx >= 0 && malamWords[malamIdx] ? [malamWords[malamIdx]!.location] : highlight}
                onWordPress={(w) => {
                  // The echo: tapping a word replays its recitation; its meaning is already on the allo.
                  if (w.audioUrl) void usePlayer.getState().playWord(w.audioUrl);
                }}
              />
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.verseRef, { color: j.muted }]}>
                {unlockVerse.verseKey}
              </Text>
            </View>
          ) : null}
          {malamLines.length > 0 ? (
            <AlloBoard testID="malam-allo">
              <AlloLines
                lines={malamLines.map((l) => ({
                  key: l.key,
                  text: l.index <= malamIdx ? l.gloss : null,
                  current: malamIdx >= 0 && malamWords[malamIdx]?.location === l.key,
                }))}
              />
            </AlloBoard>
          ) : null}
          {malamIdx + 1 < malamWords.length ? (
            <Pressable
              style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
              onPress={() => {
                const next = malamIdx + 1;
                const word = malamWords[next]!;
                setMalamIdx(next);
                void haptics.select();
                if (word.audioUrl) void usePlayer.getState().playWord(word.audioUrl);
                const gloss = quranFoundationGloss(word);
                // Numbered as the allo numbers its lines: only words with a meaning have one.
                const line = malamLines.findIndex((l) => l.key === word.location);
                if (gloss && line >= 0) AccessibilityInfo.announceForAccessibility(copy.teacherWordOf(line + 1, malamLines.length, gloss));
              }}
              testID="malam-next-word"
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
                {malamIdx < 0 ? copy.teacherNextWord : copy.teacherMalamNext}
              </Text>
            </Pressable>
          ) : readBack ? (
            <Pressable
              style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
              onPress={() => {
                setFocus(null);
                setBeat('readBack');
              }}
              testID="start-read-back"
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
                {copy.teacherReadBack}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
              onPress={() => finish(results)}
              disabled={complete.isPending}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
                {copy.stageDone}
              </Text>
            </Pressable>
          )}
        </>
      ) : null}

      {beat === 'readBack' && unlockVerse && readBack ? (
        <>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.soft }]}>
            {copy.teacherReadBackHint}
          </Text>
          <ReadBack
            verse={unlockVerse}
            readBack={readBack}
            progressKey={`${learnerId ?? 'none'}:lesson`}
            onDone={({ slips }) => {
              setReadBackSlips(slips);
              slate.mutate({ verseKey: unlockVerse.verseKey, kind: 'write', clean: slips === 0 });
              finish(results);
            }}
          />
        </>
      ) : null}

      {beat === 'done' ? (
        <>
          {journey && verseKey && ayahDone.isError ? (
            <ErrorCard error={ayahDone.error} onRetry={() => ayahDone.mutate(verseKey)} />
          ) : null}
          {journey && verseKey && ayahDone.isSuccess ? (
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.beatLabel, { color: j.goldText, textAlign: 'center' }]}
              testID="journey-ayah-set"
            >
              {ayahSetLine(verseKey)}
            </Text>
          ) : null}
          {readBackSlips !== null && readBack ? (
            <View style={styles.written} testID="teacher-slate-written">
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.beatLabel, { color: j.goldText, textAlign: 'center' }]}>
                {copy.teacherSlateWritten}
              </Text>
              <View style={styles.leaning}>
                <AlloBoard>
                  <AlloLines lines={readBack.slots.map((sl) => ({ key: sl.location, text: sl.gloss }))} />
                </AlloBoard>
              </View>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.soft, textAlign: 'center' }]}>
                {copy.teacherReadBackDone}
              </Text>
            </View>
          ) : null}
          <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}>
            {failed ? (
              <ErrorCard error={complete.error ?? new Error(copy.stageDone)} onRetry={() => { setFailed(false); finished.current = false; finish(results); }} />
            ) : outcome === 'ungraded' ? (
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
          <Pressable style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]} onPress={leaveLesson}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
              {copy.done}
            </Text>
          </Pressable>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  content: { padding: 20, gap: 16, paddingBottom: 48 },
  leave: { minHeight: 44, justifyContent: 'center' },
  topBar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  shrink: { flexShrink: 1 },
  step: { fontSize: 12, textAlign: 'center' },
  written: { gap: 12 },
  // The written allo leans back, as a slate is stood against the wall when the lesson is over.
  leaning: { transform: [{ rotate: '-1.5deg' }], marginHorizontal: 6 },
  beatLabel: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  hint: { fontSize: 15, lineHeight: 22 },
  verseRef: { fontSize: 12, textAlign: 'center' },
  options: { gap: 10 },
  optBtn: { borderWidth: 1.5, borderRadius: 12, padding: 14, gap: 4 },
  optText: { fontSize: 16 },
  primaryBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  btnText: { fontSize: 16, fontWeight: '700' },
  impactNum: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
});
