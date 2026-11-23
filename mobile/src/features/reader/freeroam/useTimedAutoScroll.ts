import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { FOLLOW_PAUSE_MS } from '../useAutoScroll';

export const DEFAULT_MINUTES_PER_JUZ = 30;
export const MIN_MINUTES_PER_JUZ = 5;
const MAX_MINUTES_PER_JUZ = 120;
const PACE_STEP = 5;
const GLIDE_TICK_MS = 16;
const STEP_TICK_MS = 1000;

/** Pixels a second that cover `pxPerJuz` in `minutesPerJuz` minutes. */
export function paceToPxPerSec(minutesPerJuz: number, pxPerJuz: number): number {
  return pxPerJuz / (minutesPerJuz * 60);
}

/** "4m 20s", or "45s" under a minute. */
export function remainingLabel(remainingMs: number): string {
  const total = Math.max(0, Math.round(remainingMs / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

interface Options {
  /** Height in pixels of one juz of the scroll at the current zoom. */
  pxPerJuz: number;
  /** The list's live scroll offset, kept by the caller's scroll handler. */
  offsetRef: RefObject<number>;
  /** Pixels left to the end of the current juz. */
  remainingPx: number;
  /** Step once a second instead of gliding. */
  reduceMotion: boolean;
}

type Scroller = { scrollToOffset: (params: { offset: number; animated?: boolean }) => void };

/**
 * Scrolls the reader down at a steady pace of minutes per juz. A drag hands control to the reader
 * for FOLLOW_PAUSE_MS, then scrolling carries on from wherever they let go.
 */
export function useTimedAutoScroll(listRef: RefObject<Scroller | null>, { pxPerJuz, offsetRef, remainingPx, reduceMotion }: Options) {
  const [running, setRunning] = useState(false);
  const [minutesPerJuz, setMinutes] = useState(DEFAULT_MINUTES_PER_JUZ);
  const lastDrag = useRef(0);
  const pxPerSec = paceToPxPerSec(minutesPerJuz, pxPerJuz);
  const paceRef = useRef(pxPerSec);

  useEffect(() => {
    paceRef.current = pxPerSec;
  }, [pxPerSec]);

  useEffect(() => {
    if (!running) return;
    let position = offsetRef.current ?? 0;
    let resync = false;
    let last = Date.now();
    const tickMs = reduceMotion ? STEP_TICK_MS : GLIDE_TICK_MS;
    const timer = setInterval(() => {
      const now = Date.now();
      if (lastDrag.current > 0 && now - lastDrag.current < FOLLOW_PAUSE_MS) {
        resync = true;
        last = now;
        return;
      }
      if (resync) {
        position = offsetRef.current ?? position;
        resync = false;
      }
      position += (paceRef.current * (now - last)) / 1000;
      last = now;
      listRef.current?.scrollToOffset({ offset: position, animated: false });
    }, tickMs);
    return () => clearInterval(timer);
  }, [running, reduceMotion, listRef, offsetRef]);

  const start = useCallback(() => setRunning(true), []);
  const stop = useCallback(() => setRunning(false), []);
  const faster = useCallback(() => setMinutes((m) => Math.max(MIN_MINUTES_PER_JUZ, m - PACE_STEP)), []);
  const slower = useCallback(() => setMinutes((m) => Math.min(MAX_MINUTES_PER_JUZ, m + PACE_STEP)), []);
  const noteUserDrag = useCallback(() => {
    lastDrag.current = Date.now();
  }, []);

  return {
    running,
    start,
    stop,
    minutesPerJuz,
    faster,
    slower,
    noteUserDrag,
    remainingMs: Math.round((remainingPx / pxPerSec) * 1000),
  };
}
