import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHifz, useHifzDue, useSetAyahStatus } from '../src/api/hifz';
import { useActiveLearnerId, useMe, useVerses } from '../src/api/queries';
import { copy } from '../src/copy';
import { useReciteReady, HifzTestSession } from '../src/features/hifzTest/HifzTestSession';
import type { AyahTally } from '../src/features/hifzTest/grade';
import { QuizSession } from '../src/features/hifzTest/QuizSession';
import { TestSetup, type TestChoice } from '../src/features/hifzTest/TestSetup';
import { TestSummary } from '../src/features/hifzTest/TestSummary';
import { TIMER_STEPS_MS } from '../src/features/hifzTest/useRevealTimer';
import { useSubmitTest } from '../src/features/hifzTest/useSubmitTest';
import { clampRange, useTestPassage } from '../src/features/hifzTest/useTestPassage';
import { MAX_PASSAGE_AYAT, pickPassage, type PassageRange } from '../src/features/recite/recitePassage';
import { useJariya } from '../src/theme/theme';
import { AccessibleText as Text } from '../src/ui/AccessibleText';
import { ErrorCard } from '../src/ui/ErrorCard';
import { Icon } from '../src/ui/icons';

const FIRST_SURAH = 1;
const LAST_SURAH = 114;

const wholeNumber = (v: string | string[] | undefined): number | null => {
  const text = Array.isArray(v) ? v[0] : v;
  const n = text === undefined || text.trim() === '' ? NaN : Number(text);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** The range named by `?chapter=&from=&to=`, or null when no usable surah is given. */
function rangeFromParams(params: Record<string, string | string[] | undefined>): PassageRange | null {
  const chapter = wholeNumber(params.chapter);
  if (chapter === null || chapter < FIRST_SURAH || chapter > LAST_SURAH) return null;
  const from = wholeNumber(params.from) ?? 1;
  return clampRange({ chapter, from, to: wholeNumber(params.to) ?? from + MAX_PASSAGE_AYAT - 1 });
}

function Frame({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={onClose} style={styles.close}>
          <Icon name="close" color={j.ink} size={22} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
          {copy.hifzTestTitle}
        </Text>
        <View style={styles.close} />
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>{children}</ScrollView>
    </View>
  );
}

function Loading() {
  const j = useJariya();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={copy.grammarLoading} style={styles.loading}>
      <ActivityIndicator color={j.soft} />
    </View>
  );
}

type Step = { name: 'setup' } | { name: 'run'; choice: TestChoice; run: number } | { name: 'summary'; tallies: AyahTally[] };

/** Test yourself: choose a passage, test it, see what to look at again. */
export default function HifzTestRoute() {
  const params = useLocalSearchParams<{ chapter?: string; from?: string; to?: string }>();
  const learnerId = useActiveLearnerId();
  const me = useMe();
  const progress = useHifz(learnerId);
  const due = useHifzDue(learnerId);
  const setStatus = useSetAyahStatus(learnerId);
  const reciteReady = useReciteReady();

  const [step, setStep] = useState<Step>({ name: 'setup' });
  const [runs, setRuns] = useState(0);

  const asked = useMemo(
    () => rangeFromParams(params),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params.chapter, params.from, params.to],
  );
  // Without a range in the link, the learner's own memorizing decides, as it does for Recite.
  const whoKnown = !!learnerId || !me.isLoading;
  const marksKnown = !learnerId || (progress.data !== undefined && due.data !== undefined);
  const picked = useMemo(
    () =>
      asked ?? (whoKnown && marksKnown
        ? clampRange(pickPassage(learnerId ? progress.data ?? [] : [], learnerId ? (due.data ?? []).map((a) => a.verseKey) : []))
        : null),
    [asked, whoKnown, marksKnown, learnerId, progress.data, due.data],
  );
  const marksFailed = !asked && !!learnerId && (progress.data === undefined ? progress.isError : due.data === undefined && due.isError);

  const chosen = step.name === 'run' ? step.choice : null;
  const found = useTestPassage(chosen ? chosen.range : null);
  // A quiz draws wrong choices from the whole surah (same query the passage used, so no extra request).
  const surah = useVerses(chosen && chosen.quiz !== 'none' ? chosen.range.chapter : 0);
  const surahAyat = useMemo(() => (surah.data ?? []).map((v) => ({ verseKey: v.verseKey, text: v.textUthmani })), [surah.data]);
  // Mounted from the first screen to the last: the saving goes on while the summary is read.
  const submit = useSubmitTest(learnerId, step.name === 'summary' ? step.tallies : null);

  const exit = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/memorize')), []);

  const learningKeys = useMemo(
    () => new Set((progress.data ?? []).filter((a) => a.status === 'learning').map((a) => a.verseKey)),
    [progress.data],
  );
  const markMemorized = (keys: string[]) => {
    const byKey = new Map((progress.data ?? []).map((a) => [a.verseKey, a]));
    const items = keys.flatMap((verseKey) => {
      const a = byKey.get(verseKey);
      return a ? [{ verseKey, juz: a.juz }] : [];
    });
    if (items.length > 0) setStatus.mutate({ status: 'memorized', items });
  };

  let body: ReactNode;
  if (step.name === 'setup') {
    if (marksFailed) {
      body = (
        <ErrorCard
          error={new Error(copy.errorMemorize)}
          message={copy.errorMemorize}
          onRetry={() => {
            if (progress.data === undefined) void progress.refetch();
            if (due.data === undefined) void due.refetch();
          }}
        />
      );
    } else if (!picked) {
      body = <Loading />;
    } else {
      body = (
        <View style={styles.pad}>
          <TestSetup
            key={picked.chapter}
            initial={{ range: picked, unit: 'word', reveal: 'tap', timerMs: TIMER_STEPS_MS.word[1], quiz: 'none' }}
            reciteReady={reciteReady}
            onBegin={(choice) => {
              setRuns((n) => n + 1);
              setStep({ name: 'run', choice, run: runs + 1 });
            }}
          />
        </View>
      );
    }
  } else if (step.name === 'run') {
    if (found.status === 'error') {
      body = <ErrorCard error={new Error(copy.errorMemorize)} message={copy.errorMemorize} onRetry={found.retry} />;
    } else if (!found.passage) {
      body = <Loading />;
    } else {
      const quiz = step.choice.quiz;
      body = (
        <View style={styles.pad}>
          {quiz === 'none' ? (
            <HifzTestSession
              key={step.run}
              passage={found.passage}
              unit={step.choice.unit}
              reveal={step.choice.reveal}
              timerMs={step.choice.timerMs}
              onDone={(tallies) => setStep({ name: 'summary', tallies })}
            />
          ) : (
            <QuizSession
              key={step.run}
              passage={found.passage}
              kind={quiz}
              surahAyat={surahAyat}
              reciteReady={reciteReady}
              onBack={() => setStep({ name: 'setup' })}
              onDone={(tallies) => setStep({ name: 'summary', tallies })}
            />
          )}
        </View>
      );
    }
  } else {
    body = (
      <View style={styles.pad}>
        <TestSummary
          tallies={step.tallies}
          submit={submit}
          learningKeys={learningKeys}
          onMarkMemorized={markMemorized}
          onDone={exit}
        />
      </View>
    );
  }

  return <Frame onClose={exit}>{body}</Frame>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    minHeight: 52,
  },
  close: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24, textAlign: 'center' },
  body: { gap: 16, paddingTop: 8 },
  pad: { paddingHorizontal: 20 },
  loading: { minHeight: 96, alignItems: 'center', justifyContent: 'center' },
});
