import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Word } from '../../api/types';
import { ensureQcfFont, getQcfFontStatus, QCF_HOLD_MS, subscribeQcfFont } from './qcfFont';

type Printed = Partial<Pick<Word, 'codeV2' | 'v2Page'>>;

/**
 * The face a group of Quran words is drawn in. `page`: the printed page's own glyphs. `text`: the
 * same words in the bundled Hafs face. `wait`: not decided yet, so nothing is drawn, only its place.
 */
export type MushafFace = 'wait' | 'page' | 'text';

export interface FaceState {
  face: MushafFace;
  /** The wait is long enough to notice, so the empty place is tinted. */
  slow: boolean;
}

/** How long a row in a list or a one-line preview waits: less than an ayah being read. */
export const ROW_HOLD_MS = 400;
/** A saved font is ready well within this, so nothing flickers in and out before it. */
const NOTICE_MS = 300;

/**
 * One face for a group of words, chosen before the first is drawn and never changed while it is on
 * screen: a page font that lands late would move every word (602 of 619 in 20 ayat measured). A
 * late font is kept for the next showing. `showing` names what is shown, so a row used again for
 * another ayah chooses again.
 */
export function useMushafFace(words: readonly (Printed | undefined)[], showing = '', wait = QCF_HOLD_MS, enabled = true): FaceState {
  const wanted = enabled ? words.flatMap((w) => (w?.codeV2 && w.v2Page ? [w.v2Page] : [])) : [];
  const pages = [...new Set(wanted)].sort((a, b) => a - b).join();
  const key = `${showing}|${pages}`;
  const status = useSyncExternalStore(
    (listener) => {
      const offs = pages ? pages.split(',').map((p) => subscribeQcfFont(Number(p), listener)) : [];
      return () => offs.forEach((off) => off());
    },
    () => fontsStatus(pages),
    () => 'loading' as const,
  );
  const settled: MushafFace = status === 'loaded' ? 'page' : status === 'error' || status === 'none' || wait <= 0 ? 'text' : 'wait';
  // Settled already on the first render when it can be, so a word is not rendered twice.
  const [chosen, setChosen] = useState<{ key: string; face: 'page' | 'text' } | null>(() => (settled === 'wait' ? null : { key, face: settled }));
  const [slowFor, setSlowFor] = useState<string | null>(null);
  const face: MushafFace = chosen?.key === key ? chosen.face : settled;
  if (face !== 'wait' && chosen?.key !== key) setChosen({ key, face });

  useEffect(() => {
    if (pages) void loadQcfFontsInOrder(pages.split(',').map(Number));
  }, [pages]);
  useEffect(() => {
    if (face !== 'wait') return;
    const notice = setTimeout(() => setSlowFor(key), NOTICE_MS);
    const end = setTimeout(() => setChosen({ key, face: 'text' }), wait);
    return () => {
      clearTimeout(notice);
      clearTimeout(end);
    };
  }, [face, key, wait]);
  return { face, slow: face === 'wait' && slowFor === key };
}

function fontsStatus(pages: string): 'none' | 'loading' | 'loaded' | 'error' {
  if (!pages) return 'none';
  const all = pages.split(',').map((p) => getQcfFontStatus(Number(p)));
  if (all.includes('error')) return 'error';
  return all.every((s) => s === 'loaded') ? 'loaded' : 'loading';
}

/**
 * Fetches page fonts one at a time, in the order they will be needed. On a slow phone four at once
 * make the first take three times as long, which is past the time an ayah waits.
 */
export async function loadQcfFontsInOrder(pages: readonly (number | undefined)[]): Promise<void> {
  for (const page of new Set(pages)) if (page) await ensureQcfFont(page);
}

const Shared = createContext<FaceState | null>(null);
const DRAWN: Record<'page' | 'text', FaceState> = { page: { face: 'page', slow: false }, text: { face: 'text', slow: false } };

/**
 * The words inside are all drawn in one face, whichever of them appear first. A group inside another
 * takes the outer one's face, so a screen can start the wait before it shows the words.
 */
export function MushafFaceGroup({ words, showing, wait, enabled, children }: { words: readonly Printed[]; showing?: string; wait?: number; enabled?: boolean; children: ReactNode }) {
  const outer = useContext(Shared);
  const { face, slow } = useMushafFace(words, showing, wait, (enabled ?? true) && !outer);
  // One object per state, so a parent that renders again does not redraw every word.
  const [waiting] = useState(() => ({ quiet: { face: 'wait' as const, slow: false }, slow: { face: 'wait' as const, slow: true } }));
  return <Shared.Provider value={outer ?? (face === 'wait' ? (slow ? waiting.slow : waiting.quiet) : DRAWN[face])}>{children}</Shared.Provider>;
}

/** The group's face, or the word's own when it stands alone. */
export function useWordFace(word: Printed | undefined, enabled: boolean, wait?: number): FaceState {
  const shared = useContext(Shared);
  const own = useMushafFace([word], word?.codeV2 ?? '', wait, enabled && !shared);
  return shared ?? own;
}
