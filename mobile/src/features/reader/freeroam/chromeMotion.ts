import { useCallback, useRef, useState } from 'react';

/** When the header and bar tuck away, in points of scroll. */
export const CHROME = {
  /** Near the top of the Quran the chrome is always open. */
  topZone: 48,
  /** Scrolling down this far from the last turn tucks the chrome. */
  hideAfter: 56,
  /** Scrolling back up this far from the last turn opens it again. */
  showAfter: 22,
  /** A single scroll event this large is a jump (opening at a page, a jump to a surah), not a drag. */
  jump: 700,
} as const;

export interface ChromeScroll {
  /** False until the first scroll event, which only sets the baseline. */
  ready: boolean;
  /** The offset the last decision was taken at. */
  offset: number;
  /** The offset where scrolling last changed direction. */
  anchor: number;
  direction: -1 | 0 | 1;
  /** True while the header and bar are tucked into their compact forms. */
  compact: boolean;
}

export const initialChrome: ChromeScroll = { ready: false, offset: 0, anchor: 0, direction: 0, compact: false };

/**
 * Where the chrome stands after the list scrolls to `offset`: tucked by reading down past a
 * threshold, opened by the slightest pull back up, and always open at the very top. Small
 * movements add up (the slow Auto Scroll creeps under a point a tick), and a huge one is a jump
 * that resets the baseline without changing anything. `corrected` marks a move the list made by
 * itself (a page above measured taller than guessed): the baseline shifts with it, and what the
 * Learner has scrolled so far still counts.
 */
export function stepChrome(prev: ChromeScroll, offset: number, corrected = false): ChromeScroll {
  if (!prev.ready) return { ...prev, ready: true, offset, anchor: offset, compact: offset > CHROME.topZone ? false : prev.compact };
  const delta = offset - prev.offset;
  if (corrected) return { ...prev, offset, anchor: prev.anchor + delta, compact: prev.compact && offset > CHROME.topZone };
  if (Math.abs(delta) < 1) return prev;
  if (Math.abs(delta) > CHROME.jump) return { ...prev, offset, anchor: offset, direction: 0 };
  const direction = delta > 0 ? 1 : -1;
  const anchor = direction === prev.direction ? prev.anchor : prev.offset;
  let compact = prev.compact;
  if (offset <= CHROME.topZone) compact = false;
  else if (direction === 1 && offset - anchor >= CHROME.hideAfter) compact = true;
  else if (direction === -1 && anchor - offset >= CHROME.showAfter) compact = false;
  return { ready: true, offset, anchor, direction, compact };
}

/** Compact while the reader is reading on down the page, open while they look back or are near the top. */
export function useAdaptiveChrome() {
  const machine = useRef<ChromeScroll>(initialChrome);
  const [compact, setCompact] = useState(false);

  const onOffset = useCallback((offset: number, corrected = false) => {
    machine.current = stepChrome(machine.current, offset, corrected);
    setCompact(machine.current.compact);
  }, []);

  /** Opens the chrome and restarts the count, so a later scroll down has to earn the tuck again. */
  const reveal = useCallback(() => {
    machine.current = { ...machine.current, compact: false, anchor: machine.current.offset, direction: 0 };
    setCompact(false);
  }, []);

  /** Tucks the chrome without a scroll: the recitation starting clears the page by itself. */
  const tuck = useCallback(() => {
    machine.current = { ...machine.current, compact: true, anchor: machine.current.offset, direction: 0 };
    setCompact(true);
  }, []);

  return { compact, onOffset, reveal, tuck };
}
