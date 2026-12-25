import { useCallback, useEffect, useRef, useState } from 'react';
import { useReciteChoice, type ReciteAmount } from './reciteChoice';
import type { ReciteEnding } from './ReciteScreen';
import type { RecitePassage, ReciteChoiceView } from './useRecitePassage';

/** The first ayat of a passage already loaded, when the end asked for is inside it; else null. */
export function shortened(held: RecitePassage, chapter: number, from: number, to: number): RecitePassage | null {
  if (chapter !== held.chapter || from !== held.from || to > held.to || to < from) return null;
  return { ...held, to, ayat: held.ayat.slice(0, to - from + 1) };
}

/**
 * The passage the recite screen shows, and moving where it ends. It is held still: what is due may refresh in
 * the background, and that must never replace a recitation under way. Only the learner's own choice does.
 * An end that won't load puts the last one back, so the screen can always begin.
 */
export function useReciteEnding(found: ReciteChoiceView): { passage: RecitePassage | null; ending: ReciteEnding | null } {
  const amount = useReciteChoice((s) => s.amount);
  const setAmount = useReciteChoice((s) => s.setAmount);
  const [held, setHeld] = useState<{ passage: RecitePassage; amount: ReciteAmount | null } | null>(null);
  const [failed, setFailed] = useState(false);

  // Once reciting has begun this passage is final. The ref covers a tap before the next render.
  const [begun, setBegun] = useState(false);
  const begunNow = useRef(false);

  const moved = !!held && !begun && held.amount !== amount;
  const next =
    found.passage ?? (moved && found.range ? shortened(held.passage, found.range.chapter, found.range.from, found.range.to) : null);
  if (next && (!held || moved)) {
    setHeld({ passage: next, amount });
    // Cleared here, not on the tap: an end that fails at once would have its message wiped by the tap itself.
    setFailed(false);
  }

  const lost = moved && !next && found.status === 'error';
  const back = held?.amount ?? null;
  if (lost && !failed) setFailed(true);
  useEffect(() => {
    if (lost) setAmount(back);
  }, [lost, back, setAmount]);

  const passage = held?.passage ?? null;
  const chapter = passage?.chapter;
  const from = passage?.from;
  const onEnd = useCallback(
    (verse: number) => {
      if (begunNow.current || !chapter || !from) return;
      setAmount({ unit: 'ayat', count: verse - from + 1, from: { chapter, verse: from } });
    },
    [chapter, from, setAmount],
  );
  const onBegin = useCallback(() => {
    if (begunNow.current) return;
    begunNow.current = true;
    setBegun(true);
    setAmount(back);
  }, [back, setAmount]);
  if (!passage) return { passage: null, ending: null };
  const pending = moved && !next;
  return {
    passage,
    ending: {
      stop: pending ? found.range?.to ?? passage.to : passage.to,
      state: pending ? 'pending' : failed ? 'failed' : 'ready',
      moved: amount !== null,
      onEnd,
      onBegin,
    },
  };
}
