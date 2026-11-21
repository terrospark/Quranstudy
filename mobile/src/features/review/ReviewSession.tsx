import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Animated, { FadeIn, SlideInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dueKey, summaryKey, useHifzDue, useReview } from '../../api/hifz';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { FADE_MS, springs } from '../../theme/motion';
import { useJariya } from '../../theme/theme';
import { type } from '../../theme/type';
import { useA11y } from '../../ui/a11y';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Shimmer } from '../../ui/Shimmer';
import { ReviewCard } from './ReviewCard';
import { ReviewSummary } from './ReviewSummary';
import { EmptyState } from '../../ui/EmptyState';
import { goodCount, initialReviewState, reviewReducer, type ReviewResult } from './session';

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
      <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar" style={styles.pad}>
        <Shimmer width="100%" height={260} radius={20} />
      </View>
    );
  }
  return (
    <Frame onClose={leave} progress={null} banner={banner}>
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
    const isGood = result === 'good' || result === 'easy';
    review.mutate(
      { verseKey: key, good: isGood },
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
    Alert.alert('End review?', 'Your answers so far are saved.', [
      { text: 'Keep going', style: 'cancel' },
      {
        text: 'End review',
        style: 'destructive',
        onPress: () => {
          dispatch({ type: 'close' });
          onLeave();
        },
      },
    ]);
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
      <Frame onClose={onLeave} progress={null} banner={banner}>
        <EmptyState title={copy.reviewEmptyTitle} message={copy.reviewEmptyMessage} actionLabel={copy.done} onAction={onFinish} />
      </Frame>
    );
  }

  if (state.done) {
    // Closed early: the screen is on its way out, so show nothing new.
    if (state.index < total) return <Frame onClose={onLeave} progress={null} />;
    return (
      <Frame onClose={onLeave} progress={null} banner={banner}>
        <ReviewSummary good={goodCount(state)} total={total} onDone={onFinish} />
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
    <Frame onClose={requestClose} progress={`${state.index + 1} of ${total}`} banner={banner}>
      {/* A new key per ayah: the next card slides in; the revealed one is simply replaced. */}
      <Animated.View key={current} entering={entering} style={styles.margin}>
        <ReviewCard verseKey={current} revealed={state.revealed} onReveal={onReveal} />
      </Animated.View>
      {state.revealed && (
        <View style={[styles.answers, styles.margin]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Again"
            accessibilityState={{ disabled: busy || !!state.failed, busy }}
            disabled={busy || !!state.failed}
            onPress={() => onAnswer('again')}
            style={[styles.answer, { borderColor: j.hairline, borderWidth: 1 }]}
          >
            <Text style={[styles.answerText, { color: j.ink }]}>Again</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Good"
            accessibilityState={{ disabled: busy || !!state.failed, busy }}
            disabled={busy || !!state.failed}
            onPress={() => onAnswer('good')}
            style={[styles.answer, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.answerText, { color: j.buttonInk }]}>Good</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Easy"
            accessibilityState={{ disabled: busy || !!state.failed, busy }}
            disabled={busy || !!state.failed}
            onPress={() => onAnswer('easy')}
            style={[styles.answer, { borderColor: j.madinah, borderWidth: 1.5 }]}
          >
            <Text style={[styles.answerText, { color: j.madinah }]}>Easy</Text>
          </Pressable>
        </View>
      )}
      {state.failed && (
        <Pressable accessibilityRole="button" onPress={onRetry} style={[styles.retry, styles.margin]}>
          <Text style={[styles.retryText, { color: j.error }]}>Couldn&apos;t save. Try again</Text>
        </Pressable>
      )}
    </Frame>
  );
}

interface FrameProps {
  onClose: () => void;
  /** "3 of 12", or null outside a running session. */
  progress: string | null;
  banner?: ReactNode;
  children?: ReactNode;
}

function Frame({ onClose, progress, banner, children }: FrameProps) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close review"
          onPress={onClose}
          style={styles.close}
        >
          <Text style={[styles.closeText, { color: j.accent }]}>Close</Text>
        </Pressable>
        {progress && <Text style={[styles.progress, { color: j.soft }]}>{progress}</Text>}
        <View style={styles.close} />
      </View>
      {banner}
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        {children}
      </ScrollView>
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
  close: { minHeight: 44, minWidth: 64, justifyContent: 'center', paddingHorizontal: 8 },
  closeText: { fontFamily: type.uiSemiBold, fontSize: 16 },
  progress: { fontFamily: type.uiMedium, fontSize: 15 },
  body: { gap: 16, paddingTop: 8 },
  pad: { paddingHorizontal: 20 },
  margin: { marginHorizontal: 20 },
  answers: { flexDirection: 'row', gap: 10 },
  answer: {
    flex: 1,
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  done: { minHeight: 48, borderRadius: 24, paddingHorizontal: 28, justifyContent: 'center' },
  answerText: { fontFamily: type.uiSemiBold, fontSize: 15, textAlign: 'center' },
  retry: { minHeight: 44, justifyContent: 'center' },
  retryText: { fontFamily: type.uiSemiBold, fontSize: 15 },
  empty: { padding: 20, gap: 16, alignItems: 'flex-start' },
  emptyText: { fontFamily: type.uiMedium, fontSize: 16, lineHeight: 22 },
});
