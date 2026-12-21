import { useCallback, useEffect, useRef, useState } from 'react';
import { create } from 'zustand';

import { useTips } from '../../state/tips';
import type { HintId, HintScreen } from './catalog';
import { nextHint, type Visit } from './engine';
import { useHints } from './store';

/** Quiet this long before a hint appears or re-appears. */
export const QUIET_MS = 1500;
/** How long the tick stays. */
export const DONE_MS = 900;

/** The hint whose bubble is on screen right now, so a control can breathe. Never persisted. */
const useShownHint = create<{ shown: HintId | null }>(() => ({ shown: null }));

/** True while that hint's bubble is on screen in phase 'show'. */
export function useHintOn(id: HintId): boolean {
  return useShownHint((s) => s.shown === id);
}

const storesLoaded = () => useHints.persist.hasHydrated() && useTips.persist.hasHydrated();

/**
 * One hint at a time for a screen, at a quiet moment. A "visit" is one mount of this hook.
 * Nothing is chosen until both the new and the old hint stores have loaded from storage,
 * so someone who has already seen the old tip never sees a flash of a new one.
 */
export function useHint(
  screen: HintScreen,
  opts: { eligible: readonly HintId[]; quiet: boolean },
): {
  hint: HintId | null;
  phase: 'show' | 'done';
  progress: { done: number; total: number };
  notNow(): void;
  stopAll(): void;
} {
  const { eligible, quiet } = opts;
  const done = useHints((s) => s.done);
  const stopped = useHints((s) => s.stopped);

  const [loaded, setLoaded] = useState(storesLoaded);
  const [picked, setPicked] = useState<HintId | null>(null);
  const [muted, setMuted] = useState(false);
  const [ticking, setTicking] = useState(false);
  const [quietReady, setQuietReady] = useState(false);
  const [wasQuiet, setWasQuiet] = useState(quiet);
  const [rearm, setRearm] = useState(0);
  const visit = useRef<Visit>({ shown: [], skipped: false });
  const pickedRef = useRef<HintId | null>(null);
  const tickingRef = useRef(false);
  const onScreenRef = useRef(false);
  const eligibleRef = useRef(eligible);
  const screenRef = useRef(screen);

  useEffect(() => {
    pickedRef.current = picked;
    eligibleRef.current = eligible;
    screenRef.current = screen;
  });

  // A break in quiet starts the count again.
  if (quiet !== wasQuiet) {
    setWasQuiet(quiet);
    if (!quiet) setQuietReady(false);
  }

  useEffect(() => {
    const check = () => setLoaded(storesLoaded());
    const offHints = useHints.persist.onFinishHydration(check);
    const offTips = useTips.persist.onFinishHydration(check);
    // Loading may have finished between the first render and this subscription.
    if (storesLoaded()) check();
    return () => {
      offHints();
      offTips();
    };
  }, []);

  // Quiet for QUIET_MS without a break: the hint may show, and if none is chosen yet, one is.
  const eligibleKey = eligible.join('|');
  useEffect(() => {
    if (!loaded || !quiet) return;
    const t = setTimeout(() => {
      setQuietReady(true);
      if (pickedRef.current !== null) return;
      const { done: doneNow, skips: skipsNow, stopped: stoppedNow } = useHints.getState();
      const id = nextHint({
        screen: screenRef.current,
        eligible: eligibleRef.current,
        done: doneNow,
        skips: skipsNow,
        stopped: stoppedNow,
        oldSeen: useTips.getState().seen,
        visit: visit.current,
      });
      if (!id) return;
      visit.current.shown.push(id);
      pickedRef.current = id;
      setPicked(id);
    }, QUIET_MS);
    return () => clearTimeout(t);
  }, [loaded, quiet, rearm, eligibleKey]);

  // The person did what the current hint pointed at. `onScreenRef` is what the last committed
  // render showed, so it says whether the bubble was up before this tap changed anything.
  // On screen: the tick stays DONE_MS. Not on screen: no tick, the pick is dropped at once.
  // Either way it counts as done for this visit, and the next pick waits for a quiet moment.
  useEffect(
    () =>
      useHints.subscribe((state) => {
        const id = pickedRef.current;
        if (id === null || tickingRef.current || !state.done.includes(id)) return;
        if (onScreenRef.current) {
          tickingRef.current = true;
          setTicking(true);
        } else {
          pickedRef.current = null;
          setPicked(null);
          setQuietReady(false);
          setRearm((n) => n + 1);
        }
      }),
    [],
  );
  const phase: 'show' | 'done' = ticking ? 'done' : 'show';
  useEffect(() => {
    if (!ticking) return;
    const t = setTimeout(() => {
      pickedRef.current = null;
      tickingRef.current = false;
      setPicked(null);
      setTicking(false);
      setQuietReady(false);
      setRearm((n) => n + 1);
    }, DONE_MS);
    return () => clearTimeout(t);
  }, [ticking]);

  // While the tick is up the hint stays even if the person's own tap ended the quiet moment.
  const visible =
    picked !== null &&
    !stopped &&
    !muted &&
    eligible.includes(picked) &&
    (ticking || (quiet && quietReady));
  const hint = visible ? picked : null;
  const shownNow = hint !== null && !ticking ? hint : null;

  useEffect(() => {
    onScreenRef.current = shownNow !== null;
  });

  // The slot is shared by every mounted instance (the tafsir sheet opens over the Reader), so an
  // instance only clears it when it still holds this instance's own hint.
  const putInSlot = useRef<HintId | null>(null);
  const clearOwn = () => {
    const mine = putInSlot.current;
    putInSlot.current = null;
    if (mine !== null && useShownHint.getState().shown === mine) useShownHint.setState({ shown: null });
  };
  useEffect(() => {
    if (shownNow === null) {
      clearOwn();
    } else {
      putInSlot.current = shownNow;
      useShownHint.setState({ shown: shownNow });
    }
  }, [shownNow]);
  useEffect(() => clearOwn, []);

  const notNow = useCallback(() => {
    if (picked === null) return;
    useHints.getState().skipped(picked);
    visit.current.skipped = true;
    setMuted(true);
  }, [picked]);

  const stopAll = useCallback(() => {
    useHints.getState().stopAll();
  }, []);

  return {
    hint,
    phase,
    progress: { done: eligible.filter((id) => done.includes(id)).length, total: eligible.length },
    notNow,
    stopAll,
  };
}
