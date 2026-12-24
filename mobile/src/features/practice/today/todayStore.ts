import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { RoundAnswer, RoundWord } from './round';

export interface SavedRound {
  /** The phone's date the round was dealt on. */
  day: string;
  words: RoundWord[];
  answers: Record<string, RoundAnswer>;
  step: number;
  finished: boolean;
  /** Words already answered in this day's earlier rounds: a missed word is due again the same day. */
  before: string[];
}

interface Store {
  /** By Learner id, so two children on one phone never share a round. */
  rounds: Record<string, SavedRound>;
  /** Answers of a replaced round that never reached the server, by Learner. */
  unsent: Record<string, (RoundWord & RoundAnswer)[]>;
  /** When each word's answer reached the server, by Learner: a due list older than that still names the word. */
  landed: Record<string, Record<string, number>>;
  /** When the server last said a waiting new word is past the day's limit, by Learner and request id. */
  held: Record<string, Record<string, number>>;
  deal: (learnerId: string, day: string, words: RoundWord[]) => void;
  /** The first answer to a word stays; a second one changes nothing. */
  answer: (learnerId: string, lemma: string, correct: boolean, requestId: string) => void;
  goTo: (learnerId: string, step: number) => void;
  finish: (learnerId: string) => void;
  sent: (learnerId: string, requestId: string) => void;
  hold: (learnerId: string, requestId: string) => void;
  forget: (learnerId: string) => void;
  clear: () => void;
}

const EMPTY = { rounds: {}, unsent: {}, landed: {}, held: {} };
export const LANDED_KEPT_MS = 2 * 24 * 60 * 60 * 1000;

const drop = <T,>(record: Record<string, T>, key: string): Record<string, T> => {
  const { [key]: _gone, ...rest } = record;
  return rest;
};

/** Answers waiting to be sent, oldest first: those left from replaced rounds, then this round's. */
export function waiting(state: Pick<Store, 'rounds' | 'unsent'>, learnerId: string): (RoundWord & RoundAnswer)[] {
  const round = state.rounds[learnerId];
  const now = (round?.words ?? []).flatMap((w) => {
    const a = round.answers[w.lemma];
    return a && !a.sent ? [{ ...w, ...a }] : [];
  });
  return [...(state.unsent[learnerId] ?? []), ...now];
}

/** Words answered on this day, in any round. */
export const answeredOn = (round: SavedRound | undefined, day: string): string[] =>
  round?.day === day ? [...round.before, ...Object.keys(round.answers)] : [];

/** A save cut short cannot be read, and must not keep the round from ever opening. */
const readable = {
  getItem: async (name: string) => {
    try {
      const raw = await AsyncStorage.getItem(name);
      if (raw) JSON.parse(raw);
      return raw;
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string) => AsyncStorage.setItem(name, value),
  removeItem: (name: string) => AsyncStorage.removeItem(name),
};

/**
 * Kept on the phone so a round left half way, or an app closed by the system, picks up where it stood.
 * It holds word references, answers and request ids: no Quran text and no meanings.
 */
export const useTodayStore = create<Store>()(
  persist(
    (set) => {
      const change = (id: string, f: (r: SavedRound) => SavedRound) =>
        set((s) => (s.rounds[id] ? { rounds: { ...s.rounds, [id]: f(s.rounds[id]) } } : s));
      return {
        ...EMPTY,
        deal: (id, day, words) =>
          set((s) => {
            const left = waiting(s, id);
            return {
              rounds: { ...s.rounds, [id]: { day, words, answers: {}, step: 0, finished: false, before: answeredOn(s.rounds[id], day) } },
              unsent: left.length ? { ...s.unsent, [id]: left } : drop(s.unsent, id),
            };
          }),
        answer: (id, lemma, correct, requestId) =>
          change(id, (r) => (r.answers[lemma] ? r : { ...r, answers: { ...r.answers, [lemma]: { correct, requestId, sent: false } } })),
        goTo: (id, step) => change(id, (r) => ({ ...r, step })),
        finish: (id) => change(id, (r) => ({ ...r, finished: true })),
        sent: (id, requestId) =>
          set((s) => {
            const r = s.rounds[id];
            const rest = (s.unsent[id] ?? []).filter((a) => a.requestId !== requestId);
            const lemma = waiting(s, id).find((a) => a.requestId === requestId)?.lemma;
            const now = Date.now();
            const landed = Object.fromEntries(Object.entries(s.landed[id] ?? {}).filter(([, at]) => Math.abs(now - at) < LANDED_KEPT_MS));
            return {
              held: { ...s.held, [id]: drop(s.held[id] ?? {}, requestId) },
              landed: { ...s.landed, [id]: lemma ? { ...landed, [lemma]: now } : landed },
              unsent: rest.length ? { ...s.unsent, [id]: rest } : drop(s.unsent, id),
              ...(r
                ? { rounds: { ...s.rounds, [id]: { ...r, answers: Object.fromEntries(Object.entries(r.answers).map(([k, a]) => [k, a.requestId === requestId ? { ...a, sent: true } : a])) } } }
                : null),
            };
          }),
        hold: (id, requestId) => set((s) => ({ held: { ...s.held, [id]: { ...s.held[id], [requestId]: Date.now() } } })),
        forget: (id) => set((s) => ({ rounds: drop(s.rounds, id), unsent: drop(s.unsent, id), landed: drop(s.landed, id), held: drop(s.held, id) })),
        clear: () => set(EMPTY),
      };
    },
    {
      name: 'jariya.todayWords',
      version: 1,
      // No released app wrote an older shape.
      migrate: () => EMPTY as unknown as Store,
      storage: createJSONStorage(() => readable),
      partialize: (s) => ({ rounds: s.rounds, unsent: s.unsent, landed: s.landed, held: s.held }) as Store,
    },
  ),
);
