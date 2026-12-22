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

const shownBy = new Map<object, HintId>();
function publishShown() {
  const latest = [...shownBy.values()].pop() ?? null;
  if (useShownHint.getState().shown !== latest) useShownHint.setState({ shown: latest });
}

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
  const resets = useHints((s) => s.resets);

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

  // "Show tips again" was pressed while this screen stayed open under Settings: its visit starts over.
  const seenResets = useRef(resets);
  useEffect(() => {
    if (seenResets.current === resets) return;
    seenResets.current = resets;
    visit.current = { shown: [], skipped: false };
    pickedRef.current = null;
    tickingRef.current = false;
    setPicked(null);
    setMuted(false);
    setTicking(false);
    setQuietReady(false);
    setRearm((n) => n + 1);
  }, [resets]);

  // A break in quiet starts the count again.
  if (quiet !== wasQuiet) {
    setWasQuiet(quiet);
    if (!quiet) setQuietReady(false);
  }

  // A picked hint that drops out of the eligible list and comes back waits the quiet time again.
  // Not while the tick is up: a finished hint keeps its tick whatever else changes.
  const pickedEligible = picked === null || eligible.includes(picked);
  const [wasEligible, setWasEligible] = useState(pickedEligible);
  if (pickedEligible !== wasEligible) {
    setWasEligible(pickedEligible);
    if (pickedEligible && !ticking) setQuietReady(false);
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

  // Every mounted instance says what it shows; the slot holds the latest one still showing, so an
  // instance that mounts, shows and unmounts (the tafsir sheet over the Reader) gives the slot back.
  const slotKey = useRef({});
  useEffect(() => {
    shownBy.delete(slotKey.current);
    if (shownNow !== null) shownBy.set(slotKey.current, shownNow);
    publishShown();
  }, [shownNow]);
  useEffect(() => {
    const key = slotKey.current;
    return () => {
      shownBy.delete(key);
      publishShown();
    };
  }, []);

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
