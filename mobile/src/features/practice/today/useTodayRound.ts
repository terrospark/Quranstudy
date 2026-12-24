import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { onlineManager, useQueries, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../../api/client';
import { localDate } from '../../../api/dates';
import { OFFLINE_MESSAGE } from '../../../api/errors';
import { verseByKeyQuery } from '../../../api/queries';
import type { Verse, Word } from '../../../api/types';
import { useAnswerWord, useStartWord, useVocabDue, useWordPath, VOCAB_KEYS } from '../../../api/vocab';
import { loadQcfFontsInOrder } from '../../reader/MushafFace';
import { NEW_IN_ROUND, pickWords, ROUND_SIZE, verseKeyOf, wordAt, type RoundWord } from './round';
import { answeredOn, LANDED_KEPT_MS, useTodayStore, waiting, type SavedRound } from './todayStore';

/** The saved rounds are read from the phone after the first render; dealing before that would replace one. */
function useSavedRoundsReady(): boolean {
  return useSyncExternalStore(useTodayStore.persist.onFinishHydration, useTodayStore.persist.hasHydrated, useTodayStore.persist.hasHydrated);
}

const offline = () => new ApiError(0, 'offline', OFFLINE_MESSAGE);
/** A request the browser holds back while it is offline has no answer and no error of its own. */
const paused = (q: { isPending: boolean; fetchStatus?: string }) => q.isPending && q.fetchStatus === 'paused';

export interface TodayRound {
  /** `none`: nothing is due and no new word is open today. */
  phase: 'loading' | 'error' | 'none' | 'ready';
  round?: SavedRound;
  /** Words are left for another round today. */
  more: boolean;
  dealAgain: () => void;
  error: Error | null;
  retry: () => void;
}

/** Today's round for one Learner: the saved one, or a new one from what is due and the Word path. */
export function useTodayRound(learnerId: string | null): TodayRound {
  // The day this screen opened, so a round in play is not replaced at midnight.
  const [day] = useState(() => localDate());
  const saved = useSavedRoundsReady();
  const stored = useTodayStore((s) => (learnerId ? s.rounds[learnerId] : undefined));
  // One dealt later than this screen opened counts too: past midnight, two open screens must agree.
  const round = stored && stored.day >= day ? stored : undefined;
  const unsent = useTodayStore((s) => (learnerId ? s.unsent[learnerId] : undefined));
  const landed = useTodayStore((s) => (learnerId ? s.landed[learnerId] : undefined));
  const held = useTodayStore((s) => (learnerId ? s.held[learnerId] : undefined));

  const due = useVocabDue(learnerId);
  const firstStage = useWordPath(learnerId, 50);
  const stage = firstStage.data?.pages[0]?.stages.find((s) => s.unlocked && !s.completed)?.count ?? 50;
  const path = useWordPath(learnerId, stage);
  const items = useMemo(() => path.data?.pages.flatMap((p) => p.items) ?? [], [path.data]);

  const dueAt = due.dataUpdatedAt ?? 0;
  const today = localDate();
  const waits = useMemo(
    () => (learnerId ? waiting({ rounds: stored ? { [learnerId]: stored } : {}, unsent: unsent ? { [learnerId]: unsent } : {} }, learnerId) : []),
    [learnerId, stored, unsent],
  );
  // New words still to be sent will use up the day's limit too, and once the server says it is reached no more are dealt.
  const full = Object.values(held ?? {}).some((at) => localDate(new Date(at)) === today);
  const remaining = full ? 0 : Math.max(0, (path.data?.pages[0]?.remainingToday ?? 0) - waits.filter((w) => w.isNew).length);
  const next = useMemo(() => {
    // An answer still to be sent, or newer than the due list, is an answer: asking again would count twice.
    // One stamped days ahead was stamped by a phone clock set wrong, and must not hide its word.
    const newer = Object.entries(landed ?? {}).filter(([, at]) => at >= dueAt && at - dueAt < LANDED_KEPT_MS).map(([lemma]) => lemma);
    return pickWords(due.data?.due ?? [], items, remaining, [...answeredOn(round, today), ...waits.map((w) => w.lemma), ...newer]);
  }, [due.data, dueAt, items, remaining, round, today, waits, landed]);
  const newOnes = next.filter((w) => w.isNew).length;
  const wantsMorePath = next.length < ROUND_SIZE && newOnes < Math.min(NEW_IN_ROUND, remaining);
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = path;
  const paging = wantsMorePath && hasNextPage && !isFetchNextPageError;
  useEffect(() => {
    if (paging && !isFetchingNextPage) void fetchNextPage();
  }, [paging, isFetchingNextPage, fetchNextPage]);

  // Words that are due are enough for a round even when the Word path did not come, and the other way round.
  const [noDue, noPath] = [paused(due), paused(firstStage) || paused(path)];
  const settled = saved && (!due.isPending || noDue) && (next.length >= ROUND_SIZE || noPath || (!firstStage.isPending && !path.isPending && !paging));
  const deal = useCallback(() => {
    if (!learnerId || !next.length) return;
    const now = localDate();
    // Never earlier than this screen's own day, or a clock set back would deal for ever.
    useTodayStore.getState().deal(learnerId, now > day ? now : day, next);
  }, [learnerId, day, next]);
  const dealNow = !!learnerId && settled && !round && next.length > 0;
  useEffect(() => {
    if (dealNow) deal();
  }, [dealNow, deal]);

  const error = due.error ?? path.error ?? (noDue || noPath ? offline() : null);
  return {
    phase: round ? 'ready' : !settled || dealNow ? 'loading' : error ? 'error' : 'none',
    round,
    more: settled && next.length > 0,
    dealAgain: deal,
    error,
    retry: () => {
      void due.refetch();
      void path.refetch();
    },
  };
}

export interface RoundVerses {
  verseOf: (word: RoundWord) => Verse | undefined;
  wordOf: (word: RoundWord) => Word | undefined;
  failed: (word: RoundWord) => Error | null;
  retry: (word: RoundWord) => void;
}

const NONE: RoundWord[] = [];

/** The ayat of a round, and their page fonts one after another in the order they are played. */
export function useRoundVerses(words: readonly RoundWord[] = NONE): RoundVerses {
  const keys = useMemo(() => [...new Set(words.map((w) => verseKeyOf(w.location)))], [words]);
  const results = useQueries({ queries: keys.map((k) => verseByKeyQuery(k)) });
  const at = (w: RoundWord) => results[keys.indexOf(verseKeyOf(w.location))];
  const pages = words.flatMap((w) => (at(w)?.data?.words ?? []).map((x) => x.v2Page).filter((p): p is number => !!p));
  const order = [...new Set(pages)].join();
  useEffect(() => {
    if (order) void loadQcfFontsInOrder(order.split(',').map(Number));
  }, [order]);
  return {
    verseOf: (w) => at(w)?.data,
    wordOf: (w) => wordAt(at(w)?.data?.words, w.location),
    failed: (w) => {
      const r = at(w);
      return !r || r.data ? null : (r.error ?? (paused(r) ? offline() : null));
    },
    retry: (w) => void at(w)?.refetch(),
  };
}

/** One sender per Learner at a time, whichever screens are open. */
const sending = new Set<string>();
/** Asking again cannot change these: the word or the answer itself was refused. Too many requests is only "later". */
const refused = (e: unknown) => e instanceof ApiError && [400, 403, 404, 409, 422].includes(e.status);
const pastLimit = (e: unknown) => e instanceof ApiError && e.code === 'new_word_daily_cap_reached';
/** By the hour, not by the date: the phone's midnight and the server's are not always the same. */
const HELD_MS = 60 * 60 * 1000;
const RETRY_MS = 30_000;

/**
 * Sends saved answers, oldest first, each with the request id it was saved with. A new word is
 * started first, so the server's daily limit on new words holds; past it the answer waits for another day.
 */
export function useSendAnswers(learnerId: string | null): { left: number } {
  const qc = useQueryClient();
  const { mutateAsync: start } = useStartWord(learnerId);
  const { mutateAsync: answer } = useAnswerWord(learnerId);
  const saved = useSavedRoundsReady();
  const left = useTodayStore((s) => (learnerId ? waiting(s, learnerId).length : 0));

  const send = useCallback(async () => {
    if (!learnerId || sending.has(learnerId)) return;
    sending.add(learnerId);
    let any = false;
    const tried = new Set<string>();
    const untried = () => {
      const s = useTodayStore.getState();
      return waiting(s, learnerId).find((a) => !tried.has(a.requestId) && Math.abs(Date.now() - (s.held[learnerId]?.[a.requestId] ?? 0)) >= HELD_MS);
    };
    try {
      for (let next = untried(); next; next = untried()) {
        tried.add(next.requestId);
        try {
          if (next.isNew) await start({ lemma: next.lemma, example: next.location });
          await answer({ lemma: next.lemma, correct: next.correct, requestId: next.requestId, queue: false });
        } catch (e) {
          if (pastLimit(e)) {
            useTodayStore.getState().hold(learnerId, next.requestId);
            continue;
          }
          // One the server fails on, or that finds no network, stays saved and must not hold back the rest.
          if (e instanceof ApiError && (e.code === 'offline' || e.status >= 500)) continue;
          if (!refused(e)) return;
        }
        useTodayStore.getState().sent(learnerId, next.requestId);
        any = true;
      }
    } finally {
      sending.delete(learnerId);
      if (any) for (const key of [VOCAB_KEYS.due, VOCAB_KEYS.path]) void qc.invalidateQueries({ queryKey: [key, learnerId] });
    }
  }, [learnerId, start, answer, qc]);

  useEffect(() => {
    if (saved && left) void send();
  }, [saved, left, send]);
  // The phone does not say when the network is back, so what is left is tried again while a screen is open.
  useEffect(() => {
    if (!left) return;
    const timer = setInterval(() => void send(), RETRY_MS);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void send(); });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [left, send]);
  useEffect(() => onlineManager.subscribe((online) => { if (online) void send(); }), [send]);
  return { left };
}
