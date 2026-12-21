import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHifz, useSetAyahStatus } from '../../api/hifz';
import { useVerses } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { useHydrated } from '../../state/useHydrated';
import { Icon } from '../../ui/icons';
import { ActionButton } from '../../ui/primitives/ActionButton';
import type { AyahTally } from '../hifzTest/grade';
import { HifzTestSession, Loading, useReciteReady } from '../hifzTest/HifzTestSession';
import { TestSummary } from '../hifzTest/TestSummary';
import { useSubmitTest } from '../hifzTest/useSubmitTest';
import { useTestPassage } from '../hifzTest/useTestPassage';
import { DailyNextRun, DailyRunTicker } from './DailyRun';
import { ListenStep } from './ListenStep';
import { buildSteps, METHOD_SIZE, type MethodId } from './methods';
import { portionKey, useMethodProgress } from './methodProgress';
import { RepeatCounter } from './RepeatCounter';
import { splitIntoPortions } from './weekdayPlan';
import { useWeekdayPlan } from './weekdayPlanStore';

interface MethodSessionProps {
  learnerId: string;
  method: MethodId;
  chapter: number;
  /** Mushaf order, within one surah. */
  verseKeys: string[];
  /** Index of the weekday plan's portion this run is for; it is marked finished at the end. */
  planPortion?: number;
  /** The run belongs to today's Daily Portion: its ayat are counted, not added by hand. */
  daily?: boolean;
  onClose: () => void;
}

type Phase = 'ask' | 'steps' | 'summary' | 'done';

const ayahNumber = (key: string): number => Number(key.split(':')[1]);

/**
 * One portion walked through a memorization method: its steps in order, the place saved after every
 * tap so it can be picked up again, then a Hifz test of the portion. Nothing here scores the learner.
 */
export function MethodSession(props: MethodSessionProps) {
  const hydrated = useHydrated(useMethodProgress);
  const empty = props.verseKeys.length === 0;
  const { onClose } = props;
  useEffect(() => {
    if (empty) onClose();
  }, [empty, onClose]);
  if (empty) return null;
  // The saved place is read once, so it must be the stored one, not the empty store before it loads.
  // If the read never finishes the learner can still close the screen.
  if (!hydrated) return <LoadingFrame onClose={onClose} />;
  return <Session {...props} />;
}

/** The spinner with a close button, for a screen with no swipe-back. */
function LoadingFrame({ onClose }: { onClose: () => void }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={onClose} style={styles.close}>
          <Icon name="close" color={j.ink} size={22} />
        </Pressable>
        <View style={styles.title} />
        <View style={styles.close} />
      </View>
      <Loading />
    </View>
  );
}

function Session({ learnerId, method, chapter, verseKeys, planPortion, daily = false, onClose }: MethodSessionProps) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const keys = useMemo(() => verseKeys.slice(0, METHOD_SIZE[method]), [verseKeys, method]);
  const steps = useMemo(() => buildSteps(method, keys), [method, keys]);
  const key = portionKey(keys);

  // Where the learner stopped, read once; a saved step past the end (the steps changed) starts over.
  const [saved] = useState(() => {
    const at = useMethodProgress.getState().resume(learnerId, method, key);
    return at.step < steps.length ? at : { step: 0, count: 0 };
  });
  const [phase, setPhase] = useState<Phase>(saved.step > 0 || saved.count > 0 ? 'ask' : 'steps');
  const [index, setIndex] = useState(saved.step);
  const [count, setCount] = useState(saved.count);
  const [tallies, setTallies] = useState<AyahTally[] | null>(null);
  // How the test is taken; latched once the passage shows and never changed after, so it cannot remount mid-test.
  const [mode, setMode] = useState<'recite' | 'tap' | null>(null);
  const finished = useRef(false);
  const [markFailed, setMarkFailed] = useState(false);
  const [addFailed, setAddFailed] = useState(false);
  const [added, setAdded] = useState(false);

  const verses = useVerses(chapter);
  const progress = useHifz(learnerId);
  const setStatus = useSetAyahStatus(learnerId);
  const reciteReady = useReciteReady();
  // Mounted from the first screen to the last, and handed the tallies until the session closes:
  // the saving goes on while the summary and the finish are read.
  const submit = useSubmitTest(learnerId, tallies);

  const step = steps[index];
  const range = useMemo(
    () => ({ chapter, from: ayahNumber(keys[0]), to: ayahNumber(keys[keys.length - 1]) }),
    [chapter, keys],
  );
  const found = useTestPassage(phase === 'steps' && step?.kind === 'test' ? range : null);

  const save = (nextStep: number, nextCount: number) =>
    useMethodProgress.getState().setCount(learnerId, method, key, nextStep, nextCount);
  const goTo = (nextStep: number) => {
    setIndex(nextStep);
    setCount(0);
    save(nextStep, 0);
  };
  const tap = (n: number) => {
    setCount(n);
    save(index, n);
  };
  const startOver = () => {
    goTo(0);
    setPhase('steps');
  };

  // The portion counts as finished only once its test results are saved; until then the place is kept.
  useEffect(() => {
    if (phase !== 'done' || finished.current || submit.status !== 'saved') return;
    useMethodProgress.getState().finish(learnerId);
    // The link's index is trusted only if that portion of the saved plan is the one just walked.
    const plan = useWeekdayPlan.getState().byLearner[learnerId]?.plan;
    const portion = plan && planPortion !== undefined ? splitIntoPortions(plan)[planPortion] : undefined;
    if (portion && planPortion !== undefined && portionKey(portion.verseKeys) === key) {
      useWeekdayPlan.getState().finishPortion(learnerId, planPortion);
    }
    void haptics.complete();
    finished.current = true;
  }, [phase, submit.status, learnerId, planPortion, key]);
  // The test's mode is latched when its passage first shows, so a late "ready" answer cannot restart a test begun by tapping.
  const testPassage = phase === 'steps' && step?.kind === 'test' ? found.passage : undefined;
  if (testPassage && mode === null) setMode(reciteReady ? 'recite' : 'tap');
  const saving = tallies !== null && submit.status === 'saving';

  const learningKeys = useMemo(
    () => new Set((progress.data ?? []).filter((a) => a.status === 'learning').map((a) => a.verseKey)),
    [progress.data],
  );
  const markMemorized = (marked: string[]) => {
    const byKey = new Map((progress.data ?? []).map((a) => [a.verseKey, a]));
    const items = marked.flatMap((verseKey) => {
      const a = byKey.get(verseKey);
      return a ? [{ verseKey, juz: a.juz }] : [];
    });
    if (items.length === 0) return;
    setMarkFailed(false);
    setStatus.mutate({ status: 'memorized', items }, { onError: () => setMarkFailed(true) });
  };

  // Ayat with no status yet; one the learner already has (learning or memorized) is left as it is.
  const newKeys = useMemo(() => {
    const have = new Set((progress.data ?? []).filter((a) => a.status !== 'new').map((a) => a.verseKey));
    return keys.filter((k) => !have.has(k));
  }, [progress.data, keys]);
  // Without the learner's list (loading, failed, offline) we cannot know what is already learned.
  const canAdd = !daily && progress.data !== undefined && verses.data !== undefined;
  const addToMemorizing = () => {
    const juzOf = new Map((verses.data ?? []).map((v) => [v.verseKey, v.juzNumber]));
    // The server rejects juz outside 1-30; never post one we could not work out.
    const items = newKeys.flatMap((verseKey) => {
      const juz = juzOf.get(verseKey) ?? 0;
      return juz >= 1 ? [{ verseKey, juz }] : [];
    });
    if (items.length === 0) return;
    setAddFailed(false);
    setAdded(true);
    setStatus.mutate(
      { status: 'learning', items },
      {
        onError: () => {
          setAdded(false);
          setAddFailed(true);
        },
      },
    );
  };

  let body;
  if (phase === 'ask') {
    body = (
      <View style={styles.pad}>
        <ActionButton label={copy.methodResume} variant="filled" onPress={() => setPhase('steps')} />
        <ActionButton label={copy.methodStartOver} variant="tinted" onPress={startOver} />
      </View>
    );
  } else if (phase === 'steps' && step) {
    if (step.kind === 'listen') {
      body = (
        <View testID="method-step" style={styles.pad}>
          <ListenStep key={index} step={step} chapter={chapter} onNext={() => goTo(index + 1)} />
        </View>
      );
    } else if (step.kind === 'repeat') {
      body = (
        <View testID="method-step" style={styles.pad}>
          <RepeatCounter
            key={index}
            step={step}
            count={count}
            onCount={tap}
            onNext={() => goTo(index + 1)}
            verses={(verses.data ?? []).filter((v) => step.verseKeys.includes(v.verseKey))}
            failed={verses.isError}
          />
        </View>
      );
    } else if (found.status === 'error') {
      body = <ErrorCard error={new Error(copy.errorMemorize)} message={copy.errorMemorize} onRetry={found.retry} />;
    } else if (!found.passage || mode === null) {
      body = <Loading />;
    } else {
      body = (
        <View style={styles.pad}>
          <Text style={[styles.stage, { color: j.ink }]}>{copy.methodTestStage}</Text>
          {/* Says what it does: "Tap to show" read as a hint with nothing to tap. */}
          {mode === 'recite' ? (
            <ActionButton label={copy.methodTapNotRecite} variant="plain" onPress={() => setMode('tap')} />
          ) : null}
          <HifzTestSession
            key={mode}
            passage={found.passage}
            unit="word"
            reveal={mode}
            onDone={(done) => {
              setTallies(done);
              setPhase('summary');
            }}
          />
        </View>
      );
    }
  } else if (phase === 'summary') {
    body = (
      <View style={styles.pad}>
        <TestSummary
          tallies={tallies ?? []}
          submit={submit}
          learningKeys={learningKeys}
          onMarkMemorized={markMemorized}
          markFailed={markFailed}
          onDone={() => setPhase('done')}
        />
      </View>
    );
  } else {
    body = (
      <View style={styles.pad}>
        {submit.status === 'saved' ? (
          <Text accessibilityRole="header" style={[styles.stage, { color: j.ink }]}>
            {copy.methodDone}
          </Text>
        ) : null}
        {submit.status === 'failed' ? (
          <>
            <Text accessibilityLiveRegion="polite" style={[styles.note, { color: j.ink }]}>
              {copy.hifzTestSaveFailed}
            </Text>
            <ActionButton label={copy.retry} variant="tinted" onPress={submit.retry} />
          </>
        ) : submit.status !== 'saved' ? (
          <Text accessibilityLiveRegion="polite" style={[styles.note, { color: j.muted }]}>
            {submit.status === 'saving' ? copy.hifzTestSaving : copy.methodSaveLater}
          </Text>
        ) : null}
        {submit.status === 'saved' && canAdd && newKeys.length > 0 && !added ? (
          <ActionButton label={copy.methodAddToMemorizing} variant="tinted" onPress={addToMemorizing} />
        ) : null}
        {addFailed ? <Text style={[styles.note, { color: j.muted }]}>{copy.errorMemorize}</Text> : null}
        {daily && submit.status === 'saved' ? (
          <DailyNextRun learnerId={learnerId} method={method} currentKey={keys[0]} disabled={saving} />
        ) : null}
        <ActionButton label={copy.done} variant="filled" disabled={saving} onPress={onClose} />
      </View>
    );
  }

  const running = phase === 'steps' && step;
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.readerClose}
          accessibilityState={{ disabled: saving }}
          disabled={saving}
          onPress={onClose}
          style={styles.close}
        >
          <Icon name="close" color={saving ? j.muted : j.ink} size={22} />
        </Pressable>
        <Text accessibilityRole={running ? 'header' : undefined} style={[styles.title, { color: j.ink }]}>
          {running ? copy.methodStepOf(index + 1, steps.length) : ''}
        </Text>
        <View style={styles.close} />
      </View>
      {phase === 'summary' || phase === 'done' ? (
        <DailyRunTicker learnerId={learnerId} keys={keys} ready={submit.status === 'saved'} />
      ) : null}
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>{body}</ScrollView>
    </View>
  );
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
  pad: { paddingHorizontal: 20, gap: 12 },
  stage: { fontFamily: 'Inter-SemiBold', fontSize: 20, lineHeight: 28, textAlign: 'center' },
  note: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
