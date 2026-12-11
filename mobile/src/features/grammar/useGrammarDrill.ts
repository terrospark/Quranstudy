import { useEffect, useRef, useState } from 'react';
import { localDate } from '../../api/dates';
import {
  useGrammarCatalog,
  useGrammarProgress,
  useReviewGrammarItem,
  type GrammarCatalog,
  type GrammarItem,
  type GrammarProgress,
  type GrammarTopic,
} from '../../api/grammar';
import { useActiveLearnerId, useChapters } from '../../api/queries';
import { copy } from '../../copy';
import { isolateArabic } from './MixedText';
import { createReviewRequestId } from '../../api/vocab';
import { haptics } from '../../haptics';
import {
  drillReducer,
  drillSummary,
  initialDrillState,
  isDone,
  pickDrillItems,
  type DrillAction,
  type DrillScope,
  type DrillState,
  type QuestionState,
} from './drill';
import { sourceCaption, topicRows } from './topics';
import { onMushaf } from './MushafItem';
import { gradedToday, useVisits } from './visitStore';

export interface GrammarDrillParams {
  /** A topic drill; absent = mixed practice across the topics the learner has started. */
  topicId?: string;
  /** Called by the summary's `done()`; the screen leaves the drill. */
  onDone?: () => void;
}

export interface MissedQuestion {
  /** The Arabic the learner saw (or the words to tap); null for a build question. */
  arabic: string | null;
  prompt: string;
  /** Build questions only: the English sentence they were asked to build. */
  english: string | null;
  /** Choice types: the right option or word. Build: the tokens joined with spaces. */
  rightAnswer: string;
  /** A Quran item asked on the Mushaf: drawn again there, the asked word framed. */
  mushafItem: GrammarItem | null;
}

/** What the drill screen draws, one phase at a time. */
export type OptionMark = 'right' | 'wrong' | 'tried' | null;

export interface DrillOptionView {
  /** Display label (find_root options are spaced, e.g. "ع ل م"). */
  label: string;
  mark: OptionMark;
  locked: boolean;
}

export type FeedbackTone = 'right' | 'revealed' | 'wrong' | 'idle';

export interface DrillFeedbackView {
  tone: FeedbackTone;
  status: string;
  showExplanation: boolean;
  /** LRM-isolated explanation (right/revealed) or wrong-answer nudge. */
  body: string;
}

export interface DrillActionsView {
  canRetry: boolean;
  canCheck: boolean;
  canAdvance: boolean;
  /** Which go at the question this is (0 on first try). */
  tryNumber: number;
}

/** Find-the-root options are stored as bare letters ("علم"); they are shown spaced ("ع ل م"). */
export const spacedRoot = (root: string) => Array.from(root.replace(/\s+/g, '')).join(' ');

export type DrillView =
  | { phase: 'nolearner' }
  | { phase: 'loading' }
  /** none: the topic has no questions; fresh: mixed practice before any topic is started; done: all practised for now. */
  | { phase: 'empty'; reason: 'none' | 'fresh' | 'done' }
  | { phase: 'error'; error: Error; retry: () => void }
  | {
      phase: 'summary';
      correct: number;
      total: number;
      missed: MissedQuestion[];
      /** Questions newly mastered per topic; empty until progress has been refetched after the saves. */
      newlyMastered: { topic: GrammarTopic; count: number }[];
      /** Topics that became fully mastered in this drill. */
      topicMastered: GrammarTopic[];
      practiceAgain: () => void;
      /** Leaves the drill (calls `onDone`). */
      done: () => void;
      /** Answers whose save failed after the learner had moved on; they are not on the server yet. */
      unsaved: number;
      /** Sends every unsaved answer again with its original request id, then refreshes the summary. */
      retryUnsaved: () => Promise<void>;
    }
  | {
      phase: 'question';
      index: number;
      total: number;
      question: QuestionState;
      /** Pre-formatted choice options with their marks and lock state (empty for tap/build items). */
      options: DrillOptionView[];
      /** Unified feedback state for both RN and SwiftUI adapters. */
      feedback: DrillFeedbackView;
      /** Unified footer action flags for both RN and SwiftUI adapters. */
      actions: DrillActionsView;
      /** "Al-Fatiha 1:5" for a Quran sentence, else null. */
      caption: string | null;
      topic: GrammarTopic;
      /** This answer has been checked (right, wrong and waiting for `retry`, or revealed). */
      answered: boolean;
      /** Checked and right. False while unanswered or after a wrong check. */
      wasRight: boolean;
      /**
       * Wrong REVEAL_AFTER times: the right answer is filled in, the explanation shows, and Next is
       * open. `wasRight` stays false.
       */
      revealed: boolean;
      /**
       * After a wrong check these four do nothing until `retry` is called (the screen shows "Try
       * again"); they never retry on the learner's behalf.
       */
      pick: (option: number) => void;
      place: (token: number) => void;
      unplace: (position: number) => void;
      check: () => void;
      hint: () => void;
      retry: () => void;
      next: () => void;
      /** The Rule Card is open (the learner asked for a hint). */
      hintOpen: boolean;
      closeHint: () => void;
      /** This question's answer did not reach the server; `retrySave` sends it again. */
      saveFailed: boolean;
      /** The answer is saved on this phone and goes up when the learner is back online. */
      savedOffline: boolean;
      retrySave: () => void;
    };

interface Review {
  itemId: string;
  correctFirstTry: boolean;
  usedHint: boolean;
  requestId: string;
  saving: boolean;
}

interface Session {
  /** Identity of the drill, kept across updates, so a late save never touches a newer drill. */
  token: object;
  /** Which drill this is for; a different topic or learner starts a new one. */
  key: string;
  state: DrillState;
  /** Progress when the drill started: the baseline for "newly mastered". */
  startProgress: GrammarProgress;
  /** After a wrong check, until `retry`. */
  locked: boolean;
  hintOpen: boolean;
  failed: ReadonlySet<string>;
  savedOffline: ReadonlySet<string>;
  /** Progress refetched after every save settled; null until then. */
  endProgress: GrammarProgress | null;
  finishHandled: boolean;
  /** The first check of each question, by item id: one request id for life, kept for `retrySave`. */
  reviews: Map<string, Review>;
  /** Every save sent, so the end of the drill can wait for them. */
  pending: Promise<unknown>[];
}

const without = (set: ReadonlySet<string>, id: string) => {
  if (!set.has(id)) return set;
  const next = new Set(set);
  next.delete(id);
  return next;
};
const withId = (set: ReadonlySet<string>, id: string) => (set.has(id) ? set : new Set(set).add(id));

function rightAnswer(item: GrammarItem): string {
  switch (item.type) {
    case 'build_sentence': return item.tokens.join(' ');
    case 'tap_word': return item.words[item.answer] ?? '';
    // The word itself is drawn from the Mushaf in the summary (see `mushaf`), never typed here.
    case 'tap_mushaf': return '';
    default: return item.options[item.answer] ?? '';
  }
}

function missedQuestion(q: QuestionState): MissedQuestion {
  const { item } = q;
  const arabic =
    item.type === 'multiple_choice' ? (item.arabic ?? null)
    : item.type === 'choose_ending' ? item.arabic
    : item.type === 'find_root' ? item.word
    : item.type === 'tap_word' ? item.words.join(' ')
    : null;
  return {
    arabic,
    prompt: item.prompt,
    english: item.type === 'build_sentence' ? item.english : null,
    rightAnswer: rightAnswer(item),
    mushafItem: onMushaf(item) ? item : null,
  };
}

/** Per-topic mastered questions: drill start vs after the saves. Only gains count. */
function masteryChanges(catalog: GrammarCatalog, start: GrammarProgress, end: GrammarProgress | null) {
  const newlyMastered: { topic: GrammarTopic; count: number }[] = [];
  const topicMastered: GrammarTopic[] = [];
  if (!end) return { newlyMastered, topicMastered };
  const before = topicRows(catalog, start);
  const after = topicRows(catalog, end);
  const rowsBefore = new Map([...before.beginner, ...before.intermediate].map((r) => [r.topic.id, r]));
  for (const row of [...after.beginner, ...after.intermediate]) {
    const was = rowsBefore.get(row.topic.id);
    const gained = row.mastered - (was?.mastered ?? 0);
    if (gained > 0) newlyMastered.push({ topic: row.topic, count: gained });
    if (row.complete && !was?.complete) topicMastered.push(row.topic);
  }
  return { newlyMastered, topicMastered };
}

/**
 * One grammar drill: picks the questions once (when the catalog and the learner's progress first
 * load), runs the reducer, sends the first check of each question to the server, and works out
 * what was newly mastered after the saves settle. Later progress refetches never reshuffle it;
 * `practiceAgain` picks again from the latest progress.
 */
export function useGrammarDrill({ topicId, onDone }: GrammarDrillParams = {}): DrillView {
  const learnerId = useActiveLearnerId();
  const catalog = useGrammarCatalog();
  const progress = useGrammarProgress(learnerId);
  const chapters = useChapters();
  const review = useReviewGrammarItem(learnerId);
  const [session, setSession] = useState<Session | null>(null);
  // Handlers read the latest session from here, so two taps in one tick both see the first one's
  // result, and async saves can update the drill after the render that started them has gone.
  const ref = useRef<Session | null>(null);
  // Tokens of sessions the ref already knows. A session made during render is adopted once; after
  // that only `commit` moves the ref, so a late effect can never put an older session back.
  const known = useRef(new WeakSet<object>());
  useEffect(() => {
    if (!session) ref.current = null;
    else if (!known.current.has(session.token)) {
      known.current.add(session.token);
      ref.current = session;
    }
  }, [session]);
  const commit = (next: Session | null) => {
    if (next) known.current.add(next.token);
    ref.current = next;
    setSession(next);
  };

  const key = `${learnerId ?? ''}|${topicId ?? ''}`;
  const scope: DrillScope = topicId ? { kind: 'topic', topic: topicId } : { kind: 'mixed' };

  const start = (cat: GrammarCatalog, prog: GrammarProgress): Session => {
    // An item whose topic the catalog does not list has no Rule Card to show; leave it out.
    const topics = new Set(cat.topics.map((t) => t.id));
    const items = pickDrillItems({ ...cat, items: cat.items.filter((i) => topics.has(i.topic)) }, prog, scope, localDate(), Math.random);
    return {
      token: {},
      key,
      state: initialDrillState(items, Math.random),
      startProgress: prog,
      locked: false,
      hintOpen: false,
      failed: new Set(),
      savedOffline: new Set(),
      endProgress: null,
      finishHandled: false,
      reviews: new Map(),
      pending: [],
    };
  };

  // The drill is picked once, when everything first loads (or the learner or topic changes).
  if (!learnerId) {
    if (session) setSession(null);
  } else if (catalog.data && progress.data && session?.key !== key) {
    setSession(start(catalog.data, progress.data));
  }

  const update = (token: object, fn: (s: Session) => Session) => {
    const s = ref.current;
    if (!s || s.token !== token) return;
    commit(fn(s));
  };

  const send = (s: Session, itemId: string): Promise<unknown> | undefined => {
    const r = s.reviews.get(itemId);
    if (!r || r.saving) return undefined;
    r.saving = true;
    const { requestId, correctFirstTry, usedHint } = r;
    const promise = review.mutateAsync({ itemId, correctFirstTry, usedHint, requestId }).then(
      (res) => {
        r.saving = false;
        if (learnerId) useVisits.getState().markGraded(learnerId, itemId, localDate());
        // Queued offline: it is on this phone and will go up later, so it is saved, not failed.
        update(s.token, (x) => ({
          ...x,
          failed: without(x.failed, itemId),
          savedOffline: res?.queued ? withId(x.savedOffline, itemId) : without(x.savedOffline, itemId),
        }));
      },
      () => {
        r.saving = false;
        update(s.token, (x) => ({ ...x, failed: withId(x.failed, itemId) }));
      },
    );
    s.pending.push(promise);
    return promise;
  };

  // Wait for every save sent so far, then ask the server where the learner stands now.
  const settle = (s: Session): Promise<void> =>
    Promise.allSettled(s.pending)
      .then(() => progress.refetch())
      .then(
        (res) => update(s.token, (x) => ({ ...x, endProgress: res?.data ?? x.endProgress })),
        () => undefined,
      );

  const finish = (s: Session) => {
    s.finishHandled = true;
    void haptics.complete();
    void settle(s);
  };

  const retryUnsaved = async (s: Session) => {
    const ids = [...(ref.current?.token === s.token ? ref.current.failed : s.failed)];
    for (const id of ids) send(s, id);
    await settle(s);
  };

  const act = (action: DrillAction) => {
    const s = ref.current;
    if (!s || s.state.finished) return;
    if (action.type !== 'hint' && action.type !== 'retry' && action.type !== 'next' && s.locked) return;
    if (action.type === 'retry' && !s.locked) return;
    const before = s.state.questions[s.state.index];
    const state = drillReducer(s.state, action);
    if (state === s.state) return;
    const after = state.questions[state.index];

    let next: Session = { ...s, state };
    if (action.type === 'next') {
      next = { ...next, locked: false, hintOpen: false };
    } else if (action.type === 'retry') {
      next = { ...next, locked: false };
    } else if (before && after && after.attempts > before.attempts) {
      // A check. Haptic every time; the server hears only about the first.
      void (after.solved ? haptics.success() : haptics.warn());
      next = { ...next, locked: !isDone(after) };
      // Graded once per item per Learner per day, whether asked here or in a Visit's Compare.
      const already =
        learnerId !== undefined &&
        learnerId !== null &&
        gradedToday(useVisits.getState().graded, learnerId, after.item.id, localDate());
      if (before.attempts === 0 && !s.reviews.has(after.item.id) && !already) {
        s.reviews.set(after.item.id, {
          itemId: after.item.id,
          correctFirstTry: after.firstTryCorrect === true,
          usedHint: after.usedHint,
          requestId: createReviewRequestId(),
          saving: false,
        });
        send(s, after.item.id);
      }
    }
    commit(next);
    if (state.finished && !next.finishHandled) finish(next);
  };

  if (!learnerId) return { phase: 'nolearner' };
  if (!session) {
    const error = catalog.error ?? progress.error;
    if (error) {
      return {
        phase: 'error',
        error,
        retry: () => {
          void catalog.refetch();
          void progress.refetch();
        },
      };
    }
    return { phase: 'loading' };
  }
  if (session.state.questions.length === 0) {
    const started = Object.keys(session.startProgress.items).length > 0;
    const inScope = topicId ? (catalog.data?.items.some((i) => i.topic === topicId) ?? false) : started;
    return { phase: 'empty', reason: !inScope ? (topicId ? 'none' : 'fresh') : 'done' };
  }

  const cat = catalog.data;
  if (session.state.finished) {
    const { correct, total, missed } = drillSummary(session.state);
    const changes = cat ? masteryChanges(cat, session.startProgress, session.endProgress) : { newlyMastered: [], topicMastered: [] };
    return {
      phase: 'summary',
      correct,
      total,
      missed: missed.map(missedQuestion),
      ...changes,
      practiceAgain: () => {
        const latest = progress.data;
        if (!cat || !latest) return;
        commit(start(cat, latest));
      },
      done: () => onDone?.(),
      unsaved: session.failed.size,
      retryUnsaved: () => retryUnsaved(session),
    };
  }

  const q = session.state.questions[session.state.index]!;
  const itemId = q.item.id;
  const chapter = q.item.source.kind === 'quran' ? q.item.source.chapter : null;
  const chapterName = chapter === null ? undefined : chapters.data?.find((c) => c.id === chapter)?.nameSimple;
  const topic = cat?.topics.find((t) => t.id === q.item.topic);
  if (!topic) {
    // The catalog changed under the drill; there is no Rule Card for this question.
    return {
      phase: 'error',
      error: new Error('This question is not in the grammar catalog any more'),
      retry: () => {
        void catalog.refetch();
        void progress.refetch();
      },
    };
  }
  const answered = isDone(q) || session.locked;
  const wasRight = q.solved;
  const revealed = q.revealed;
  const showExplanation = wasRight || revealed;
  const wrong = answered && !showExplanation;
  const tone: FeedbackTone = wasRight ? 'right' : revealed ? 'revealed' : wrong ? 'wrong' : 'idle';
  const status = wasRight ? copy.grammarRight : revealed ? copy.grammarRevealed : copy.grammarWrong;
  const options: DrillOptionView[] =
    'options' in q.item
      ? q.item.options.map((stored, i) => {
          const label = q.item.type === 'find_root' ? spacedRoot(stored) : stored;
          let mark: OptionMark = null;
          if (q.answer.kind === 'choice') {
            if (answered && q.answer.picked === i) mark = wasRight || revealed ? 'right' : 'wrong';
            else if (q.tried.includes(i)) mark = 'tried';
          }
          return { label, mark, locked: answered || mark === 'tried' };
        })
      : [];

  return {
    phase: 'question',
    index: session.state.index,
    total: session.state.questions.length,
    question: q,
    options,
    feedback: {
      tone,
      status,
      showExplanation,
      body: showExplanation ? isolateArabic(q.item.explanation) : copy.grammarWrongNudge,
    },
    actions: {
      canRetry: wrong,
      canCheck: q.answer.kind === 'build' && !answered,
      canAdvance: showExplanation,
      tryNumber: Math.max(0, q.attempts - (answered ? 1 : 0)),
    },
    caption: sourceCaption(q.item.source, chapterName),
    topic,
    answered: isDone(q) || session.locked,
    wasRight: q.solved,
    revealed: q.revealed,
    pick: (option) => act({ type: 'pick', option }),
    place: (token) => act({ type: 'place', token }),
    unplace: (position) => act({ type: 'unplace', position }),
    check: () => act({ type: 'check' }),
    hint: () => {
      update(session.token, (x) => ({ ...x, hintOpen: true }));
      act({ type: 'hint' });
    },
    retry: () => act({ type: 'retry' }),
    next: () => act({ type: 'next' }),
    hintOpen: session.hintOpen,
    closeHint: () => update(session.token, (x) => ({ ...x, hintOpen: false })),
    saveFailed: session.failed.has(itemId),
    savedOffline: session.savedOffline.has(itemId),
    retrySave: () => {
      // Only a failed save is sent again; one in flight or already saved is left alone.
      if (ref.current?.failed.has(itemId)) void send(session, itemId);
    },
  };
}
