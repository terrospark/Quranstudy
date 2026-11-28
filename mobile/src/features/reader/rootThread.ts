import { useMemo } from 'react';
import { create } from 'zustand';
import { useAyahRoots, useWordRoot } from '../../api/roots';
import { blend, withAlpha } from '../../theme/contrast';
import type { Jariya } from '../../theme/palettes';
import { useReaderSettings } from './readerSettings';

interface RootThread {
  /** The word the learner touched, as surah:ayah:word; null when no thread is lit. */
  loc: string | null;
  /** Lights the thread from this word; touching the lit word again puts it out. */
  touch: (loc: string) => void;
  clear: () => void;
}

/** The root thread: one touched word, and every word on screen that grows from its root. */
export const useRootThread = create<RootThread>((set, get) => ({
  loc: null,
  touch: (loc) => {
    if (!useReaderSettings.getState().threadHintSeen) useReaderSettings.setState({ threadHintSeen: true });
    set({ loc: get().loc === loc ? null : loc });
  },
  clear: () => {
    if (get().loc !== null) set({ loc: null });
  },
}));

/** The touched word's root letters; null when nothing is touched, it has no root, or roots cannot be reached. */
export function useThreadLetters(): string | null {
  const loc = useRootThread((s) => s.loc);
  return useWordRoot(loc ?? '').data?.root?.letters ?? null;
}

const NONE: ReadonlySet<string> = new Set();

/** The words of one ayah that share the touched word's root. Asks for the ayah's roots only while a thread is lit. */
export function useThreadedLocations(verseKey: string): ReadonlySet<string> {
  const letters = useThreadLetters();
  const roots = useAyahRoots(verseKey, letters !== null);
  return useMemo(() => {
    if (letters === null) return NONE;
    const matched = (roots.data ?? []).filter((r) => r.root?.letters === letters);
    return matched.length > 0 ? new Set(matched.map((r) => r.location)) : NONE;
  }, [letters, roots.data]);
}

/** The gold wash behind a threaded word, over the page it sits on; the touched word's is deeper. */
export const threadTint = (j: Pick<Jariya, 'gold'>, background: string, origin: boolean): string =>
  blend(withAlpha(j.gold, origin ? 0.34 : 0.18), background);
