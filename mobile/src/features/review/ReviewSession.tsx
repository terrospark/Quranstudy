import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { confirmAction } from '../../platform/confirm';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dueKey, summaryKey, useHifzDue, useReview, verseQuery } from '../../api/hifz';
import type { Verse } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { createRequestId } from '../../sync/queue';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon } from '../../ui/icons';
import { Shimmer } from '../../ui/Shimmer';
import { loadQcfFontsInOrder } from '../reader/MushafFace';
import { useReaderSettings } from '../reader/readerSettings';
import { ReviewCard } from './ReviewCard';
import { ReviewSummary } from './ReviewSummary';
import { EmptyState } from '../../ui/EmptyState';
import { goodCount, initialReviewState, resultsInOrder, reviewReducer, type ReviewResult } from './session';
import { reviewText } from './reviewText';

/** Ayat fetched ahead of the one being recited, with their page fonts. */
const AHEAD = 3;
/** A tap this soon after the buttons change (ms) is the second half of a double tap, meant for the old ones. */
const DOUBLE_TAP_MS = 350;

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

/** Fetches the ayat from `index` on, so each one is there, in its printed face, before it is asked for. */
function useAhead(queue: readonly string[], index: number): Verse | undefined {
  const qc = useQueryClient();
  const translationId = useReaderSettings((s) => s.translationId);
  const ayat = useQueries({ queries: queue.slice(index, index + 1 + AHEAD).map((key) => verseQuery(qc, key, translationId)) });
  const pages = [...new Set(ayat.flatMap((a) => a.data?.words?.map((w) => w.v2Page) ?? []))].filter(Boolean).join();
  useEffect(() => {
    if (pages) void loadQcfFontsInOrder(pages.split(',').map(Number));
  }, [pages]);
  return ayat[0]?.data;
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
  const [state, dispatch] = useReducer(reviewReducer, queue, initialReviewState);
  const review = useReview(learnerId);
  // Guards double taps that land before the next render sees `pending`.
  const posting = useRef(false);
  // One id per answer, kept for its retry: a save that did arrive is then not counted twice.
  const requestId = useRef<{ key: string; id: string } | null>(null);
  const verse = useAhead(state.queue, state.index);
  const changedAt = useRef(0);
  useEffect(() => {
    if (state.index || state.revealed || state.shown) changedAt.current = Date.now();
  }, [state.index, state.revealed, state.shown]);
  const tooSoon = () => Math.abs(Date.now() - changedAt.current) < DOUBLE_TAP_MS;

  const post = (key: string, result: ReviewResult) => {
    posting.current = true;
    if (requestId.current?.key !== key) requestId.current = { key, id: createRequestId() };
    review.mutate(
      { verseKey: key, good: result === 'good', requestId: requestId.current.id },
      {
        onSuccess: () => {
          requestId.current = null;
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
    if (posting.current || !state.revealed || busy || state.failed || tooSoon()) return;
    dispatch({ type: 'answer', key: current, result });
    post(current, result);
  };

  const onRetry = () => {
    const key = state.failed;
    if (posting.current || !key) return;
    dispatch({ type: 'retry' });
    post(key, state.answered[key]);
  };

  const words = verse && (verse.words ?? []).filter((w) => w.charType !== 'end');
  // Help asked for before the ayah landed, and it has no more words than that: it is all uncovered.
  if (words && state.shown > 0 && !state.revealed && state.shown >= words.length) dispatch({ type: 'reveal' });
  const onStuck = () => {
    if (tooSoon()) return;
    void haptics.select();
    // Someone who listens to the screen hears the word that was just uncovered.
    const word = words?.[state.shown];
    if (word?.textUthmani) AccessibilityInfo.announceForAccessibility(word.textUthmani);
    dispatch({ type: 'hint', total: words?.length });
  };

  const onReveal = () => {
    if (tooSoon()) return;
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

  const helped = state.shown > 0;
  const off = busy || !!state.failed;
  const footer = (
    <>
      {state.failed ? (
        <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
          <Text style={[styles.retryText, { color: j.error }]}>{copy.reviewSaveError}</Text>
        </Pressable>
      ) : state.revealed && helped ? (
        <Text style={[styles.helped, { color: j.soft }]}>{copy.reviewHelped}</Text>
      ) : null}
      {state.revealed ? (
        <View style={styles.answers}>
          {/* The two keep their places; after a hint "I struggled" is the one that stands out. */}
          <AnswerButton label={copy.reviewStruggled} strong={helped} off={off} busy={busy} onPress={() => onAnswer('hard')} />
          <AnswerButton label={copy.reviewRemembered} strong={!helped} off={off} busy={busy} onPress={() => onAnswer('good')} />
        </View>
      ) : (
        <View style={styles.answers}>
          <Pressable
            accessibilityRole="button"
            onPress={onStuck}
            style={[styles.answer, { backgroundColor: j.card, borderColor: j.cardBorder, borderWidth: 1 }]}
          >
            <Text style={[styles.answerText, { color: j.ink }]}>{helped ? copy.reviewNextWord : copy.reviewStuck}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onReveal} style={[styles.answer, { backgroundColor: j.buttonFill }]}>
            <Text style={[styles.answerText, { color: j.buttonInk }]}>{copy.reveal}</Text>
          </Pressable>
        </View>
      )}
    </>
  );

  return (
    <Frame onClose={requestClose} position={{ index: state.index, total, results: resultsInOrder(state) }} banner={banner} page={current} footer={footer}>
      {/* A new key per ayah: nothing of the last one, its printed face included, is carried over. */}
      <View key={current} style={styles.margin}>
        <ReviewCard verseKey={current} shown={state.shown} revealed={state.revealed} />
      </View>
    </Frame>
  );
}

function AnswerButton({ label, strong, off, busy, onPress }: { label: string; strong: boolean; off: boolean; busy: boolean; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={[styles.answer, strong ? { backgroundColor: j.buttonFill } : { backgroundColor: j.card, borderColor: j.cardBorder, borderWidth: 1 }]}
    >
      <Text style={[styles.answerText, { color: strong ? j.buttonInk : j.ink }]}>{label}</Text>
    </Pressable>
  );
}

interface FrameProps {
  onClose: () => void;
  /** Where the session stands, with each ayah's saved result; null before it starts. */
  position: { index: number; total: number; results: (ReviewResult | null)[] } | null;
  banner?: ReactNode;
  /** Changes with the ayah, so each one starts from its top. */
  page?: string;
  /** Buttons that stay at the foot of the screen, whatever the length of the ayah. */
  footer?: ReactNode;
  children?: ReactNode;
}

/** The review header: round close button, title and position, then one pip per ayah. */
function Frame({ onClose, position, banner, page, footer, children }: FrameProps) {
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
                // Told apart by shape as well as colour: this ayah is taller, the ones to come are hollow.
                result === 'good'
                  ? { backgroundColor: j.accent }
                  : result === 'hard'
                    ? { backgroundColor: j.gold }
                    : i === position.index
                      ? [styles.pipCurrent, { backgroundColor: j.ink }]
                      : [styles.pipTodo, { borderColor: j.outline }],
              ]}
            />
          ))}
        </View>
      ) : null}
      {banner}
      <ScrollView key={page} style={styles.scroll} contentContainerStyle={[styles.body, { paddingBottom: footer ? 24 : insets.bottom + 24 }]}>
        {children}
      </ScrollView>
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + 12, borderTopColor: j.cardBorder }]}>{footer}</View> : null}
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
  pipTodo: { borderWidth: 1 },
  body: { flexGrow: 1, gap: 16, paddingTop: 8 },
  scroll: { flex: 1 },
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  helped: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21, textAlign: 'center' },
  pad: { paddingHorizontal: 20 },
  margin: { flexGrow: 1, marginHorizontal: 20 },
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
  answerText: { fontFamily: 'Inter-SemiBold', fontSize: 17, textAlign: 'center' },
  retry: { minHeight: 48, justifyContent: 'center' },
  retryText: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  empty: { padding: 20, gap: 16, alignItems: 'flex-start' },
  emptyText: { fontFamily: 'Inter-Medium', fontSize: 17, lineHeight: 22 },
});
