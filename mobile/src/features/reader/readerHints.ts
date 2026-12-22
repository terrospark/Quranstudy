import { hintDid, type HintId } from '../hints';
import type { ReaderDockProps } from './dock/types';

/** The dock control each hint points at. The rest point at the header. */
export const HINT_CONTROL: Partial<Record<HintId, ReaderDockProps['hinted']>> = {
  'reader.listen': 'play',
  'reader.page': 'panel',
  'reader.voice': 'mic',
};

/** The hints this Reader can show now, in the order they are offered. Only those whose control is drawn. */
export function readerEligibleHints(o: { rail: boolean; scrollSurface: boolean; voiceReady: boolean }): HintId[] {
  return [
    'reader.ayah',
    'reader.listen',
    'reader.mode',
    // The scroll surface has its own surah pill, not the Reader header's chip.
    ...(o.scrollSurface ? [] : (['reader.surah'] as const)),
    // The rail has Tajweed where the dock has the page panel, so there is nothing to point at.
    ...(o.rail ? [] : (['reader.page'] as const)),
    ...(o.voiceReady ? (['reader.voice'] as const) : []),
  ];
}

/** Everything the old tips waited for, and the controls must be out and nothing playing. */
export function readerQuiet(o: {
  busy: boolean;
  chooserVisible: boolean;
  optionsOpen: boolean;
  voiceOpen: boolean;
  panelOpen: boolean;
  selected: boolean;
  /** A word is open under its ayah in Study: the Learner is reading it, and a bubble would cover it. */
  wordOpen: boolean;
  revealed: boolean;
  loading: boolean;
  playing: boolean;
  /** This screen is the one in front: no other screen (tafsir, surah map, settings) is pushed over it. */
  focused: boolean;
  /** Ayat are on the screen: while they load, or have failed, a tip would point at nothing. */
  ayatShown: boolean;
}): boolean {
  if (!o.focused || !o.ayatShown) return false;
  const occupied = o.busy || o.chooserVisible || o.optionsOpen || o.voiceOpen || o.panelOpen || o.selected || o.wordOpen;
  return !occupied && o.revealed && !o.loading && !o.playing;
}

/** Under this height a bubble covers most of the ayat, so tips let the Learner start reading first. */
export const SHORT_SCREEN = 600;

/** On a short screen Study's tips wait until the Learner has scrolled once, or paused a recitation. */
export function tipsMayStart(o: { height: number; study: boolean; started: boolean; screenReader: boolean }): boolean {
  // Nothing is covered for someone who listens to the screen, and their scrolling is not a drag.
  return !o.study || o.height >= SHORT_SCREEN || o.started || o.screenReader;
}

/**
 * Wraps a dock handler so the press is recorded first. A hint on screen then still gets its tick,
 * because the record happens before the action changes what is shown.
 */
export function recordFirst<A extends unknown[], R>(id: HintId, action: (...args: A) => R): (...args: A) => R {
  return (...args) => {
    hintDid(id);
    return action(...args);
  };
}
