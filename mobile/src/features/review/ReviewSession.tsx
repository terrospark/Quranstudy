import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { confirmAction } from '../../platform/confirm';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Animated, { FadeIn, SlideInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dueKey, summaryKey, useHifzDue, useReview } from '../../api/hifz';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { FADE_MS, springs } from '../../theme/motion';
import { useJariya } from '../../theme/theme';
import { useA11y } from '../../ui/a11y';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon } from '../../ui/icons';
import { Shimmer } from '../../ui/Shimmer';
import { ReviewCard } from './ReviewCard';
import { ReviewSummary } from './ReviewSummary';
import { EmptyState } from '../../ui/EmptyState';
import { goodCount, initialReviewState, resultsInOrder, reviewReducer, type ReviewResult } from './session';
import { reviewText } from './reviewText';

interface ReviewSessionProps {
  learnerId: string | null;
  /** Leaves the screen. */
  onExit: () => void;
  /** The review ran to its end (its summary's Done); defaults to `onExit`. Closing early is only `onExit`. */
  onFinish?: () => void;
  /** Shown under the header, e.g. the daily session's bar. */
  banner?: ReactNode;
}

/** Refreshes what the session changed, then leaves. */
function useLeave(learnerId: string | null, onExit: () => void) {
  const qc = useQueryClient();
  return useCallback(() => {
    void qc.invalidateQueries({ queryKey: dueKey(learnerId) });
    void qc.invalidateQueries({ queryKey: ['reviews-due', learnerId] });
    void qc.invalidateQueries({ queryKey: summaryKey(learnerId) });
    onExit();
  }, [qc, learnerId, onExit]);
}

/**
 * A focused review of today's due ayat. The queue is taken once from the due list,
 * so refetches after each answer never reshuffle or shrink the session in progress.
 */
export function ReviewSession({ learnerId, onExit, onFinish, banner }: ReviewSessionProps) {
  const due = useHifzDue(learnerId);
  const leave = useLeave(learnerId, onExit);
  const finish = useLeave(learnerId, onFinish ?? onExit);
  // A focused session: recitation must not play over it (or give the answer away).
  // Paused rather than stopped, so the mini player can resume the surah afterwards.
  useEffect(() => {
    usePlayer.getState().pause();
  }, []);
  const [queue, setQueue] = useState<string[] | null>(null);
  // Wait for the mount refetch so a stale cached list is not snapshotted.
  if (queue === null && due.data && !due.isFetching) setQueue(due.data.map((a) => a.verseKey));

  if (queue) return <ActiveSession learnerId={learnerId} queue={queue} onLeave={leave} onFinish={finish} banner={banner} />;

  let body: ReactNode;
  if (due.error && !due.data) {
    body = <ErrorCard error={due.error} message={copy.errorReview} onRetry={() => void due.refetch()} />;
  } else {
    body = (
      <View accessible accessibilityLabel={copy.grammarLoading} style={styles.pad}>
        <Shimmer width="100%" height={260} radius={20} />
      </View>
    );
  }
  return (
    <Frame onClose={leave} position={null} banner={banner}>
      {body}
    </Frame>
  );
}

interface ActiveSessionProps {
  learnerId: string | null;
  queue: string[];
  onLeave: () => void;
  onFinish: () => void;
  banner?: ReactNode;
}

function ActiveSession({ learnerId, queue, onLeave, onFinish, banner }: ActiveSessionProps) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const [state, dispatch] = useReducer(reviewReducer, queue, initialReviewState);
  const review = useReview(learnerId);
  // Guards double taps that land before the next render sees `pending`.
  const posting = useRef(false);

  const post = (key: string, result: ReviewResult) => {
    posting.current = true;
    review.mutate(
      { verseKey: key, good: result === 'good' },
      {
        onSuccess: () => {
          void haptics.tick();
          dispatch({ type: 'answerOk', key });
        },
        onError: () => {
          void haptics.warn();
          dispatch({ type: 'answerFail', key });
        },
        onSettled: () => {
          posting.current = false;
        },
      },
    );
  };

  const current = state.queue[state.index];
  const total = state.queue.length;
  const busy = state.pending !== null;

  const onAnswer = (result: ReviewResult) => {
    if (posting.current || !state.revealed || busy || state.failed) return;
    dispatch({ type: 'answer', key: current, result });
    post(current, result);
  };

  const onRetry = () => {
    const key = state.failed;
    if (posting.current || !key) return;
    dispatch({ type: 'retry' });
    post(key, state.answered[key]);
  };

  const onReveal = () => {
    void haptics.reveal();
    dispatch({ type: 'reveal' });
  };

  const requestClose = useCallback(() => {
    if (state.done) {
      onLeave();
      return;
    }
    confirmAction({
      title: copy.reviewEndTitle,
      body: copy.reviewEndBody,
      cancel: copy.reviewKeepGoing,
      confirm: copy.reviewEnd,
      destructive: true,
      onConfirm: () => {
        dispatch({ type: 'close' });
        onLeave();
      },
    });
  }, [state.done, onLeave]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      requestClose();
      return true;
    });
    return () => sub.remove();
  }, [requestClose]);

  if (total === 0) {
    return (
      <Frame onClose={onLeave} position={null} banner={banner}>
        <EmptyState title={copy.reviewEmptyTitle} message={copy.reviewEmptyMessage} actionLabel={copy.done} onAction={onFinish} />
      </Frame>
    );
  }

  if (state.done) {
    // Closed early: the screen is on its way out, so show nothing new.
    if (state.index < total) return <Frame onClose={onLeave} position={null} />;
    const results = resultsInOrder(state);
    return (
      <Frame onClose={onLeave} position={{ index: total, total, results }} banner={banner}>
        <ReviewSummary
          good={goodCount(state)}
          total={total}
          results={results}
          onAgain={() => dispatch({ type: 'restart' })}
          onDone={onFinish}
        />
      </Frame>
    );
  }

  const entering =
    state.index === 0
      ? undefined
      : reduceMotion
        ? FadeIn.duration(FADE_MS)
        : SlideInRight.springify()
            .mass(springs.smooth.mass)
            .stiffness(springs.smooth.stiffness)
            .damping(springs.smooth.damping);

  return (
    <Frame onClose={requestClose} position={{ index: state.index, total, results: resultsInOrder(state) }} banner={banner}>
      {/* A new key per ayah: the next card slides in; the revealed one is simply replaced. */}
      <Animated.View key={current} entering={entering} style={styles.margin}>
        <ReviewCard verseKey={current} revealed={state.revealed} />
      </Animated.View>
      {!state.revealed && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.reveal}
          onPress={onReveal}
          style={[styles.answer, styles.wide, styles.margin, { backgroundColor: j.buttonFill }]}
        >
          <Text style={[styles.answerText, { color: j.buttonInk }]}>{copy.reveal}</Text>
        </Pressable>
      )}
      {state.revealed && (
        <View style={[styles.answers, styles.margin]}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy || !!state.failed, busy }}
            disabled={busy || !!state.failed}
            onPress={() => onAnswer('hard')}
            style={[styles.answer, { backgroundColor: j.card, borderColor: j.cardBorder, borderWidth: 1 }]}
          >
            <Text style={[styles.answerText, { color: j.ink }]}>{copy.reviewStruggled}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy || !!state.failed, busy }}
            disabled={busy || !!state.failed}
            onPress={() => onAnswer('good')}
            style={[styles.answer, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.answerText, { color: j.buttonInk }]}>{copy.reviewRemembered}</Text>
          </Pressable>
        </View>
      )}
      {state.failed && (
        <Pressable accessibilityRole="button" onPress={onRetry} style={[styles.retry, styles.margin]}>
          <Text style={[styles.retryText, { color: j.error }]}>{copy.reviewSaveError}</Text>
        </Pressable>
      )}
    </Frame>
  );
}

interface FrameProps {
  onClose: () => void;
  /** Where the session stands, with each ayah's saved result; null before it starts. */
  position: { index: number; total: number; results: (ReviewResult | null)[] } | null;
  banner?: ReactNode;
  children?: ReactNode;
}

/** The review header: round close button, title and position, then one pip per ayah. */
function Frame({ onClose, position, banner, children }: FrameProps) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const finished = position ? position.index >= position.total : false;
  const where = position ? (finished ? reviewText.reviewSessionFinished : copy.reviewPosition(position.index + 1, position.total)) : null;
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.reviewClose}
          onPress={onClose}
          style={[styles.close, { backgroundColor: j.card, borderColor: j.cardBorder }]}
        >
          <Icon name="close" color={j.ink} size={20} />
        </Pressable>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
            {copy.reviewTitle}
          </Text>
          {where ? <Text style={[styles.progress, { color: j.soft }]}>{where}</Text> : null}
        </View>
      </View>
      {position && where ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={copy.reviewTitle}
          accessibilityValue={{ min: 0, max: position.total, now: position.index, text: where }}
          style={styles.pips}
        >
          {position.results.map((result, i) => (
            <View
              key={i}
              testID={`review-pip-${result ?? (i === position.index ? 'current' : 'todo')}`}
              style={[
                styles.pip,
                // Told apart by shape as well as colour: this ayah is taller, a hard one is
                // shorter, the ones to come are hollow.
                result === 'good'
                  ? { backgroundColor: j.accent }
                  : result === 'hard'
                    ? [styles.pipHard, { backgroundColor: j.gold }]
                    : i === position.index
                      ? [styles.pipCurrent, { backgroundColor: j.ink }]
                      : [styles.pipTodo, { borderColor: j.outline }],
              ]}
            />
          ))}
        </View>
      ) : null}
      {banner}
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 8, minHeight: 52 },
  close: { width: 44, height: 44, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, minWidth: 0 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 22, lineHeight: 28 },
  progress: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  pips: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  pip: { flex: 1, height: 6, borderRadius: 999 },
  pipCurrent: { height: 10, borderRadius: 999 },
  pipHard: { height: 3 },
  pipTodo: { borderWidth: 1 },
  body: { gap: 16, paddingTop: 8 },
  pad: { paddingHorizontal: 20 },
  margin: { marginHorizontal: 20 },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  answer: {
    flexGrow: 1,
    flexBasis: 140,
    minHeight: 56,
    borderRadius: 999,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wide: { flexGrow: 0, flexBasis: 'auto' },
  answerText: { fontFamily: 'Inter-SemiBold', fontSize: 17, textAlign: 'center' },
  retry: { minHeight: 48, justifyContent: 'center' },
  retryText: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  empty: { padding: 20, gap: 16, alignItems: 'flex-start' },
  emptyText: { fontFamily: 'Inter-Medium', fontSize: 17, lineHeight: 22 },
});
