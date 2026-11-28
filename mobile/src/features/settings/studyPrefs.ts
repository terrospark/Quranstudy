import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { copy } from '../../copy';
import { LENGTHS, quizPath } from '../practice/lengthRoute';

export type ReadTab = 'surah' | 'juz';
/** A practice session length, or 'ask' to choose each time on the length sheet. */
export type SessionLength = 'ask' | (typeof LENGTHS)[number];

/** How the learner likes to study: saved as soon as it changes, unlike the look's draft. */
export interface StudyPrefs {
  readTab: ReadTab;
  arabicNames: boolean;
  sessionLength: SessionLength;
  arabicTerms: boolean;
  setReadTab: (tab: ReadTab) => void;
  setArabicNames: (on: boolean) => void;
  setSessionLength: (length: SessionLength) => void;
  setArabicTerms: (on: boolean) => void;
}

const isReadTab = (v: unknown): v is ReadTab => v === 'surah' || v === 'juz';
const isSessionLength = (v: unknown): v is SessionLength => v === 'ask' || (LENGTHS as readonly unknown[]).includes(v);

export const DEFAULT_STUDY = { readTab: 'surah', arabicNames: true, sessionLength: 'ask', arabicTerms: true } as const;

export const useStudyPrefs = create<StudyPrefs>()(
  persist(
    (set) => ({
      ...DEFAULT_STUDY,
      setReadTab: (readTab) => set({ readTab: isReadTab(readTab) ? readTab : 'surah' }),
      setArabicNames: (arabicNames) => set({ arabicNames }),
      setSessionLength: (sessionLength) => set({ sessionLength: isSessionLength(sessionLength) ? sessionLength : 'ask' }),
      setArabicTerms: (arabicTerms) => set({ arabicTerms }),
    }),
    {
      name: 'jariya.study',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<StudyPrefs>;
        return {
          ...current,
          readTab: isReadTab(saved.readTab) ? saved.readTab : current.readTab,
          arabicNames: typeof saved.arabicNames === 'boolean' ? saved.arabicNames : current.arabicNames,
          sessionLength: isSessionLength(saved.sessionLength) ? saved.sessionLength : current.sessionLength,
          arabicTerms: typeof saved.arabicTerms === 'boolean' ? saved.arabicTerms : current.arabicTerms,
        };
      },
    },
  ),
);

/**
 * A practice route with the saved session length applied: a `/practice/length?…` path goes straight
 * to the quiz when a length is saved, and every other path is returned unchanged.
 */
export function withSessionLength(path: string, length: SessionLength = useStudyPrefs.getState().sessionLength): string {
  if (length === 'ask' || !path.startsWith('/practice/length')) return path;
  const qs = new URLSearchParams(path.split('?')[1] ?? '');
  const get = (k: string) => qs.get(k) ?? undefined;
  return quizPath({ mode: get('mode'), chapter: get('chapter'), from: get('from'), to: get('to') }, length);
}

/** Read tab choices for a segmented control, labelled in the current language. */
export const readTabOptions = (): { value: ReadTab; label: string }[] => [
  { value: 'surah', label: copy.readTabSurahs },
  { value: 'juz', label: copy.readTabJuz },
];

/** Session lengths as strings, since segmented controls carry string values. */
export const sessionOptions = (): { value: string; label: string }[] => [
  { value: 'ask', label: copy.customizeSessionAsk },
  ...LENGTHS.map((n) => ({ value: String(n), label: copy.lengthOption(n) })),
];

/** A segmented-control value back to a session length; anything unknown means ask. */
export const sessionFromOption = (v: string): SessionLength => {
  const n = Number(v);
  return (LENGTHS as readonly number[]).includes(n) ? (n as SessionLength) : 'ask';
};
