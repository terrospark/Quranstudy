import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** The longest note kept; long enough for a reflection, short enough to stay a note. */
export const AYAH_NOTE_MAX = 2000;

export interface AyahNote {
  text: string;
  updatedAt: number;
}

interface AyahNotes {
  /** Notes by ayah key, "chapter:verse". */
  notes: Record<string, AyahNote>;
  /** Saves the note for an ayah; an empty note removes it. */
  setNote: (verseKey: string, text: string) => void;
  removeNote: (verseKey: string) => void;
}

/** Keeps only well-formed notes from whatever was saved. */
function noteMap(value: unknown): Record<string, AyahNote> {
  if (!value || typeof value !== 'object') return {};
  const result: Record<string, AyahNote> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const note = raw as Partial<AyahNote> | null;
    if (note && typeof note.text === 'string' && note.text.trim()) {
      result[key] = {
        text: note.text.slice(0, AYAH_NOTE_MAX),
        updatedAt: typeof note.updatedAt === 'number' ? note.updatedAt : 0,
      };
    }
  }
  return result;
}

/** The reader's own notes on ayahs. Kept on this device only. */
export const useAyahNotes = create<AyahNotes>()(
  persist(
    (set) => ({
      notes: {},
      setNote: (verseKey, text) =>
        set((state) => {
          const clean = text.trim().slice(0, AYAH_NOTE_MAX);
          const next = { ...state.notes };
          if (clean) next[verseKey] = { text: clean, updatedAt: Date.now() };
          else delete next[verseKey];
          return { notes: next };
        }),
      removeNote: (verseKey) =>
        set((state) => {
          if (!(verseKey in state.notes)) return state;
          const next = { ...state.notes };
          delete next[verseKey];
          return { notes: next };
        }),
    }),
    {
      name: 'jariya.ayah-notes',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ notes: state.notes }),
      merge: (persisted, current) => ({ ...current, notes: noteMap((persisted as Partial<AyahNotes> | null)?.notes) }),
    },
  ),
);
